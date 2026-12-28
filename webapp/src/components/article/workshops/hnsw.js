import { createElement } from 'react';
import SeriesWorkshop from '../SeriesWorkshop.jsx';
function create(root) {
  const $ = id => root.getElementById(id);
  function range(id, name, min, max, start, step = 1) {
    return `<label for="${id}">${name}<output id="${id}N">${start}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${start}">`;
  }
  const num = id => Number($(id).value);
  const pts = {
    S: [1, 4],
    F: [3, 1],
    A: [4, 4],
    B: [6, 4],
    C: [7, 8],
    D: [8, 6],
    T: [9, 5],
    E: [10, 1]
  };
  const graphs = [{
    S: 'AF',
    F: 'SA',
    A: 'SFBC',
    B: 'A',
    C: 'AD',
    D: 'CT',
    T: 'DE',
    E: 'T'
  }, {
    S: 'F',
    F: 'SA',
    A: 'F'
  }, {
    S: 'F',
    F: 'S'
  }];
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const order = (a, b) => a[0] - b[0] || a[1].localeCompare(b[1]);
  const scan = q => Object.entries(pts).map(([i, p]) => [d2(q, p), i]).sort(order);
  function walk(width, cut, q) {
    const trace = [];
    let scores = 0;
    let entry = 'S';
    let hits;
    for (let level = 2; level >= 0; level--) {
      const ef = level ? 1 : width;
      const frontier = [[d2(q, pts[entry]), entry]];
      const best = frontier.slice();
      const seen = new Set([entry]);
      const add = action => trace.push({
        level,
        action,
        seen: [...seen].sort(),
        frontier: frontier.slice(),
        best: best.slice()
      });
      add('start');
      while (frontier.length) {
        if (best.length === ef && frontier[0][0] > best.at(-1)[0]) break;
        const [, id] = frontier.shift();
        for (const other of graphs[level][id]) {
          if (seen.has(other) || cut && ['CD', 'DC'].includes(id + other)) continue;
          seen.add(other);
          const d = d2(q, pts[other]);
          if (best.length < ef || d < best.at(-1)[0]) {
            const pair = [d, other];
            frontier.push(pair);
            frontier.sort(order);
            best.push(pair);
            best.sort(order);
            if (best.length > ef) {
              const worst = best.at(-1)[0];
              best.splice(best.findIndex(x => x[0] === worst), 1);
            }
          }
        }
        add('expand ' + id);
      }
      add('stop');
      entry = best[0][1];
      hits = best.slice(0, 1);
      scores += seen.size;
    }
    return {
      trace,
      hits,
      scores,
      exact: scan(q).slice(0, 1)
    };
  }
  const nf = x => x.toLocaleString('en-US', {
    maximumFractionDigits: 3
  });
  const check = (id, label, on = false) => '<label class="switch"><input type="checkbox" id="' + id + '" ' + (on ? 'checked' : '') + '>' + label + '</label>';
  const on = id => $(id).checked;
  const big = (label, x) => '<h3>' + label + ' <strong>' + x + '</strong></h3>';
  const show = arr => arr.map(([d, i]) => i + ' · ' + d).join(' &nbsp; ') || '—';
  function mapView(q, s, cut) {
    const x = p => 22 + 42 * p[0],
      y = p => 397 - 42 * p[1],
      graph = graphs[s.level],
      seen = new Set(s.seen),
      active = s.action.startsWith('expand') ? s.action.at(-1) : s.best[0][1];
    let body = '<svg viewBox="0 0 500 420" role="img" aria-label="Search layer ' + s.level + ', current node ' + active + '" style="display:block;max-height:310px;width:100%;margin:auto">';
    for (const [i, ns] of Object.entries(graph)) for (const j of ns) {
      if (i > j || cut && i + j === 'CD') continue;
      const glow = i === active || j === active;
      body += '<path d="M ' + x(pts[i]) + ' ' + y(pts[i]) + (i + j === 'ET' ? ' L 443 203' : '') + ' L ' + x(pts[j]) + ' ' + y(pts[j]) + '" fill="none" stroke="' + (glow ? '#68edce' : '#637ca1') + '" stroke-width="' + (glow ? 5 : 3) + '"/>';
    }
    for (const i of Object.keys(graph)) {
      const p = pts[i],
        color = active === i ? '#65ebcb' : seen.has(i) ? '#3864df' : '#304869';
      body += '<circle cx="' + x(p) + '" cy="' + y(p) + '" r="18" stroke="#a0b8dc" fill="' + color + '"/><text x="' + x(p) + '" y="' + (y(p) + 7) + '" font-size="22" font-weight="700" fill="' + (active === i ? '#0b182b' : 'white') + '" text-anchor="middle">' + i + '</text>';
    }
    return body + '<circle cx="' + x(q) + '" cy="' + y(q) + '" r="21" stroke="#ffd071" stroke-width="4" fill="none"/><text x="' + (x(q) - 24) + '" y="' + (y(q) + 25) + '" fill="#ffd071" text-anchor="end" font-size="22">Q</text></svg>';
  }
  const qs = [[9, 4], [6, 4], [7, 8], [10, 1]];
  const qSelect = () => '<label for="caseId">Query<select id="caseId">' + qs.map((q, i) => '<option value="' + i + '">(' + q.join(', ') + ')</option>').join('') + '</select></label>';
  const labs = [['Graph walk', 'Can you rescue the missing policy?', 'Gold marks the query. Mint marks the current node. Advance one expansion at a time, then try width 1 and remove the bridge.', () => qSelect() + range('width', 'Base width', 1, 8, 2) + check('cut', 'Remove the C–D link') + range('step', 'Step', 0, 15, 0) + '<div class="stepper"><button id="rew">Start</button><button id="minus">←</button><button id="plus">Next step →</button><button id="end">Finish</button></div><p id="summary"></p>', () => {
    const q = qs[num('caseId')],
      r = walk(num('width'), on('cut'), q),
      last = r.trace.length - 1;
    $('step').max = last;
    $('stepN').textContent = num('step') + ' / ' + last;
    const t = num('step'),
      s = r.trace[t];
    $('minus').disabled = !t;
    $('plus').disabled = t === last;
    $('summary').innerHTML = 'Full run · ' + r.scores + ' scores across three layers.<br>Exact winner · ' + show(r.exact) + (t === last ? '<br>Graph winner · <strong>' + show(r.hits) + '</strong>' : '');
    return big('Layer ' + s.level, s.action) + mapView(q, s, on('cut')) + 'Pending · ' + show(s.frontier) + '<br>Kept · <strong>' + show(s.best) + '</strong><br>Seen · ' + s.seen.join(' ') + (t === last ? '<p>' + (r.hits[0][1] === r.exact[0][1] ? 'Exact winner recovered.' : on('cut') ? 'Try restoring the bridge.' : 'Try a wider base search.') + '</p>' : '');
  }], ['Exact scan', 'Where is the nearest document?', 'Move Q across the same eight points. Lower squared distance wins.', () => range('qx', 'Q horizontal', 1, 10, 9) + range('qy', 'Q vertical', 1, 8, 4), () => {
    const q = [num('qx'), num('qy')],
      a = scan(q);
    return big('Winner', show(a.slice(0, 1))) + mapView(q, {
      level: 0,
      seen: [],
      action: 'start',
      best: a
    }, false) + show(a);
  }], ['Metrics', 'Which direction wins?', 'The query is (1, 0). X points diagonally and Y points right. Increase the length of X.', () => range('scaleX', 'X coordinate repeated twice', 1, 5, 2) + check('cosine', 'Normalize to unit length'), () => {
    const x = num('scaleX'),
      r = on('cosine') ? 1 / Math.sqrt(2) : x;
    return big('Winner', r === 1 ? 'Tie' : r > 1 ? 'X' : 'Y') + 'X = (' + x + ', ' + x + ') · score ' + nf(r) + '<br>Y = (1, 0) · score 1<p>' + (on('cosine') ? 'Cosine removes the length advantage.' : 'The dot product includes magnitude.') + '</p>';
  }], ['Layer lottery', 'How many records survive?', 'Assume independent promotions. Each layer is a subset of the one below it.', () => range('records', 'Base count', 16, 256, 16, 16) + range('odds', 'One promotion in', 2, 8, 4), () => {
    const n = num('records'),
      p = 1 / num('odds');
    return big('Expected memberships', nf(n / (1 - p))) + [0, 1, 2, 3].map(i => '<p>Level ' + i + ' · ' + nf(n * p ** i) + ' expected</p>').join('') + 'Fractional expectations describe repeated builds.';
  }], ['Choose links', 'Do we need two roads going right?', 'P is at (1, 0), R at (2, 0) and U at (0, 3). Select two links from the origin.', () => check('diverse', 'Use diversity heuristic', true), () => {
    const d = on('diverse');
    return big('Selected', d ? 'P and U' : 'P and R') + '<svg viewBox="0 0 320 235" style="width:100%;max-height:230px"><path d="M60 200 H110 ' + (d ? 'M60 200 V50' : 'H160') + '" fill="none" stroke="#6ce5c8" stroke-width="5"/>' + [['O', 60, 200], ['P', 110, 200], ['R', 160, 200], ['U', 60, 50]].map(([l, x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="17" fill="#3256bc"/><text text-anchor="middle" fill="white" x="' + x + '" y="' + (y + 5) + '">' + l + '</text>').join('') + '</svg>' + (d ? 'R is closer to P than to O. U keeps a new direction.' : 'Both closest points lie on the same side.');
  }], ['Recall', 'Do the same neighbors come back?', 'Approximate order B, D, T, E. Compare the first K with the exact order T, D, B, E.', () => range('k', 'K', 1, 4, 3), () => {
    const k = num('k'),
      x = 'TDBE'.slice(0, k),
      y = 'BDTE'.slice(0, k),
      hits = [...x].filter(i => y.includes(i)).length;
    return big('Recall @' + k, nf(hits / k * 100) + '%') + 'Exact · ' + x + '<br>Returned · ' + y + '<p>' + hits + ' of ' + k + ' IDs overlap. Ordering can still differ.</p>';
  }], ['Tuning', 'Meet both targets', 'Use the illustrative timing table. Raise the recall target or reduce the time budget.', () => range('goal', 'Minimum recall (%)', 80, 100, 95) + range('budget', 'Maximum p95 (ms)', 5, 40, 20), () => {
    const a = [[16, 88, 7], [48, 96, 15], [96, 99, 30]],
      ok = ([, r, t]) => r >= num('goal') && t <= num('budget');
    return big('Widths that pass', a.filter(ok).map(x => x[0]).join(', ') || 'None') + a.map(v => '<p>Width ' + v[0] + ' · ' + v[1] + '% · ' + v[2] + ' ms ' + (ok(v) ? '✓' : '×') + '</p>').join('') + 'Illustrative measurements.';
  }], ['Filters', 'Can three valid rows disappear?', 'Only E, C and A qualify. Start with three global results, then try prefixes of five and six.', () => range('prefix', 'Global prefix', 1, 8, 3) + check('filterFirst', 'Apply filter before taking top 3'), () => {
    const seq = scan([9, 4]).map(x => x[1]),
      pool = on('filterFirst') ? seq : seq.slice(0, num('prefix')),
      r = pool.filter(i => 'ECA'.includes(i)).slice(0, 3);
    return big('Valid rows', r.length + ' / 3') + 'Candidates · ' + pool.join(' ') + '<br>Returned · ' + (r.join(' ') || 'None') + '<p>Exact allowed order · E C A</p>';
  }], ['Shards', 'Find the global three', 'Change how many hits each shelf sends to the coordinator.', () => range('send', 'Hits per shard', 1, 3, 2) + check('same', 'All winners on one shard'), () => {
    const [a, b] = on('same') ? [[1, 2, 3], [100, 101, 102]] : [[1, 4, 7], [2, 3, 9]],
      n = num('send'),
      r = a.slice(0, n).concat(b.slice(0, n)).sort((x, y) => x - y).slice(0, 3);
    return big('Merged', r.join(', ')) + 'First shelf · ' + a.join(', ') + '<br>Second shelf · ' + b.join(', ') + '<p>' + (r.join() === '1,2,3' ? 'All three winners arrived.' : 'A winner was omitted locally. Try sending three per shelf.') + '</p>';
  }], ['Memory', 'What fits in RAM?', 'Estimate vector payload and allocated base identifiers in decimal GB. Assume four-byte IDs and twice M slots.', () => range('million', 'Millions of vectors', 1, 50, 10) + range('dims', 'Dimensions', 128, 2048, 768, 128) + range('m', 'M', 2, 64, 16, 2) + check('half', 'Two bytes per coordinate'), () => {
    const n = num('million'),
      a = n * num('dims') * (on('half') ? 2 : 4) / 1000,
      b = n * 8 * num('m') / 1000;
    return big('Subtotal', nf(a + b) + ' GB') + 'Vectors · ' + nf(a) + ' GB<br>Base slots · ' + nf(b) + ' GB<p>Add upper links, metadata, buffers and overhead.</p>';
  }], ['Rescore', 'Can full precision rescue the winner?', 'The true nearest point is number 101 in a compressed ranking. Full vectors are fetched only for the shortlist.', () => range('depth', 'Shortlist length', 10, 160, 100), () => big('Winner', num('depth') >= 101 ? 'Available' : 'Missing') + 'Rescoring can reorder candidates only after retrieval. You fetched ' + num('depth') + ' original vectors.'], ['Partitions', 'When do we cross the boundary?', 'Centers are at 0 and 10. The document at 5.1 belongs to the right list. A tie goes left here.', () => range('loc', 'Query position', 4, 6, 4.9, .1) + check('both', 'Probe both lists'), () => {
    const x = num('loc'),
      found = x > 5 || on('both');
    return big('Right document', found ? 'Found' : 'Missed') + 'Distance · ' + nf(Math.abs(x - 5.1)) + '<div class="ruler" style="background:linear-gradient(90deg,#3d5dc3 50%,#246e63 50%)"><b style="left:' + (x - 4) * 50 + '%"></b><b style="left:55%;border-color:#ffce6a"></b></div>White · query &nbsp; Gold · document<br>Zoomed interval [4, 6].';
  }], ['Revisions', 'Whose edition is it?', 'An opened pair can be returned within 14 days for July orders or 21 for October. Both rules remain valid.', () => range('day', 'Days since delivery', 1, 32, 18) + check('oct', 'October order') + check('latest', 'Always use the newest rule'), () => {
    const correct = on('oct') ? 21 : 14,
      served = on('latest') ? 21 : correct;
    return big('Served', num('day') <= served ? 'Inside' : 'Outside') + 'Applied ' + served + ' days. Correct window · ' + correct + ' days.<p>' + (served === correct ? 'The rule matches the order.' : 'Wrong edition even if the final decision happens to agree.') + '</p>';
  }], ['Diagnosis', 'Where did the target disappear?', 'Track the intended policy through the system. Change one stage at a time.', () => check('present', 'Present and eligible', true) + check('near', 'In the exact top K', true) + check('approx', 'Returned by the graph', false) + check('final', 'Sent to the writer', true), () => {
    const [name, desc] = !on('present') ? ['Collection', 'Check indexing, revision and visibility.'] : !on('near') ? ['Representation', 'Inspect the metric, compatible encoder versions and passage boundaries.'] : !on('approx') ? ['Graph search', 'Try a wider search and inspect connectivity and filters.'] : !on('final') ? ['Selection', 'Inspect merging, deduplication and trimming.'] : ['Writer', 'The target reached the prompt. Check claim support.'];
    return big('Start with', name) + desc;
  }]];
  function select(n) {
    const [, title, instructions, controls, draw] = labs[n];
    $('activity').innerHTML = '<div class="work"><div><h3>' + title + '</h3><p>' + instructions + '</p>' + controls() + '</div><div class="calc" id="answer" aria-live="polite"></div></div>';
    function render() {
      root.querySelectorAll('#activity input[type=range]').forEach(el => $(el.id + 'N').textContent = el.value);
      $('answer').innerHTML = draw();
    }
    $('activity').oninput = render;
    render();
    if (n === 0) {
      const jump = i => {
        $('step').value = i;
        render();
      };
      $('rew').onclick = () => jump(0);
      $('minus').onclick = () => jump(num('step') - 1);
      $('plus').onclick = () => jump(num('step') + 1);
      $('end').onclick = () => jump(100);
    }
  }
  return {
    names: labs.map(l => l[0]),
    select
  };
}
const course = {
  ...{
    "title": "Vector Databases and HNSW",
    "module": "genai/08-embeddings-and-vector-databases/14-hnsw-explained",
    "video": "uVEzrCp1WYI",
    "paper": "1603.09320",
    "chapters": [[0, "The answer the search engine missed"], [126, "What a vector actually represents"], [254, "Three ways to measure closeness"], [386, "Build the exact answer key"], [513, "When a full scan makes sense"], [650, "What lives in a vector database?"], [781, "How a graph gives directions"], [902, "The greedy trap"], [1022, "Why the graph has layers"], [1146, "Trace the descent"], [1265, "The three things search remembers"], [1385, "Run the base search by hand"], [1523, "When is it safe to stop?"], [1655, "How a point earns its layers"], [1785, "Insert a new policy"], [1912, "Why the closest links can be redundant"], [2041, "How the graph changes as it grows"], [2172, "Three knobs you can now explain"], [2308, "Open the Python workshop"], [2430, "Implement the search loop"], [2555, "Replay both searches"], [2684, "Build a working miniature HNSW index"], [2816, "Calculate recall without a library"], [2952, "Choose a search width with a budget"], [3092, "The filter that empties your results"], [3227, "Can we use a bridge we cannot return?"], [3359, "Run a vector query in Postgres"], [3496, "Search across shards"], [3633, "Plan memory before you buy hardware"], [3770, "Compression and a second look"], [3914, "Graphs, partitions or a full scan?"], [4048, "What happens when records change?"], [4190, "Migrate without mixing vector spaces"], [4334, "Debug a real search incident"], [4475, "Design vector search in an interview"], [4620, "The final search challenge"]],
    "jumps": [11, 3, 2, 13, 15, 22, 23, 24, 27, 28, 29, 30, 31, 33],
    "slug": "hnsw",
    "next": ["genai/04-training-fine-tuning-and-alignment/12-lora-low-rank-adaptation", "LoRA and QLoRA"]
  },
  create
};
export default function Workshop(props) {
  return createElement(SeriesWorkshop, {
    ...props,
    course
  });
}
