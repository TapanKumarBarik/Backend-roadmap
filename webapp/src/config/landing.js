// Everything the landing page says and links to. components/home/Landing.jsx only lays it out, so changing
// the wording, a path blurb or a route stop means editing this file and nothing else.
// Numbers come from build-time stats (scripts/gen-site-stats.mjs) and are passed to the functions below.
// The learning paths themselves (titles, goals, steps) are in content/paths.json.
import { formatDuration } from './paths.js';
import { AREAS } from './index.js';
import { formatTotal } from '../lib/curriculum/videos.js';

const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '');

// What the home page says to search engines and to readers without JavaScript (scripts/lib/homePage.mjs, run by the
// pre-render step): the description under the title in a search result, with the real count, and the line that names
// who is behind the site.
export const HOME_META = {
  description: (modules) => `Learn backend development from HTTP and REST APIs to SQL and system design. Explore ${modules ? fmt(modules.written) : 'hundreds of'} modules, coding problems and interactive labs for free.`,
  credit: (name) => `Created and maintained by ${name}.`
};

// Used only when site-stats.json could not be loaded.
export const FALLBACK_START_FILE = 'backend/01-request-response-fundamentals/00-system-overview-and-request-flow/README.md';

export const HERO = {
  eyebrow: 'Free · No sign-up to read',
  headline: 'Backend developer roadmap',
  // Said once, in plain words, and only what is true of every module: the interview questions are in the newer ones (see INSIDE).
  lead: 'Follow a request from the browser to the database. Build a REST API, practise SQL and see how a service handles more traffic in interactive system design labs.',
  // The primary button starts this learning path (an id from paths.json). If it is missing, it opens
  // FALLBACK_START_FILE instead.
  startPath: 'production-core',
  exploreLabel: 'See all learning paths',
  startLabel: 'Start with HTTP',
  searchLabel: (modules) => (modules ? `Search ${fmt(modules.written)} modules and topics` : 'Search modules and topics'),
  // The line under the search box: what there is, in numbers that come from the build (the videos from videos.json).
  facts: (modules, videos) => [modules && `${fmt(modules.written)} modules`, videos && `${videos} video lectures`, 'free to read'].filter(Boolean).join(' · ')
};

// Real addresses let readers open a step in a new tab without selecting a different learning path.
export const FIRST_STEPS = {
  heading: 'What to learn in order',
  items: [
    { title: 'HTTP and request flow', detail: 'Trace a browser request', href: '/backend/01-request-response-fundamentals/00-system-overview-and-request-flow/' },
    { title: 'REST API design', detail: 'Choose resources and methods', href: '/backend/02-api-layer-and-request-handling/08-restful-architecture-and-best-practices/' },
    { title: 'SQL and database locks', detail: 'Keep the last seat from selling twice', href: '/system-design/04-databases/11-database-locks-deadlocks/' },
    { title: 'Scaling with consistent hashing', detail: 'Move keys when a server joins', href: '/system-design/06-load-balancing/05-consistent-hashing-explained/' },
    { title: 'AI backend engineering', detail: 'Build a service with retrieval and streaming', href: '/paths/ai-backend/' }
  ]
};

// The lessons read most this month (api/routes/popular.js): shown only when there are enough of them to be a real list.
export const POPULAR = {
  heading: 'Popular this month',
  sub: 'What other learners are reading right now.',
  shown: 6,
  minimum: 3,
  meta: (views) => `read ${views} times this month`
};

// A line of guides under the paths, for someone who knows what they want to learn ("Docker", "caching") rather than which route to take.
export const TOPICS_LINE = {
  lead: 'Or start from a topic:',
  all: 'All topics'
};

// The learning paths, as cards. The numbers come from the stats (`stats.paths`).
export const PICK = {
  heading: 'Choose a learning path',
  sub: 'Pick a goal, see the lessons in order and put them to work in a final project.',
  startLabel: 'Start this path',
  // The flagship paths each end in a project; the card names it on one line.
  projectLabel: (title) => `Final project: ${title}`,
  // Short enough to stay on one line in a card, and with no "tracks": that word also means a folder of modules (see docs/SITE_AUDIT_2026-11-21.md).
  meta: (p) => `${p.modules} modules · about ${formatDuration(p.minutes)}`
};

// The whole library, one row per area. The names and the lines about them are site.config.json -> content.areas (the id is the
// curriculum folder); the numbers come from the stats.
export const LIBRARY = {
  eyebrow: 'Choose an area',
  heading: 'Pick the area you need this month.',
  sub: 'Explore the subjects covered by each roadmap, from backend foundations to AI engineering.',
  openLabel: 'Open the area',
  startLabel: (title) => `Start ${title}`,
  tracksLabel: 'See the tracks',
  // The way from here to the working curriculum (the sidebar and your progress), for someone who would rather look around.
  treeLabel: 'Open the full curriculum',
  items: Object.entries(AREAS).map(([id, area]) => ({ id, title: area.label, blurb: area.blurb })),
  // What a curriculum's children are called (lld is a flat course of topics, with no tracks).
  unit: (id, n) => (id === 'lld' ? (n === 1 ? 'topic' : 'topics') : (n === 1 ? 'track' : 'tracks')),
  meta: (id, c) => (c.written < c.modules
    ? `${fmt(c.written)} of ${fmt(c.modules)} modules written · ${c.tracks} ${LIBRARY.unit(id, c.tracks)}`
    : `${fmt(c.modules)} modules · ${c.tracks} ${LIBRARY.unit(id, c.tracks)}`)
};

// Not on the front door (it reads as a brochure there); it is what the page says to search engines and to readers without JavaScript.
export const INSIDE = {
  heading: 'What is in a module',
  sub: 'Most modules include these. Interview questions are in the newer modules and are being added to the rest.',
  items: [
    ['Runnable code', 'Examples you can copy, run and change, with the real output shown.'],
    ['Diagrams', 'The picture of how the pieces fit, drawn next to the explanation.'],
    ['Exercises with answers', 'Try it first; the answer is one click away, with the reasoning.'],
    ['Quizzes and projects', 'A short check at the end, and a small build to apply it.'],
    ['Interview questions', 'What a strong answer covers, so you can explain it out loud.'],
    ['Primary sources', 'Links to the spec, paper or official docs behind every claim.']
  ]
};

export const ACCOUNT = {
  heading: 'Keep your place',
  body: 'Reading never needs an account. Sign in with Google to sync your progress, notes and bookmarks across devices, and to comment on modules.',
  note: 'Until you sign in, your progress is kept on this device.'
};

// The channel is the other front door: people who find a video should end up in the module it covers, and people
// who read a module should be able to find the video. The channel's address is in site.config.json; the videos are
// content/videos.json. `sub` and the cards are used when the videos have loaded, `body` when they have not.
export const VIDEO = {
  heading: 'Prefer to watch first?',
  body: 'Watch full courses and short lectures on YouTube, then work through the matching lessons and PDF notes.',
  sub: (count, seconds) => `${count} videos · ${formatTotal(seconds)}. Explore full courses and short lectures with matching lessons and PDF notes.`,
  all: (count) => `All ${count} videos`,
  label: 'Subscribe on YouTube',
  shown: 4 // how many of the newest videos the landing page shows
};

export const OPEN_SOURCE = {
  heading: 'Spotted a mistake?',
  body: (modules) => `${modules && modules.planned > 0 ? `${fmt(modules.planned)} more modules are on the way. ` : ''}If something is wrong or unclear, tell me and I will fix it, and write what changed on the corrections page.`,
  primaryLabel: 'Email me',
  secondaryLabel: 'Watch on YouTube'
};
