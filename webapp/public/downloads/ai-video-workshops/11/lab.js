/* global document */
const el = id => document.getElementById(id);
const svg = (tag, attrs) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
function pathLab() {
  const [z,y,t] = ['z','y','t'].map(k => Number(el(k).value));
  for (const [k,v] of [['z',z],['y',y],['t',t]]) el(k+'-val').textContent = v.toFixed(2);
  const x=(1-t)*z+t*y, p=el('path-plot'), px=v=>40+(v+5)*44;
  p.replaceChildren();
  p.append(svg('line',{x1:40,y1:78,x2:480,y2:78,stroke:'#526989','stroke-width':2}));
  p.append(svg('line',{x1:px(z),y1:78,x2:px(y),y2:78,stroke:'#557cf7','stroke-width':6}));
  for (const [v,c] of [[z,'#557cf7'],[y,'#ffca68'],[x,'#58e3c2']])
    p.append(svg('circle',{cx:px(v),cy:78,r:8,fill:c}));
  for (let k=-5;k<=5;k++) {
    const text=svg('text',{x:px(k),y:115,fill:'#aabbd0','text-anchor':'middle','font-size':13});
    text.textContent=k;p.append(text);
  }
  el('path-result').textContent='Position = '+x.toFixed(3)+' · Target velocity = '+(y-z).toFixed(3);
}
function solverLab() {
  const n=Number(el('n').value), p=el('solver-plot');
  el('n-val').textContent=n;p.replaceChildren();
  const px=t=>45+435*t, py=x=>220-185*x;
  const line=(points,color)=>p.append(svg('polyline',{points:points.map(([x,y])=>px(x)+','+py(y)).join(' '),fill:'none',stroke:color,'stroke-width':3}));
  p.append(svg('path',{d:'M45 25 V220 H485',stroke:'#526989',fill:'none','stroke-width':2}));
  line(Array.from({length:81},(_,i)=>[i/80,(i/80)**2]),'#58e3c2');
  let x=0;const points=[[0,0]];
  for(let i=0;i<n;i++){x+=2*(i/n)/n;points.push([(i+1)/n,x]);}
  line(points,'#ffca68');
  for(const [t,v] of points) p.append(svg('circle',{cx:px(t),cy:py(v),r:3,fill:'#ffca68'}));
  el('solver-result').textContent='Euler endpoint = '+x.toFixed(4)+' · Absolute error = '+Math.abs(1-x).toFixed(4);
}
for(const k of ['z','y','t']) el(k).addEventListener('input',pathLab);
el('n').addEventListener('input',solverLab);
pathLab();solverLab();
