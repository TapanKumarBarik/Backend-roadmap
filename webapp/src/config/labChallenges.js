// Milestones read the same visible outputs as the learner. No timing or click-count scoring.
const node = (selector) => document.querySelector(selector);
const text = (selector) => node(selector)?.textContent.trim() || '';
const value = (id) => node('#' + id)?.value;
const number = (id) => parseFloat(text('#' + id).replaceAll(',', '').replace(/^All /, ''));
const active = (selector) => text(selector + ' .is-active');
const step = (goal, target, hint, met) => ({ goal, target, hint, met });
const task = (title, steps, why) => ({ title, steps, why });

export const SOLVED = 'labs:challenges:v1';
export const CHALLENGES = {
  'page-load-latency': task('Beat the handshake', [
    step('Use HTTP/3 for a new connection.', '#ll-stack', 'Switch the protocol to HTTP/3 and leave Connection on new.', () => value('ll-stack') === 'quic' && value('ll-conn') === 'new'),
    step('Reuse the open connection to reach one round trip.', '#ll-conn', 'Choose the connection that is already open. Watch Round trips.', () => value('ll-conn') === 'open' && number('ll-trips') === 1)
  ], 'Connection reuse removes setup trips. The request still has to travel to the server and back.'),
  subnet: task('Fit six hosts', [
    step('Calculate the /29 containing 10.0.5.40.', '#cidr', 'Enter 10.0.5.40/29 and calculate. The block has eight addresses.', () => text('#calc-out').includes('10.0.5.40') && text('#calc-out').includes('10.0.5.47')),
    step('Calculate the next /29 without overlapping the first.', '#cidr', 'Add eight to the network address and keep the prefix length.', () => text('#calc-out').includes('10.0.5.48') && text('#calc-out').includes('10.0.5.55'))
  ], 'The network and broadcast addresses take two of the eight slots. Six remain for hosts.'),
  'tcp-congestion': task('Compare loss recovery', [
    step('Make Reno encounter random packet loss.', '#tc-loss', 'Keep Reno selected. Increase random loss until Dropped is above zero.', () => value('tc-algo') === 'reno' && +value('tc-loss') > 0 && number('tc-dropped') > 0),
    step('Run Tahoe with random loss still enabled.', '#tc-algo', 'Change the algorithm to Tahoe. Compare the drops in the window chart.', () => value('tc-algo') === 'tahoe' && +value('tc-loss') > 0 && number('tc-dropped') > 0)
  ], 'After triple duplicate acknowledgements Tahoe returns to slow start. Reno can use fast recovery.'),
  'rate-limiting': task('Absorb a traffic spike', [
    step('Use a token bucket with a burst of 5 or less and observe rejections.', '#rl-burst', 'Use Bursty Web Traffic and set the refill rate to 5.', () => value('rl-profile') === 'bursty-spikes' && value('rl-algo') === 'token-bucket' && +value('rl-burst') <= 5 && number('rl-rejected') > 0),
    step('Keep the bursty traffic. Tune the bucket until zero requests are rejected.', '#rl-rate', 'Raise the burst capacity and the refill rate together.', () => value('rl-profile') === 'bursty-spikes' && value('rl-algo') === 'token-bucket' && number('rl-rejected') === 0)
  ], 'Capacity absorbs a short burst. Refill rate controls how quickly the bucket recovers.'),
  'websocket-scaling': task('Consolidate the gateways', [
    step('Fit 200,000 connections on two gateways by raising the descriptor limit to 262,144.', '#ws-input-fd', 'Keep the default connection count. Raise the per-server file descriptor limit one step.', () => +value('ws-input-conns') === 200000 && value('ws-input-fd') === '262144' && number('ws-stat-total-nodes') === 2),
    step('Raise the limit again to 1,048,576. Check whether the server count falls further.', '#ws-input-fd', 'Use 1,048,576 descriptors, 8 KB buffers and 16 GB RAM.', () => +value('ws-input-conns') === 200000 && value('ws-input-fd') === '1048576' && number('ws-stat-total-nodes') === 2)
  ], 'The planner keeps two gateways for availability. Raising the descriptor limit again cannot lower that floor.'),
  'consistent-hashing': task('Redistribute a node’s keys', [
    step('Create 45 tokens across three servers.', '#hr-vnodes', 'Use the 15 virtual nodes preset. Each server contributes 15 tokens.', () => number('hr-nodes-count') === 3 && number('hr-tokens-count') === 45),
    step('Take one server offline and leave 30 tokens.', '#hr-nodes-group', 'Untick one active server and inspect the migration count.', () => number('hr-nodes-count') === 2 && number('hr-tokens-count') === 30)
  ], 'Keys on the removed tokens move to their next live successor. Other token owners can stay put.'),
  'vector-clocks': task('Connect two independent writes', [
    step('Make A and B concurrent.', '#vc-scenarios', 'Choose Concurrent Divergence, then add a local event on B. Inspect the first row.', () => text('#vc-matrix-tbody tr').includes('CONCURRENT')),
    step('Make B learn about A so that A precedes B.', '#vc-btn-send-ab', 'Send a message from A to B to merge their clocks.', () => text('#vc-matrix-tbody tr').includes('A → B'))
  ], 'The receive event includes A’s history and increments B’s clock. B can now tell that A came first.'),
  'raft-consensus': task('Recover a lost leader', [
    step('Take down the elected leader.', '#raft-btn-crash', 'Crash Leader should leave four live nodes with no leader.', () => number('raft-stat-active') === 4 && text('#raft-stat-leader').includes('None')),
    step('Elect a replacement while the failed node stays down.', '#raft-btn-election', 'Trigger an election. If the vote splits, try another term.', () => number('raft-stat-active') === 4 && number('raft-stat-term') > 1 && text('#raft-stat-leader').startsWith('Node'))
  ], 'A majority of three can still elect a leader in this five-node cluster.'),
  'event-streaming': task('Clear the order backlog', [
    step('Push consumer lag to at least 10 orders.', '#stream-btn-stop-lag', 'Stop a worker and publish a burst. Look at the number of pending records.', () => number('stream-stat-total-lag') >= 10),
    step('Restore the workers and drain the backlog to zero.', '#stream-btn-restart-drain', 'Restart the workers and drain the waiting orders.', () => number('stream-stat-total-lag') === 0 && number('stream-stat-total-msgs') >= 10 && number('stream-stat-consumers') >= 2)
  ], 'The log retains processed orders. Lag falls as the group advances its committed offsets.'),
  'distributed-transactions': task('Undo a failed checkout', [
    step('Abort a two-phase commit during an inventory stockout.', '#distxt-mode-pills', 'Choose Two-Phase Commit with Inventory Stockout.', () => text('#distxt-status-badge') === 'ABORTED' && active('#distxt-scen-pills').includes('Inventory')),
    step('Use a saga to compensate for the same stockout.', '#distxt-mode-pills', 'Keep inventory unavailable and choose the orchestrated saga.', () => text('#distxt-status-badge') === 'COMPENSATED' && active('#distxt-scen-pills').includes('Inventory'))
  ], 'The coordinator can abort prepared work. A saga needs compensating actions for already completed steps.'),
  'bloom-filter': task('Prove a key is absent', [
    step('Insert at least two keys into the filter.', '#bf-key-input', 'Insert user:alice and user:bob separately. Check the bit array.', () => number('bf-count') >= 2),
    step('Find a query that the filter rules out with certainty.', '#bf-query-input', 'Query a fresh key such as order:721. A single unset bit proves absence.', () => number('bf-count') >= 2 && Boolean(node('#bf-query-result.is-miss:not([hidden])')))
  ], 'An unset bit rules the key out. A match on every bit can still be a false positive.'),
  'sql-optimizer': task('Eliminate heap reads', [
    step('Force a sequential scan and check its cost.', '#sql-btn-disable-all', 'Disable all indexes and inspect the query plan.', () => Boolean(node('#sql-plan-badge.is-seq-scan'))),
    step('Get an index-only scan with zero heap pages.', '#sql-query-pills', 'Choose Covering Index, then enable the indexes.', () => Boolean(node('#sql-plan-badge.is-index-only')) && number('sql-stat-heap-pages') === 0)
  ], 'In this model the covering index supplies all the requested columns. A real engine may still check row visibility.'),
  'db-isolation': task('Stop a dirty read', [
    step('Expose an uncommitted balance to another transaction.', '#dbi-scenarios', 'Choose Dirty Read with READ UNCOMMITTED.', () => Boolean(node('[data-id="dirty-read"].is-active')) && Boolean(node('#dbi-verdict.is-bad'))),
    step('Prevent the same dirty read using READ COMMITTED.', '#dbi-levels', 'Change only the isolation level. Read the last transaction step.', () => Boolean(node('[data-id="dirty-read"].is-active')) && active('#dbi-levels') === 'READ COMMITTED' && Boolean(node('#dbi-verdict.is-ok')))
  ], 'The second transaction sees committed data even when a writer has an uncommitted update.'),
  'caching-strategies': task('Protect the database', [
    step('Trigger 1,000 database reads on a single expired key.', '#cache-btn-herd', 'Run the unprotected burst under Break the system.', () => +value('cache-unprotected') === 1000),
    step('Serve the same burst with one database read.', '#cache-btn-coalesce', 'Enable request coalescing, then compare the two bars.', () => +value('cache-coalesced') === 1 && [...document.querySelectorAll('#sd-meters .sd-meter')].some((el) => el.textContent === 'DB queries1'))
  ], 'One caller rebuilds the cache entry. The other 999 wait for that result.'),
  'system-design-estimator': task('Budget for peak load', [
    step('Plan five replicas for each write.', '#est-input-replication', 'Set Replication Factor to 5 and compare raw and replicated storage.', () => value('est-input-replication') === '5'),
    step('Keep five replicas and model a peak five times the average.', '#est-input-peak-multiplier', 'Set Peak Multiplier to 5 and watch peak QPS.', () => value('est-input-replication') === '5' && value('est-input-peak-multiplier') === '5' && number('est-stat-total-qps') > 0)
  ], 'Replication multiplies storage. The peak multiplier changes the request rate you need to serve.'),
  'lld-studio': task('Turn a model into a schema', [
    step('Open the social network entity relationship model.', '#lld-preset-pills', 'Find Social Network Schema in the model presets.', () => active('#lld-preset-pills').includes('Social Network')),
    step('Generate table definitions for that model.', '[data-lang="sql"]', 'Select SQL DDL in the code generator and inspect the keys.', () => active('#lld-preset-pills').includes('Social Network') && /CREATE TABLE/i.test(text('#lld-code-output')))
  ], 'Tables hold entities. Foreign keys describe references between their rows.'),
  'auth-playground': task('Enforce tenant isolation', [
    step('Open the access policy and request a resource in another tenant.', '[data-tab="rbac"]', 'On the RBAC tab, set Resource Tenant to globex while Subject Tenant stays acme.', () => value('rbac-stenant') !== value('rbac-rtenant') && text('#rbac-verdict').startsWith('DENY')),
    step('Allow a read within the same tenant and department.', '#rbac-rtenant', 'Match the tenants and departments. Use a reader with access to a public resource.', () => value('rbac-stenant') === value('rbac-rtenant') && value('rbac-sdept') === value('rbac-rdept') && value('rbac-action') === 'read' && text('#rbac-verdict').startsWith('ALLOW'))
  ], 'A policy can require the correct tenant, resource and action even for an authenticated user.'),
  'linux-shell': task('Investigate a Linux host', [
    step('Complete one Linux SRE mission.', '#lx-missions', 'Inspect the first mission. Use its hint to run the command in the simulated shell.', () => valueOfLinux() >= 1),
    step('Complete a second Linux mission on the same host.', '#lx-missions', 'Pick another unsolved mission. Read the terminal output before moving on.', () => valueOfLinux() >= 2)
  ], 'The mission counter comes from commands executed inside the simulated host.'),
  'k8s-debugger': task('Restore two pods', [
    step('Diagnose and fix one failing pod.', '#k8s-missions', 'Inspect the pod logs and use the repair command in its mission hint.', () => number('k8s-score-badge') >= 1),
    step('Restore a second pod with a different failure.', '#k8s-missions', 'Compare the next pod’s Describe output with its logs before choosing the fix.', () => number('k8s-score-badge') >= 2)
  ], 'Two unhealthy pods can have different root causes. Check each pod’s state before applying a fix.'),
  'incident-debugger': task('Bring checkout back online', [
    step('Gather two pieces of evidence about the checkout outage.', '#inc-diagnostics-list', 'Open the P0 incident. Run two different diagnostic checks.', () => text('#inc-scenario-title').includes('Checkout') && document.querySelectorAll('#inc-diagnostics-list .is-active').length >= 2),
    step('Restore healthy checkout service.', '#inc-mitigations-list', 'Compare the connection count to its limit and choose a mitigation for the exhausted pool.', () => text('#inc-scenario-title').includes('Checkout') && text('#inc-status-badge') === 'HEALTHY')
  ], 'Confirm the mitigation with the error rate and latency as well as the health badge.')
};

function valueOfLinux() {
  return node('#lx-mode-linux.is-active') ? number('lx-score-badge') : 0;
}
