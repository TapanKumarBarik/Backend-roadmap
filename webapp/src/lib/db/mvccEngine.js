// Pure MVCC & Locking Anomaly Simulator for /tools/db-isolation/.
// Models Read Uncommitted, Read Committed, Repeatable Read, and Serializable.

export const ISOLATION_LEVELS = {
  READ_UNCOMMITTED: 'READ UNCOMMITTED',
  READ_COMMITTED: 'READ COMMITTED',
  REPEATABLE_READ: 'REPEATABLE READ',
  SERIALIZABLE: 'SERIALIZABLE'
};

export const ANOMALY_SCENARIOS = {
  'dirty-read': {
    id: 'dirty-read',
    title: 'Dirty Read (Uncommitted Write Leak)',
    description: 'Tx B updates balance from 100 -> 500 without committing, then Tx A reads it before Tx B rolls back.',
    steps: [
      { tx: 'A', op: 'BEGIN', detail: 'Start Transaction A' },
      { tx: 'B', op: 'BEGIN', detail: 'Start Transaction B' },
      { tx: 'B', op: 'WRITE_BALANCE', val: 500, detail: 'UPDATE accounts SET bal = 500 (uncommitted)' },
      { tx: 'A', op: 'READ_BALANCE', detail: 'SELECT bal FROM accounts WHERE id = 1' },
      { tx: 'B', op: 'ROLLBACK', detail: 'ROLLBACK Transaction B (balance stays 100)' },
      { tx: 'A', op: 'COMMIT', detail: 'COMMIT Transaction A' }
    ]
  },
  'non-repeatable': {
    id: 'non-repeatable',
    title: 'Non-Repeatable Read (Snapshot Drift)',
    description: 'Tx A reads balance twice; Tx B commits an update in between.',
    steps: [
      { tx: 'A', op: 'BEGIN', detail: 'Start Transaction A' },
      { tx: 'A', op: 'READ_BALANCE', detail: '1st SELECT bal FROM accounts WHERE id = 1' },
      { tx: 'B', op: 'BEGIN', detail: 'Start Transaction B' },
      { tx: 'B', op: 'WRITE_BALANCE', val: 250, detail: 'UPDATE accounts SET bal = 250' },
      { tx: 'B', op: 'COMMIT', detail: 'COMMIT Transaction B' },
      { tx: 'A', op: 'READ_BALANCE', detail: '2nd SELECT bal FROM accounts WHERE id = 1' },
      { tx: 'A', op: 'COMMIT', detail: 'COMMIT Transaction A' }
    ]
  },
  'phantom-read': {
    id: 'phantom-read',
    title: 'Phantom Read (Range Count Shift)',
    description: 'Tx A counts active rows twice while Tx B inserts and commits a new matching row.',
    steps: [
      { tx: 'A', op: 'BEGIN', detail: 'Start Transaction A' },
      { tx: 'A', op: 'COUNT_ROWS', detail: '1st SELECT COUNT(*) FROM orders WHERE amt > 50' },
      { tx: 'B', op: 'BEGIN', detail: 'Start Transaction B' },
      { tx: 'B', op: 'INSERT_ROW', detail: 'INSERT INTO orders (amt) VALUES (120)' },
      { tx: 'B', op: 'COMMIT', detail: 'COMMIT Transaction B' },
      { tx: 'A', op: 'COUNT_ROWS', detail: '2nd SELECT COUNT(*) FROM orders WHERE amt > 50' },
      { tx: 'A', op: 'COMMIT', detail: 'COMMIT Transaction A' }
    ]
  },
  deadlock: {
    id: 'deadlock',
    title: 'Deadlock Cycle (Circular Row Locks)',
    description: 'Tx A locks row 1 and waits for row 2 while Tx B locks row 2 and waits for row 1.',
    steps: [
      { tx: 'A', op: 'BEGIN', detail: 'Start Transaction A' },
      { tx: 'B', op: 'BEGIN', detail: 'Start Transaction B' },
      { tx: 'A', op: 'LOCK_ROW_1', detail: 'UPDATE accounts SET bal = bal - 10 WHERE id = 1 (Lock R1)' },
      { tx: 'B', op: 'LOCK_ROW_2', detail: 'UPDATE accounts SET bal = bal - 10 WHERE id = 2 (Lock R2)' },
      { tx: 'A', op: 'LOCK_ROW_2', detail: 'UPDATE accounts SET bal = bal + 10 WHERE id = 2 (Needs R2)' },
      { tx: 'B', op: 'LOCK_ROW_1', detail: 'UPDATE accounts SET bal = bal + 10 WHERE id = 1 (Needs R1 -> Cycle!)' }
    ]
  }
};

export function simulateMvcc(scenarioId, isolationLevel) {
  const scenario = ANOMALY_SCENARIOS[scenarioId];
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}`);

  let committedBalance = 100;
  let uncommittedBalance = null;
  let committedCount = 2;
  let snapshotBalanceA = null;
  let snapshotCountA = null;
  const locks = { R1: null, R2: null };
  const readsA = [];
  const countsA = [];
  const timeline = [];
  let anomalyObserved = null;
  let deadlockAborted = false;

  for (let i = 0; i < scenario.steps.length; i++) {
    const step = scenario.steps[i];
    let outcome = '';
    let status = 'ok';

    if (step.op === 'BEGIN') {
      if (step.tx === 'A') {
        snapshotBalanceA = committedBalance;
        snapshotCountA = committedCount;
      }
      outcome = isolationLevel === ISOLATION_LEVELS.REPEATABLE_READ || isolationLevel === ISOLATION_LEVELS.SERIALIZABLE
        ? `Snapshot pinned (bal=${committedBalance}, count=${committedCount})`
        : 'Read-latest mode (per-statement snapshot)';
    } else if (step.op === 'WRITE_BALANCE') {
      uncommittedBalance = step.val;
      outcome = `Dirty version created in WAL/undo log (val=${step.val}, uncommitted)`;
    } else if (step.op === 'READ_BALANCE') {
      let val;
      if (isolationLevel === ISOLATION_LEVELS.READ_UNCOMMITTED && uncommittedBalance !== null) {
        val = uncommittedBalance;
        anomalyObserved = 'DIRTY READ: Tx A read uncommitted val=500!';
        status = 'warn';
      } else if (isolationLevel === ISOLATION_LEVELS.READ_COMMITTED) {
        val = committedBalance;
      } else {
        val = snapshotBalanceA;
      }
      readsA.push(val);
      outcome = `Returned balance = ${val}`;
      if (readsA.length === 2 && readsA[0] !== readsA[1]) {
        anomalyObserved = `NON-REPEATABLE READ: Tx A saw ${readsA[0]} then ${readsA[1]}!`;
        status = 'warn';
      }
    } else if (step.op === 'ROLLBACK') {
      uncommittedBalance = null;
      outcome = `Discarded uncommitted write; committed balance remains ${committedBalance}`;
    } else if (step.op === 'INSERT_ROW') {
      committedCount += 1;
      outcome = 'New row staged (total committed after commit = 3)';
    } else if (step.op === 'COUNT_ROWS') {
      const cnt = (isolationLevel === ISOLATION_LEVELS.REPEATABLE_READ || isolationLevel === ISOLATION_LEVELS.SERIALIZABLE)
        ? snapshotCountA
        : committedCount;
      countsA.push(cnt);
      outcome = `Returned COUNT(*) = ${cnt}`;
      if (countsA.length === 2 && countsA[0] !== countsA[1]) {
        anomalyObserved = `PHANTOM READ: Tx A counted ${countsA[0]} rows then ${countsA[1]} rows!`;
        status = 'warn';
      }
    } else if (step.op === 'COMMIT') {
      if (step.tx === 'B' && uncommittedBalance !== null) {
        committedBalance = uncommittedBalance;
        uncommittedBalance = null;
      }
      outcome = `Committed (durable balance=${committedBalance})`;
    } else if (step.op === 'LOCK_ROW_1' || step.op === 'LOCK_ROW_2') {
      const row = step.op === 'LOCK_ROW_1' ? 'R1' : 'R2';
      if (!locks[row]) {
        locks[row] = step.tx;
        outcome = `Acquired X-Lock on ${row}`;
      } else if (locks[row] !== step.tx) {
        if (step.tx === 'B' && locks.R1 === 'A' && locks.R2 === 'B') {
          deadlockAborted = true;
          anomalyObserved = 'DEADLOCK DETECTED: Wait-for cycle (A -> R2 -> B -> R1 -> A). Victim Tx B rolled back (SQLSTATE 40P01)!';
          status = 'bad';
          outcome = 'DEADLOCK! Aborted Tx B to break cycle.';
        } else {
          outcome = `Waiting on ${row} (held by Tx ${locks[row]})`;
          status = 'warn';
        }
      }
    }

    timeline.push({ step: i + 1, tx: step.tx, detail: step.detail, outcome, status });
  }

  const prevented = !anomalyObserved && !deadlockAborted;
  return {
    scenarioId,
    isolationLevel,
    timeline,
    anomalyObserved,
    deadlockAborted,
    prevented
  };
}
