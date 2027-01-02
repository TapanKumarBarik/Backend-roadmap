/* global document */

const slider=document.getElementById('slider');
function calc(v){return Math.max(0,10-v)/(20-Math.max(0,10-v))}
const max=Math.max(...Array.from({length:101},(_,i)=>Math.abs(calc(0+(14-0)*i/100))),1);
function render(){const v=+slider.value,r=calc(v);document.getElementById('val').textContent=v;document.getElementById('result').textContent=r.toFixed(4);document.getElementById('bar').style.width=Math.min(100,Math.abs(r)/max*100)+'%';document.getElementById('hint').textContent='Change the slider and predict the result before reading it.'}slider.addEventListener('input',render);render();
