# Notes for coding agents (and for people in a hurry)

Where to start: [README.md](README.md), then the index in [docs/README.md](docs/README.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ("Where things are", "Where to change what").
Writing or editing a lecture of the SDE Program (`content/sde-program/`): read [docs/SDE_PROGRAM.md](docs/SDE_PROGRAM.md) first; it is the format and the checks.

## Rules

- **Published addresses do not change.** A folder under `content/` is a page's address: do not rename or move one ([docs/URL_MIGRATION_REGISTRY.md](docs/URL_MIGRATION_REGISTRY.md)).
- **Do not push or deploy unless asked.** Pushing to `main` deploys. Commit locally, naming the paths you changed (not `git add -A`), and never force-push.
- **No secrets.** Never commit `.dev.vars`, `.env*`, a token, or a file `.gitignore` lists. Nothing secret-shaped goes under `dist/`.
- **Check, do not assume.** A number, an output or a link in a lesson is run or opened before it is written. Outputs of code examples are pasted from a run.
- **Line endings are LF.** A script that writes files on Windows must not add CRLF.
- **Do not touch what you were not asked to.** Other people's uncommitted work and the user's running containers are not yours to change.

## Commands

| | |
|---|---|
| `npm run lint` and `npm run typecheck` | after every change (typecheck is three programs) |
| `npm run check` | the content and config checks, including `npm run check:sde` for the SDE lectures |
| `npm test` | unit tests; `npm run test:e2e` runs the browser tests against a built site |
| `npm run build` | the full site build into `dist/`; stop `npm run preview` first, it locks `dist/` |
| `npm run ci:linux` | the deploy workflow's checks on Linux, in Docker, on a committed state |

[docs/LOCAL-SETUP.md](docs/LOCAL-SETUP.md) has the rest.
