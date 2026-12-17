// Usage: node scripts/dev/run-annotated.mjs <step name> <command> [args...]
// Runs the command with its output passed through, and when it fails prints one GitHub `::error` annotation holding the last lines of that
// output, so a failed run says why to anyone: the log of a run is open to the repository's admins only, an annotation is public.
// The exit code is the command's own.
import { spawn } from 'node:child_process';

const [name, command, ...args] = process.argv.slice(2);
if (!name || !command) {
  console.error('usage: node scripts/dev/run-annotated.mjs <step name> <command> [args...]');
  process.exit(2);
}
let tail = '';
const keep = (chunk) => {
  process.stdout.write(chunk);
  tail = (tail + chunk.toString()).slice(-4000);
};
const child = spawn(command, args, { stdio: ['inherit', 'pipe', 'pipe'], shell: process.platform === 'win32' });
child.stdout.on('data', keep);
child.stderr.on('data', keep);
child.on('close', (code) => {
  if (code) {
    const lines = tail.split(/\r?\n/).filter((l) => l.trim()).slice(-12).join('\n').slice(-1500);
    // Newlines, percent signs and carriage returns have to be escaped inside an annotation's message.
    const message = lines.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log(`::error title=${name} failed (exit ${code})::${message}`);
  }
  process.exit(code ?? 1);
});
