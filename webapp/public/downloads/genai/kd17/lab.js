/* global document, customElements, HTMLElement, URL */
(() => {
  const tag='distillation-lab';
  if (customElements.get(tag)) return;
  const css=new URL('lab.css',document.currentScript.src).href;
  const names=['Refunds','Delivery','Billing'];
  const initial=()=>[0,Math.log(4),0];
  const teacher=old=>old?[Math.log(4),Math.log(16),0]:[Math.log(16),Math.log(4),0];
  const soft=(z,t)=>{
    const peak=Math.max(...z);
    const votes=z.map(v=>Math.exp((v-peak)/t));
    const sum=votes.reduce((a,b)=>a+b);
    return votes.map(v=>v/sum);
  };
  function objective(z,old,t,a){
    const p=soft(teacher(old),t),q=soft(z,t),h=soft(z,1);
    const kl=p.reduce((total,v,i)=>total+v*Math.log(v/q[i]),0);
    const hard=-Math.log(h[0]);
    const grad=z.map((_,i)=>(1-a)*(h[i]-(i===0?1:0))+a*t*(q[i]-p[i]));
    return {p,q,h,kl,hard,grad,loss:(1-a)*hard+a*t*t*kl};
  }
  const fixed=(v,n=4)=>v.toFixed(n);
  const list=v=>v.map(x=>fixed(x)).join('   ');
  const money=v=>'$'+v.toLocaleString('en-US',{maximumFractionDigits:2});
  customElements.define(tag,class extends HTMLElement{
    connectedCallback(){
      if(this.shadowRoot)return;
      const root=this.attachShadow({mode:'open'});
      root.innerHTML=`
        <link rel="stylesheet">
        <main>
          <div class="eyebrow">BACKENDROADMAP &nbsp; / &nbsp; DISTILLATION</div>
          <h2>Can the student learn the route?</h2>
          <div class="buttons tabs" role="group" aria-label="Experiment">
            <button data-tab="temp">Temperature</button>
            <button data-tab="training">Training</button>
            <button data-tab="serving">Serving</button>
            <button id="reset">Reset all</button>
          </div>
          <section id="temp">
            <p>“My parcel never arrived. Can I get my money back?”</p>
            <label>Temperature <output id="tv"></output><input id="t" type="range" min="0.5" max="6" value="2" step="0.1"></label>
            <div class="buttons"><button data-t="0.5">0.5</button><button data-t="1">1</button><button data-t="2">2</button><button data-t="4">4</button></div>
            <div class="chart" id="bowls"></div>
            <div class="result" id="distance" aria-live="polite"></div>
            <details><summary>Follow the votes</summary>
              <p>Divide each logit by T, exponentiate, then divide each vote count by the row sum. The order is refunds, delivery, billing.</p>
              <pre id="votes"></pre>
              <p>Both rows use the selected temperature. Training starts separately with the same initial scores.</p>
            </details>
            <button id="transfer">Train with this temperature</button>
          </section>
          <section id="training" hidden>
            <p>Reviewers chose <b>refunds</b>. Can you get the student to switch teams in two updates?</p>
            <div class="buttons tabs" role="group" aria-label="Teacher policy">
              <button id="good">Helpful teacher</button><button id="old">Old policy</button>
            </div>
            <div class="pair">
              <label>Teacher weight α <output id="av"></output><input type="range" value="0.5" id="alpha" min="0" max="1" step="0.1"></label>
              <label>Temperature <output id="sv"></output><input type="range" value="2" id="soft" min="0.5" max="6" step="0.1"></label>
            </div>
            <div class="buttons"><button id="step" class="primary">Step once</button><button id="ten">Run to 10</button><button id="restart">Restart</button><button id="alone">Labels only</button></div>
            <div class="chart" id="current"></div>
            <div class="result" id="decision" aria-live="polite"></div>
            <details><summary>Check the arithmetic</summary><pre id="math"></pre>
              <p>Hard loss uses the reviewed class at T = 1. The soft term uses both models at your chosen T. Total = (1 − α) × hard + α × T² × KL. Subtract the gradient from the three logits at learning rate 1.</p>
            </details>
            <small>Changing a setting starts a fresh run. The plot uses ordinary temperature. Only this ticket’s scores are trained.</small>
          </section>
          <section id="serving" hidden>
            <p>Every ticket first goes to the student. A fraction then goes to the teacher. How much can you save?</p>
            <div class="pair">
              <label>Escalation rate <output id="rv"></output><input type="range" min="0" max="100" step="1" value="20" id="rate"></label>
              <label>Monthly tickets <output id="cv"></output><input type="range" min="100000" max="3000000" step="100000" value="1000000" id="count"></label>
            </div>
            <div class="buttons"><button data-rate="5">5%</button><button data-rate="20">20%</button><button data-rate="50">50%</button><button data-rate="75">75%</button></div>
            <div id="cost" class="chart"></div>
            <div class="result" id="pay" aria-live="polite"></div>
            <p id="tail"></p>
            <details><summary>Review the assumptions</summary>
              <pre id="bill"></pre>
              <p>Illustrative prices. Every request takes 20 ms at the student. Escalation adds 100 ms. The 95th percentile uses nearest rank. No queues, parallel work or retries. Quality after escalation is unknown.</p>
            </details>
          </section>
        </main>`;
      const $=id=>root.getElementById(id);
      const read=id=>Number($(id).value);
      root.querySelector('link').href=css;
      const show=id=>{
        for(const btn of root.querySelectorAll('[data-tab]')){
          const active=id===btn.dataset.tab;
          btn.setAttribute('aria-pressed',String(active));
          $(btn.dataset.tab).hidden=!active;
        }
      };
      for(const btn of root.querySelectorAll('[data-tab]'))btn.onclick=()=>show(btn.dataset.tab);
      const chart=(id,title)=>{
        $(id).innerHTML='<div class="legend">'+title+'</div>'+names.map((name,i)=>'<div class="route"><b>'+name+'</b><div>'+[0,1].map(j=>'<div class="row"><div class="track"><div id="'+id+i+j+'"></div></div><span id="'+id+i+j+'v"></span></div>').join('')+'</div></div>').join('');
      };
      chart('bowls','<b>Teacher</b> <b>Student</b>');
      chart('current','<b>Initial</b> <b>Current</b>');
      function update(id,left,right){
        [left,right].forEach((row,j)=>row.forEach((v,i)=>{
          const pct=fixed(100*v,1)+'%';
          $(id+i+j).style.width=pct;
          $(id+i+j+'v').textContent=pct;
        }));
      }
      function temp(){
        const t=read('t'), {p,q,kl}=objective(initial(),false,t,.5);
        $('tv').textContent=t;
        update('bowls',p,q);
        $('distance').textContent='Forward KL = '+fixed(kl,5)+' · Refunds leads for the teacher. Delivery leads for the student.';
        const votes=[teacher(false),initial()].map(z=>z.map(v=>Math.exp(v/t)));
        $('votes').textContent='Teacher votes\n'+list(votes[0])+'\nStudent votes\n'+list(votes[1])+'\n\nTeacher shares\n'+list(p)+'\nStudent shares\n'+list(q);
      }
      let z=initial(), old=false, steps=0;
      function train(n=0){
        const t=read('soft'),a=read('alpha');
        while(n-->0 && steps<30){
          const {grad}=objective(z,old,t,a);
          z=z.map((v,i)=>v-grad[i]);
          steps++;
        }
        const {p,q,h,grad,hard,kl,loss}=objective(z,old,t,a);
        const winner=names[h.indexOf(Math.max(...h))];
        $('good').setAttribute('aria-pressed',String(!old));
        $('old').setAttribute('aria-pressed',String(old));
        $('step').disabled=steps>=30;
        $('ten').disabled=steps>=10;
        $('sv').textContent=t;
        $('av').textContent=fixed(a,1);
        update('current',soft(initial(),1),h);
        $('decision').textContent='Step '+steps+' · '+winner+' · '+fixed(h[0]*100,1)+'% refunds · Loss '+fixed(loss,5);
        $('math').textContent='Refunds   Delivery   Billing\nLogits\n'+list(z)+'\nTeacher at T\n'+list(p)+'\nStudent at T\n'+list(q)+'\n\nHard loss   '+fixed(hard,6)+'\nForward KL  '+fixed(kl,6)+'\nTotal loss  '+fixed(loss,6)+'\n\nNext gradient\n'+list(grad);
      }
      function restart(){z=initial();steps=0;train();}
      function serve(){
        const pct=read('rate'),n=read('count'),base=n*.004,extra=base*pct/100,total=n*.001+extra,saved=base-total;
        $('rv').textContent=pct+'%';
        $('cv').textContent=n.toLocaleString('en-US');
        $('cost').innerHTML=[base,total].map((v,i)=>'<div class="entry"><b>'+['Teacher','Cascade'][i]+'</b><div class="track"><div style="width:'+100*v/(base*1.25)+'%"></div></div><span>'+money(v)+'</span></div>').join('');
        $('pay').textContent=(saved>=0?'Monthly savings '+money(saved):'Extra monthly cost '+money(-saved))+' · '+(saved>0?'Payback in '+Number(fixed(4400/saved,2))+' months':'No payback');
        $('tail').textContent='Mean '+(20+pct)+' ms · 95th percentile '+(pct>5?120:20)+' ms · Teacher alone 100 ms';
        $('bill').textContent='Per 1,000 tickets\nTeacher $4   Student $1\nUpfront training $4,400\n\nStudent '+money(n*.001)+'\nExtra teacher calls '+money(extra)+'\nTotal '+money(total);
      }
      $('t').oninput=temp;
      for(const b of root.querySelectorAll('[data-t]'))b.onclick=()=>{$('t').value=b.dataset.t;temp();};
      $('transfer').onclick=()=>{$('soft').value=read('t');restart();show('training');};
      $('alpha').oninput=$('soft').oninput=restart;
      $('step').onclick=()=>train(1);
      $('ten').onclick=()=>train(10-steps);
      $('alone').onclick=()=>{$('alpha').value=0;restart();};
      $('good').onclick=()=>{old=false;restart();};
      $('old').onclick=()=>{old=true;restart();};
      $('restart').onclick=restart;
      $('count').oninput=$('rate').oninput=serve;
      for(const b of root.querySelectorAll('[data-rate]'))b.onclick=()=>{$('rate').value=b.dataset.rate;serve();};
      $('reset').onclick=()=>{
        for(const el of root.querySelectorAll('input'))el.value=el.defaultValue;
        old=false;temp();restart();serve();
      };
      temp();restart();serve();show('temp');
    }
  });
})();
