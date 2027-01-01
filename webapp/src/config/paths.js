// Learning paths. What a path contains (titles, goals, steps) is in content/paths.json, so adding or
// editing one is a data change, not a code change. The words on the screens that deal with paths are here.
import catalogue from '../../../content/paths.json' with { type: 'json' };
import { SITE } from './index.js';
import { TITLE_MAX, cutText, fitDescription, indefinite, withBrand } from '../lib/seo/fit.js';

// The first of these that fits a title; the last is used when none does. A page is named for what a reader types before it is named for the site.
const fitTitle = (...options) => options.find((t) => t.length <= TITLE_MAX) || options.at(-1);
const An = (next) => (indefinite(next) === 'an' ? 'An' : 'A');

export const LEARNING_PATHS = catalogue.paths;

export const PATH_COPY = {
  pickerTitle: 'Pick a path',
  pickerLead: 'A path is a short, ordered route with a finish line. Choose one, work through it in order and finish it.',
  pickerStartedTitle: 'Or follow a path',
  pickerStartedLead: 'You are part-way through the library. A path gives that work a finish line: pick one and everything you have already done counts towards it.',
  switchTitle: 'Switch path',
  switchLead: 'Your progress stays with the modules, so nothing is lost: a module you finished counts in every path that includes it.',
  start: 'Start this path',
  follow: 'Start this path',
  current: 'Your path',
  switchAction: 'Switch path',
  keepPath: 'Keep my current path',
  chipLabel: 'My path',
  notInPath: 'This module is not in your path.',
  showAll: 'Show everything',
  stepsTitle: 'On this path',
  upNext: 'Up next',
  // Every total of time on the site is reading time (the same count as a module's "min read"; the exercises come on
  // top), and says so, so that a track with hours of hands-on work is not promised as an afternoon.
  stepMeta: (modules, time) => `${modules} ${modules === 1 ? 'module' : 'modules'} · about ${time} of reading`,
  browse: 'Browse a whole curriculum:',
  complete: (title) => `You finished ${title}`,
  completeLead: (modules, time) => `${modules} modules, about ${time} of reading, all finished.`,
  nextPath: 'Next',
  anotherPath: 'Choose another path',
  copyPost: 'Copy a post to share',
  postCopied: 'Post copied. Paste it wherever you share.',
  copyFailed: 'Could not copy. Select the text and copy it by hand.',
  sharePost: (title, modules) => `I just finished the “${title}” path on Backend Roadmap: ${modules} modules, from the basics to the details. Free to read: ${SITE.url}`,
  linkedinShare: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SITE.url)}`,
  shareOnLinkedin: 'Post on LinkedIn',
  pathSet: (title) => `Path set: ${title}`,
  pathDone: 'Path complete. Well done.',
  finishPath: 'Mark complete & finish path',
  left: (time) => `about ${time} of reading left`,
  meta: (modules, time, tracks) => `${modules} modules · about ${time} of reading${tracks > 1 ? ` · ${tracks} tracks` : ''}`
};

// The pages the paths and the videos have at addresses of their own (/paths/, /paths/<id>/, /videos/). The build draws them
// (scripts/build/prerender.mjs) and the app sets the same titles and descriptions, so what a search result says is what the page says.
export const LISTING_COPY = {
  pathHeading: (p) => p?.heading || p?.title,
  pathsTitle: 'Learning paths',
  pathsHeading: 'Learning paths',
  pathsLead: 'A path is an ordered route through the curriculum with a goal, a stated audience, what to know first and a finish line. Choose one and work through it in order.',
  pathsDescription: (count) => `${count} learning paths through the curriculum, each with a goal, who it is for, what to know first and the modules to read in order.`,
  pathDescription: (p, time) => fitDescription(p.goal, [`${p.files.length} modules, about ${time} of reading, in order, with a finish line.`, `${p.files.length} modules, about ${time} of reading.`]),
  beforeYouStart: 'Before you start',
  whatYouCover: 'What you will cover',
  curriculum: 'The curriculum',
  allPaths: 'All learning paths',
  videosTitle: 'System Design, Backend and AI Video Courses',
  videosHeading: 'System design, backend and AI videos',
  videosLead: (count, total) => `${count} videos and ${total} of lessons. Watch a full course, jump to a chapter or open the written lesson and PDF notes.`,
  videosDescription: (count, total) => `Explore ${count} free videos (${total}) on backend engineering, system design, AI and neural networks. Follow chapters, read lessons and download PDF notes.`,
  allVideos: 'All video lectures',
  practiceTitle: 'Practice',
  practiceLead: 'Solve Python and SQL problems in your browser, check yourself with quizzes, and rehearse backend interview questions.',
  practiceDescription: (quizzes, exercises, interview, _coding, code) => `${code} Python and SQL problems you solve and test in the browser, ${quizzes} quizzes, ${exercises} exercises, and ${interview} backend interview question sets.`,
  codeProblems: 'Code practice',
  studyPlans: 'Study plans',
  planTitle: (title) => fitTitle(`${title}: a day-by-day study plan`, `${title}: study plan`, title),
  planDescription: (plan) => fitDescription(plan.description, [`${plan.days.length} days, ${plan.days.reduce((n, d) => n + d.items.length, 0)} things to do, each day with its lessons, problems and quizzes.`, `A ${plan.days.length}-day study plan with lessons, problems and quizzes.`, `A ${plan.days.length}-day study plan.`]),
  planDays: 'The days',
  planRun: 'Open this page with JavaScript on to follow the plan: what you finish is ticked off from your progress.',
  toolsTitle: { level: 'Find your level', mock: 'Mock interview', review: 'Review', whiteboard: 'System design stress test', 'design-mock': 'Design mock interview', tradeoff: 'Pick the right tool' },
  toolsLead: {
    level: 'A five-minute test across backend, DevOps, Python and GenAI that says where to start.',
    mock: 'A timed mock interview with questions and coding problems for a track, no hints, and a scorecard at the end.',
    review: 'The problems you solved and the questions you missed, back after a day, three, seven, fourteen and thirty days.',
    whiteboard: 'Draw a design, then watch it run: peak traffic, a 3× launch, a dead cache or database. Scored out of 100.',
    'design-mock': '45-minute LLD & System Design prompts with a diagram board and rubric.',
    tradeoff: 'Daily 3-round rapid-fire architecture trade-off game.'
  },
  quizzes: 'Quizzes',
  exercises: 'Exercises',
  interviewSets: 'Interview preparation',
  codingSets: 'Coding interview questions',
  // the last forms keep a long lesson title from being the quiz page's title too (two pages must not share one): a short "(quiz)" after the title, the title cut to leave room for it
  quizTitle: (title) => fitTitle(`${title}: quiz with answers`, `${title}: quiz`, `${title} (quiz)`, `${cutText(title, TITLE_MAX - 1, 30)} (quiz)`),
  quizDescription: (quiz) => fitDescription(quiz.description, [`${An(quiz.questions.length)} ${quiz.questions.length}-question ${quiz.difficulty} quiz on ${quiz.topic}, with an explanation for every answer.`, `${quiz.questions.length} questions, each explained.`, 'Each answer explained.']),
  interviewTitle: (title) => fitTitle(`${title}: interview questions and answers`, `${title}: interview questions`, title),
  interviewDescription: (set) => fitDescription(`${set.title}: ${set.questions.length} ${set.difficulty} interview questions`, ['Each with a model answer to check yourself against.', 'Each with a model answer.']),
  codingTitle: (title) => fitTitle(`${title}: coding interview questions`, `${title}: coding questions`, title),
  codingDescription: (set) => fitDescription(`${set.title}: ${set.questions.length} ${set.difficulty} coding interview questions`, ['Each with the approach, a worked solution and its complexity.', 'Each with a worked solution.']),
  exerciseTitle: (title) => cutText(title, TITLE_MAX, 30),
  drillTitle: "Today's drill",
  drillLead: 'Five quick backend questions drawn from across the quizzes, the same for everyone each day, with the answer after each one.',
  drillDescription: 'Five quick backend questions from across the quizzes, new every day, with the answer and the reason after each one.',
  codeTitle: (title, language = 'python') => fitTitle(`${title}: ${LISTING_CODE[language].name} practice problem`, `${title}: ${LISTING_CODE[language].name} practice`, `${title} (${LISTING_CODE[language].name})`, title),
  codeDescription: (problem) => {
    const lang = LISTING_CODE[problem.language || 'python'];
    const kind = `${problem.difficulty} ${lang.name} problem`;
    return fitDescription(problem.description, [`${An(problem.difficulty)} ${kind} on ${problem.topic.replace(/-/g, ' ')}: ${lang.action} in your browser.`, `${An(problem.difficulty)} ${kind} you run in your browser.`, `${problem.difficulty[0].toUpperCase()}${problem.difficulty.slice(1)} ${lang.name} problem, in your browser.`, 'Try it in your browser.']);
  },
  codeStarter: 'Start from this',
  codeRun: 'Open this page with JavaScript on to write your solution and run it against the tests in your browser.',
  questionsHeading: 'Questions',
  deliverablesHeading: 'What to hand in',
  readTheLesson: 'Read the lesson',
  allPractice: 'All practice',
  title: (name, brand) => withBrand(name, brand)
};

/** The language of a coding problem as the pages for crawlers word it: its name, and what the reader does with it. */
export const LISTING_CODE = {
  python: { name: 'Python', action: 'write the function and run it against its tests' },
  sql: { name: 'SQL', action: 'write the query and run it on sample tables' },
  cypher: { name: 'Cypher', action: 'write the query and run it on the OpenAlex graph' }
};

// The line under the title of a track's or curriculum's own page: its size is worded like a path step's.
export const SIGNPOST_COPY = {
  start: 'Start',
  resume: 'Continue',
  finished: 'Completed'
};

// "6 h", "2.5 h", "40 min": a reading estimate, so nothing finer than half an hour is claimed.
export function formatDuration(minutes) {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  const hours = minutes / 60;
  return `${hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours)} h`;
}
