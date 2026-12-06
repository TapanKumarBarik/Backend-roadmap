import { cx } from '../../lib/cx.js';
import '../../styles/stepkit.css';

// How far along a one-thing-after-another screen is (a quiz, the daily drill, the level check, the review, flash cards): a line of words, and under it one numbered
// chip for each step, coloured by what became of it: the one you are on (blue), answered (violet), right (green), wrong (red), not yet (outline). With many steps
// (flash cards in a deck of 26) the chips are thin segments without numbers. It is one `progressbar` for a screen reader, whose value says how far; the chips are
// pictures of it, not controls. styles/stepkit.css draws it; the old grey bar it replaces had only a width.
//
// `states[i]` is 'answered' | 'right' | 'wrong' | undefined (not yet); `current` is the index of the step shown. `min`, `valueNow`: for a bar that counts steps done
// (a deck) instead of the step shown.
export default function StepRail({ text, label, count, current, states = [], min = 1, valueNow, valueText, bar = count > 16, className }) {
  return (
    <div className={cx('stp pr-progress', className)}>
      <p className="pr-progress__text stp__text">{text}</p>
      <div
        className={cx('stp__rail', bar && 'stp__rail--bar')}
        role="progressbar"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={count}
        aria-valuenow={valueNow === undefined ? current + 1 : valueNow}
        aria-valuetext={valueText}
      >
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className="stp__chip" data-state={states[i] || 'todo'} data-now={i === current ? 'true' : undefined}>{bar ? null : i + 1}</span>
        ))}
      </div>
    </div>
  );
}
