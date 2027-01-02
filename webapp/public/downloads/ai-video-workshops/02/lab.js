/* global document */
const a = 32;
const b = 1;
const slider=document.getElementById('slider');
function calc(v){return Math.floor((a+2*b-3)/v)+1}
const max=Math.max(...Array.from({length:101},(_,i)=>Math.abs(calc(1+(4-1)*i/100))),1);
function render(){const v=+slider.value,r=calc(v);document.getElementById('val').textContent=v;document.getElementById('result').textContent=r.toFixed(4);document.getElementById('bar').style.width=Math.min(100,Math.abs(r)/max*100)+'%';document.getElementById('hint').textContent='Change the slider and predict the result before reading it.'}slider.addEventListener('input',render);render();
