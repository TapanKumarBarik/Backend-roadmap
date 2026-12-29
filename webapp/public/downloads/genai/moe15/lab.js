/* global document, customElements, HTMLElement, URL */
(() => {
  const tag = 'moe-routing-lab';
  if (customElements.get(tag)) return;
  const css = new URL('lab.css',document.currentScript.src).href;
  customElements.define(tag, class extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({mode:'open'});
      root.innerHTML = `
      <link rel="stylesheet">
      <main>
        <div class="eyebrow">BACKENDROADMAP &nbsp; / &nbsp; MIXTURE OF EXPERTS</div>
        <h2>Follow one token</h2>
        <div class="buttons tabs"><button id="router">Router</button><button id="capacity">Capacity</button><button id="memory">Memory</button><button id="reset">Reset</button></div>
        <section id="route">
          <p>Keep x at 1 and move y from 2 to 2.01. Which expert loses its seat?</p>
          <div class="buttons"><button id="river">Original</button><button id="loan">New context</button><button id="tie">Tie</button><button id="cross">Cross by 0.01</button></div>
          <div class="pair">
            <label>Input x<input type="number" step="0.01" min="-10" max="10" value="2" id="x"></label>
            <label>Input y<input type="number" step="0.01" min="-10" max="10" value="1" id="y"></label>
            <label>Winners<select id="k"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label>
            <label>Weight rule<select id="rule"><option value="local">Selected only</option><option value="full">Full softmax</option></select></label>
          </div>
          <div id="paths" class="chart"></div>
          <div role="status" class="result" id="mix"></div>
          <p id="note"></p>
          <details><summary>Check the arithmetic</summary>
            <p>Scores in order are x, y, y − x and 0. Ties go to the earlier letter. Subtract the largest logit before exponentiating.</p>
            <p>Apply ReLU to each coordinate below, replacing negative numbers with zero. C and D extend the example in chapter 6.</p>
            <pre>A   (x + y, y − x)
B   (x − 2y, x + 2y)
C   (y, x)
D   (x − y, x + y)</pre><p id="math"></p>
          </details>
        </section>
        <section id="queues" hidden>
          <p>Four tokens have two tickets each. The rows show arrival order. An outlined ticket marked × exceeds the limit.</p>
          <div class="pair"><label>Batch<select id="batch"><option value="0">Original</option><option value="1">Skewed</option><option value="2">Balanced</option><option value="3">Reordered</option></select></label><label>Slots per expert<select id="cap"><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label></div>
          <div id="queuesView" class="chart"></div>
          <div class="result" id="counts" role="status"></div>
          <p id="drop"></p><p>Try Reordered at capacity 2. The same number of routes overflow, but every token keeps an update. In this simulation the first arrivals win.</p>
        </section>
        <section id="sizes" hidden>
          <p>Separate the cost of storing weights from how many experts receive at least one visit.</p>
          <div class="pair"><label>Weights (billions)<input id="params" value="671" min="1" max="10000" type="number"></label><label>Bits per weight<select id="bits"><option>4</option><option>8</option><option selected>16</option><option>32</option></select></label></div>
          <div class="result" role="status" id="payload"></div>
          <p>Decimal GB for weights alone. Excludes scales, caches, temporary memory and runtime overhead.</p>
          <label>Tokens per batch<input type="range" min="1" max="32" value="8" id="tokens"></label>
          <div class="result" role="status" id="visits"></div>
          <p>Assumes each token independently selects one uniform pair out of eight experts. The expected count is 8 × (1 − 0.75ⁿ). Learned routes may be correlated.</p>
        </section>
      </main>`;
      const $=id=>root.getElementById(id);
      root.querySelector('link').href=css;
      const put=(id,t)=>{$(id).textContent=t;};
      const row=(name,id)=>{
        const item=document.createElement('div');
        item.className='entry';
        const key=document.createElement('b');
        key.textContent=name;
        item.appendChild(key);
        $(id).appendChild(item);
        return item;
      };
      const vec=v=>'('+v.map(x=>x.toFixed(3)).join(', ')+')';
      const A='ABCD';
      function draw(){
        const x=+$('x').value,y=+$('y').value,k=+$('k').value;
        $('paths').replaceChildren();
        if(['x','y'].some(id=>!$(id).value || !$(id).validity.valid)){
          put('mix','Enter x and y from −10 to 10, with up to two decimal places.');
          put('note',''); put('math','');return;
        }
        const scores=[x,y,Math.round((y-x)*100)/100,0];
        const ids=[0,1,2,3].sort((a,b)=>scores[b]-scores[a]).slice(0,k);
        const raw=scores.map(v=>Math.exp(v-scores[ids[0]]));
        const full=$('rule').value==='full';
        const sum=raw.reduce((acc,v,i)=>acc+(full||ids.includes(i)?v:0),0);
        const w=raw.map((v,i)=>ids.includes(i)?v/sum:0);
        const outputs=[[x+y,y-x],[x-2*y,x+2*y],[y,x],[x-y,x+y]].map(v=>v.map(a=>Math.max(a,0)));
        const update=[0,1].map(n=>w.reduce((total,g,i)=>total+g*outputs[i][n],0));
        scores.forEach((v,i)=>{
          const entry=row(A[i]+'   '+v.toFixed(2),'paths');
          const track=document.createElement('div');
          track.className='track';
          const bar=document.createElement('div');
          bar.style.width=w[i]*100+'%';
          track.appendChild(bar);
          const val=document.createElement('span');
          val.textContent=ids.includes(i)?(w[i]*100).toFixed(2)+'%':'off';
          entry.append(track,val);
        });
        put('mix','Selected '+ids.map(i=>A[i]).join(' + ')+'   ·   Update '+vec(update)+'   ·   After residual '+vec([x+update[0],y+update[1]]));
        put('note',full?'Divide by the sum over all four scores and keep only the winners. Retained mass is '+(w.reduce((a,b)=>a+b,0)*100).toFixed(2)+'%.':'Only the selected scores enter the denominator. Their weights add to one.');
        put('math','Shifted denominator = '+sum.toFixed(5)+'. Update = '+ids.map(i=>w[i].toFixed(4)+' × '+vec(outputs[i])).join(' + ')+'. Add the input to restore the residual.');
      }
      function queue(){
        const sets=[['134','124','2','3'],['1234','12','3','4'],['12','23','34','14'],['143','142','2','3']];
        const cap=+$('cap').value, kept=[0,0,0,0];
        $('queuesView').replaceChildren();
        sets[+$('batch').value].forEach((tokens,i)=>{
          const dest=row(A[i],'queuesView');
          dest.className='tickets';
          for(let j=0;j<Math.max(cap,tokens.length);j++){
            const chip=document.createElement('span'),t=tokens[j];
            chip.className=!t?'free':j>=cap?'lost':'ok';
            chip.textContent=t?'T'+t+(j>=cap?' ×':''):'—';
            if(t && j<cap) kept[+t-1]++;
            dest.appendChild(chip);
          }
        });
        const n=kept.reduce((a,b)=>a+b,0);
        const gone=kept.flatMap((v,i)=>v?[]:['T'+(i+1)]);
        put('counts',n+' accepted · '+(8-n)+' overflow · '+(4*cap-n)+' empty slots · '+Math.round(100*n/(4*cap))+'% occupied');
        put('drop',gone.length?'No expert update for '+gone.join(', ')+'. The residual still carries each original row.':'All tokens keep at least one route.');
      }
      function budget(){
        const n=+$('tokens').value;
        put('payload',$('params').value && $('params').validity.valid?(+$('params').value*+$('bits').value/8).toLocaleString('en-US')+' GB of raw weights':'Enter 1 to 10,000 billion parameters.');
        put('visits',n+' tokens · '+2*n+' visits · '+(8*(1-Math.pow(.75,n))).toFixed(2)+' distinct experts on average');
      }
      function inputs(x,y){$('x').value=x;$('y').value=y;draw();}
      for (const [id,x,y] of [['river',2,1],['loan',1,3],['tie',1,2],['cross',1,2.01]]) $(id).onclick=()=>inputs(x,y);
      for(const id of ['x','y','k','rule']) $(id).oninput=draw;
      for(const id of ['cap','batch']) $(id).oninput=queue;
      for(const id of ['tokens','bits','params']) $(id).oninput=budget;
      $('reset').onclick=()=>{
        $('k').value=2;$('rule').value='local';$('batch').value=0;$('cap').value=2;
        $('params').value=671;$('bits').value=16;$('tokens').value=8;
        inputs(2,1);queue();budget();
      };
      const panels=[['router','route','Follow one token'],['capacity','queues','Who loses a route?'],['memory','sizes','How much must fit?']];
      for(const [id,,title] of panels) $(id).onclick=()=>{
        root.querySelector('h2').textContent=title;
        for(const [btn,section] of panels){
          $(section).hidden=btn!==id;
          $(btn).setAttribute('aria-pressed',String(btn===id));
        }
      };
      $('router').click();$('reset').click();
    }
  });
})();
