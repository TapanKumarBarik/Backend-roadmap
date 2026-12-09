// Fills one `.lec-play` frame (lib/markdown/lecturePlay.js drew it) with its interactive piece. Each piece is its own chunk, loaded when the frame is about to be seen,
// so a lecture without pieces costs nothing and one with them pays only for the ones the reader scrolls to.

const PIECES = {
  'bit-toggler': () => import('./widgets/bitToggler.js'),
  'base-converter': () => import('./widgets/baseConverter.js'),
  'xor-cancel': () => import('./widgets/xorCancel.js'),
  'mod-clock': () => import('./widgets/modClock.js'),
  josephus: () => import('./widgets/josephus.js'),
  doors: () => import('./widgets/doors.js')
};

// The styles of what is inside the frame (the frame itself is in the main stylesheet, styles/play.css): one file for all the pieces, fetched once, with the first.
const STYLES = () => import('../../styles/play-pieces.css');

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
    const [piece] = await Promise.all([PIECES[name](), STYLES()]); // the piece and its styles arrive together, so it never shows unstyled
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
