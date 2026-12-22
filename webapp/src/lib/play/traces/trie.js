export const dictionary = ['car', 'cart', 'cat'];
export const numbers = [3, 10, 12];
export const bits = (x) => x.toString(2).padStart(4, '0');

// The drawing and the search use the same paths. Labels show the full prefix.
export function paths(keys) {
  const prefixes = new Set(['']);
  for (const key of keys) {
    for (let i = 1; i <= key.length; i++) prefixes.add(key.slice(0, i));
  }
  return [...prefixes].map((prefix) => ({
    prefix, terminal: keys.includes(prefix), count: keys.filter((key) => key.startsWith(prefix)).length
  }));
}

export function wordTrace(query) {
  const nodes = paths(dictionary);
  const steps = [nodes[0]];
  for (const ch of query) {
    const prefix = steps.at(-1).prefix + ch;
    const child = nodes.find((node) => node.prefix === prefix);
    if (!child) {
      steps.push({ prefix, terminal: false, count: 0 });
      break;
    }
    steps.push(child);
  }
  return steps;
}

export function bitTrace(value) {
  const nodes = paths(numbers.map(bits));
  let prefix = '';
  let score = 0;
  const steps = [{ prefix, score, digit: null, found: false }];
  for (const digit of bits(value)) {
    const opposite = 1 - Number(digit);
    const found = nodes.some((node) => node.prefix === prefix + opposite);
    prefix += found ? opposite : digit;
    if (found) score |= 1 << (4 - prefix.length);
    steps.push({ prefix, score, digit, found });
  }
  return steps;
}

