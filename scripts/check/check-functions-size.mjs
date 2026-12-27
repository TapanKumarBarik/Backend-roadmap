// Fails when the Pages Functions, bundled the way `wrangler pages deploy` bundles them, come near the 25 MiB (uncompressed) that Cloudflare
// accepts. The deploy of d9320411 got through every other check and then failed at the upload on this limit ("Your Function exceeded the
// uncompressed size limit of 25 MiB"), because the practice data had grown to fill it; this finds that before the deploy does.
// Run it after `npm install`; it needs no login and does not upload anything: `npm run check:functions`.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../lib/config.mjs';

const LIMIT = 25 * 1024 * 1024; // Cloudflare's limit for one Function bundle, uncompressed
const FAIL_OVER = 23 * 1024 * 1024; // fail before it: the data only grows, and a deploy that fails at the upload costs a whole run

const wrangler = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'functions-size-'));
try {
  execFileSync(process.execPath, [wrangler, 'pages', 'functions', 'build', 'functions', '--outdir', out], { cwd: ROOT, stdio: 'pipe', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  const bytes = fs.readdirSync(out).reduce((sum, name) => sum + fs.statSync(path.join(out, name)).size, 0);
  const mib = (n) => (n / 1024 / 1024).toFixed(1);
  console.log(`${bytes > FAIL_OVER ? 'OVER' : 'ok  '}  Pages Functions bundle  ${mib(bytes)} MiB (fails over ${mib(FAIL_OVER)}, Cloudflare refuses ${mib(LIMIT)})`);
  if (bytes > FAIL_OVER) {
    console.error('\ncheck-functions-size: the Functions are too big. The usual cause is data imported into a route (api/generated/*): import the compact form (see generatedModuleText in scripts/lib/practice.mjs), or serve the data from somewhere else.');
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`check-functions-size: wrangler could not build the Functions:\n${String(error.stderr || error.message).slice(-1500)}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
