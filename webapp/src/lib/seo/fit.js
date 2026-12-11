// Fitting words to what a search result shows: a title of about 60 characters, a description of about 155, with whole thoughts and not a
// sentence cut in the middle of a word. Pure, so the build (scripts/lib/listingPages.mjs, scripts/lib/describe.mjs) and the app (the
// browser tab's title) draw the same text.

// A search result cuts a title after about 60 characters and a description after about 160; these are what the site keeps to.
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 158;
// What a description should reach to say something, and the least of the author's own words worth keeping in front of a tail.
export const GOOD_LENGTH = 90;
const LEAD_MIN = 100;

/** "Name · Brand" when that fits a title, else the name alone (the brand costs a keyword's room, and the site's name is shown beside the result). */
export function withBrand(name, brand, max = TITLE_MAX) {
  const full = `${name} · ${brand}`;
  return full.length <= max ? full : name;
}

/** "a" or "an" for the word that follows: an advanced, an intermediate, an 8-question, a 16-question. */
export const indefinite = (next) => (/^([aeiou]|8|11([^0-9]|$)|18([^0-9]|$))/i.test(String(next)) ? 'an' : 'a');

const balanced = (text) => (text.match(/[(]/g) || []).length === (text.match(/[)]/g) || []).length && (text.match(/"/g) || []).length % 2 === 0;

/**
 * `text` cut to at most `max` characters at a clause (a comma, a semicolon, a colon, a dash), ending with a full stop, so that it still reads as a
 * thought; null when no clause ends late enough (`reach`) to be worth it.
 */
export function cutAtClause(text, max = DESCRIPTION_MAX, reach = 70) {
  const head = text.slice(0, max);
  let best = -1;
  for (const m of head.matchAll(/(?:[;,:]| [—–-])(?=\s)/g)) {
    if (m.index < reach || m.index > max - 2) continue;
    if (balanced(text.slice(0, m.index))) best = m.index;
  }
  return best < 0 ? null : `${text.slice(0, best).replace(/[\s,;:—–-]+$/, '')}.`;
}

/** `text` cut to at most `max` characters: whole when it fits, else at a clause, else at a word with an ellipsis. */
export function cutText(text, max = DESCRIPTION_MAX, reach = 70) {
  if (text.length <= max) return text;
  return cutAtClause(text, max, reach) || `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

const sentence = (text) => {
  const t = String(text).replace(/\s+/g, ' ').trim();
  return /[.!?]["')\]]*$/.test(t) ? t : `${t}.`;
};

/**
 * A description made of a lead (what the page is about, in the author's words) and a tail (what kind of page it is). The longest tail that
 * fits after the whole lead is used; when even the shortest does not fit, the lead is cut at a clause to leave room for it.
 * @param {string} lead
 * @param {string[]} tails   from the fullest to the shortest
 */
export function fitDescription(lead, tails, max = DESCRIPTION_MAX) {
  const base = sentence(lead);
  for (const tail of tails) {
    const room = max - tail.length - 1;
    // the whole lead, or (when a lead of a hundred characters or more is left) the lead cut at a clause: the fullest tail that allows either
    if (base.length <= room) return `${base} ${tail}`;
    if (room >= LEAD_MIN) return `${cutText(base, room, 50)} ${tail}`;
  }
  const shortest = tails.at(-1);
  return `${cutText(base, max - shortest.length - 1, 50)} ${shortest}`;
}
