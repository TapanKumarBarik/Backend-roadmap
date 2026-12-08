import { routeUrl } from '../curriculum/moduleUrl.js';

// Manual ../. relative-path resolver, ported verbatim. Content is fetch()ed
// as text with no real page navigation happening, so there's no natural
// browser base URL to resolve markdown-relative image/link paths against.
// Results are repo-relative; prefix '/' before using one as a URL, since the
// page itself may be at a nested module URL.
export function resolvePath(baseDir, rel) {
  const stack = baseDir ? baseDir.split('/') : [];
  rel.split('/').forEach((p) => {
    if (p === '' || p === '.') return;
    if (p === '..') stack.pop(); else stack.push(p);
  });
  return stack.join('/');
}

const ABSOLUTE_URL_RE = /^([a-z][a-z0-9+.-]*:)?\/\//i;

/**
 * Rewrites #content img[src] (relative -> resolved against the doc's
 * folder, lazy-loaded, missing-image placeholder on error) and a[href]
 * (external/mailto -> target=_blank; internal .md/dir links tagged with
 * data-internal-link/data-path/data-heading for ArticleView's delegated
 * click handler to intercept; everything else left as a resolved href).
 *
 * fileSet: Set<string> of known file paths (mirrors the vanilla fileRows
 * keys). dirIndex: {[dirPath]: readmeFilePath} (mirrors dirIndex).
 */
export function rewriteLinks(root, filePath, fileSet, dirIndex) {
  const baseDir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';

  root.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src');
    if (!src) return;
    if (!ABSOLUTE_URL_RE.test(src) && !src.startsWith('data:') && !src.startsWith('/')) {
      img.setAttribute('src', '/' + resolvePath(baseDir, src));
    }
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      if (img.classList.contains('broken')) return;
      img.classList.add('broken');
      const note = document.createElement('div');
      note.className = 'img-missing';
      note.textContent = 'Image not found: ' + img.getAttribute('src');
      img.after(note);
    }, { once: true });
  });

  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    if (!href || a.classList.contains('anchor')) return;
    const link = lessonLink(href, baseDir, fileSet, dirIndex);
    if (!link) return;
    if (link.href !== href) a.setAttribute('href', link.href);
    if (link.newTab) {
      a.target = '_blank';
      a.rel = link.rel;
    }
    if (link.path) {
      a.dataset.internalLink = 'true';
      a.dataset.path = link.path;
      if (link.heading) a.dataset.heading = link.heading;
    }
  });
}

/**
 * Where one lesson link goes, without touching the DOM (so it can be tested):
 *   - another site or mailto: a new tab;
 *   - a lesson (.md file or a folder with a README): an in-app route, with `path` for ArticleView's
 *     click handler;
 *   - anything else on this site: a plain address. A link that starts with "/" is already one
 *     (/notes/x.pdf, /tools/lld-studio/); before 2026-12-08 it was glued onto the lesson's own
 *     folder and led to a 404. A PDF opens in a new tab, like every other PDF link on the site.
 * Returns null for a link to a heading on the same page (left as it is).
 *
 * @returns {{ href: string, newTab?: boolean, rel?: string, path?: string, heading?: string } | null}
 */
export function lessonLink(href, baseDir, fileSet, dirIndex) {
  if (ABSOLUTE_URL_RE.test(href) || href.startsWith('mailto:')) return { href, newTab: true, rel: 'noopener' };
  if (href.startsWith('#')) return null;

  const [raw, hash] = href.split('#');
  const resolved = raw.startsWith('/') ? raw.replace(/^\/+/, '') : resolvePath(baseDir, raw);
  const clean = resolved.replace(/\/$/, '');
  let target = null;
  if (resolved.toLowerCase().endsWith('.md') && fileSet.has(resolved)) target = resolved;
  else if (dirIndex[clean]) target = dirIndex[clean];

  if (target) return { href: routeUrl(target, hash || null), path: target, heading: hash || undefined };
  const plain = { href: '/' + resolved + (hash ? '#' + hash : '') };
  return /\.pdf$/i.test(resolved.split('?')[0]) ? { ...plain, newTab: true, rel: 'noopener noreferrer' } : plain;
}
