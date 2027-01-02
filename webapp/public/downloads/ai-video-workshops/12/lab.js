/* global document */
const el=id=>document.getElementById(id);
function svg(tag,attrs,text=''){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  n.textContent=text;return n;
}
function patchLab(){
  const h=+el('side').value,p=+el('patch').value,c=+el('channels').value,d=+el('width').value;
  const n=h/p,count=n*n,t=count+1,g=el('grid'),size=245/n;
  g.replaceChildren();
  for(let r=0;r<n;r++)for(let k=0;k<n;k++)
    g.append(svg('rect',{x:30+k*size,y:25+r*size,width:Math.max(.4,size-.7),height:Math.max(.4,size-.7),fill:(r+k)%2?'#557cf7':'#20796b'}));
  g.append(svg('text',{x:310,y:85,fill:'#58e3c2','font-size':19},n+' × '+n+' grid'));
  g.append(svg('text',{x:310,y:120,fill:'#f4f7fa','font-size':17},count+' patches'));
  g.append(svg('text',{x:310,y:155,fill:'#ffca68','font-size':17},'+ 1 class token'));
  el('shapes').textContent='Patch vector: '+(p*p*c)+' · Projection: ['+(p*p*c)+', '+d+'] · Tokens: ['+t+', '+d+']';
  el('cost').textContent='Full attention pairs per head: '+(t*t).toLocaleString('en-US');
}
function attentionLab(){
  const s=+el('strength').value,scores=[1,0,0,-1].map(x=>x*s),max=Math.max(...scores);
  const ex=scores.map(x=>Math.exp(x-max)),sum=ex.reduce((a,b)=>a+b,0),w=ex.map(x=>x/sum),g=el('attention');
  el('strength-val').textContent=s.toFixed(1);g.replaceChildren();
  for(let i=0;i<4;i++){
    const y=20+i*52;
    g.append(svg('text',{x:18,y:y+20,fill:'#f4f7fa','font-size':16},'P'+i));
    g.append(svg('rect',{x:58,y,width:390,height:27,rx:5,fill:'#31517a'}));
    g.append(svg('rect',{x:58,y,width:390*w[i],height:27,rx:5,fill:'#58e3c2'}));
    g.append(svg('text',{x:458,y:y+20,fill:'#ffca68','font-size':16},w[i].toFixed(2)));
  }
  el('weights').textContent='Weights sum to '+w.reduce((a,b)=>a+b,0).toFixed(3);
}
for(const id of ['side','patch','channels','width'])el(id).addEventListener('change',patchLab);
el('strength').addEventListener('input',attentionLab);
patchLab();attentionLab();
