# The concept map, the guided projects, the roadmap and the glossary

Three pages written from data, for anyone (person or coding agent) who edits them. Each is a plain HTML page built at build time, so it works without scripts and a search
engine reads all of it; none of them adds anything to the first page's JavaScript or CSS.

| Page | Data | Built by | Checked by |
|---|---|---|---|
| `/concept-map/` | `content/concept-map.json` | `scripts/lib/conceptMapPage.mjs` (the picture and the list), `webapp/src/lib/conceptMap/graph.js` (the rules, shared with the page's script) | `npm run check:concept-map` |
| `/projects/` | `content/projects.json` | `scripts/lib/projectsPage.mjs`, `scripts/lib/archDiagram.mjs` (the drawings) | `npm run check:projects` |
| `/roadmap/` | `content/roadmap.json` | `scripts/lib/roadmapPage.mjs` | `npm run check:roadmap` |
| `/glossary/` | `content/glossary.json` | `scripts/lib/glossaryPage.mjs` (the page and the rules), `webapp/src/tools/glossary.js` (the filter) | `npm run check:glossary` |

All three checks are part of `npm run check`. The page itself is `webapp/<name>/index.html` with a `%BLOCK_...%` where the generated body goes (`webapp/vite.config.js`,
`trustBlocks`), its script and styles are in `webapp/src/tools/` and `webapp/src/styles/`, and it is listed in `site.config.json` under `pages`.

## The concept map

A **concept** is `{ id, group, label, summary, lesson }`. `lesson` is the folder of a written lesson under `content/` (`backend/05-caching-and-performance/00-caching-fundamentals`);
the check refuses a lesson that does not exist or is still a placeholder. The `label` is at most 24 characters (it is written inside a box), the `summary` at most 140.

A **connection** is `{ from, kind, to, why }`, read "from kind to": `saga needs idempotency`.

| Kind | Means | Learn order |
|---|---|---|
| `builds-on` | the other is learnt first | `to` before `from` |
| `needs` | not safe or correct without the other | none |
| `works-with` | usually used together; reads the same from both ends | none |
| `helps` | answers a weakness of the other | none |

`why` is one sentence, ending in a full stop, at most 130 characters, and it must be true: it is shown to the reader beside the connection. The check refuses a repeated
connection, a connection to nowhere or to itself, a concept joined to nothing, and a cycle of `builds-on` (the page tells the reader the order to learn a concept in, which needs none).

A new **group** needs a colour: `[data-g="..."]` in `webapp/src/styles/concept-map.css`, written three times (light, dark by the system, dark by choice), as the other eight are.

## The projects

A project has what it must do, numbers to design for (assumptions, and the page says so), a diagram, steps (each names at least one written lesson to read), at least four checks that say
it works, a stretch list, and the interview lesson for the same system. The diagram is a description, not a picture:

```
{ columns: [['users'], ['api'], ['cache', 'db']],
  nodes: { users: { label: 'Clients', kind: 'client' }, api: { label: 'API servers', sub: 'validate', kind: 'service' }, ... },
  edges: [['users', 'api', 'create'], ['api', 'cache', 'look up'], ['api', 'db', 'miss', { both: true }]] }
```

Columns read left to right; a box is a `client`, `service`, `store`, `queue` or `external`. An arrow that skips a column passes behind that column's boxes (its label is put in the first
gap), so put boxes that talk to each other in neighbouring columns. Each diagram also reads as sentences ("The diagram in words"), so write labels that make sense out loud.

## The roadmap

An item is `live` or `planned` ("Not started"). **A live item must link to a page that exists** (`knownAddress` in `scripts/lib/roadmapPage.mjs` lists what a link may point at); the check
fails otherwise, so the roadmap cannot claim something the site does not have. Say what is not built in the item's note. There are no dates on purpose: it is a plan, not a promise.

## The glossary

A **term** is `{ term, group, definition, formula?, lesson?, related? }`. The `definition` is one or two plain sentences (40 to 260 characters, ending in a full stop); the `formula` is plain text, not LaTeX. `lesson` is the folder of a **written** lesson under `content/` (the check refuses a placeholder); leave it out until a lesson teaches the term, and add it when one does. `related` is up to four other terms of the glossary, spelled the same way. The page is built A to Z, filtered by the page's script, and also published as a `DefinedTermSet`. When you add a term, link the lesson that really explains it, not one that only mentions it.
