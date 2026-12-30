/* global document, customElements, HTMLElement, URL */
(() => {
  const tag='pruning-lab';
  if(customElements.get(tag))return;
  const css = new URL('lab.css', document.currentScript.src).href;
  const weights=[.8,-.1,.05,.4], labels=['Damage','Clean reads','Retries','Mismatch'];
  const dots=(v,w)=>v.reduce((s,x,i)=>s+x*w[i],0);
  const format=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
  const chartBar=(name,width,text,color)=>'<div class="entry"><b>'+name+'</b><div class="track"><div style="width:'+Math.max(0,Math.min(100,width))+'%;background:'+color+'"></div></div><span>'+text+'</span></div>';
  customElements.define(tag,class extends HTMLElement{
    connectedCallback(){
      if(this.shadowRoot)return;
      const root=this.attachShadow({mode:'open'});
      root.innerHTML=`
        <link rel="stylesheet">
        <main>
          <div class="eyebrow">BACKENDROADMAP &nbsp; / &nbsp; PRUNING AND SPARSITY</div>
          <h2>Which wires can you cut?</h2>
          <div class="buttons tabs" role="group" aria-label="Experiments">
            <button data-tab="wires">Connections</button><button data-tab="storage">Storage</button>
            <button data-tab="timing">Timing</button><button id="reset">Reset all</button>
          </div>
          <section id="wires">
            <p>Keep two connections. Can you preserve the inspection decision on a parcel with ten retries?</p>
            <div class="buttons tabs" role="group" aria-label="Pruning rule">
              <button data-mode="dense">Dense</button><button data-mode="mag">Magnitude</button>
              <button data-mode="wanda">Wanda</button><button data-mode="manual">Manual</button>
            </div>
            <div class="pair">
              <label>Test retries <output id="rv"></output><input id="retries" type="range" min="0" max="20" value="10"></label>
              <label>Threshold <output id="tv"></output><input id="threshold" type="range" min="0.5" max="2" value="1.25" step="0.05"></label>
            </div>
            <label>Calibration sample for Wanda
              <select id="sample"><option value="usual">Original · 6 and 8 retries</option><option value="quiet">Quiet · 0 and 2 retries</option></select>
            </label>
            <div class="chart">
              <div class="wire heading"><b>Switch</b><span>Input</span><span>Weight</span><span>Product</span></div>
              <div id="wireList"></div>
              <div id="scores"></div>
            </div>
            <div id="result" class="result" aria-live="polite"></div>
            <details><summary>Why did this mask win?</summary>
              <pre id="ranks"></pre>
              <p>Magnitude keeps the two largest absolute weights. Wanda multiplies each magnitude by its input column’s length across the two calibration parcels. The test parcel never sets its own mask.</p>
              <p>Switch any wire to try your own mask. A score equal to the threshold counts as inspect. The original route is a reference prediction, not a human label.</p>
            </details>
          </section>
          <section id="storage" hidden>
            <p>How many bytes do you save once the machine knows where each survivor belongs?</p>
            <div class="buttons tabs" role="group" aria-label="Square matrix presets"><button data-side="4">Tiny 4 × 4</button><button data-side="128">128 × 128</button><button data-side="1024">1,024 × 1,024</button></div>
            <div class="pair">
              <label>Sparsity <output id="sval"></output><input type="range" id="zeros" min="0" max="100" step="1" value="75"></label>
              <label>Bytes per index<select id="idx"><option value="4">4 bytes</option><option value="2">2 bytes</option></select></label>
            </div>
            <div class="chart" id="sizes"></div>
            <div class="result" id="bytes" aria-live="polite"></div>
            <details><summary>Read the storage ledger</summary><pre id="ledger"></pre>
              <p>Each value uses two bytes. Compressed sparse row (CSR) stores a column index per survivor and a pointer per row plus a final offset. Requested sparsity rounds to a whole number of entries. The chosen unsigned index width must fit the final offset.</p>
              <p>Headers, alignment and runtime copies are excluded. At 50% sparsity a compatible two-out-of-four layout can use a different encoding. The pattern must be checked within every four positions.</p>
            </details>
          </section>
          <section id="timing" hidden>
            <p>Start with a 100 ms request. Change the share of work that reaches a faster kernel.</p>
            <div class="buttons"><button id="opening">Opening puzzle</button><button id="eligible">60% eligible</button><button id="erase">Erase the gain</button></div>
            <div class="pair">
              <label>Eligible share <output id="ev"></output><input type="range" id="share" min="0" max="100" value="2"></label>
              <label>Local speedup <output id="kv"></output><input type="range" id="speed" min="1" max="5" value="2" step="0.1"></label>
            </div>
            <label>Extra work per request <output id="ov"></output><input type="range" id="extra" min="0" max="60" value="0"></label>
            <div class="chart" id="times"></div>
            <div class="result" id="runtime" aria-live="polite"></div>
            <details><summary>Follow the milliseconds</summary><pre id="work"></pre>
              <p>This is a serial timing estimate. It assumes no overlap, queueing or change to unrelated work. Count a one-time packing step at startup separately. Use a profiler to measure the real kernel and eligible share.</p>
            </details>
          </section>
        </main>`;
      const $=id=>root.getElementById(id);
      const read=id=>Number($(id).value);
      root.querySelector('link').href=css;
      const group=(attr,fn)=>{
        const buttons=root.querySelectorAll('[data-'+attr+']');
        for(const btn of buttons)btn.onclick=()=>fn(btn.dataset[attr]);
        return v=>{for(const btn of buttons)btn.setAttribute('aria-pressed',String(v===btn.dataset[attr]));};
      };
      const selectTab=group('tab',id=>{
        for(const section of root.querySelectorAll('section'))section.hidden=section.id!==id;
        selectTab(id);
      });
      selectTab('wires');
      let mode='dense',mask=[1,1,1,1],side=4;
      $('wireList').innerHTML=labels.map((name,i)=>'<div class="wire"><button id="wire'+i+'">'+name+'</button><span id="x'+i+'"></span><span>'+weights[i].toFixed(2)+'</span><span id="prod'+i+'"></span></div>').join('');
      const selectMode=group('mode',m=>{mode=m;wires();});
      function wires(){
        const n=read('retries'),target=read('threshold'),quiet=$('sample').value==='quiet';
        const x=[1,2,n,1],norm=[Math.sqrt(2),Math.sqrt(8),quiet?2:10,1];
        const magnitude=weights.map(Math.abs),wanda=magnitude.map((v,i)=>v*norm[i]);
        const ranking=mode==='wanda'?wanda:magnitude;
        if(mode==='dense')mask=[1,1,1,1];
        if(mode==='mag'||mode==='wanda'){
          const kept=[0,1,2,3].sort((a,b)=>ranking[b]-ranking[a]).slice(0,2);
          mask=weights.map((_,i)=>Number(kept.includes(i)));
        }
        selectMode(mode);
        const score=dots(weights,x.map((v,i)=>v*mask[i])),ref=dots(weights,x);
        $('rv').textContent=n;
        $('tv').textContent=target.toFixed(2);
        for(let i=0;i<4;i++){
          $('wire'+i).setAttribute('aria-pressed',String(!!mask[i]));
          $('x'+i).textContent=x[i];
          $('prod'+i).textContent=mask[i]?(x[i]*weights[i]).toFixed(2):'off';
        }
        const max=Math.max(2,score,ref);
        $('scores').innerHTML=chartBar('Dense',ref/max*100,ref.toFixed(2),'#64e4c4')+chartBar('Current',score/max*100,score.toFixed(2),'#ffca68');
        const action=v=>v+1e-10>=target?'Inspect':'Pass';
        $('result').textContent=action(score)+' · '+score.toFixed(2)+' · '+25*(4-mask.reduce((a,b)=>a+b))+'% sparse · Dense route: '+action(ref);
        $('ranks').textContent='Feature       Size   Norm   Wanda\n'+labels.map((v,i)=>v.padEnd(13)+magnitude[i].toFixed(2).padStart(5)+norm[i].toFixed(2).padStart(7)+wanda[i].toFixed(3).padStart(8)).join('\n')+'\n\nMask ['+mask.join(', ')+']';
      }
      for(let i=0;i<4;i++)$('wire'+i).onclick=()=>{mode='manual';mask[i]=1-mask[i];wires();};
      $('retries').oninput=$('threshold').oninput=wires;
      $('sample').onchange=()=>{mode='wanda';wires();};
      const selectSize=group('side',v=>{side=+v;storage();});
      function storage(){
        selectSize(String(side));
        const count=side*side,kept=Math.round(count*(100-read('zeros'))/100),idx=read('idx');
        const dense=count*2,csr=kept*(2+idx)+(side+1)*idx;
        const fits=kept<2**(idx*8),max=Math.max(dense,csr);
        $('sval').textContent=read('zeros')+'%';
        $('sizes').innerHTML=chartBar('Dense',100*dense/max,format(dense)+' B','#64e4c4')+chartBar('CSR',100*csr/max,fits?format(csr)+' B':'Overflow','#ffca68');
        $('bytes').textContent=format(kept)+' nonzeros · '+(fits?(dense===csr?'Same payload':format(Math.abs(dense-csr))+' bytes '+(csr>dense?'larger':'smaller')+' with CSR'):'The final offset exceeds 65,535. Use 4-byte indices.');
        $('ledger').textContent='Actual sparsity '+format((1-kept/count)*100)+'%\nValues     '+format(2*kept)+' B\nColumns    '+format(idx*kept)+' B\nPointers   '+format(idx*(side+1))+' B\n'+(fits?'Total      '+format(csr)+' B':'Invalid pointer width');
      }
      $('zeros').oninput=$('idx').onchange=storage;
      function timing(){
        const f=read('share'),s=read('speed'),o=read('extra'),total=100-f+f/s+o,ratio=100/total,max=Math.max(100,total);
        $('ev').textContent=f+'%';$('kv').textContent=s.toFixed(1)+'×';$('ov').textContent=o+' ms';
        $('times').innerHTML=chartBar('Baseline',10000/max,'100 ms','#64e4c4')+chartBar('New',100*total/max,format(total)+' ms','#ffca68');
        $('runtime').textContent=format(total)+' ms · '+ratio.toFixed(2)+'× speedup · '+format(Math.abs(total-100))+' ms '+(total>100?'extra':'saved');
        $('work').textContent='Unchanged   '+(100-f)+' ms\nKernel      '+f+' ÷ '+s+' = '+format(f/s)+' ms\nExtra       '+o+' ms\nTotal       '+format(total)+' ms\nBreak-even overhead '+format(f-f/s)+' ms';
      }
      for(const id of ['share','speed','extra'])$(id).oninput=timing;
      for(const [id,share,extra] of [['opening',2,0],['eligible',60,0],['erase',60,30]])$(id).onclick=()=>{
        $('share').value=share;$('speed').value=2;$('extra').value=extra;timing();
      };
      $('reset').onclick=()=>{
        for(const el of root.querySelectorAll('input'))el.value=el.defaultValue;
        for(const el of root.querySelectorAll('select'))el.selectedIndex=0;
        mode='dense';side=4;wires();storage();timing();
      };
      wires();storage();timing();
    }
  });
})();
