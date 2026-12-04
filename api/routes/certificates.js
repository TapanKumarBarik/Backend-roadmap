import { createRouter } from '../lib/router.js';
import { all, first, run } from '../lib/d1.js';
import { getSession } from '../lib/admin.js';
import { timeId } from '../lib/util.js';
import pathsCatalog from '../generated/paths-catalog.json' with { type: 'json' };

const router = createRouter();

function formatHours(minutes) {
  const h = Math.max(0.1, Math.round((minutes / 60) * 10) / 10);
  return `${h} ${h === 1 ? 'hour' : 'hours'}`;
}

function cleanProjectUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function shape(row) {
  if (!row) return null;
  return {
    id: row.id,
    pathId: row.path_id,
    holderName: row.holder_name,
    pathTitle: row.path_title,
    moduleCount: row.module_count,
    hoursText: row.hours_text,
    projectUrl: row.project_url || null,
    issuedAt: row.issued_at
  };
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

router.get('/certificates', async (c) => {
  const session = await getSession(c);
  if (!session) return c.json({ error: 'unauthenticated' }, 401);
  const rows = await all(
    c.env,
    'SELECT * FROM certificates WHERE user_id = ?1 ORDER BY issued_at DESC',
    session.sub
  );
  return c.json({ certificates: rows.map(shape) });
});

router.post('/certificates', async (c) => {
  const session = await getSession(c);
  if (!session) return c.json({ error: 'unauthenticated' }, 401);

  let body;
  try { body = await c.req.json(); } catch { return c.json({ error: 'invalid body' }, 400); }
  const pathId = body && typeof body.pathId === 'string' ? body.pathId.trim() : '';
  const pathMeta = pathId && pathsCatalog[pathId];
  if (!pathMeta) return c.json({ error: 'unknown learning path' }, 404);

  const projectUrl = body && body.projectUrl ? cleanProjectUrl(body.projectUrl) : null;
  if (body && body.projectUrl && !projectUrl) {
    return c.json({ error: 'project link must be a valid http(s) URL' }, 400);
  }

  // Server-side verification: every module in the path must be marked 'done' in module_progress.
  const doneRows = await all(
    c.env,
    "SELECT path FROM module_progress WHERE user_id = ?1 AND status = 'done'",
    session.sub
  );
  const doneSet = new Set(doneRows.map((r) => r.path));
  const missing = pathMeta.files.filter((f) => !doneSet.has(f));
  if (missing.length > 0) {
    return c.json({
      error: `Complete all ${pathMeta.files.length} modules of "${pathMeta.title}" before claiming a completion certificate (${missing.length} remaining).`
    }, 400);
  }

  const existing = await first(
    c.env,
    'SELECT * FROM certificates WHERE user_id = ?1 AND path_id = ?2',
    session.sub,
    pathId
  );
  const id = existing ? existing.id : `cert_${timeId(4)}`;
  const issuedAt = existing ? existing.issued_at : new Date().toISOString();
  // The certificate page and its image are public to anyone with the link, so never fall back to the email address.
  const holderName = (String(session.name || '').trim() || 'A Backend Roadmap learner').slice(0, 80);
  const hoursText = formatHours(pathMeta.minutes || 0);

  await run(
    c.env,
    `INSERT INTO certificates (id, user_id, path_id, holder_name, path_title, module_count, hours_text, project_url, issued_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
     ON CONFLICT(user_id, path_id) DO UPDATE SET
       holder_name = ?4,
       path_title = ?5,
       module_count = ?6,
       hours_text = ?7,
       project_url = COALESCE(?8, certificates.project_url)`,
    id,
    session.sub,
    pathId,
    holderName,
    pathMeta.title,
    pathMeta.files.length,
    hoursText,
    projectUrl,
    issuedAt
  );

  const saved = await first(c.env, 'SELECT * FROM certificates WHERE id = ?1', id);
  return c.json({ certificate: shape(saved) });
});

router.get('/certificates/:id', async (c) => {
  const id = c.req.param('id');
  const row = await first(c.env, 'SELECT * FROM certificates WHERE id = ?1', id);
  if (!row) return c.json({ error: 'certificate not found' }, 404);
  return c.json({ certificate: shape(row) });
});

router.get('/certificates/:id/image.svg', async (c) => {
  const id = c.req.param('id');
  const row = await first(c.env, 'SELECT * FROM certificates WHERE id = ?1', id);
  if (!row) return c.text('Not found', 404);

  const dateText = new Date(row.issued_at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0e1116" />
  <rect x="36" y="36" width="1128" height="558" rx="18" fill="#161a22" stroke="#303642" stroke-width="2" />
  <text x="84" y="112" font-family="Inter, system-ui, sans-serif" font-size="22" font-weight="600" letter-spacing="3" fill="#e9a053">BACKEND ROADMAP · COMPLETION RECORD</text>
  <text x="84" y="198" font-family="Inter, system-ui, sans-serif" font-size="48" font-weight="700" fill="#e7eaee">${esc(row.holder_name)}</text>
  <text x="84" y="256" font-family="Inter, system-ui, sans-serif" font-size="28" fill="#9aa2ae">completed the modules of</text>
  <text x="84" y="328" font-family="Inter, system-ui, sans-serif" font-size="44" font-weight="700" fill="#ffffff">${esc(row.path_title)}</text>
  <rect x="84" y="382" width="420" height="46" rx="23" fill="#232936" stroke="#3b4354" />
  <text x="110" y="413" font-family="Inter, system-ui, sans-serif" font-size="22" font-weight="600" fill="#e7eaee">${row.module_count} modules · ${esc(row.hours_text)}</text>
  <text x="84" y="534" font-family="Inter, system-ui, sans-serif" font-size="22" fill="#9aa2ae">Completed ${esc(dateText)} · backendroadmap.com</text>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
});

export default router;
