// Simulated Kubernetes cluster & kubectl debugger engine for /tools/k8s-debugger/.
// Zero external dependencies; runs 100% in browser and Node tests.

export function createK8sState() {
  return {
    namespace: 'prod',
    revision: 4,
    history: [],
    pods: {
      'api-v4-7b9d': {
        name: 'api-v4-7b9d',
        deployment: 'api',
        image: 'ghcr.io/org/api:v4.2.0',
        status: 'CrashLoopBackOff',
        ready: '0/1',
        restarts: 7,
        memLimit: '256Mi',
        reason: 'Missing DB_HOST env var (exit code 1)',
        logs: [
          '2026-11-28T15:01:02Z INFO  Booting api v4.2.0...',
          '2026-11-28T15:01:02Z FATAL Missing required environment variable DB_HOST; exiting (1)'
        ],
        events: [
          'Warning  BackOff  12s (x7 over 4m)  kubelet  Back-off restarting failed container api'
        ]
      },
      'worker-6c8f': {
        name: 'worker-6c8f',
        deployment: 'worker',
        image: 'ghcr.io/org/worker:v2.1.0',
        status: 'OOMKilled',
        ready: '0/1',
        restarts: 4,
        memLimit: '128Mi',
        reason: 'Container exceeded 128Mi memory limit (exit code 137)',
        logs: [
          '2026-11-28T15:02:10Z INFO  Loading batch parquet chunk (190 MB)...',
          '2026-11-28T15:02:11Z ERROR Killed by kernel cgroup OOM (128Mi limit)'
        ],
        events: [
          'Warning  OOMKilling  25s  kernel-oom  Memory cgroup out of memory: Killed process 18 (worker)'
        ]
      },
      'search-9a1e': {
        name: 'search-9a1e',
        deployment: 'search',
        image: 'ghcr.io/org/search:v9.9.9-tyop',
        status: 'ImagePullBackOff',
        ready: '0/1',
        restarts: 0,
        memLimit: '512Mi',
        reason: 'Manifest for ghcr.io/org/search:v9.9.9-tyop not found',
        logs: ['Error from server (BadRequest): container "search" is waiting to start: image can\'t be pulled'],
        events: [
          'Warning  Failed  18s (x4 over 2m)  kubelet  Failed to pull image "ghcr.io/org/search:v9.9.9-tyop": manifest unknown'
        ]
      },
      'analytics-3d2a': {
        name: 'analytics-3d2a',
        deployment: 'analytics',
        image: 'ghcr.io/org/analytics:v1.4.0',
        status: 'Pending',
        ready: '0/1',
        restarts: 0,
        memLimit: '4Gi',
        reason: '0/3 nodes available: 3 Insufficient cpu (requested 8000m)',
        logs: ['Error from server: pod analytics-3d2a has not been scheduled yet'],
        events: [
          'Warning  FailedScheduling  40s  default-scheduler  0/3 nodes are available: 3 Insufficient cpu.'
        ]
      }
    }
  };
}

export const K8S_MISSIONS = [
  {
    id: 'k8s-rollback-api',
    title: '1. Rollback crashing api deployment',
    prompt: 'Inspect api-v4-7b9d logs/events and roll back deployment/api to the previous healthy revision.',
    hint: 'kubectl logs api-v4-7b9d && kubectl rollout undo deployment/api',
    check: (s) => s.pods['api-v4-7b9d']?.status === 'Running'
  },
  {
    id: 'k8s-fix-oom',
    title: '2. Raise worker memory limit (OOMKilled)',
    prompt: 'Inspect worker-6c8f (exit 137) and raise its memory limit to 512Mi using kubectl set resources.',
    hint: 'kubectl describe pod worker-6c8f && kubectl set resources deployment/worker --limits=memory=512Mi',
    check: (s) => s.pods['worker-6c8f']?.status === 'Running'
  },
  {
    id: 'k8s-fix-image',
    title: '3. Fix ImagePullBackOff on search',
    prompt: 'Check search-9a1e events for the bad image tag and fix it to ghcr.io/org/search:v1.0.0.',
    hint: 'kubectl set image deployment/search search=ghcr.io/org/search:v1.0.0',
    check: (s) => s.pods['search-9a1e']?.status === 'Running'
  },
  {
    id: 'k8s-fix-pending',
    title: '4. Unblock Pending analytics pod',
    prompt: 'Describe analytics-3d2a to see why the scheduler rejected it, then lower CPU request to 500m.',
    hint: 'kubectl describe pod analytics-3d2a && kubectl set resources deployment/analytics --requests=cpu=500m',
    check: (s) => s.pods['analytics-3d2a']?.status === 'Running'
  }
];

export function runKubectl(state, rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { out: '', err: '', clear: false };
  state.history.push(trimmed);

  const parts = trimmed.split(/\s*&&\s*/);
  const outputs = [];
  for (const part of parts) {
    const res = runSingleKubectl(state, part.trim());
    if (res.clear) return { out: '', err: '', clear: true };
    if (res.err) return { out: outputs.join('\n'), err: res.err, clear: false };
    if (res.out) outputs.push(res.out);
  }
  return { out: outputs.join('\n'), err: '', clear: false };
}

function runSingleKubectl(state, cmdStr) {
  const args = cmdStr.split(/\s+/).filter(Boolean);
  if (!args.length) return { out: '', err: '' };
  if (args[0] === 'clear') return { out: '', err: '', clear: true };
  if (args[0] === 'pwd') return { out: '/home/sre/k8s-manifests', err: '' };
  if (args[0] === 'whoami') return { out: 'sre', err: '' };
  if (args[0] === 'ls') return { out: 'api-deploy.yaml  worker-deploy.yaml  search-deploy.yaml  analytics-deploy.yaml', err: '' };
  if (args[0] === 'help') {
    return {
      out: [
        'Supported kubectl commands:',
        '  kubectl get pods | deployments | events | services | nodes',
        '  kubectl top pods | nodes',
        '  kubectl logs <pod>',
        '  kubectl describe pod <pod>',
        '  kubectl exec <pod> -- <ls|env|ps>',
        '  kubectl delete pod <pod>',
        '  kubectl rollout undo deployment/api',
        '  kubectl rollout status deployment/<name>',
        '  kubectl set resources deployment/worker --limits=memory=512Mi',
        '  kubectl set resources deployment/analytics --requests=cpu=500m',
        '  kubectl set image deployment/search search=ghcr.io/org/search:v1.0.0'
      ].join('\n'),
      err: ''
    };
  }
  if (args[0] !== 'kubectl') {
    return { out: '', err: `${args[0]}: unknown command (start with 'kubectl' or type 'help')` };
  }

  const sub = args[1];
  if (sub === 'get' && (args[2] === 'pods' || args[2] === 'po')) {
    const hdr = 'NAME              READY   STATUS             RESTARTS   MEM_LIMIT';
    const rows = Object.values(state.pods).map(
      (p) => `${p.name.padEnd(17)} ${p.ready.padEnd(7)} ${p.status.padEnd(18)} ${String(p.restarts).padEnd(10)} ${p.memLimit}`
    );
    return { out: [hdr, ...rows].join('\n'), err: '' };
  }

  if (sub === 'get' && (args[2] === 'deployments' || args[2] === 'deploy')) {
    const hdr = 'NAME        READY   UP-TO-DATE   AVAILABLE';
    const rows = Object.values(state.pods).map((p) => {
      const ok = p.status === 'Running' ? '1/1' : '0/1';
      return `${p.deployment.padEnd(11)} ${ok.padEnd(7)} 1            ${p.status === 'Running' ? '1' : '0'}`;
    });
    return { out: [hdr, ...rows].join('\n'), err: '' };
  }

  if (sub === 'get' && (args[2] === 'events' || args[2] === 'ev')) {
    const lines = ['LAST SEEN   TYPE      REASON             OBJECT                 MESSAGE'];
    for (const p of Object.values(state.pods)) {
      for (const ev of p.events) lines.push(`${p.name.padEnd(18)} ${ev}`);
    }
    return { out: lines.join('\n'), err: '' };
  }

  if (sub === 'get' && (args[2] === 'services' || args[2] === 'svc')) {
    return {
      out: 'NAME         TYPE           CLUSTER-IP     PORT(S)\napi          ClusterIP      10.96.14.12    8080/TCP\nsearch       ClusterIP      10.96.18.44    9200/TCP',
      err: ''
    };
  }

  if (sub === 'get' && (args[2] === 'nodes' || args[2] === 'no')) {
    return {
      out: 'NAME      STATUS   ROLES           AGE   VERSION\nnode-01   Ready    control-plane   42d   v1.31.1\nnode-02   Ready    worker          42d   v1.31.1\nnode-03   Ready    worker          42d   v1.31.1',
      err: ''
    };
  }

  if (sub === 'top') {
    if (args[2] === 'nodes') return { out: 'NAME      CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%\nnode-01   210m         10%    1840Mi          22%\nnode-02   640m         32%    3920Mi          48%', err: '' };
    return {
      out: 'NAME              CPU(cores)   MEMORY(bytes)\napi-v4-7b9d       12m          48Mi\nworker-6c8f       85m          127Mi\nsearch-9a1e       0m           0Mi\nanalytics-3d2a    0m           0Mi',
      err: ''
    };
  }

  if (sub === 'delete' && args[2] === 'pod') {
    const pod = state.pods[args[3]];
    if (!pod) return { out: '', err: `Error from server (NotFound): pods "${args[3] || ''}" not found` };
    pod.restarts += 1;
    return { out: `pod "${pod.name}" deleted (ReplicaSet recreated pod; current status: ${pod.status})`, err: '' };
  }

  if (sub === 'rollout' && args[2] === 'status') {
    const dep = (args[3] || '').replace('deployment/', '');
    const pod = Object.values(state.pods).find((p) => p.deployment === dep);
    if (!pod) return { out: '', err: `deployments.apps "${dep}" not found` };
    return { out: pod.status === 'Running' ? `deployment "${dep}" successfully rolled out` : `Waiting for deployment "${dep}" rollout to finish: 0 of 1 updated replicas are available...`, err: '' };
  }

  if (sub === 'exec') {
    const pod = state.pods[args[2]];
    if (!pod) return { out: '', err: `Error from server (NotFound): pods "${args[2] || ''}" not found` };
    if (pod.status !== 'Running') return { out: '', err: `error: unable to upgrade connection: container not found (${pod.status})` };
    return { out: `Executed inside ${pod.name}: ok`, err: '' };
  }

  if (sub === 'config') {
    return { out: 'prod-cluster', err: '' };
  }

  if (sub === 'logs') {
    const pod = state.pods[args[2]];
    if (!pod) return { out: '', err: `Error from server (NotFound): pods "${args[2] || ''}" not found` };
    return { out: pod.logs.join('\n'), err: '' };
  }

  if (sub === 'describe' && args[2] === 'pod') {
    const pod = state.pods[args[3]];
    if (!pod) return { out: '', err: `Error from server (NotFound): pods "${args[3] || ''}" not found` };
    return {
      out: [
        `Name:         ${pod.name}`,
        `Namespace:    ${state.namespace}`,
        `Status:       ${pod.status}`,
        `Image:        ${pod.image}`,
        `Limits:       memory=${pod.memLimit}`,
        `Reason:       ${pod.reason}`,
        'Events:',
        ...pod.events.map((e) => `  ${e}`)
      ].join('\n'),
      err: ''
    };
  }

  if (sub === 'rollout' && args[2] === 'undo' && args[3] === 'deployment/api') {
    const p = state.pods['api-v4-7b9d'];
    p.image = 'ghcr.io/org/api:v4.1.9';
    p.status = 'Running';
    p.ready = '1/1';
    p.reason = 'Healthy (rolled back to v4.1.9)';
    p.logs.push('2026-11-28T15:05:00Z INFO  api v4.1.9 listening on :8080');
    return { out: 'deployment.apps/api rolled back', err: '' };
  }

  if (sub === 'set' && args[2] === 'resources') {
    const target = args[3];
    const rest = args.slice(4).join(' ');
    if (target === 'deployment/worker' && /memory=(256|512|1024)Mi|memory=1Gi/.test(rest)) {
      const p = state.pods['worker-6c8f'];
      p.memLimit = rest.match(/memory=([^\s]+)/)[1];
      p.status = 'Running';
      p.ready = '1/1';
      p.reason = 'Healthy';
      p.logs.push(`2026-11-28T15:06:00Z INFO  worker started with memory limit ${p.memLimit}`);
      return { out: 'deployment.apps/worker resource requirements updated', err: '' };
    }
    if (target === 'deployment/analytics' && /cpu=(100|250|500|1000)m/.test(rest)) {
      const p = state.pods['analytics-3d2a'];
      p.status = 'Running';
      p.ready = '1/1';
      p.reason = 'Scheduled on node-02';
      p.logs = ['2026-11-28T15:06:30Z INFO  analytics worker scheduled and running'];
      return { out: 'deployment.apps/analytics resource requirements updated', err: '' };
    }
    return { out: '', err: 'Check target deployment and resource value (e.g. --limits=memory=512Mi or --requests=cpu=500m)' };
  }

  if (sub === 'set' && args[2] === 'image' && args[3] === 'deployment/search') {
    const imgArg = args[4] || '';
    if (imgArg.includes('search:v1.0.0')) {
      const p = state.pods['search-9a1e'];
      p.image = 'ghcr.io/org/search:v1.0.0';
      p.status = 'Running';
      p.ready = '1/1';
      p.reason = 'Image pulled successfully';
      p.logs = ['2026-11-28T15:07:00Z INFO  search index ready'];
      return { out: 'deployment.apps/search image updated', err: '' };
    }
    return { out: '', err: 'Expected valid tag: search=ghcr.io/org/search:v1.0.0' };
  }

  return { out: '', err: `Unsupported kubectl command: ${cmdStr} (type 'help')` };
}
