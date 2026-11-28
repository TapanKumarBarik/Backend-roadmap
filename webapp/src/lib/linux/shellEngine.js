// Pure virtual Linux shell engine & interactive SRE missions for /tools/linux-shell/.
// Zero external dependencies; runs 100% client-side and in Node unit tests.

export function createInitialState(mode = 'linux') {
  return {
    mode,
    cwd: mode === 'git' ? '/home/sre/app-repo' : '/home/sre',
    user: 'sre',
    host: 'prod-web-01',
    history: [],
    lastQueryOutput: '',
    diskUsedPct: 96,
    git: {
      repoPath: '/home/sre/app-repo',
      headBranch: 'main',
      detachedHead: null,
      branches: {
        main: 'c3d4e5f',
        'feature/auth': 'b7a8c9d',
        'hotfix/null-ptr': 'f9e8d7c'
      },
      remoteBranches: {
        'origin/main': 'c3d4e5f',
        'origin/feature/auth': 'b7a8c9d'
      },
      commits: {
        'a0b1c2d': { hash: 'a0b1c2d', parent: null, msg: 'chore: initial api-gateway scaffold' },
        'c3d4e5f': { hash: 'c3d4e5f', parent: 'a0b1c2d', msg: 'feat: add healthcheck endpoint' },
        'a1b2c3d': { hash: 'a1b2c3d', parent: 'c3d4e5f', msg: 'feat: add circuit breaker (lost via reset)' },
        'b7a8c9d': { hash: 'b7a8c9d', parent: 'a0b1c2d', msg: 'feat(auth): verify JWT expiry' },
        'f9e8d7c': { hash: 'f9e8d7c', parent: 'a0b1c2d', msg: 'fix: guard null pointer in checkout' }
      },
      staged: ['.env.local'],
      unstaged: ['server.js'],
      reflog: [
        'c3d4e5f HEAD@{0}: reset: moving to c3d4e5f',
        'a1b2c3d HEAD@{1}: commit: feat: add circuit breaker (lost via reset)',
        'c3d4e5f HEAD@{2}: commit: feat: add healthcheck endpoint'
      ],
      nextSeq: 1,
      cherryPickedHotfix: false,
      rebasedAuth: false,
      pushedForceLease: false
    },
    files: {
      '/home/sre': { type: 'dir', mode: '0755', owner: 'sre' },
      '/home/sre/app-repo': { type: 'dir', mode: '0755', owner: 'sre' },
      '/home/sre/app-repo/server.js': { type: 'file', mode: '0644', owner: 'sre', size: 220, content: 'export const port = 8080;\n' },
      '/home/sre/app-repo/.env.local': { type: 'file', mode: '0600', owner: 'sre', size: 64, content: 'AWS_SECRET_ACCESS_KEY=AKIAIOSFODNN7EXAMPLE\n' },
      '/home/sre/app-repo/README.md': { type: 'file', mode: '0644', owner: 'sre', size: 42, content: '# App Repo\nPractice Git workflows here.\n' },
      '/home/sre/notes.txt': {
        type: 'file',
        mode: '0644',
        owner: 'sre',
        size: 142,
        content: 'On-call checklist:\n1. Make deploy.sh executable\n2. Lock down /srv/api/config.env to 600\n3. Free port 8080 and restart api-gateway\n4. Check 502s, OOMs, and /var disk space\n'
      },
      '/home/sre/deploy.sh': {
        type: 'file',
        mode: '0644',
        owner: 'sre',
        size: 86,
        content: '#!/usr/bin/env bash\nset -euo pipefail\necho "Deploying api-gateway v2.4.1..."\n'
      },
      '/etc': { type: 'dir', mode: '0755', owner: 'root' },
      '/etc/nginx': { type: 'dir', mode: '0755', owner: 'root' },
      '/etc/nginx/nginx.conf': {
        type: 'file',
        mode: '0644',
        owner: 'root',
        size: 312,
        content: 'worker_processes auto;\nhttp {\n  upstream api_backend { server 127.0.0.1:8080; }\n  server { listen 80; location / { proxy_pass http://api_backend; } }\n}\n'
      },
      '/srv': { type: 'dir', mode: '0755', owner: 'root' },
      '/srv/api': { type: 'dir', mode: '0755', owner: 'sre' },
      '/srv/api/config.env': {
        type: 'file',
        mode: '0644',
        owner: 'sre',
        size: 98,
        content: 'DB_URL=postgres://app:s3cr3t@10.0.2.15:5432/prod\nJWT_SECRET=prod_super_secret_key_991\n'
      },
      '/var': { type: 'dir', mode: '0755', owner: 'root' },
      '/var/log': { type: 'dir', mode: '0755', owner: 'root' },
      '/var/log/app': { type: 'dir', mode: '0755', owner: 'sre' },
      '/var/log/app/access.log': {
        type: 'file',
        mode: '0644',
        owner: 'sre',
        size: 620,
        content: [
          '10.0.1.12 - - [28/Nov/2026:12:01:02] "GET /healthz HTTP/1.1" 200 18',
          '203.0.113.45 - - [28/Nov/2026:12:01:05] "POST /v1/checkout HTTP/1.1" 502 154',
          '198.51.100.9 - - [28/Nov/2026:12:01:06] "GET /v1/orders HTTP/1.1" 200 842',
          '203.0.113.45 - - [28/Nov/2026:12:01:08] "POST /v1/checkout HTTP/1.1" 502 154',
          '203.0.113.45 - - [28/Nov/2026:12:01:10] "POST /v1/checkout HTTP/1.1" 502 154',
          '192.0.2.77 - - [28/Nov/2026:12:01:12] "GET /v1/items HTTP/1.1" 502 154',
          '203.0.113.45 - - [28/Nov/2026:12:01:15] "POST /v1/checkout HTTP/1.1" 502 154',
          '10.0.1.14 - - [28/Nov/2026:12:01:19] "GET /healthz HTTP/1.1" 200 18'
        ].join('\n') + '\n'
      },
      '/var/log/syslog': {
        type: 'file',
        mode: '0644',
        owner: 'root',
        size: 410,
        content: [
          'Nov 28 11:58:01 prod-web-01 systemd[1]: Started Nginx HTTP Server.',
          'Nov 28 11:59:14 prod-web-01 kernel: [42911.204] java invoked oom-killer: gfp_mask=0x100cca, order=0',
          'Nov 28 11:59:14 prod-web-01 kernel: [42911.209] Out of memory: Killed process 3910 (java) total-vm:8392100kB, anon-rss:7912400kB',
          'Nov 28 12:00:02 prod-web-01 systemd[1]: api-gateway.service: Failed with exit-code (Address already in use :8080).'
        ].join('\n') + '\n'
      },
      '/var/log/backups': { type: 'dir', mode: '0755', owner: 'root' },
      '/var/log/backups/dump-2026.tar.gz': {
        type: 'file',
        mode: '0644',
        owner: 'root',
        size: 45097156608,
        content: '<binary gzip archive: 42 GB stale backup>'
      }
    },
    processes: [
      { pid: 1024, user: 'root', cpu: '0.2', mem: '1.1', stat: 'Ss', port: 80, cmd: 'nginx: master process /usr/sbin/nginx' },
      { pid: 2048, user: 'postgres', cpu: '1.8', mem: '14.2', stat: 'Ss', port: 5432, cmd: '/usr/lib/postgresql/16/bin/postgres' },
      { pid: 4182, user: 'sre', cpu: '48.5', mem: '9.4', stat: 'Rl', port: 8080, cmd: 'node /tmp/rogue-dev-server.js --port 8080' },
      { pid: 5501, user: 'sre', cpu: '0.0', mem: '0.0', stat: 'Z', port: null, cmd: '[worker] <defunct>' }
    ],
    services: {
      nginx: { status: 'active (running)', pid: 1024 },
      'api-gateway': { status: 'failed (exit-code: port 8080 in use)', pid: null },
      postgresql: { status: 'active (running)', pid: 2048 }
    }
  };
}

export const MISSIONS = [
  {
    id: 'chmod-exec',
    title: '1. Make deploy.sh executable',
    prompt: 'Fix permissions on /home/sre/deploy.sh so the owner can execute it (e.g. chmod +x or chmod 755).',
    hint: 'chmod +x /home/sre/deploy.sh',
    check: (s) => {
      const f = s.files['/home/sre/deploy.sh'];
      return Boolean(f && (parseInt(f.mode, 8) & 0o100) !== 0);
    }
  },
  {
    id: 'chmod-secret',
    title: '2. Lock down config.env secrets',
    prompt: 'Restrict /srv/api/config.env to owner read/write only (0600).',
    hint: 'chmod 600 /srv/api/config.env',
    check: (s) => {
      const f = s.files['/srv/api/config.env'];
      return Boolean(f && f.mode === '0600');
    }
  },
  {
    id: 'port-8080',
    title: '3. Free port 8080 & restart api-gateway',
    prompt: 'Find what is listening on :8080 (ss -tulpn or lsof -i :8080), kill its PID, and run systemctl restart api-gateway.',
    hint: 'ss -tulpn && kill 4182 && systemctl restart api-gateway',
    check: (s) => s.services['api-gateway']?.status.startsWith('active')
  },
  {
    id: 'pipe-502',
    title: '4. Find top 502 IP via pipes',
    prompt: 'Use a pipe pipeline on /var/log/app/access.log to count 502 IPs (e.g. grep 502 /var/log/app/access.log | awk \'{print $1}\' | sort | uniq -c).',
    hint: "grep 502 /var/log/app/access.log | awk '{print $1}' | sort | uniq -c",
    check: (s) => s.history.some((cmd) => cmd.includes('|') && cmd.includes('502') && cmd.includes('access.log'))
  },
  {
    id: 'oom-check',
    title: '5. Inspect the OOM-killer event',
    prompt: 'Check kernel/system logs (dmesg or grep -i oom /var/log/syslog) to identify the OOM-killed process.',
    hint: 'grep -i oom /var/log/syslog',
    check: (s) => s.history.some((cmd) => cmd.includes('dmesg') || (cmd.includes('syslog') && /oom|memory|cat|tail|grep/i.test(cmd)))
  },
  {
    id: 'disk-clean',
    title: '6. Reclaim /var disk space',
    prompt: 'Check disk usage (df -h) and remove the 42 GB stale archive at /var/log/backups/dump-2026.tar.gz.',
    hint: 'df -h && rm /var/log/backups/dump-2026.tar.gz',
    check: (s) => !s.files['/var/log/backups/dump-2026.tar.gz']
  }
];

export const GIT_MISSIONS = [
  {
    id: 'git-unstage-secret',
    title: '1. Unstage leaked .env.local secret',
    prompt: 'Someone ran git add -A and staged .env.local! Unstage it without deleting the file.',
    hint: 'git restore --staged .env.local',
    check: (s) => !s.git.staged.includes('.env.local') && Boolean(s.files['/home/sre/app-repo/.env.local'])
  },
  {
    id: 'git-branch-commit',
    title: '2. Create branch & commit server.js',
    prompt: 'Create a feature/rate-limit branch, stage server.js, and commit your change.',
    hint: 'git switch -c feature/rate-limit && git add server.js && git commit -m "feat: add rate limit"',
    check: (s) => Boolean(s.git.branches['feature/rate-limit']) && s.git.branches['feature/rate-limit'] !== 'c3d4e5f' && s.git.branches['feature/rate-limit'] !== 'a1b2c3d'
  },
  {
    id: 'git-cherry-pick',
    title: '3. Cherry-pick hotfix onto main',
    prompt: 'Switch back to main and cherry-pick the production hotfix commit f9e8d7c from hotfix/null-ptr.',
    hint: 'git switch main && git cherry-pick f9e8d7c',
    check: (s) => s.git.cherryPickedHotfix
  },
  {
    id: 'git-reflog-rescue',
    title: '4. Rescue lost commit via reflog',
    prompt: 'Inspect git reflog to find the commit lost by reset (a1b2c3d) and recover it (reset or cherry-pick or rescue branch).',
    hint: 'git reflog && git branch rescue a1b2c3d',
    check: (s) => s.history.some((c) => c.includes('reflog')) && (Object.values(s.git.branches).includes('a1b2c3d') || s.git.historyRescued)
  },
  {
    id: 'git-rebase-main',
    title: '5. Rebase feature/auth onto main',
    prompt: 'Switch to feature/auth and replay its commit on top of main using git rebase main.',
    hint: 'git switch feature/auth && git rebase main',
    check: (s) => s.git.rebasedAuth
  },
  {
    id: 'git-force-lease',
    title: '6. Safely push rebased branch',
    prompt: 'Push your rebased feature/auth branch using --force-with-lease instead of raw --force.',
    hint: 'git push --force-with-lease origin feature/auth',
    check: (s) => s.git.pushedForceLease
  }
];

export function resolvePath(cwd, target) {
  if (!target || target === '~') return '/home/sre';
  const raw = target.startsWith('~/')
    ? `/home/sre/${target.slice(2)}`
    : target.startsWith('/')
      ? target
      : `${cwd === '/' ? '' : cwd}/${target}`;
  const parts = [];
  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return '/' + parts.join('/');
}

function formatMode(type, modeOctal) {
  const n = parseInt(modeOctal, 8);
  const perms = [0o400, 0o200, 0o100, 0o040, 0o020, 0o010, 0o004, 0o002, 0o001];
  const chars = 'rwxrwxrwx';
  return (type === 'dir' ? 'd' : '-') + perms.map((bit, i) => ((n & bit) ? chars[i] : '-')).join('');
}

function humanSize(bytes) {
  if (bytes >= 1024 ** 3) return `${Math.round(bytes / 1024 ** 3)}G`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)}M`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}K`;
  return `${bytes}B`;
}

function tokenizeArgs(segment) {
  const out = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '\'' || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) { out.push(cur); cur = ''; }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function splitPipes(line) {
  const parts = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
    } else if (ch === '\'' || ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === '|') {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function runSingleCommand(state, rawCmd, stdinText) {
  const tokens = tokenizeArgs(rawCmd);
  if (!tokens.length) return { out: '', err: '' };
  const cmd = tokens[0];
  const args = tokens.slice(1);
  const flags = new Set(args.filter((a) => a.startsWith('-') && a.length > 1).flatMap((f) => f.slice(1).split('')));
  const pos = args.filter((a) => !a.startsWith('-') || a === '-');

  if (cmd === 'help') {
    return {
      out: [
        'Available commands (pipes |, &&, and > / >> supported):',
        '  Files/Nav  : pwd, ls [-la -h], cd, cat, head, tail, touch, mkdir, cp, mv, rm, chmod, stat, find',
        '  Text/Pipes : grep, awk, sed, cut, tr, sort, uniq, wc, tee, xargs, echo',
        '  Sys/Proc   : ps, top, ss, lsof, kill, systemctl, df, du, free, dmesg, uptime, env, id, hostname, date, which, history',
        '  Net/HTTP   : curl [-I], ping, dig, nslookup, ip addr',
        '  Git        : git status, log, diff, show, branch, switch, checkout, add, restore, commit, merge, rebase, cherry-pick, reset, reflog, stash, tag, remote, fetch, push'
      ].join('\n'),
      err: ''
    };
  }
  if (cmd === 'pwd') return { out: state.cwd, err: '' };
  if (cmd === 'whoami') return { out: state.user, err: '' };
  if (cmd === 'hostname') return { out: state.host, err: '' };
  if (cmd === 'id') return { out: `uid=1000(${state.user}) gid=1000(${state.user}) groups=1000(${state.user}),27(sudo)`, err: '' };
  if (cmd === 'date') return { out: 'Sat Nov 28 15:30:00 UTC 2026', err: '' };
  if (cmd === 'uptime') return { out: ' 15:30:00 up 14 days,  3:22,  1 user,  load average: 0.42, 0.38, 0.31', err: '' };
  if (cmd === 'env' || cmd === 'printenv') return { out: `USER=${state.user}\nHOME=/home/${state.user}\nPWD=${state.cwd}\nSHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`, err: '' };
  if (cmd === 'which') return { out: pos[0] ? `/usr/bin/${pos[0]}` : '', err: pos[0] ? '' : 'which: missing command' };
  if (cmd === 'history') return { out: state.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'), err: '' };
  if (cmd === 'vim' || cmd === 'vi' || cmd === 'nano') return { out: '', err: `${cmd}: interactive full-screen editor is disabled in web sandbox — use echo "..." > file or sed -i 's/a/b/' file` };
  if (cmd === 'uname') return { out: flags.has('a') ? 'Linux prod-web-01 6.8.0-45-generic #45-Ubuntu x86_64 GNU/Linux' : 'Linux', err: '' };
  if (cmd === 'clear') return { out: '', err: '', clear: true };
  if (cmd === 'echo') return { out: args.join(' '), err: '' };

  if (cmd === 'cd') {
    const dest = resolvePath(state.cwd, pos[0] || '~');
    const node = state.files[dest];
    if (!node) return { out: '', err: `cd: ${pos[0]}: No such file or directory` };
    if (node.type !== 'dir') return { out: '', err: `cd: ${pos[0]}: Not a directory` };
    state.cwd = dest;
    return { out: '', err: '' };
  }

  if (cmd === 'ls') {
    const target = resolvePath(state.cwd, pos[0] || '.');
    const node = state.files[target];
    if (!node) return { out: '', err: `ls: cannot access '${pos[0]}': No such file or directory` };
    const entries = [];
    if (node.type === 'file') {
      entries.push({ name: pos[0] || target.split('/').pop(), ...node });
    } else {
      const prefix = target === '/' ? '/' : `${target}/`;
      for (const [p, meta] of Object.entries(state.files)) {
        if (!p.startsWith(prefix)) continue;
        const rest = p.slice(prefix.length);
        if (!rest || rest.includes('/')) continue;
        if (!flags.has('a') && rest.startsWith('.')) continue;
        entries.push({ name: rest, ...meta });
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
    }
    if (flags.has('l')) {
      return {
        out: entries.map((e) => `${formatMode(e.type, e.mode)} 1 ${e.owner.padEnd(8)} ${flags.has('h') ? humanSize(e.size || 4096).padStart(5) : String(e.size || 4096).padStart(11)} Nov 28 12:00 ${e.name}`).join('\n'),
        err: ''
      };
    }
    return { out: entries.map((e) => e.name).join('  '), err: '' };
  }

  if (cmd === 'cat') {
    if (!pos.length && stdinText != null) return { out: stdinText.replace(/\n$/, ''), err: '' };
    if (!pos.length) return { out: '', err: 'cat: missing file operand' };
    const p = resolvePath(state.cwd, pos[0]);
    const node = state.files[p];
    if (!node) return { out: '', err: `cat: ${pos[0]}: No such file or directory` };
    if (node.type === 'dir') return { out: '', err: `cat: ${pos[0]}: Is a directory` };
    return { out: node.content.replace(/\n$/, ''), err: '' };
  }

  if (cmd === 'head' || cmd === 'tail') {
    let n = 10;
    let fileArg = null;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-n' && args[i + 1]) { n = parseInt(args[i + 1], 10) || 10; i++; }
      else if (/^-\d+$/.test(args[i])) { n = parseInt(args[i].slice(1), 10) || 10; }
      else if (!args[i].startsWith('-')) fileArg = args[i];
    }
    let text = stdinText;
    if (fileArg) {
      const node = state.files[resolvePath(state.cwd, fileArg)];
      if (!node || node.type !== 'file') return { out: '', err: `${cmd}: ${fileArg}: No such file` };
      text = node.content;
    }
    const lines = String(text || '').replace(/\n$/, '').split('\n');
    return { out: (cmd === 'head' ? lines.slice(0, n) : lines.slice(-n)).join('\n'), err: '' };
  }

  if (cmd === 'grep') {
    if (!pos.length) return { out: '', err: 'grep: missing pattern' };
    const pat = pos[0];
    let text = stdinText;
    if (pos[1]) {
      const node = state.files[resolvePath(state.cwd, pos[1])];
      if (!node || node.type !== 'file') return { out: '', err: `grep: ${pos[1]}: No such file` };
      text = node.content;
    }
    const re = new RegExp(pat, flags.has('i') ? 'i' : '');
    const lines = String(text || '').replace(/\n$/, '').split('\n').filter(Boolean);
    const matches = [];
    lines.forEach((line, idx) => {
      const hit = re.test(line);
      if (flags.has('v') ? !hit : hit) {
        matches.push(flags.has('n') ? `${idx + 1}:${line}` : line);
      }
    });
    if (flags.has('c')) return { out: String(matches.length), err: '' };
    return { out: matches.join('\n'), err: '' };
  }

  if (cmd === 'awk') {
    const prog = pos[0] || '{print $1}';
    const m = prog.match(/\$(\d+)/);
    const col = m ? parseInt(m[1], 10) : 1;
    let text = stdinText;
    if (pos[1]) {
      const node = state.files[resolvePath(state.cwd, pos[1])];
      if (!node || node.type !== 'file') return { out: '', err: `awk: ${pos[1]}: No such file` };
      text = node.content;
    }
    const lines = String(text || '').replace(/\n$/, '').split('\n').filter(Boolean);
    return {
      out: lines.map((l) => (col === 0 ? l : (l.trim().split(/\s+/)[col - 1] || ''))).join('\n'),
      err: ''
    };
  }

  if (cmd === 'sort') {
    const lines = String(stdinText || '').replace(/\n$/, '').split('\n').filter(Boolean);
    lines.sort((a, b) => (flags.has('n') ? (parseFloat(a) || 0) - (parseFloat(b) || 0) : a.localeCompare(b)));
    if (flags.has('r')) lines.reverse();
    return { out: lines.join('\n'), err: '' };
  }

  if (cmd === 'uniq') {
    const lines = String(stdinText || '').replace(/\n$/, '').split('\n').filter(Boolean);
    const out = [];
    for (const line of lines) {
      if (out.length && out[out.length - 1].line === line) out[out.length - 1].count++;
      else out.push({ line, count: 1 });
    }
    return {
      out: out.map((e) => (flags.has('c') ? `${String(e.count).padStart(7)} ${e.line}` : e.line)).join('\n'),
      err: ''
    };
  }

  if (cmd === 'wc') {
    const text = String(stdinText || '');
    const lines = text ? text.replace(/\n$/, '').split('\n').length : 0;
    if (flags.has('l')) return { out: String(lines), err: '' };
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { out: `  ${lines}  ${words}  ${text.length}`, err: '' };
  }

  if (cmd === 'chmod') {
    if (args.length < 2) return { out: '', err: 'chmod: usage: chmod <mode|+x> <file>' };
    const modeArg = args[0];
    const p = resolvePath(state.cwd, args[1]);
    const node = state.files[p];
    if (!node) return { out: '', err: `chmod: cannot access '${args[1]}': No such file or directory` };
    if (/^[0-7]{3,4}$/.test(modeArg)) {
      node.mode = modeArg.padStart(4, '0');
    } else if (modeArg === '+x' || modeArg === 'u+x') {
      const cur = parseInt(node.mode, 8);
      node.mode = (cur | (modeArg === 'u+x' ? 0o100 : 0o111)).toString(8).padStart(4, '0');
    } else {
      return { out: '', err: `chmod: invalid mode '${modeArg}'` };
    }
    return { out: '', err: '' };
  }

  if (cmd === 'rm') {
    if (!pos.length) return { out: '', err: 'rm: missing operand' };
    const p = resolvePath(state.cwd, pos[0]);
    const node = state.files[p];
    if (!node) return { out: '', err: `rm: cannot remove '${pos[0]}': No such file or directory` };
    if (node.type === 'dir' && !flags.has('r')) return { out: '', err: `rm: cannot remove '${pos[0]}': Is a directory` };
    delete state.files[p];
    if (p === '/var/log/backups/dump-2026.tar.gz') state.diskUsedPct = 34;
    return { out: '', err: '' };
  }

  if (cmd === 'touch' || cmd === 'mkdir') {
    if (!pos.length) return { out: '', err: `${cmd}: missing operand` };
    const p = resolvePath(state.cwd, pos[0]);
    if (!state.files[p]) {
      state.files[p] = cmd === 'mkdir'
        ? { type: 'dir', mode: '0755', owner: state.user }
        : { type: 'file', mode: '0644', owner: state.user, size: 0, content: '' };
    }
    return { out: '', err: '' };
  }

  if (cmd === 'ps') {
    const header = 'USER       PID %CPU %MEM STAT COMMAND';
    const rows = state.processes.map((p) => `${p.user.padEnd(10)} ${String(p.pid).padStart(4)} ${p.cpu.padStart(4)} ${p.mem.padStart(4)} ${p.stat.padEnd(4)} ${p.cmd}`);
    return { out: [header, ...rows].join('\n'), err: '' };
  }

  if (cmd === 'ss') {
    const header = 'Netid State  Local Address:Port   Process';
    const rows = state.processes.filter((p) => p.port).map((p) => `tcp   LISTEN 0.0.0.0:${String(p.port).padEnd(12)} users:(("${p.cmd.split(' ')[0]}",pid=${p.pid}))`);
    return { out: [header, ...rows].join('\n'), err: '' };
  }

  if (cmd === 'lsof') {
    const m = args.join(' ').match(/:(\d+)/);
    const port = m ? parseInt(m[1], 10) : null;
    const matches = state.processes.filter((p) => p.port && (!port || p.port === port));
    if (!matches.length) return { out: '', err: '' };
    const header = 'COMMAND   PID USER   TYPE NODE NAME';
    return {
      out: [header, ...matches.map((p) => `${p.cmd.split(' ')[0].slice(0, 9).padEnd(9)} ${String(p.pid).padEnd(4)} ${p.user.padEnd(6)} IPv4 TCP *:${p.port} (LISTEN)`)].join('\n'),
      err: ''
    };
  }

  if (cmd === 'kill') {
    const pid = parseInt(pos[0], 10);
    if (!pid) return { out: '', err: 'kill: usage: kill <pid>' };
    const idx = state.processes.findIndex((p) => p.pid === pid);
    if (idx === -1) return { out: '', err: `kill: (${pid}) - No such process` };
    state.processes.splice(idx, 1);
    return { out: '', err: '' };
  }

  if (cmd === 'systemctl') {
    const action = pos[0];
    const svc = pos[1];
    if (!action || !svc || !state.services[svc]) return { out: '', err: `Unit ${svc || '<name>'}.service could not be found.` };
    if (action === 'status') {
      const s = state.services[svc];
      return { out: `● ${svc}.service - ${svc}\n   Active: ${s.status}${s.pid ? `\n Main PID: ${s.pid}` : ''}`, err: '' };
    }
    if (action === 'restart' || action === 'start') {
      if (svc === 'api-gateway' && state.processes.some((p) => p.port === 8080)) {
        return { out: '', err: 'Job for api-gateway.service failed: port 8080 is already in use.' };
      }
      if (svc === 'api-gateway') {
        state.processes.push({ pid: 6120, user: 'sre', cpu: '0.4', mem: '2.1', stat: 'Ss', port: 8080, cmd: '/usr/local/bin/api-gateway' });
        state.services[svc] = { status: 'active (running)', pid: 6120 };
      }
      return { out: `Started ${svc}.service.`, err: '' };
    }
    return { out: '', err: `systemctl: unsupported action '${action}'` };
  }

  if (cmd === 'df') {
    const varAvail = state.diskUsedPct > 80 ? '2.1G' : '44G';
    return {
      out: [
        'Filesystem      Size  Used Avail Use% Mounted on',
        '/dev/nvme0n1p1   50G   12G   38G  24% /',
        `/dev/nvme0n1p2   60G  ${state.diskUsedPct > 80 ? '57.9G' : '16.0G'}  ${varAvail.padStart(4)}  ${state.diskUsedPct}% /var`
      ].join('\n'),
      err: ''
    };
  }

  if (cmd === 'du') {
    const p = resolvePath(state.cwd, pos[0] || '.');
    const hasDump = Boolean(state.files['/var/log/backups/dump-2026.tar.gz']);
    if (p.startsWith('/var')) return { out: `${hasDump ? '42G' : '12M'}\t${p}`, err: '' };
    return { out: `4.0K\t${p}`, err: '' };
  }

  if (cmd === 'free') {
    return {
      out: [
        '               total        used        free      shared  buff/cache   available',
        'Mem:            8192        3420        1120          84        3652        4480',
        'Swap:           2048         412        1636'
      ].join('\n'),
      err: ''
    };
  }

  if (cmd === 'dmesg') {
    return { out: state.files['/var/log/syslog'].content.replace(/\n$/, ''), err: '' };
  }

  if (cmd === 'top') {
    const header = 'top - 15:30:00 up 14 days,  1 user,  load average: 0.42, 0.38, 0.31\nUSER       PID %CPU %MEM STAT COMMAND';
    const rows = state.processes.map((p) => `${p.user.padEnd(10)} ${String(p.pid).padStart(4)} ${p.cpu.padStart(4)} ${p.mem.padStart(4)} ${p.stat.padEnd(4)} ${p.cmd}`);
    return { out: [header, ...rows].join('\n'), err: '' };
  }

  if (cmd === 'cp' || cmd === 'mv') {
    if (pos.length < 2) return { out: '', err: `${cmd}: missing file operand` };
    const src = resolvePath(state.cwd, pos[0]);
    const dst = resolvePath(state.cwd, pos[1]);
    if (!state.files[src]) return { out: '', err: `${cmd}: cannot stat '${pos[0]}': No such file or directory` };
    state.files[dst] = { ...state.files[src] };
    if (cmd === 'mv') delete state.files[src];
    return { out: '', err: '' };
  }

  if (cmd === 'stat') {
    if (!pos[0]) return { out: '', err: 'stat: missing operand' };
    const p = resolvePath(state.cwd, pos[0]);
    const n = state.files[p];
    if (!n) return { out: '', err: `stat: cannot stat '${pos[0]}': No such file` };
    return { out: `  File: ${p}\n  Size: ${n.size || 4096}\tType: ${n.type}\nAccess: (${n.mode}/${formatMode(n.type, n.mode)})  Uid: (${n.owner})`, err: '' };
  }

  if (cmd === 'find') {
    const root = resolvePath(state.cwd, pos[0] || '.');
    const nameIdx = args.indexOf('-name');
    const namePat = nameIdx !== -1 ? args[nameIdx + 1] : null;
    const typeIdx = args.indexOf('-type');
    const typeFilter = typeIdx !== -1 ? args[typeIdx + 1] : null;
    const re = namePat ? new RegExp('^' + namePat.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$') : null;
    const hits = Object.entries(state.files)
      .filter(([p, meta]) => {
        if (p !== root && !p.startsWith(root === '/' ? '/' : `${root}/`)) return false;
        if (typeFilter === 'f' && meta.type !== 'file') return false;
        if (typeFilter === 'd' && meta.type !== 'dir') return false;
        if (re && !re.test(p.split('/').pop())) return false;
        return true;
      })
      .map(([p]) => p)
      .sort();
    return { out: hits.join('\n'), err: '' };
  }

  if (cmd === 'sed') {
    const inPlace = flags.has('i');
    const expr = pos[0] || '';
    const m = expr.match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/);
    if (!m) return { out: '', err: "sed: expected s/old/new/[g] expression" };
    const re = new RegExp(m[2], (m[4].includes('g') ? 'g' : '') + (m[4].includes('i') ? 'i' : ''));
    let text = stdinText;
    let filePath = null;
    if (pos[1]) {
      filePath = resolvePath(state.cwd, pos[1]);
      if (!state.files[filePath] || state.files[filePath].type !== 'file') return { out: '', err: `sed: can't read ${pos[1]}: No such file` };
      text = state.files[filePath].content;
    }
    const replaced = String(text || '').replace(re, m[3]);
    if (inPlace && filePath) {
      state.files[filePath].content = replaced;
      state.files[filePath].size = replaced.length;
      return { out: '', err: '' };
    }
    return { out: replaced.replace(/\n$/, ''), err: '' };
  }

  if (cmd === 'cut') {
    let delim = '\t';
    let field = 1;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-d' && args[i + 1]) { delim = args[i + 1]; i++; }
      else if (args[i].startsWith('-d') && args[i].length > 2) delim = args[i].slice(2);
      if (args[i] === '-f' && args[i + 1]) { field = parseInt(args[i + 1], 10) || 1; i++; }
      else if (args[i].startsWith('-f') && args[i].length > 2) field = parseInt(args[i].slice(2), 10) || 1;
    }
    let text = stdinText;
    const fileArg = pos.find((a) => state.files[resolvePath(state.cwd, a)]);
    if (fileArg) text = state.files[resolvePath(state.cwd, fileArg)].content;
    const lines = String(text || '').replace(/\n$/, '').split('\n').filter(Boolean);
    return { out: lines.map((l) => l.split(delim)[field - 1] ?? '').join('\n'), err: '' };
  }

  if (cmd === 'tr') {
    const from = pos[0] || '';
    const to = pos[1] || '';
    const text = String(stdinText || '');
    let out = text;
    if (from === 'a-z' && to === 'A-Z') out = text.toUpperCase();
    else if (from === 'A-Z' && to === 'a-z') out = text.toLowerCase();
    else if (from) out = text.split('').map((c) => { const idx = from.indexOf(c); return idx !== -1 ? (to[idx] ?? to[to.length - 1] ?? '') : c; }).join('');
    return { out: out.replace(/\n$/, ''), err: '' };
  }

  if (cmd === 'tee') {
    const text = String(stdinText || '');
    if (pos[0]) {
      const p = resolvePath(state.cwd, pos[0]);
      const prev = flags.has('a') && state.files[p] ? state.files[p].content : '';
      state.files[p] = { type: 'file', mode: '0644', owner: state.user, size: (prev + text).length, content: prev + text };
    }
    return { out: text.replace(/\n$/, ''), err: '' };
  }

  if (cmd === 'curl') {
    const url = pos.find((a) => a.startsWith('http')) || pos[0] || '';
    const gwUp = state.services['api-gateway']?.status.startsWith('active');
    if (url.includes(':8080')) {
      if (!gwUp) return { out: 'HTTP/1.1 502 Bad Gateway\n{"error":"connection refused / upstream unhealthy on :8080"}', err: '' };
      return { out: 'HTTP/1.1 200 OK\n{"status":"ok","service":"api-gateway","version":"v2.4.1"}', err: '' };
    }
    if (url.includes('localhost') || url.includes('127.0.0.1')) {
      return { out: 'HTTP/1.1 200 OK\nServer: nginx/1.24.0', err: '' };
    }
    return { out: `HTTP/1.1 200 OK\n{"url":"${url}","status":"reachable"}`, err: '' };
  }

  if (cmd === 'ping') {
    const host = pos[0] || 'localhost';
    return { out: `PING ${host} (127.0.0.1) 56(84) bytes of data.\n64 bytes from ${host}: icmp_seq=1 ttl=64 time=0.042 ms\n64 bytes from ${host}: icmp_seq=2 ttl=64 time=0.039 ms\n--- ${host} ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss`, err: '' };
  }

  if (cmd === 'dig' || cmd === 'nslookup') {
    const host = pos[0] || 'api.internal';
    return { out: `; <<>> DiG 9.18 <<>> ${host}\n${host}.\t\t60\tIN\tA\t10.0.2.15`, err: '' };
  }

  if (cmd === 'ip' || cmd === 'ifconfig') {
    return { out: '1: lo: <LOOPBACK,UP> inet 127.0.0.1/8\n2: eth0: <BROADCAST,MULTICAST,UP> inet 10.0.1.24/24', err: '' };
  }

  if (cmd === 'git') {
    return runGitCommand(state, args);
  }

  return { out: '', err: `${cmd}: command not found (type 'help' for supported commands)` };
}

function runGitCommand(state, args) {
  if (!state.cwd.startsWith(state.git.repoPath)) {
    return { out: '', err: 'fatal: not a git repository (cd ~/app-repo first)' };
  }
  const sub = args[0];
  const rest = args.slice(1);
  const g = state.git;
  const headHash = () => g.detachedHead || g.branches[g.headBranch];

  if (!sub || sub === '--help') {
    return {
      out: 'git commands: status, log [--oneline], branch, switch [-c], checkout [-b], add, restore --staged, commit -m, merge, rebase, cherry-pick, reset --hard, reflog, push [--force-with-lease]',
      err: ''
    };
  }

  if (sub === 'status') {
    const lines = [`On branch ${g.headBranch || 'HEAD detached'}`];
    if (g.staged.length) {
      lines.push('Changes to be committed:');
      g.staged.forEach((f) => lines.push(`  modified:   ${f}`));
    }
    if (g.unstaged.length) {
      lines.push('Changes not staged for commit:');
      g.unstaged.forEach((f) => lines.push(`  modified:   ${f}`));
    }
    if (!g.staged.length && !g.unstaged.length) lines.push('nothing to commit, working tree clean');
    return { out: lines.join('\n'), err: '' };
  }

  if (sub === 'log') {
    const out = [];
    let cur = headHash();
    const seen = new Set();
    while (cur && g.commits[cur] && !seen.has(cur)) {
      seen.add(cur);
      const refs = [];
      for (const [b, h] of Object.entries(g.branches)) {
        if (h === cur) refs.push(b === g.headBranch ? `HEAD -> ${b}` : b);
      }
      for (const [rb, h] of Object.entries(g.remoteBranches)) {
        if (h === cur) refs.push(rb);
      }
      const refStr = refs.length ? ` (${refs.join(', ')})` : '';
      out.push(`${cur}${refStr} ${g.commits[cur].msg}`);
      cur = g.commits[cur].parent;
    }
    return { out: out.join('\n'), err: '' };
  }

  if (sub === 'branch') {
    if (!rest.length || rest[0] === '-a') {
      const lines = Object.keys(g.branches).map((b) => `${b === g.headBranch ? '* ' : '  '}${b}`);
      if (rest[0] === '-a') {
        Object.keys(g.remoteBranches).forEach((rb) => lines.push(`  remotes/${rb}`));
      }
      return { out: lines.join('\n'), err: '' };
    }
    if (rest[0] === '-d' || rest[0] === '-D') {
      const name = rest[1];
      if (!g.branches[name]) return { out: '', err: `error: branch '${name}' not found.` };
      delete g.branches[name];
      return { out: `Deleted branch ${name}.`, err: '' };
    }
    const name = rest[0];
    const target = rest[1] && g.commits[rest[1]] ? rest[1] : headHash();
    g.branches[name] = target;
    return { out: `Created branch '${name}' at ${target}.`, err: '' };
  }

  if (sub === 'switch' || sub === 'checkout') {
    const createFlag = rest[0] === '-c' || rest[0] === '-b';
    const name = createFlag ? rest[1] : rest[0];
    if (!name) return { out: '', err: `git ${sub}: missing branch name` };
    if (createFlag) {
      g.branches[name] = headHash();
      g.headBranch = name;
      g.detachedHead = null;
      g.reflog.unshift(`${headHash()} HEAD@{0}: checkout: moving to ${name}`);
      return { out: `Switched to a new branch '${name}'`, err: '' };
    }
    if (g.branches[name]) {
      g.headBranch = name;
      g.detachedHead = null;
      g.reflog.unshift(`${g.branches[name]} HEAD@{0}: checkout: moving to ${name}`);
      return { out: `Switched to branch '${name}'`, err: '' };
    }
    return { out: '', err: `error: pathspec '${name}' did not match any branch` };
  }

  if (sub === 'add') {
    const target = rest[0];
    if (!target) return { out: '', err: 'Nothing specified, nothing added.' };
    if (target === '.' || target === '-A') {
      for (const f of g.unstaged) {
        if (!g.staged.includes(f)) g.staged.push(f);
      }
      g.unstaged = [];
      return { out: '', err: '' };
    }
    const idx = g.unstaged.indexOf(target);
    if (idx !== -1) {
      g.unstaged.splice(idx, 1);
      if (!g.staged.includes(target)) g.staged.push(target);
    }
    return { out: '', err: '' };
  }

  if (sub === 'restore') {
    const isStaged = rest.includes('--staged');
    const file = rest.find((a) => !a.startsWith('-'));
    if (isStaged && file) {
      const idx = g.staged.indexOf(file);
      if (idx !== -1) {
        g.staged.splice(idx, 1);
        if (!g.unstaged.includes(file)) g.unstaged.push(file);
      }
      return { out: '', err: '' };
    }
    return { out: '', err: 'usage: git restore --staged <file>' };
  }

  if (sub === 'commit') {
    const mIdx = rest.indexOf('-m');
    const msg = mIdx !== -1 ? rest[mIdx + 1] : null;
    if (!msg) return { out: '', err: 'error: provide a commit message with -m "..."' };
    if (!g.staged.length && !rest.includes('--allow-empty')) {
      return { out: '', err: 'nothing staged to commit (use git add <file>)' };
    }
    const newHash = `e${String(g.nextSeq++).padStart(6, '0')}`;
    g.commits[newHash] = { hash: newHash, parent: headHash(), msg };
    g.branches[g.headBranch] = newHash;
    g.staged = [];
    g.reflog.unshift(`${newHash} HEAD@{0}: commit: ${msg}`);
    return { out: `[${g.headBranch} ${newHash}] ${msg}`, err: '' };
  }

  if (sub === 'cherry-pick') {
    const hash = rest[0];
    if (!hash || !g.commits[hash]) return { out: '', err: `fatal: bad revision '${hash}'` };
    const newHash = `cp${String(g.nextSeq++).padStart(5, '0')}`;
    g.commits[newHash] = { hash: newHash, parent: headHash(), msg: g.commits[hash].msg };
    g.branches[g.headBranch] = newHash;
    g.reflog.unshift(`${newHash} HEAD@{0}: cherry-pick: ${g.commits[hash].msg}`);
    if (hash === 'f9e8d7c' && g.headBranch === 'main') g.cherryPickedHotfix = true;
    if (hash === 'a1b2c3d') g.historyRescued = true;
    return { out: `[${g.headBranch} ${newHash}] ${g.commits[hash].msg}`, err: '' };
  }

  if (sub === 'rebase') {
    const target = rest[0];
    if (!target || !g.branches[target]) return { out: '', err: `fatal: invalid upstream '${target}'` };
    const curHash = headHash();
    const newHash = `rb${String(g.nextSeq++).padStart(5, '0')}`;
    g.commits[newHash] = { hash: newHash, parent: g.branches[target], msg: g.commits[curHash].msg };
    g.branches[g.headBranch] = newHash;
    g.reflog.unshift(`${newHash} HEAD@{0}: rebase (finish): returning to refs/heads/${g.headBranch}`);
    if (g.headBranch === 'feature/auth' && target === 'main') g.rebasedAuth = true;
    return { out: `Successfully rebased and updated refs/heads/${g.headBranch}.`, err: '' };
  }

  if (sub === 'merge') {
    const src = rest[0];
    if (!src || !g.branches[src]) return { out: '', err: `merge: ${src} - not something we can merge` };
    const newHash = `mg${String(g.nextSeq++).padStart(5, '0')}`;
    g.commits[newHash] = { hash: newHash, parent: headHash(), msg: `Merge branch '${src}' into ${g.headBranch}` };
    g.branches[g.headBranch] = newHash;
    g.reflog.unshift(`${newHash} HEAD@{0}: merge ${src}: Merge made`);
    return { out: `Merge made by the 'ort' strategy.`, err: '' };
  }

  if (sub === 'reset') {
    const ref = rest.find((a) => !a.startsWith('-'));
    const target = ref === 'HEAD~1' ? g.commits[headHash()]?.parent : (g.branches[ref] || (g.commits[ref] ? ref : null));
    if (!target) return { out: '', err: `fatal: ambiguous argument '${ref}': unknown revision` };
    g.branches[g.headBranch] = target;
    g.reflog.unshift(`${target} HEAD@{0}: reset: moving to ${ref}`);
    if (target === 'a1b2c3d') g.historyRescued = true;
    return { out: `HEAD is now at ${target} ${g.commits[target]?.msg || ''}`, err: '' };
  }

  if (sub === 'reflog') {
    return { out: g.reflog.join('\n'), err: '' };
  }

  if (sub === 'push') {
    const hasLease = rest.includes('--force-with-lease');
    const branch = rest.filter((a) => !a.startsWith('-') && a !== 'origin')[0] || g.headBranch;
    g.remoteBranches[`origin/${branch}`] = g.branches[branch] || headHash();
    if (hasLease && branch === 'feature/auth' && g.rebasedAuth) g.pushedForceLease = true;
    return { out: `To github.com:org/app-repo.git\n   -> origin/${branch}`, err: '' };
  }

  if (sub === 'diff') {
    const lines = [];
    for (const f of g.unstaged) {
      lines.push(`diff --git a/${f} b/${f}\n--- a/${f}\n+++ b/${f}\n@@ -1 +1 @@\n+export const rateLimit = 100;`);
    }
    return { out: lines.join('\n'), err: '' };
  }

  if (sub === 'show') {
    const ref = rest[0] || headHash();
    const h = g.branches[ref] || ref;
    const c = g.commits[h];
    if (!c) return { out: '', err: `fatal: bad object ${ref}` };
    return { out: `commit ${c.hash}\nAuthor: sre <sre@prod-web-01>\n\n    ${c.msg}`, err: '' };
  }

  if (sub === 'remote') {
    return { out: 'origin\tgit@github.com:org/app-repo.git (fetch)\norigin\tgit@github.com:org/app-repo.git (push)', err: '' };
  }

  if (sub === 'fetch') {
    return { out: 'From github.com:org/app-repo\n * [up to date]      main       -> origin/main', err: '' };
  }

  if (sub === 'tag') {
    g.tags = g.tags || ['v2.4.0'];
    if (!rest.length) return { out: g.tags.join('\n'), err: '' };
    g.tags.push(rest[0]);
    return { out: '', err: '' };
  }

  if (sub === 'stash') {
    g.stashList = g.stashList || [];
    if (rest[0] === 'pop') {
      const popped = g.stashList.pop();
      if (!popped) return { out: '', err: 'No stash entries found.' };
      g.unstaged.push(...popped);
      return { out: 'Dropped refs/stash@{0}', err: '' };
    }
    if (!g.unstaged.length) return { out: 'No local changes to save', err: '' };
    g.stashList.push([...g.unstaged]);
    g.unstaged = [];
    return { out: `Saved working directory and index state WIP on ${g.headBranch}`, err: '' };
  }

  return { out: '', err: `git: '${sub}' is not supported in this sandbox (try 'git --help')` };
}

export function executeCommand(state, rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { out: '', err: '', clear: false };
  state.history.push(trimmed);

  // Support simple && chains as well as | pipelines
  const chained = trimmed.split(/\s*&&\s*/);
  const outputs = [];
  for (const part of chained) {
    // Support > and >> output redirection
    let redirFile = null;
    let redirAppend = false;
    let cmdPart = part;
    const redirMatch = part.match(/^(.*?)\s*(>>?)\s*([^\s]+)\s*$/);
    if (redirMatch) {
      cmdPart = redirMatch[1].trim();
      redirAppend = redirMatch[2] === '>>';
      redirFile = redirMatch[3];
    }
    const stages = splitPipes(cmdPart);
    let stdin = null;
    for (const stage of stages) {
      const res = runSingleCommand(state, stage, stdin);
      if (res.clear) return { out: '', err: '', clear: true };
      if (res.err) return { out: outputs.join('\n'), err: res.err, clear: false };
      stdin = res.out;
    }
    if (redirFile) {
      const p = resolvePath(state.cwd, redirFile);
      const prev = redirAppend && state.files[p] ? state.files[p].content : '';
      const nextContent = prev + (stdin ? stdin + '\n' : '');
      state.files[p] = { type: 'file', mode: '0644', owner: state.user, size: nextContent.length, content: nextContent };
    } else if (stdin) {
      outputs.push(stdin);
    }
  }
  return { out: outputs.join('\n'), err: '', clear: false };
}

export function autocompleteInput(state, input) {
  const parts = String(input || '').split(/\s+/);
  const last = parts[parts.length - 1] || '';
  if (parts.length <= 1) {
    const cmds = ['awk', 'cat', 'cd', 'chmod', 'clear', 'cp', 'curl', 'cut', 'date', 'df', 'dig', 'dmesg', 'du', 'echo', 'env', 'find', 'free', 'git', 'grep', 'head', 'help', 'history', 'hostname', 'id', 'ip', 'kill', 'ls', 'lsof', 'mkdir', 'mv', 'nslookup', 'ping', 'ps', 'pwd', 'rm', 'sed', 'sort', 'ss', 'stat', 'systemctl', 'tail', 'tee', 'top', 'touch', 'tr', 'uname', 'uniq', 'uptime', 'wc', 'which', 'whoami'];
    const hits = cmds.filter((c) => c.startsWith(last));
    return hits.length === 1 ? hits[0] + ' ' : null;
  }
  const dirPart = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : '';
  const basePart = last.includes('/') ? last.slice(last.lastIndexOf('/') + 1) : last;
  const resolvedDir = resolvePath(state.cwd, dirPart || '.');
  const prefix = resolvedDir === '/' ? '/' : `${resolvedDir}/`;
  const candidates = [];
  for (const [p, meta] of Object.entries(state.files)) {
    if (!p.startsWith(prefix)) continue;
    const rest = p.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    if (rest.startsWith(basePart)) {
      candidates.push(dirPart + rest + (meta.type === 'dir' ? '/' : ''));
    }
  }
  if (candidates.length === 1) {
    parts[parts.length - 1] = candidates[0];
    return parts.join(' ');
  }
  return null;
}
