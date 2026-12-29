/* global document, customElements, HTMLElement, URL */
(() => {
  const tag = 'shelf-mcp-lab';
  if (customElements.get(tag)) return;
  const css = new URL('lab.css', document.currentScript.src).href;
  customElements.define(tag, class extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const root = this.attachShadow({mode:'open'});
      root.innerHTML = `
        <link rel="stylesheet">
        <main>
          <div class="eyebrow">NIGHT SHELF &nbsp; / &nbsp; LOCAL SIMULATION</div>
          <h2>Who gets the last copy?</h2>
          <p>Trace a session with a fictional library. Messages are shortened. This simulator sends nothing to a server.</p>
          <div class="inputs">
            <label>First reader<select id="who"><option>Maya</option><option>Ravi</option></select></label>
            <label>Run<select id="mode">
              <option value="normal">Approve and replay</option>
              <option value="deny">Decline the hold</option>
              <option value="blank">Send a blank query</option>
              <option value="wrong">Reuse key on B2</option>
              <option value="read">Read-only HTTP</option>
            </select></label>
          </div>
          <div class="meter"><div><small>B1 · Comets at Dawn</small><strong id="stock"></strong></div><div><small>Saved receipts</small><strong id="count"></strong></div></div>
          <progress id="bar" aria-label="Session progress"></progress>
          <div class="buttons"><button id="prev">Back</button><button id="step">Step →</button><button id="end">Run to end</button><button id="reset">Reset</button></div>
          <section aria-live="polite" aria-atomic="true"><small id="stage"></small><h3 id="name"></h3><p id="why"></p></section>
          <details open><summary>Inspect messages</summary><pre id="wire"></pre></details>
          <details><summary>Estimate the cost of separate lookups</summary>
            <label>Titles <input id="titles" type="range" min="1" max="50" value="20"></label>
            <label>Milliseconds per call <input id="ms" type="range" min="5" max="150" step="5" value="40"></label>
            <output id="budget"></output><p>Assumes serial calls with equal costs and a single batch that can fit all titles.</p>
          </details>
        </main>`;
      root.querySelector('link').href = css;
      const el = id => root.getElementById(id);
      const text = (id, value) => {el(id).textContent = value;};
      let i = 0;
      function draw() {
        const first = el('who').value;
        const other = first === 'Maya' ? 'Ravi' : 'Maya';
        const mode = el('mode').value;
        const http = mode === 'read';
        const blank = mode === 'blank';
        const events = [];
        const receipts = new Map();
        let copies = 1;
        const add = (name, why, request, response) => {
          const show = x => JSON.stringify(x, null, 2);
          const wire = request ? 'CLIENT → SERVER\n'+show(request)+(response?'\n\nSERVER → CLIENT\n'+show(response):'\n\nNo reply expected.') : 'Host decision only. No message sent.';
          events.push({name,why,wire,copies,count:receipts.size});
        };
        let id = 0;
        const rpc = (title, reason, method, params, result) => {
          id++;
          add(title, reason, {jsonrpc:'2.0',id,method,params}, {jsonrpc:'2.0',id,result});
        };
        const tool = (title,reason,name,args,data,error) => rpc(title,reason,'tools/call',{name,arguments:args},
          error ? {isError:true,content:[{type:'text',text:error}]} : {isError:false,structuredContent:data});
        const version = '2025-11-25';
        const server = http ? 'Night Shelf Reads' : 'Night Shelf';
        add('Predict the winner','Both readers want B1. Does opening a session or reading a title reserve a copy?');
        rpc('Agree on a version','Match the reply to request 1. The server announces supported features.','initialize',
          {protocolVersion:version,capabilities:{},clientInfo:{name:'desk',version:'1'}},
          {protocolVersion:version,serverInfo:{name:server,version:'1.30.0'},capabilities:{tools:{},resources:{},prompts:{}}});
        add('Signal readiness','A notification has no request ID. The client continues without waiting for a reply.',{jsonrpc:'2.0',method:'notifications/initialized'});
        rpc('Discover available tools',http?'This service exposes only search.':'The host can offer search and a simulated hold. Discovery grants no permission.', 'tools/list',{},
          {tools:(http?['search_books']:['search_books','place_hold']).map(name=>({name}))});
        tool(blank?'Invalid query':'Read a snapshot',blank?'The server rejects whitespace. Change the input before retrying.':'B1 is free now. The availability count has not changed.', 'search_books',{query:blank?' ':'comets'},{matches:[{code:'B1',title:'Comets at Dawn',available:1}]},blank?'Use 1 to 60 characters':null);
        if (!blank && !http) {
          const uri = 'library://desk/policy';
          rpc('Read the desk policy','This address identifies text the host can display.','resources/read',{uri},{contents:[{uri,text:'One copy per title. A search does not reserve a copy.'}]});
          rpc('Prepare a conversation','The server supplies messages. No model has run.','prompts/get',{name:'reading_plan',arguments:{title:'Comets at Dawn'}},{messages:[{role:'user',content:{type:'text',text:'Write two questions about Comets at Dawn. Avoid spoilers.'}}]});
          const deny = mode === 'deny';
          add(deny?'Approval declined':'Approval granted',deny?'The host stops before calling place_hold. No receipt exists.':'This run allows simulated holds. Predict what will happen on replay.');
          function hold(reader,code) {
            const operation = reader.toLowerCase()+'-1';
            const prior = receipts.get(operation);
            const conflict = prior && prior.code !== code;
            const status = prior ? prior.status : copies ? 'held' : 'unavailable';
            if (!prior) {
              receipts.set(operation,{code,status});
              if (status === 'held') copies--;
            }
            tool(conflict?'Key conflict':prior?'Replay the first receipt':reader+' · '+status,
              conflict?'This key already refers to B1. Reject the different payload.':prior?'A new RPC ID carries the same operation key. No second copy is taken.':status==='held'?'The transaction commits a hold and a receipt.':'A valid negative answer gets a receipt too. Only one person won.',
              'place_hold',{code,operation},{operation,code,status},conflict?'Operation already used for another book':null);
          }
          if (!deny) {hold(first,'B1');hold(first,mode==='wrong'?'B2':'B1');hold(other,'B1');}
        }
        i = Math.min(Math.max(0,i),events.length-1);
        const e = events[i];
        text('stage','STEP '+(i+1)+' / '+events.length+'   ·   '+server);
        for (const key of ['why','wire','name','count']) text(key,e[key]);
        text('stock',e.copies+' available');
        el('bar').max = events.length;
        el('bar').value = i+1;
        el('prev').disabled = !i;
        el('end').disabled = el('step').disabled = i===events.length-1;
      }
      function budget() {
        const n=Number(el('titles').value), price=Number(el('ms').value);
        text('budget',n+' titles at '+price+' ms each. Search plus '+n+' calls takes '+(n+1)*price+' ms. Search plus a batch takes '+2*price+' ms. You save '+(n-1)*price+' ms.');
      }
      el('titles').oninput=el('ms').oninput=budget;
      el('who').onchange=el('mode').onchange=el('reset').onclick=()=>{i=0;draw();};
      el('prev').onclick=()=>{i--;draw();};
      el('step').onclick=()=>{i++;draw();};
      el('end').onclick=()=>{i=Infinity;draw();};
      budget();
      draw();
    }
  });
})();
