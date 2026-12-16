import { ordinalOf } from '../../lib/curriculum/curriculumPosition.js';
import { pickPathNext } from '../../lib/curriculum/learningPaths.js';
import { modulesUnder } from '../../lib/curriculum/nodeKind.js';
import '../../styles/data-track.css';

// Preserve the authored link, including its title and description, for native link actions and the static site.
export function updateModuleRows(root, node, nodeByFile, statusMap) {
  const next = pickPathNext(modulesUnder(node).map((m) => m.file), statusMap);
  for (const link of root.querySelectorAll('#modules + ol > li > a[data-path]')) {
    const file = link.dataset.path;
    const lesson = nodeByFile[file];
    if (!lesson) continue;
    if (!link.querySelector('.track-copy')) {
      const number = document.createElement('span');
      number.className = 'track-number';
      number.textContent = ordinalOf(lesson);
      const copy = document.createElement('span');
      copy.className = 'track-copy';
      copy.append(...link.childNodes);
      const facts = document.createElement('span');
      facts.className = 'track-time';
      const state = document.createElement('span');
      state.className = 'track-state';
      facts.append(state, `${lesson.min} min read`);
      link.append(number, copy, facts);
    }
    const status = statusMap[file];
    link.dataset.status = status || 'todo';
    link.toggleAttribute('data-next', file === next);
    link.querySelector('.track-state').textContent = status === 'done' ? 'Completed'
      : status === 'wip' ? 'In progress' : file === next ? 'Up next' : '';
  }
}

// A stack of data tables with a chart built on top. The colours follow the area's light and dark palettes.
export function DataStackArt() {
  return (
    <svg className="track-art" viewBox="0 0 220 210" aria-hidden="true" fill="none" stroke="currentColor" strokeLinejoin="round">
      <path d="M8 137 110 193 212 137M8 119 110 175 212 119M110 14V193" strokeDasharray="3 5" opacity=".45" />
      {[42, 21, 0].map((offset) => (
        <g key={offset} transform={`translate(0 ${offset})`}>
          <path d="M22 107v7l88 47 88-47v-7l-88 46Z" fill="currentColor" />
          <path d="M22 107v7l88 47v-8Z" fill="var(--area-fg)" fillOpacity=".35" />
          <path d="M22 107 110 60 198 107 110 154Z" fill="var(--bg-raised)" strokeWidth="1.5" />
          <path d="M44 95 132 142M66 83 154 130M88 72 176 119M44 119 132 72M66 131 154 84M88 142 176 95" opacity=".35" />
        </g>
      ))}
      {[31, 51, 38, 60, 76].map((height, i) => (
        <g key={height} transform={`translate(${61 + i * 24} ${119 - i * 7})`} strokeWidth="1.4">
          <path d={`M-10 -5v-${height}l10 5V0Z`} fill="var(--area-tint)" />
          <path d={`M0 0v-${height}l10 -5v${height}Z`} fill="currentColor" />
          <path d="M-10 -5 0 -10 10 -5 0 0Z" transform={`translate(0 -${height})`} fill="var(--bg-raised)" />
        </g>
      ))}
      <path d="M26 74 54 40 90 52 126 15" strokeWidth="2" />
      <g fill="var(--mark-dot)" stroke="var(--fg)" strokeWidth="1.4">
        <circle cx="26" cy="74" r="4"/><circle cx="54" cy="40" r="4"/>
        <circle cx="90" cy="52" r="4"/><circle cx="126" cy="15" r="4"/>
      </g>
    </svg>
  );
}
