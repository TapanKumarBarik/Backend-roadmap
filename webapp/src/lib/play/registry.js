// The interactive pieces a lecture can embed with `<!-- play: name -->` on a line of its own (lib/markdown/lecturePlay.js draws the captioned frame and the text a
// crawler or a reader without scripts sees; lib/play/mount.js fills it in the browser). Data only, so the build's pre-render step can load it in plain Node.
// The sentence each piece shows to a reader without scripts is in blurbs.js, which the browser bundle leaves out.
//
// kind: "Playground" is something to poke (the answer moves as you do); "Step through" is a run of the real algorithm, one step at a time.
export const PLAYS = {
  'bit-toggler': {
    kind: 'Playground',
    title: 'Bit toggler'
  },
  'base-converter': {
    kind: 'Step through',
    title: 'Converting by repeated division'
  },
  'xor-cancel': {
    kind: 'Step through',
    title: 'XOR cancels pairs'
  },
  'mod-clock': {
    kind: 'Playground',
    title: 'The remainder on a clock'
  },
  josephus: {
    kind: 'Step through',
    title: 'The circle of people'
  },
  doors: {
    kind: 'Step through',
    title: 'The 100 doors'
  },
  'work-budget': {
    kind: 'Playground',
    title: 'The work against the budget'
  },
  'factor-pairs': {
    kind: 'Step through',
    title: 'Counting factors in pairs'
  },
  'prime-test': {
    kind: 'Step through',
    title: 'Is it prime?'
  },
  'lowest-bit': {
    kind: 'Playground',
    title: 'The lowest 1 bit'
  },
  'bit-counter': {
    kind: 'Step through',
    title: "Kernighan's bit count"
  },
  'subset-masks': {
    kind: 'Step through',
    title: 'Every subset, by counting'
  }
};

/** Whether `name` is one of the pieces (not an inherited property of the object). */
export const isPlay = (name) => Object.hasOwn(PLAYS, name);
