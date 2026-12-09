/** A whole number with thousands separators, the same in every browser: 1,000,000. */
export const num = (n) => n.toLocaleString('en-US');

/** A number with its sign written the way the lectures write it: +10, −3 (a real minus sign, not a hyphen). */
export const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
