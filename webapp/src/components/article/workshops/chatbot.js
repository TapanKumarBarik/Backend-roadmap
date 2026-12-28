import { createElement } from 'react';
import SeriesWorkshop from '../SeriesWorkshop.jsx';
function create(root) {
  const $ = id => root.getElementById(id);
  function bars(names, weights) {
    return names.map((t, i) => `<div class="track"><span>${t}</span><div><i style="width:${100 * weights[i]}%"></i></div><em>${(weights[i] * 100).toFixed(1)}%</em></div>`).join('');
  }
  function range(id, name, min, max, start, step = 1) {
    return `<label for="${id}">${name}<output id="${id}N">${start}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${start}">`;
  }
  const num = id => Number($(id).value);
  const check = (id, name, value = false) => '<label class="switch"><input type="checkbox" id="' + id + '" ' + (value ? 'checked' : '') + '>' + name + '</label>';
  const on = id => $(id).checked;
  const result = (value, text) => '<h3><strong>' + value + '</strong></h3><p>' + text + '</p>';
  const labs = [['Capacity', 'How many streams are open?', 'Assume a steady flow and fixed per-stream speed. Ignore prefill and queueing for this first estimate.', () => range('rps', 'Turns per second', 1, 90, 30) + range('tokens', 'Output tokens', 40, 600, 120, 20) + range('speed', 'Tokens/s per stream', 10, 100, 40, 5) + range('slots', 'Slots per replica', 4, 64, 16, 4), () => {
    const duration = num('tokens') / num('speed'),
      active = num('rps') * duration;
    return result(Math.ceil(active / num('slots')) + ' replicas', duration.toFixed(2) + ' s × ' + num('rps') + ' turns/s = ' + active.toFixed(2) + ' active streams on average. Round up after dividing by slots. Load-test before sizing a fleet.') + bars(['Busy'], [active / (Math.ceil(active / num('slots')) * num('slots'))]);
  }], ['First token', 'Where does the delay come from?', 'Separate time to first token from the time spent streaming 119 more tokens at 40 tokens per second.', () => range('wait', 'Queue (ms)', 0, 1500, 160, 20) + range('search', 'Search (ms)', 0, 500, 120, 10) + range('prefill', 'Model through first token (ms)', 50, 1000, 320, 10), () => {
    const t = 60 + num('wait') + num('search') + num('prefill');
    return result(t + ' ms to first token', 'Includes 60 ms of network time. Last token at ' + (t + 2975) + ' ms. These stages run in sequence.') + bars(['Queue', 'Search', 'Model', 'Network'], [num('wait'), num('search'), num('prefill'), 60].map(x => x / t));
  }], ['Context', 'Does the source fit?', 'Keep 400 system and question tokens, save space for the answer, then add whole 300-token passages.', () => range('history', 'History tokens', 0, 3600, 2200, 100) + range('reserve', 'Answer reserve', 256, 1024, 512, 128) + range('docs', 'Eligible passages', 0, 8, 6), () => {
    const room = 4096 - 400 - num('history') - num('reserve'),
      n = Math.max(0, Math.min(num('docs'), Math.floor(room / 300)));
    return result(n + ' passages', room < 0 ? 'Shorten history by at least ' + -room + ' tokens just to fit the fixed parts.' : room + ' tokens available. ' + (room - n * 300) + ' remain after retrieval. ' + (n ? 'Check that the answer is supported.' : 'Defer policy questions.'));
  }], ['Evidence', 'Which return window applies?', 'A customer returns a book on day 17. The purchase edition allows 14 days. The new edition allows 21.', () => range('day', 'Day of return', 1, 30, 17) + check('current', 'Use latest edition') + check('lost', 'Purchase edition missing'), () => {
    const days = on('current') ? 21 : 14;
    return on('lost') && !on('current') ? result('Review required', 'Ask support to locate the purchase policy.') : result(num('day') <= days ? 'Inside' : 'Outside', 'Used ' + days + ' days. ' + (on('current') ? 'Wrong edition even if the decision agrees.' : 'The receipt selects the correct edition.'));
  }], ['Backlog', 'Can the queue recover?', 'Start empty and hold traffic constant for a minute. Then drop to 10 requests per second.', () => range('arr', 'Arrivals/s', 10, 80, 30) + range('cap', 'Completions/s', 10, 80, 25), () => {
    const n = 60 * Math.max(0, num('arr') - num('cap')),
      drain = num('cap') - 10;
    return result(n + ' waiting', !n ? 'No sustained overload in this model.' : drain ? 'Spare capacity after the burst is ' + drain + '/s. Drain time is ' + (n / drain).toFixed(1) + ' seconds.' : 'No spare capacity. The queue cannot drain.');
  }], ['Retries', 'What happens after a timeout?', 'Each layer can retry once. Inspect the worst case if the original work keeps running.', () => range('layers', 'Retrying layers', 0, 4, 2) + range('jobs', 'Logical turns/s', 1, 80, 30) + check('key', 'Coalesce all duplicates at admission'), () => {
    const n = 2 ** num('layers') * num('jobs');
    return result((on('key') ? num('jobs') : n) + ' model starts/s', 'Up to ' + n + ' attempts/s reach admission. ' + (on('key') ? 'Assumes one atomic claim per turn and a retained result.' : 'Give one layer ownership of retries and enforce a deadline.'));
  }], ['Replay', 'What should the second request see?', 'The first request finished. Replay the same turn ID with a different payload or under another authenticated tenant.', () => check('different', 'Different tenant') + check('changed', 'Changed message') + check('stored', 'Receipt still retained', true), () => {
    return on('different') || !on('stored') ? result('New claim', 'No matching receipt in this scope. A late retry after expiry can repeat work.') : on('changed') ? result('Conflict', 'Reuse requires the same payload.') : result('Replay', 'Return the stored answer and avoid another model call.');
  }], ['Cache', 'Can this answer be reused?', 'A cached answer depends on the user’s access and on the exact policy, model and prompt versions.', () => check('scope', 'Same access scope', true) + check('revision', 'Same policy edition') + check('version', 'Same prompt and model', true) + check('question', 'Same question and history', true), () => {
    const misses = ['scope', 'revision', 'version', 'question'].filter(id => !on(id));
    return result(misses.length ? 'Recompute' : 'Eligible for reuse', misses.length ? 'Mismatch in ' + misses.join(', ') + '.' : 'Also verify current authorization and expiry at read time.');
  }], ['Stream', 'Where should delivery resume?', 'Events carry consecutive IDs starting at 1. Simulate a disconnect after the client has committed a prefix.', () => range('ack', 'Last committed event', 0, 20, 8) + range('old', 'Earliest retained event', 1, 20, 5), () => {
    const next = num('ack') + 1;
    return next > 20 ? result('Complete', 'All 20 events were committed.') : next < num('old') ? result('Fetch a snapshot', 'The log is missing ' + (num('old') - next) + ' required events.') : result('Resume at ' + next, 21 - next + ' events left. Discard duplicate IDs on the client.');
  }], ['Cost', 'What changes the bill?', 'Use fictional prices of $2 per million input tokens and $8 per million output tokens. A full answer hit skips both.', () => range('volume', 'Daily turns (thousands)', 1, 200, 50) + range('input', 'Input tokens', 200, 4000, 1600, 100) + range('out', 'Output tokens', 50, 800, 200, 50) + range('hit', 'Answer cache hits (%)', 0, 90, 20, 5), () => {
    const n = num('volume') * 1000 * (1 - num('hit') / 100),
      a = n * num('input') * 2e-6,
      b = n * num('out') * 8e-6;
    return result('$' + (a + b).toFixed(2) + ' per day', 'Input $' + a.toFixed(2) + ' and output $' + b.toFixed(2) + '. Excludes retrieval, retries and hosting.') + bars(['Input', 'Output'], [a / (a + b), b / (a + b)]);
  }], ['Evaluation', 'Which stage loses answers?', 'Start with 100 answerable tickets and conditional success rates. Treat each stage as necessary.', () => range('fetch', 'Evidence found (%)', 0, 100, 90) + range('keep', 'Kept given found (%)', 0, 100, 80) + range('support', 'Supported given kept (%)', 0, 100, 75), () => {
    const a = num('fetch'),
      b = a * num('keep') / 100,
      c = b * num('support') / 100;
    return result(c.toFixed(2) + ' expected successes', 'Inspect the largest drop. Review unanswerable requests separately.') + bars(['Found', 'Kept', 'Correct'], [a / 100, b / 100, c / 100]);
  }], ['Release', 'Is the new version ready?', 'Use a sample release policy with three independent gates. Test what happens when speed improves but access isolation fails.', () => range('p95', 'First token p95 (ms)', 200, 2000, 700, 50) + range('quality', 'Grounded answers (%)', 50, 100, 92) + check('leak', 'A cross-tenant answer appeared'), () => {
    const failed = [on('leak') ? 'isolation' : '', num('quality') < 90 ? 'quality' : '', num('p95') > 800 ? 'latency' : ''].filter(Boolean);
    return result(failed.length ? 'Hold release' : 'Canary eligible', failed.length ? 'Failed gates: ' + failed.join(', ') + '.' : 'Meets 90% support, 800 ms p95 and zero observed leaks. Monitor a small cohort before expanding.');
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
  }
  return {
    names: labs.map(l => l[0]),
    select
  };
}
const course = {
  ...{
    "title": "Design an AI Chatbot at Scale",
    "module": "system-design/20-ai-and-genai-system-design/01-llm-application-architecture",
    "video": "EsNLOrR1Vsc",
    "paper": "2005.11401",
    "chapters": [[0, "A demo chatbot is twenty lines of code. What does production need?"], [13, "Demo vs production"], [40, "Client and orchestration layer"], [63, "Prompt construction + retrieval"], [86, "Model gateway"], [110, "Post-processing and storage"], [132, "Stateless model, stateful app"], [159, "Example: FastAPI + Azure OpenAI assistant"], [195, "Recap + interview questions"], [237, "Free notes + what's next"]],
    "jumps": [4, 2, 3, 3, 4, 4, 6, 6, 2, 4, 8, 8],
    "slug": "chatbot",
    "next": ["genai/09-retrieval-augmented-generation/00-why-rag-exists", "Revisit RAG"],
    "alternate": {
      "3y4OiIC7cDg": [287, 287, 710, 2888, 64, 64, 710, 3095, 64, 287, 2670, 2670]
    }
  },
  create
};
export default function Workshop(props) {
  return createElement(SeriesWorkshop, {
    ...props,
    course
  });
}
