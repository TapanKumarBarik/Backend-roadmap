import test from 'node:test';
import assert from 'node:assert/strict';
import { createK8sState, runKubectl, K8S_MISSIONS } from './k8sEngine.js';

test('k8s debugger resolves CrashLoopBackOff, OOMKilled, ImagePullBackOff, and Pending pods', () => {
  const s = createK8sState();
  const list = runKubectl(s, 'kubectl get pods');
  assert.match(list.out, /CrashLoopBackOff/);
  assert.match(list.out, /OOMKilled/);

  runKubectl(s, 'kubectl logs api-v4-7b9d && kubectl rollout undo deployment/api');
  assert.equal(K8S_MISSIONS[0].check(s), true);

  runKubectl(s, 'kubectl set resources deployment/worker --limits=memory=512Mi');
  assert.equal(K8S_MISSIONS[1].check(s), true);

  runKubectl(s, 'kubectl set image deployment/search search=ghcr.io/org/search:v1.0.0');
  assert.equal(K8S_MISSIONS[2].check(s), true);

  runKubectl(s, 'kubectl set resources deployment/analytics --requests=cpu=500m');
  assert.equal(K8S_MISSIONS[3].check(s), true);

  assert.match(runKubectl(s, 'kubectl get events').out, /OOMKilling/);
  assert.match(runKubectl(s, 'kubectl get deployments').out, /api/);
  assert.match(runKubectl(s, 'kubectl rollout status deployment/api').out, /successfully rolled out/);
});
