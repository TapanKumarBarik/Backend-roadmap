// The few icons the coding workspace needs that the shared set (components/common/icons.jsx) does not have: drawn on the same 16 px grid, filled like the others.
const draw = (path) => (props) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" {...props}><path d={path} /></svg>
);

/** A window with a side panel: show or hide the problem. */
export const PanelIcon = draw('M2.75 2A1.75 1.75 0 0 0 1 3.75v8.5c0 .966.784 1.75 1.75 1.75h10.5A1.75 1.75 0 0 0 15 12.25v-8.5A1.75 1.75 0 0 0 13.25 2Zm-.25 1.75a.25.25 0 0 1 .25-.25H5.5v9H2.75a.25.25 0 0 1-.25-.25ZM7 12.5v-9h6.25a.25.25 0 0 1 .25.25v8.5a.25.25 0 0 1-.25.25Z');
/** Four corners pointing in: leave full screen. */
export const ShrinkIcon = draw('M5.75 1a.75.75 0 0 1 .75.75v3c0 .414-.336.75-.75.75h-3a.75.75 0 0 1 0-1.5h2.25v-2.25A.75.75 0 0 1 5.75 1Zm4.5 0a.75.75 0 0 1 .75.75V4h2.25a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1-.75-.75v-3a.75.75 0 0 1 .75-.75ZM2 10.25a.75.75 0 0 1 .75-.75h3c.414 0 .75.336.75.75v3a.75.75 0 0 1-1.5 0V11H2.75a.75.75 0 0 1-.75-.75Zm8 0c0-.414.336-.75.75-.75h3a.75.75 0 0 1 0 1.5H11.5v2.25a.75.75 0 0 1-1.5 0Z');
/** A chevron pointing left. */
export const ChevronLeftIcon = draw('M9.78 12.78a.75.75 0 0 1-1.06 0L4.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 1.06L6.06 8l3.72 3.72a.75.75 0 0 1 0 1.06Z');
/** A chevron pointing right. */
export const ChevronRightIcon = draw('M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z');
/** A bulleted list: all the problems. */
export const ListIcon = draw('M2 3a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5ZM2 8a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5ZM2 13a1 1 0 1 1 2 0 1 1 0 0 1-2 0Zm4.5-.75H14v1.5H6.5v-1.5Z');
/** A hollow circle: a problem not solved yet. */
export const CircleIcon = draw('M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Z');
/** A circle with a tick: solved. */
export const CheckCircleIcon = draw('M8 16A8 8 0 1 1 8 0a8 8 0 0 1 0 16Zm3.78-9.72a.751.751 0 0 0-.018-1.042.751.751 0 0 0-1.042-.018L6.75 9.19 5.28 7.72a.751.751 0 0 0-1.042.018.751.751 0 0 0-.018 1.042l2 2a.75.75 0 0 0 1.06 0Z');
/** A circle half filled: tried. */
export const HalfCircleIcon = draw('M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm6.5 5V3a5 5 0 0 1 0 10Z');
