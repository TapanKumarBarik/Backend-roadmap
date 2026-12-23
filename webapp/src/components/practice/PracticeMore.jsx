import { useReview } from '../../hooks/useReview.js';
import { TOOLS } from '../../config/toolsHub.js';

// On a screen that lists things (a tab of Practice), the cards of the landing (today's drill, the problem of the day, the review, the mock interviews and the
// rest) would push the list far below the first screen. They sit here instead, in one closed line above the tabs that opens in place; the landing shows them in full.
export default function PracticeMore({ children }) {
  const due = useReview().counts.due;
  return (
    <details className="pr-more">
      <summary>
        <span>{TOOLS.more.summary}</span>
        {due > 0 && <span className="pr-more__due">{TOOLS.more.due(due)}</span>}
      </summary>
      <div className="pr-more__body">{children}</div>
    </details>
  );
}
