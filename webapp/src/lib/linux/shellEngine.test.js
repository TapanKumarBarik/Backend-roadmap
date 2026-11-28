import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, executeCommand, MISSIONS, GIT_MISSIONS, autocompleteInput } from './shellEngine.js';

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

test('git practice mode supports unstage, branch+commit, cherry-pick, reflog rescue, rebase, and force-with-lease', () => {
  const state = createInitialState('git');
  assert.equal(executeCommand(state, 'pwd').out, '/home/sre/app-repo');

  // 1. Unstage .env.local
  executeCommand(state, 'git restore --staged .env.local');
  assert.equal(GIT_MISSIONS[0].check(state), true);

  // 2. Create feature/rate-limit and commit server.js
  executeCommand(state, 'git switch -c feature/rate-limit && git add server.js && git commit -m "feat: rate limit"');
  assert.equal(GIT_MISSIONS[1].check(state), true);

  // 3. Cherry-pick hotfix onto main
  executeCommand(state, 'git switch main && git cherry-pick f9e8d7c');
  assert.equal(GIT_MISSIONS[2].check(state), true);

  // 4. Reflog rescue
  const reflog = executeCommand(state, 'git reflog');
  assert.match(reflog.out, /a1b2c3d/);
  executeCommand(state, 'git branch rescue a1b2c3d');
  assert.equal(GIT_MISSIONS[3].check(state), true);

  // 5. Rebase feature/auth onto main
  executeCommand(state, 'git switch feature/auth && git rebase main');
  assert.equal(GIT_MISSIONS[4].check(state), true);

  // 6. Safe push --force-with-lease
  executeCommand(state, 'git push --force-with-lease origin feature/auth');
  assert.equal(GIT_MISSIONS[5].check(state), true);
});

test('linux shell supports find, sed, cut, curl, and output redirection', () => {
  const state = createInitialState('linux');
  const found = executeCommand(state, 'find /var/log -name "*.log"');
  assert.match(found.out, /access\.log/);

  executeCommand(state, 'echo "PORT=8080" > /home/sre/port.env');
  assert.equal(executeCommand(state, 'cat /home/sre/port.env').out, 'PORT=8080');

  const sedOut = executeCommand(state, "sed 's/8080/9090/' /home/sre/port.env");
  assert.equal(sedOut.out, 'PORT=9090');

  const curlDown = executeCommand(state, 'curl http://localhost:8080/healthz');
  assert.match(curlDown.out, /502/);
  executeCommand(state, 'kill 4182 && systemctl restart api-gateway');
  const curlUp = executeCommand(state, 'curl http://localhost:8080/healthz');
  assert.match(curlUp.out, /200 OK/);
});
