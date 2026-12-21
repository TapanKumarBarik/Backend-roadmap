// The study items of the Prep Tracker as the page reads them: content/tracker/items.json with a stable id on every row and, where the site has a lesson for the item,
// the address of that lesson. Pure, so it is unit-tested (items.test.js); scripts/build/gen-tracker.mjs reads the files and writes dist/tracker.json with it.
// The id of a row is what a reader's progress is saved under, so an id never changes once the tracker has been published.

/** The sheets of items.json, in the order the page shows them. */
export const SHEETS = ['sd', 'gai', 'pa', 'qa', 'pr'];

/** The id a row is saved under: a checklist item keeps its own, a question is Q- and the study item it asks about, a design problem is PR- and its place in the list. */
export function rowId(sheet, row, index) {
  if (sheet === 'qa') return `Q-${row.i}`;
  if (sheet === 'pr') return `PR-${String(index + 1).padStart(2, '0')}`;
  return row.i;
}

/**
 * The address of the lesson each study item has on the site, by item id, from the channel's registry: a video says which lesson it is for (`lesson`, with a
 * `P5-` style prefix for the few that were made twice) and which module it belongs to. An item with two videos keeps the module of the earlier one.
 * @param {{ videos: Array<{ lesson?: string, module?: string, published?: string }> }} registry
 * @param {(module: string) => string | null} urlOf  the page address of a module (its folder, without README.md)
 * @returns {Map<string, string>}
 */
export function lessonUrls(registry, urlOf) {
  const first = new Map();
  for (const video of registry.videos || []) {
    if (!video.lesson || !video.module) continue;
    const id = video.lesson.replace(/^P\d+-/, '');
    const url = urlOf(video.module);
    if (!url) continue;
    const seen = first.get(id);
    if (!seen || String(video.published || '') < seen.published) first.set(id, { url, published: String(video.published || '') });
  }
  return new Map([...first].map(([id, { url }]) => [id, url]));
}

// The id of a checklist item inside the text of a design problem's "Checklist IDs" ("SD-U-001 to SD-U-009"): the first one.
const CHECKLIST_ID = /[A-Z]{2,3}-[A-Z]{1,2}-\d{3}/;

/** A lesson's title as a person would say it: without the "Module 07:" or "Lesson 03:" in front. */
export function lessonTitle(title) {
  return String(title || '').replace(/^(Module|Lesson|Track)\s+\d+:\s*/i, '').replace(/^\d+\s*-\s*/, '').trim();
}

/** The step a design-problem row is for ("Pastebin: Requirements" is "Requirements"), or null when the row is not one step of a problem. */
export function stepOf(row) {
  return row && row.st && typeof row.n === 'string' && row.n.startsWith(row.st + ': ') ? row.n.slice(row.st.length + 2) : null;
}

/**
 * The lessons of this site for a row, as paths, from content/tracker/lessons.json: a study item has the ones found for it; a step of a design problem has a few for the
 * problem and a few for the step; a design problem on the practice sheet has the ones for the problem. Nothing when there are none.
 * @param {string} sheet
 * @param {any} row
 * @param {any} links
 * @param {{ problem: number, step: number, problemSheet: number }} limits
 * @returns {string[]}
 */
export function lessonPathsFor(sheet, row, links, limits) {
  if (!links) return [];
  const step = sheet === 'sd' || sheet === 'gai' ? stepOf(row) : null;
  const unique = (list) => [...new Set(list)];
  if (step) {
    const ofProblem = (links.problems && links.problems[row.st]) || [];
    const ofStep = (links.steps && links.steps[sheet] && links.steps[sheet][step]) || [];
    return unique([...ofProblem.slice(0, limits.problem), ...ofStep.slice(0, limits.step)]);
  }
  if (sheet === 'pr') return unique(((links.problems && links.problems[row.n]) || []).slice(0, limits.problemSheet));
  return unique((row.i && links.items && links.items[row.i]) || []);
}

/**
 * items.json made ready for the page: every row has its `id`, a row whose study item has a lesson has its address in `u`, and the list of learning resources is carried
 * with it (`resources`, `resourceSets`, and a row's `rs`, the set it uses). A question takes the resources of the study item it asks about, and a design problem those of
 * the first checklist item it covers, so every sheet can say where to learn the topic. When the lessons of the site are given (`lessonLinks`: the links of
 * content/tracker/lessons.json, `info`: a Map from a lesson's path to its address, title and curriculum, `limits`), the list of lessons used is carried too (`lessons`)
 * and a row lists its own by position (`ls`), the lesson that has a video first.
 * @param {any} items
 * @param {Map<string, string>} lessons
 * @param {{ lessonLinks?: any, info?: Map<string, { u: string, t: string, c: string }>, limits?: { problem: number, step: number, problemSheet: number } }} [lessonData]
 */
export function resolveItems(items, lessons, lessonData = {}) {
  const { lessonLinks, info, limits } = lessonData;
  /** @type {any} */
  const out = {};
  const catalogue = [];
  const positionOf = new Map();
  const byUrl = new Map([...(info || new Map())].map(([, entry]) => [entry.u, entry]));
  const position = (entry) => {
    if (!positionOf.has(entry.u)) { positionOf.set(entry.u, catalogue.length); catalogue.push(entry); }
    return positionOf.get(entry.u);
  };
  const lessonsOfItem = new Map();
  for (const key of ['resources', 'resourceSets']) if (items[key]) out[key] = items[key];
  const setOf = new Map();
  for (const sheet of SHEETS) {
    const source = items[sheet];
    out[sheet] = {
      ...Object.fromEntries(Object.entries(source).filter(([key]) => key !== 'rows')),
      rows: source.rows.map((row, index) => {
        const id = rowId(sheet, row, index);
        const url = row.i && lessons.has(row.i) ? lessons.get(row.i) : null;
        if (row.rs !== undefined && row.i && (sheet === 'sd' || sheet === 'gai')) setOf.set(row.i, row.rs);
        const resolved = { id, ...row, ...(url ? { u: url } : {}) };
        if (info && sheet !== 'qa') {
          const entries = [...(url && byUrl.has(url) ? [byUrl.get(url)] : []), ...lessonPathsFor(sheet, row, lessonLinks, limits).map((p) => info.get(p)).filter(Boolean)];
          const positions = [...new Set(entries.map(position))];
          if (positions.length) {
            resolved.ls = positions;
            if (row.i && (sheet === 'sd' || sheet === 'gai')) lessonsOfItem.set(row.i, positions);
          }
        }
        return resolved;
      })
    };
  }
  for (const row of out.qa.rows) {
    if (setOf.has(row.i)) row.rs = setOf.get(row.i);
    if (lessonsOfItem.has(row.i)) row.ls = lessonsOfItem.get(row.i);
  }
  if (info) out.lessons = catalogue;
  for (const row of out.pr.rows) {
    const first = CHECKLIST_ID.exec(row.ids || '');
    if (first && setOf.has(first[0])) row.rs = setOf.get(first[0]);
  }
  return out;
}

/** What is wrong with the learning resources in items.json: a link that is not https, a name used twice, a set or a row that points at nothing. Nothing when there are none. */
export function validateResources(items) {
  const problems = [];
  if (items.resources === undefined && items.resourceSets === undefined) return problems;
  const resources = Array.isArray(items.resources) ? items.resources : [];
  const sets = Array.isArray(items.resourceSets) ? items.resourceSets : [];
  const names = new Set();
  resources.forEach((resource, index) => {
    if (!resource || !resource.n || !String(resource.n).trim()) problems.push(`resource ${index}: no name`);
    else if (names.has(resource.n)) problems.push(`resource "${resource.n}": the name is used twice`);
    else names.add(resource.n);
    if (!resource || typeof resource.u !== 'string' || !/^https:\/\/[^\s]+$/.test(resource.u)) problems.push(`resource ${index} (${resource && resource.n}): the link is not an https address`);
  });
  sets.forEach((set, index) => {
    if (!Array.isArray(set) || !set.length) problems.push(`resource set ${index}: empty`);
    else for (const position of set) if (!Number.isInteger(position) || position < 0 || position >= resources.length) problems.push(`resource set ${index}: ${position} is not a resource`);
  });
  for (const sheet of SHEETS) {
    for (const row of (items[sheet] && items[sheet].rows) || []) {
      if (row.rs !== undefined && !(Number.isInteger(row.rs) && row.rs >= 0 && row.rs < sets.length)) problems.push(`${sheet} ${row.i || row.n}: resource set ${row.rs} does not exist`);
    }
  }
  return problems;
}

/**
 * What is wrong with items.json, as sentences (empty when it is fine): a row with no title, an id used twice, a phase that is not listed, a priority or a difficulty
 * the page has no word for, a design problem with a different number of steps from the list of steps.
 * @param {{ priorities: string[], difficulties: string[] }} allowed
 */
export function validateItems(items, allowed) {
  const problems = [];
  for (const sheet of SHEETS) {
    const source = items[sheet];
    if (!source || !Array.isArray(source.rows) || !source.rows.length) { problems.push(`${sheet}: no rows`); continue; }
    const seen = new Set();
    source.rows.forEach((row, index) => {
      const id = rowId(sheet, row, index);
      const where = `${sheet} row ${index + 1} (${id})`;
      if (!row.n || !String(row.n).trim()) problems.push(`${where}: no title`);
      if (!id || id === 'undefined' || id === 'Q-undefined') problems.push(`${where}: no id`);
      if (seen.has(id)) problems.push(`${where}: the id is used twice`);
      seen.add(id);
      if (source.phases && !(Number.isInteger(row.ph) && row.ph >= 0 && row.ph < source.phases.length)) problems.push(`${where}: phase ${row.ph} is not one of the ${source.phases.length} listed`);
      if (row.p && !allowed.priorities.includes(row.p)) problems.push(`${where}: priority "${row.p}" is not one the page names`);
      if (row.df && !allowed.difficulties.includes(row.df)) problems.push(`${where}: difficulty "${row.df}" is not one the page names`);
    });
  }
  const areas = items.pa && items.pa.areas;
  if (Array.isArray(areas)) {
    let next = 0;
    for (const area of areas) {
      if (!area.n || area.from !== next || area.to < area.from) problems.push(`pa area "${area.n}": it must start at subject ${next} and not end before it starts`);
      next = area.to + 1;
    }
    if (next !== items.pa.phases.length) problems.push(`pa: the areas cover ${next} of the ${items.pa.phases.length} subjects`);
  }
  if (items.pr && (!Array.isArray(items.pr.steps) || !items.pr.steps.length)) problems.push('pr: no steps listed');
  problems.push(...validateResources(items));
  if (items.gai && Array.isArray(items.gai.tracks)) {
    for (const row of items.gai.rows) if (row.tr && !items.gai.tracks.includes(row.tr)) problems.push(`gai ${row.i}: track "${row.tr}" is not listed`);
  }
  return problems;
}

/**
 * What is wrong with the lessons linked in content/tracker/lessons.json, as sentences (empty when it is fine): a path that is not a written lesson, an item or a design
 * problem that is not in items.json, a step of a design problem with no lesson.
 * @param {any} links the file
 * @param {Set<string>} written the paths of the lessons that are written (not placeholders)
 * @param {any} items items.json
 */
export function validateLessonLinks(links, written, items) {
  const problems = [];
  const check = (where, paths) => {
    if (!Array.isArray(paths)) { problems.push(`${where}: not a list`); return; }
    for (const p of paths) if (!written.has(p)) problems.push(`${where}: "${p}" is not a written lesson`);
  };
  const ids = new Set([...items.sd.rows, ...items.gai.rows, ...((items.pa && items.pa.rows) || [])].map((row) => row.i));
  const problemNames = new Set([...items.pr.rows.map((row) => row.n), ...[...items.sd.rows, ...items.gai.rows].filter((row) => stepOf(row)).map((row) => row.st)]);
  for (const [id, paths] of Object.entries(links.items || {})) {
    if (!ids.has(id)) problems.push(`items: ${id} is not a study item`);
    check(`items ${id}`, paths);
  }
  for (const [name, paths] of Object.entries(links.problems || {})) {
    if (!problemNames.has(name)) problems.push(`problems: "${name}" is not a design problem`);
    check(`problems "${name}"`, paths);
  }
  for (const sheet of ['sd', 'gai']) {
    const stepNames = new Set(items[sheet].rows.map(stepOf).filter(Boolean));
    const given = (links.steps && links.steps[sheet]) || {};
    for (const name of stepNames) if (!given[name] || !given[name].length) problems.push(`steps ${sheet}: "${name}" has no lesson`);
    for (const [name, paths] of Object.entries(given)) {
      if (!stepNames.has(name)) problems.push(`steps ${sheet}: "${name}" is not a step of any problem`);
      check(`steps ${sheet} "${name}"`, paths);
    }
  }
  return problems;
}
