/* global document */
const a = 2;
const slider=document.getElementById('slider');
function calc(v){return Math.min(v*a,Math.max(0.8,Math.min(1.2,v))*a)}
const max=Math.max(...Array.from({length:101},(_,i)=>Math.abs(calc(0.5+(1.5-0.5)*i/100))),1);
function render(){const v=+slider.value,r=calc(v);document.getElementById('val').textContent=v;document.getElementById('result').textContent=r.toFixed(4);document.getElementById('bar').style.width=Math.min(100,Math.abs(r)/max*100)+'%';document.getElementById('hint').textContent='Change the slider and predict the result before reading it.'}slider.addEventListener('input',render);render();
