// Pure virtual Linux shell engine & interactive SRE missions for /tools/linux-shell/.
// Zero external dependencies; runs 100% client-side and in Node unit tests.

export function createInitialState() {
  return {
    cwd: '/home/sre',
    user: 'sre',
    host: 'prod-web-01',
    history: [],
    lastQueryOutput: '',
    diskUsedPct: 96,
    files: {
      '/home/sre': { type: 'dir', mode: '0755', owner: 'sre' },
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
        'Available commands (pipes | supported):',
        '  Navigation : pwd, ls [-la], cd <dir>, cat <file>, head [-n N], tail [-n N]',
        '  Text/Logs  : grep [-i -n -c -v] <pat> [file], awk \'{print $1}\', sort [-r -n], uniq [-c], wc [-l]',
        '  Files/Perms: chmod <+x|600|755> <file>, rm <file>, touch <file>, mkdir <dir>, echo <text>',
        '  Sys/Proc   : ps [aux], ss [-tulpn], lsof [-i :port], kill <pid>, systemctl <status|restart> <svc>',
        '  Disk/Mem   : df [-h], du [-sh] <path>, free [-m], dmesg, whoami, uname [-a], clear'
      ].join('\n'),
      err: ''
    };
  }
  if (cmd === 'pwd') return { out: state.cwd, err: '' };
  if (cmd === 'whoami') return { out: state.user, err: '' };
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

  return { out: '', err: `${cmd}: command not found (type 'help' for supported commands)` };
}

export function executeCommand(state, rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { out: '', err: '', clear: false };
  state.history.push(trimmed);

  // Support simple && chains as well as | pipelines
  const chained = trimmed.split(/\s*&&\s*/);
  const outputs = [];
  for (const part of chained) {
    const stages = splitPipes(part);
    let stdin = null;
    for (const stage of stages) {
      const res = runSingleCommand(state, stage, stdin);
      if (res.clear) return { out: '', err: '', clear: true };
      if (res.err) return { out: outputs.join('\n'), err: res.err, clear: false };
      stdin = res.out;
    }
    if (stdin) outputs.push(stdin);
  }
  return { out: outputs.join('\n'), err: '', clear: false };
}

export function autocompleteInput(state, input) {
  const parts = String(input || '').split(/\s+/);
  const last = parts[parts.length - 1] || '';
  if (parts.length <= 1) {
    const cmds = ['awk', 'cat', 'cd', 'chmod', 'clear', 'df', 'dmesg', 'du', 'echo', 'free', 'grep', 'head', 'help', 'kill', 'ls', 'lsof', 'mkdir', 'ps', 'pwd', 'rm', 'sort', 'ss', 'systemctl', 'tail', 'touch', 'uname', 'uniq', 'wc', 'whoami'];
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
