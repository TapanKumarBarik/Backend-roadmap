import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, executeCommand, MISSIONS, autocompleteInput } from './shellEngine.js';

test('linux shell supports navigation, chmod, kill, systemctl, rm, and pipes', () => {
  const state = createInitialState();

  const pwd = executeCommand(state, 'pwd');
  assert.equal(pwd.out, '/home/sre');

  // Mission 1: chmod +x
  assert.equal(MISSIONS[0].check(state), false);
  executeCommand(state, 'chmod +x deploy.sh');
  assert.equal(MISSIONS[0].check(state), true);

  // Mission 2: chmod 600
  assert.equal(MISSIONS[1].check(state), false);
  executeCommand(state, 'chmod 600 /srv/api/config.env');
  assert.equal(MISSIONS[1].check(state), true);

  // Mission 3: port 8080 conflict blocks restart until killed
  const failRestart = executeCommand(state, 'systemctl restart api-gateway');
  assert.match(failRestart.err, /8080/);
  assert.equal(MISSIONS[2].check(state), false);
  executeCommand(state, 'kill 4182 && systemctl restart api-gateway');
  assert.equal(MISSIONS[2].check(state), true);

  // Mission 4: piped log analysis
  const pipe = executeCommand(state, "grep 502 /var/log/app/access.log | awk '{print $1}' | sort | uniq -c");
  assert.match(pipe.out, /4\s+203\.0\.113\.45/);
  assert.equal(MISSIONS[3].check(state), true);

  // Mission 5: OOM inspection
  executeCommand(state, 'grep -i oom /var/log/syslog');
  assert.equal(MISSIONS[4].check(state), true);

  // Mission 6: disk cleanup
  const dfBefore = executeCommand(state, 'df -h');
  assert.match(dfBefore.out, /96%/);
  executeCommand(state, 'rm /var/log/backups/dump-2026.tar.gz');
  const dfAfter = executeCommand(state, 'df -h');
  assert.match(dfAfter.out, /34%/);
  assert.equal(MISSIONS[5].check(state), true);
});

test('autocomplete completes commands and relative file paths', () => {
  const state = createInitialState();
  assert.equal(autocompleteInput(state, 'sys'), 'systemctl ');
  assert.equal(autocompleteInput(state, 'cat no'), 'cat notes.txt');
});
