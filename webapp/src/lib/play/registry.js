// The interactive pieces a lecture can embed with `<!-- play: name -->` on a line of its own (lib/markdown/lecturePlay.js draws the captioned frame and the text a
// crawler or a reader without scripts sees; lib/play/mount.js fills it in the browser). Data only, so the build's pre-render step can load it in plain Node.
//
// kind: "Playground" is something to poke (the answer moves as you do); "Step through" is a run of the real algorithm, one step at a time.
export const PLAYS = {
  'bit-toggler': {
    kind: 'Playground',
    title: 'Bit toggler',
    blurb: 'Eight switches make one number. Flip them, then apply AND, OR, XOR, NOT or a shift, and watch every bit move.'
  },
  'base-converter': {
    kind: 'Step through',
    title: 'Converting by repeated division',
    blurb: 'Divide by the base again and again, keep each remainder, and read the remainders backwards: that is the number in the new base.'
  },
  'xor-cancel': {
    kind: 'Step through',
    title: 'XOR cancels pairs',
    blurb: 'XOR a list of numbers one at a time. Every number that has a partner switches its bits on and off again, and only the single one is left.'
  },
  'mod-clock': {
    kind: 'Playground',
    title: 'The remainder on a clock',
    blurb: 'a mod m is where a hand lands after a steps round a clock with m positions. Move a, m and b, and see why you can reduce before you add.'
  },
  josephus: {
    kind: 'Step through',
    title: 'The circle of people',
    blurb: 'People stand in a circle and every k-th one leaves. Step through who goes, in order, and see who is left.'
  },
  doors: {
    kind: 'Step through',
    title: 'The 100 doors',
    blurb: 'On pass p, flip every p-th door. After the last pass, only the perfect squares are open. Step through the passes and see why.'
  }
};

/** Whether `name` is one of the pieces (not an inherited property of the object). */
export const isPlay = (name) => Object.hasOwn(PLAYS, name);
