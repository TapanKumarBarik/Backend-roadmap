import { PIECES } from './pieces.js';

// Fills one `.lec-play` frame (lib/markdown/lecturePlay.js drew it) with its interactive piece. Each piece is its own chunk, loaded when the frame is about to be seen,
// so a lecture without pieces costs nothing and one with them pays only for the ones the reader scrolls to.

// The styles of what is inside the frame (the frame itself is in the main stylesheet, styles/play.css): the shared file, fetched once with the first piece, and the
// file of the piece's own group of lectures. A piece names its group with `export const SHEET = 'complexity'` (pieces.js lists the groups); no SHEET is the shared file.
const SHEETS = {
  base: () => import('../../styles/play-pieces.css'),
  complexity: () => import('../../styles/play-complexity.css'),
  arrays: () => import('../../styles/play-arrays.css'),
  prefix: () => import('../../styles/play-prefix.css'),
  matrix: () => import('../../styles/play-matrix.css'),
  maths: () => import('../../styles/play-maths.css'),
  sorting: () => import('../../styles/play-sorting.css'),
  approach: () => import('../../styles/play-approach.css'),
  hashing: () => import('../../styles/play-hashing.css'),
  strings: () => import('../../styles/play-strings.css'),
  recursion: () => import('../../styles/play-recursion.css'),
  lists: () => import('../../styles/play-lists.css'),
  ml: () => import('../../styles/play-ml.css'),
  genai: () => import('../../styles/play-genai.css'),
  genaif: () => import('../../styles/play-genai-f.css'),
  genaib: () => import('../../styles/play-genai-b.css'),
  genaic: () => import('../../styles/play-genai-c.css'),
  genaii: () => import('../../styles/play-genai-i.css'),
  genaig: () => import('../../styles/play-genai-g.css'),
  genaie: () => import('../../styles/play-genai-e.css'),
  genaih: () => import('../../styles/play-genai-h.css'),
  genaid: () => import('../../styles/play-genai-d.css'),
  genaij: () => import('../../styles/play-genai-j.css'),
  genail: () => import('../../styles/play-genai-l.css'),
  genaim: () => import('../../styles/play-genai-m.css'),
  genain: () => import('../../styles/play-genai-n.css'),
  genaio: () => import('../../styles/play-genai-o.css'),
  genaik: () => import('../../styles/play-genai-k.css'),
  genaip: () => import('../../styles/play-genai-p.css'),
  genair: () => import('../../styles/play-genai-r.css'),
  genaiq: () => import('../../styles/play-genai-q.css'),
  genais: () => import('../../styles/play-genai-s.css'),
  genait: () => import('../../styles/play-genai-t.css'),
  genaiu: () => import('../../styles/play-genai-u.css'),
  genaiv: () => import('../../styles/play-genai-v.css'),
  genaiw: () => import('../../styles/play-genai-w.css'),
  genaix: () => import('../../styles/play-genai-x.css'),
  genaiy: () => import('../../styles/play-genai-y.css'),
  genaiz: () => import('../../styles/play-genai-z.css'),
  genaiaa: () => import('../../styles/play-genai-aa.css')
};

/**
 * Mounts the piece a frame names into the frame's body. Resolves to a function that stops the piece's timers, or null when there is nothing to stop (a frame that is
 * already filled, a name with no piece, a piece that failed to load: the text the frame was drawn with stays).
 *
 * @param {HTMLElement} figure
 * @returns {Promise<(() => void) | null>}
 */
export async function mountPlay(figure) {
  const name = figure.dataset.play;
  const body = figure.querySelector('.lec-play__body');
  if (!body || figure.dataset.mounted || !Object.hasOwn(PIECES, name)) return null;
  figure.dataset.mounted = 'loading';
  try {
    const piece = await PIECES[name]();
    await Promise.all([SHEETS.base(), piece.SHEET ? SHEETS[piece.SHEET]() : null]); // the piece and its styles arrive together, so it never shows unstyled
    if (!figure.isConnected) { delete figure.dataset.mounted; return null; } // the reader went to another page while it loaded
    const stop = piece.mount(body);
    figure.dataset.mounted = 'yes';
    return typeof stop === 'function' ? stop : null;
  } catch (error) {
    delete figure.dataset.mounted;
    console.error(`The "${name}" piece did not load`, error);
    return null;
  }
}
