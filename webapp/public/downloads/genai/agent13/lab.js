/* global document */
(() => {
  const by = id => document.getElementById(id);
  const set = (id, txt) => { by(id).textContent = txt; };
  const money = n => '₹' + n.toLocaleString('en-IN');
  let facts, trace, status, reason, reads;
  function menu() {
    const opts = [];
    if (!facts.rate) opts.push('search');
    else if (!facts.total) opts.push('quote');
    if (!facts.terms) opts.push('policy');
    return opts.length ? opts : ['finish'];
  }
  function paint() {
    set('count', 'Decisions accepted   ' + trace.length + ' / 4');
    set('outcome', status || (trace.length ? 'Collecting evidence' : 'Ready to plan'));
    by('path').replaceChildren(...trace.map((name, i) => {
      const li = document.createElement('li');
      li.textContent = (i + 1) + ' ' + name;
      return li;
    }));
    set('menu', status ? 'Stopped' : menu().join('  /  '));
    for (const key of ['rate','total']) set(key, facts[key] ? money(facts[key]) : '—');
    set('terms', facts.terms || '—');
    set('reads', reads);
    set('reason', reason);
    by('run').disabled = by('step').disabled = !!status;
  }
  function restart() {
    facts = {}; trace = []; status = ''; reads = 0;
    reason = 'Predict the first action, then press Step.';
    paint();
  }
  function step() {
    const opts = menu();
    const palm = by('hotel').value === 'Palm';
    const fault = by('fault').selectedIndex;
    const action = fault === 1 ? 'finish' : opts[by('order').selectedIndex ? opts.length - 1 : 0];
    if (!opts.includes(action)) {
      status = 'Invalid choice';
      reason = 'Finish is outside the current menu. No action ran.';
    } else {
      trace.push(action);
      if (action === 'search') {
        reads = fault === 3 ? 2 : 1;
        facts.rate = palm ? 2200 : 1800;
        reason = reads === 2 ? 'The first read timed out. The retry succeeded.' : 'Rate found. Quote is now legal.';
      } else if (action === 'quote') {
        facts.total = facts.rate * Number(by('nights').value) + 600;
        reason = money(facts.rate) + ' × ' + by('nights').value + ' + ₹600 = ' + money(facts.total);
      } else if (action === 'policy') {
        if (fault === 2) {
          status = 'Missing evidence';
          reason = 'No matching policy. A draft requires terms.';
        } else {
          facts.terms = palm ? 'P1 · Cancel free 48 hours ahead.' : 'F1 · No refund.';
          reason = 'Evidence belongs to ' + by('hotel').value + '.';
        }
      } else {
        const left = Number(by('budget').value) - facts.total;
        status = left < 0 ? 'Over budget' : 'Draft ready';
        reason = left < 0 ? money(-left) + ' over. No approval possible.' : money(left) + ' left. No booking made.';
      }
    }
    paint();
  }
  by('settings').addEventListener('input',restart);
  by('settings').onsubmit = e => { e.preventDefault(); if (!status) step(); };
  by('run').onclick = () => {
    if (by('settings').reportValidity()) for (let i=0; i<4 && !status; i++) step();
  };
  by('reset').onclick = restart;
  by('load').oninput = () => {
    const n = Number(by('load').value);
    set('traffic', n);
    set('cost', n * 4 + ' model calls/s before the shortcut → ' + n * 1.5 + ' calls/s on average after it.');
  };
  by('load').oninput();
  restart();
})();