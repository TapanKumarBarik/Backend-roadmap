import { createRouter } from '../lib/router.js';
import { first, run } from '../lib/d1.js';
import { getSession } from '../lib/admin.js';
import { timeId } from '../lib/util.js';

const router = createRouter();
const MAX_MODEL_CHARS = 50000;

function shape(row) {
  if (!row) return null;
  let model = { nodes: [], edges: [] };
  try { model = JSON.parse(row.model_json); } catch { /* empty */ }
  return {
    id: row.id,
    problemId: row.problem_id,
    title: row.title,
    model,
    shared: Boolean(row.shared),
    updatedAt: row.updated_at
  };
}

router.get('/whiteboard/share/:id', async (c) => {
  const row = await first(
    c.env,
    'SELECT * FROM whiteboard_designs WHERE id = ?1 AND shared = 1',
    c.req.param('id')
  );
  if (!row) return c.json({ error: 'shared design not found' }, 404);
  return c.json({ design: shape(row) });
});

router.get('/whiteboard/:problemId', async (c) => {
  const session = await getSession(c);
  if (!session) return c.json({ error: 'unauthenticated' }, 401);
  const row = await first(
    c.env,
    'SELECT * FROM whiteboard_designs WHERE user_id = ?1 AND problem_id = ?2',
    session.sub,
    c.req.param('problemId')
  );
  return c.json({ design: shape(row) });
});

router.put('/whiteboard/:problemId', async (c) => {
  const session = await getSession(c);
  if (!session) return c.json({ error: 'unauthenticated' }, 401);
  const problemId = c.req.param('problemId').trim().slice(0, 80);
  if (!problemId) return c.json({ error: 'missing problemId' }, 400);

  let body;
  try { body = await c.req.json(); } catch { return c.json({ error: 'invalid body' }, 400); }
  const model = body && body.model;
  if (!model || !Array.isArray(model.nodes) || !Array.isArray(model.edges)) {
    return c.json({ error: 'model must contain nodes and edges arrays' }, 400);
  }
  const modelJson = JSON.stringify({ nodes: model.nodes.slice(0, 60), edges: model.edges.slice(0, 120) });
  if (modelJson.length > MAX_MODEL_CHARS) return c.json({ error: 'design is too large' }, 400);

  const title = (typeof body.title === 'string' ? body.title.trim() : problemId).slice(0, 120);
  const shared = body.shared ? 1 : 0;
  const now = new Date().toISOString();

  const existing = await first(
    c.env,
    'SELECT id FROM whiteboard_designs WHERE user_id = ?1 AND problem_id = ?2',
    session.sub,
    problemId
  );
  const id = existing ? existing.id : `wb_${timeId(4)}`;

  await run(
    c.env,
    `INSERT INTO whiteboard_designs (id, user_id, problem_id, title, model_json, shared, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(user_id, problem_id) DO UPDATE SET
       title = ?4,
       model_json = ?5,
       shared = ?6,
       updated_at = ?7`,
    id,
    session.sub,
    problemId,
    title,
    modelJson,
    shared,
    now
  );

  const saved = await first(c.env, 'SELECT * FROM whiteboard_designs WHERE id = ?1', id);
  return c.json({ design: shape(saved) });
});

export default router;
