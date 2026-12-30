/* global document, customElements, HTMLElement, URL */
(() => {
  const tag = 'quantization-lab';
  if (customElements.get(tag)) return;
  const css = new URL('lab.css', document.currentScript.src).href;
  const round = x => {
    const floor = Math.floor(x);
    return Math.abs(x - floor - .5) < 1e-10 ? floor + Math.abs(floor % 2) : Math.round(x);
  };
  const quant = (x,limit,bits) => {
    const m = 2 ** (bits-1)-1, step=limit/m;
    const q = Math.min(m,Math.max(-m,round(x/step)));
    return {q,step,value:q*step};
  };
  const fmt = (v,n=6) => String(+v.toFixed(n));
  const bar = (name,num,max,text) => '<div class="entry"><b>'+name+'</b><div class="track"><div style="width:'+Math.min(100,100*num/max)+'%"></div></div><span>'+text+'</span></div>';
  customElements.define(tag,class extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({mode:'open'});
      root.innerHTML = `
      <link rel="stylesheet">
      <main>
        <div class="eyebrow">BACKENDROADMAP &nbsp; / &nbsp; QUANTIZATION</div>
        <h2>Where did the signal go?</h2>
        <div class="buttons tabs" role="group" aria-label="Experiment">
          <button data-tab="ruler">Ruler</button><button data-tab="ticket">Ticket</button>
          <button data-tab="memory">Memory</button><button id="reset">Reset</button>
        </div>
        <section id="ruler">
          <p>Move the weight past 0.70. How far does its INT4 neighbor jump?</p>
          <div class="pair">
          <label>Weight <output id="xv"></output><input id="x" type="range" min="-2" max="2" value="0.73" step="0.01"></label>
          <label>Magnitude <output id="mv"></output><input id="m" type="range" min="0.1" max="7" value="1.4" step="0.1"></label></div>
          <div class="buttons"><button data-set="0.69,1.4">0.69</button><button data-set="0.71,1.4">0.71</button>
          <button data-set="0.04,1.4">Tiny weight</button><button data-set="0.73,7">Outlier</button>
          <button data-set="2,1.4">Clip</button></div>
          <div class="chart" id="grid"></div>
          <div class="result" id="value" aria-live="polite"></div>
          <details><summary>Show both calculations</summary><pre id="calc"></pre>
          Signed symmetric grid, nearest even at ties, ideal scales. The most negative code is unused. The moving dot stops at the axis edge when the input clips.</details>
        </section>
        <section id="ticket" hidden>
          <p>One feature counts repeated failures. When does a request miss human review?</p>
          <div class="pair">
          <label>Failures <output id="fv"></output><input id="f" type="range" min="0" max="20" value="10"></label>
          <label>Review threshold <output id="tv"></output><input id="t" type="range" min="0.4" max="1.4" step="0.01" value="0.8"></label></div>
          <div class="buttons"><button data-n="0">0 failures</button><button data-n="5">5 failures</button><button data-n="6">6 failures</button><button data-n="10">10 failures</button></div>
          <div class="chart" id="scores"></div><div id="verdict" class="result" aria-live="polite"></div>
          <details><summary>Trace each product</summary><pre id="products"></pre>
          Synthetic example. A score at or above the threshold requests a review. All formats use the same inputs.</details>
        </section>
        <section id="memory" hidden>
          <p>Try two chats with 12,288 tokens each. Does the 8 GB device have room?</p>
          <div class="pair">
          <label>Weight format<select id="bits"><option value="4">INT4</option><option value="8">INT8</option><option value="16">FP16</option><option value="32">FP32</option></select></label>
          <label>Group size<select id="group"><option>128</option><option>64</option><option>32</option></select></label>
          <label>Tokens per chat <output id="lv"></output><input id="l" type="range" min="0" max="32768" value="16384" step="1024"></label>
          <label>Chats <output id="cv"></output><input id="c" type="range" min="1" max="4" value="1"></label></div>
          <div class="buttons"><button data-l="16384,1">Shorter</button><button data-l="24576,1">Longer</button><button data-l="12288,2">Two chats</button></div>
          <div class="chart" id="gb"></div><div id="total" class="result" aria-live="polite"></div>
          <details><summary>Check model assumptions</summary><pre id="ledger"></pre>
          Decimal GB. Full attention, no shared prefixes or paging overhead. One FP16 scale per integer group. Real loading peaks, workspace and cache allocation depend on the runtime.</details>
        </section>
      </main>`;
      const $=id=>root.getElementById(id), num=id=>+$(id).value;
      root.querySelector('link').href=css;
      const update=()=>{
        for (const id of ['x','m','f','t','l','c']) $(id+'v').textContent=num(id).toLocaleString('en-US');
        const x=num('x'), m=num('m'), a=quant(x,m,4), b=quant(x,m,8);
        const pos=v=>50+46*Math.min(1,Math.max(-1,v/m));
        $('grid').innerHTML='<strong>INT4 · 15 usable ticks</strong><div class="axis">'+
          Array.from({length:15},(_,i)=>'<i class="'+(a.q===i-7?'active':'')+'" style="left:'+pos(m*(i-7)/7)+'%"></i>').join('')+
          '<em style="left:'+pos(x)+'%"></em></div><div class="keys"><span>−'+m+'</span><span>0</span><span>+'+m+'</span></div>'+
          '<p>● Input '+x+' &nbsp; <strong>▌ Decoded '+fmt(a.value)+'</strong></p>';
        $('value').textContent=(Math.abs(x)>m?'Clipping at the endpoint. ':'')+'INT4 code '+a.q+' → '+fmt(a.value)+' · INT8 code '+b.q+' → '+fmt(b.value);
        $('calc').textContent=[a,b].map((r,i)=>(i?'INT8':'INT4')+' step = '+fmt(r.step,9)+'\n'+fmt(x/r.step)+' steps → code '+r.q+'\nSigned error = '+fmt(r.value-x,9)).join('\n\n');
        const inputs=[0,1,num('f'),1], weights=[-1.4,-.16,.04,.73];
        const products=[0,8,4].map(bits=>weights.map((w,i)=>inputs[i]*(bits?quant(w,1.4,bits).value:w)));
        const labels=['Reference','INT8','INT4'], scores=products.map(row=>row.reduce((s,v)=>s+v,0));
        $('scores').innerHTML=scores.map((s,i)=>bar(labels[i],s,1.5,fmt(s,5))).join('');
        $('verdict').textContent=scores.map((s,i)=>labels[i]+(s+1e-10>=num('t')?' reviews':' skips')).join(' · ');
        $('products').textContent=products.map((row,i)=>labels[i]+'\n'+row.map(v=>fmt(v)).join(' + ')+' = '+fmt(scores[i])).join('\n\n');
        const bits=num('bits'), meta=bits<16?16/num('group'):0, cache=131072*num('l')*num('c')/1e9, sum=bits+meta+cache+1;
        $('group').disabled=bits>=16;
        $('gb').innerHTML=[bits,meta,cache,1].map((v,i)=>bar(['Weights','Scales','KV cache','Reserve'][i],v,Math.max(8,bits,cache),fmt(v,3)+' GB')).join('');
        $('total').textContent=sum.toFixed(3)+' GB · '+Math.abs(8-sum).toFixed(3)+' GB '+(sum>8?'over budget':'free');
        $('ledger').textContent='8B weights × '+bits+' bits / 8\nScales = '+meta+' GB\nKV = 2 × 32 × 8 × 128 × 2 bytes\n   × '+num('l')+' tokens × '+num('c')+' chats\nOther buffers = 1 GB';
      };
      const tabs=root.querySelectorAll('[data-tab]');
      function show(id) {
        for(const btn of tabs) {
          const active=btn.dataset.tab===id;
          btn.setAttribute('aria-pressed',String(active));
          $(btn.dataset.tab).hidden=!active;
        }
      }
      for(const btn of tabs) btn.onclick=()=>show(btn.dataset.tab);
      root.querySelectorAll('[data-set],[data-n],[data-l]').forEach(btn=>{
        btn.onclick=()=>{
          const {set,n,l}=btn.dataset;
          if(set) [$('x').value,$('m').value]=set.split(',');
          if(n) $('f').value=n;
          if(l) [$('l').value,$('c').value]=l.split(',');
          update();
        };
      });
      $('reset').onclick=()=>{
        root.querySelectorAll('input').forEach(el=>{el.value=el.defaultValue;});
        root.querySelectorAll('select').forEach(el=>{el.selectedIndex=0;});
        update();
      };
      root.addEventListener('input',update);
      show('ruler');
      update();
    }
  });
})();
