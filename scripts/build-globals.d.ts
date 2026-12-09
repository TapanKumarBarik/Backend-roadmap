// Vite replaces __BUILD_TIME__ in the browser bundle (webapp/vite.config.js `define`); plain Node, where the build's pre-render step and the tests run the same source,
// has no such name. webapp/src/globals.d.ts declares it for the webapp's own type check; this is the same line for the scripts' type check, which reaches the shared
// code of webapp/src/lib through the pre-render step. A file that reads it asks `typeof __BUILD_TIME__ !== 'undefined'` first.
declare const __BUILD_TIME__: string | undefined;
