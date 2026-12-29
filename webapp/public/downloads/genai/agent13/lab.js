/* global document, customElements, HTMLElement, URL */
(() => {
  if (customElements.get('trip-agent-lab')) return;
  const css = new URL('lab.css', document.currentScript.src).href;

  function setup(root) {
    const by = id => root.getElementById(id);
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
  }

  customElements.define('trip-agent-lab', class extends HTMLElement {
    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = css;
      root.innerHTML = `
<main>
<p class="k">GOA &nbsp; / &nbsp; PLANNING SIMULATOR</p>
<h1>Can Maya afford this trip?</h1>
<p id="desc">Step through a Python agent’s decisions. Each stay includes one ₹600 pickup. Prices are fictional and no booking is made.</p>
<section class="grid"><form id="settings">
<h2>Trip request</h2>
<label>Hotel<select id="hotel"><option value="Palm">Palm · ₹2,200 / night</option><option value="Fort">Fort · ₹1,800 / night</option></select></label>
<div class="pair"><label>Nights<input id="nights" type="number" required min="1" max="14" value="2"></label><label>Budget (₹)<input id="budget" required type="number" min="0" max="100000" value="5000"></label></div>
<label>Planner<select id="order"><option>First available</option><option>Reverse order</option></select></label>
<label>Inject a fault<select id="fault"><option>None</option><option>Early finish</option><option>Missing policy</option><option>First read times out</option></select></label>
<div class="buttons"><button id="step">Step →</button><button id="run" type="button">Run all</button><button id="reset" type="button">Reset</button></div>
</form>
<article aria-live="polite">
<p class="k" id="count"></p><h2 id="outcome"></h2>
<ol id="path"></ol>
<p class="k">ALLOWED NEXT</p><div id="menu"></div>
<dl><dt>Rate per night</dt><dd id="rate"></dd><dt>Hotel + pickup</dt><dd id="total"></dd><dt>Policy evidence</dt><dd id="terms"></dd><dt>Supplier reads</dt><dd id="reads"></dd></dl>
<p id="reason"></p>
</article></section>
<section class="exercise"><h2>Predict, then run</h2>
<details><summary>01 &nbsp; Change the budget to ₹4,999. What changes?</summary>The total stays ₹5,000 for two nights at Palm. The result changes to over budget. Equality is allowed.</details>
<details><summary>02 &nbsp; Choose reverse order. Does the quote change?</summary>Policy comes first. Both routes still use the same rate and one pickup. Check the evidence label too.</details>
<details><summary>03 &nbsp; Inject an early finish. Does search run?</summary>No. The menu check rejects the proposal before any tool call. Try a timeout instead and compare logical actions with supplier reads.</details>
<details><summary>04 &nbsp; Can a missed document become a cheap draft?</summary>Missing policy stops the run. A document from a different hotel cannot fill this gap.</details>
</section>
<section class="exercise"><h2>Scale the experiment</h2>
<label>Trips per second <output id="traffic"></output><input type="range" id="load" min="1" max="100" value="30"></label>
<p>Assume successful runs and an even split between both routes. Choose directly when the menu has one option.</p>
<b id="cost"></b>
</section>
<small>Browser simulation · No model or network required. Changing an input starts a fresh run. Reset keeps your selected inputs.</small>
</main>`;
      root.prepend(style);
      setup(root);
    }
  });
})();
