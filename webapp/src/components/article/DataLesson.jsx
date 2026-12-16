import { dataLessonLabel } from '../../config/dataTrack.js';
import '../../styles/data-lesson.css';

// Keep the authored headings and their permalinks intact. Use the actual ids assigned by enhanceContent.
const shortcuts = [
  [/^\d+\. Systematic Reference/, 'Reference'],
  [/^\d+\. Practical Hands-On/, 'Workflows'],
  [/^\d+\. Hands-On Exercises/, 'Exercises'],
  [/^Checkpoint Quiz$/, 'Quiz'],
  [/^\d+\. Interview Practice/, 'Interview'],
  [/^\d+\. The Files$/, 'Files'],
  [/^\d+\. Milestones$/, 'Milestones'],
  [/^\d+\. Stretch Goals$/, 'Stretch goals'],
  [/^\d+\. A Reference Cleaner/, 'Solution']
];

export function enhanceDataLesson(root, headings) {
  if (root.querySelector('.lesson-jumps')) return;
  const jumps = document.createElement('nav');
  jumps.className = 'lesson-jumps';
  jumps.setAttribute('aria-label', 'Lesson shortcuts');
  for (const { text, id } of headings) {
    const match = shortcuts.find(([pattern]) => pattern.test(text));
    if (!match) continue;
    const link = document.createElement('a');
    link.href = '#' + id;
    link.dataset.headingAnchor = id;
    link.textContent = match[1];
    jumps.append(link);
  }

  // The three authored fields share one paragraph. Keep their rich text and the rewritten prerequisites.
  const meta = root.querySelector(':scope > blockquote:first-child > p:only-child');
  const labels = meta?.querySelectorAll(':scope > strong:first-child, :scope > br + strong');
  if (labels?.length === 3 && labels[0].textContent === 'Prerequisites:' && meta.querySelectorAll('br').length === 2) {
    const fields = document.createElement('dl');
    fields.className = 'lesson-facts';
    for (const label of labels) {
      const term = document.createElement('dt');
      term.textContent = label.textContent.replace(/:$/, '');
      const value = document.createElement('dd');
      while (label.nextSibling && label.nextSibling.nodeName !== 'BR') value.append(label.nextSibling);
      const field = document.createElement('div');
      field.append(term, value);
      fields.append(field);
    }
    for (const link of fields.querySelectorAll('a[data-path]')) {
      const name = dataLessonLabel(link.dataset.path);
      if (name && link.textContent.startsWith('Module ')) {
        link.title = link.textContent;
        link.textContent = name;
      }
    }
    meta.parentElement.replaceWith(fields);
  }
  if (jumps.childElementCount) root.prepend(jumps);
}

// A notebook cell, with its output changing from code to a table to a chart as the track progresses.
export function LessonNotebook({ number }) {
  return (
    <svg className="lesson-notebook" viewBox="0 0 180 145" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M3 110h168M36 12v123M148 8v124M8 29h157" strokeDasharray="2 6" opacity=".3"/>
      <g transform="rotate(-8 90 72)">
        <rect x="40" y="20" width="104" height="114" rx="6" fill="currentColor"/>
        <rect x="36" y="15" width="104" height="114" rx="6" fill="var(--area-tint)"/>
        <rect x="33" y="10" width="104" height="114" rx="6" fill="var(--bg-raised)"/>
        <path d="M49 10v114" opacity=".55"/>
        {[25,42,59,76,93,110].map(y => <path key={y} d={`M25 ${y}h14`} strokeWidth="3"/>)}
        <path d="M62 26h28M62 34h58" strokeWidth="3"/>
        {number === '00' ? (
          <g strokeWidth="3">
            <path d="m77 53-12 12 12 12m27-24 12 12-12 12M95 50 85 80"/>
            <path d="M63 93h36M63 102h20" opacity=".5"/>
          </g>
        ) : Number(number) < 8 ? (
          <g>
            <path d="M62 50h60v50H62Z" fill="var(--area-tint)"/>
            <path d="M82 50h20v50H82Z" fill="var(--mark-dot)"/>
            <path d="M62 66h60M62 83h60"/>
          </g>
        ) : (
          <path d="M62 49v51h57M66 83l16-19 12 9 23-23" strokeWidth="3"/>
        )}
      </g>
      <circle cx="136" cy="102" r="19" fill="var(--mark-dot)" stroke="var(--fg)"/>
      <path d="m128 102 6 6 11-13" stroke="var(--fg)" strokeWidth="3"/>
    </svg>
  );
}
