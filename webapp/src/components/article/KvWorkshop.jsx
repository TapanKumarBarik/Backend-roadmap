import { useState } from 'react';
import { formatClock } from '../../lib/curriculum/videos.js';
import { experiments } from '../../lib/curriculum/kvWorkshop.js';
import '../../styles/transformerWorkshop.css';

function Control({ spec, value, change }) {
  const [label, initial, min, max, step = 1] = spec;
  if (typeof initial === 'boolean') {
    return <label className="tw-check"><input type="checkbox" checked={value} onChange={e => change(e.target.checked)} />{label}</label>;
  }
  if (Array.isArray(min)) {
    return <label>{label} <select value={value} onChange={e => change(Number(e.target.value))}>
      {min.map(n => <option key={n}>{n}</option>)}
    </select></label>;
  }
  return <label>{label}<output>{value.toLocaleString('en-US')}</output>
    <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
      onChange={e => change(Number(e.target.value))} />
  </label>;
}

function Experiment({ lab, replay }) {
  const defaults = () => lab.controls.map(c => c[1]);
  const [values, setValues] = useState(defaults);
  const { lines, bars, rows, answer, note } = lab.run(...values);
  return <div className="tw-experiment">
    <div><h4>{lab.title}</h4><p>{lab.task}</p>
      {lab.controls.map((spec, i) => <Control key={spec[0]} spec={spec} value={values[i]}
        change={v => setValues(old => old.map((item, j) => j === i ? v : item))} />)}
    </div>
    <div className="tw-readout" aria-live="polite">
      {lines?.map(line => <span key={line}>{line}</span>)}
      {rows?.map(([tokens, visible], row) => <div className="tw-chips" key={row}>
        {tokens.map((token, i) => i < visible ? <span key={i}>{token}</span> : <b key={i}>{token}</b>)}
      </div>)}
      {bars && <div className="tw-bars">{bars.map(([label, share]) => <div key={label}>
        <span>{label}</span><span className="tw-track"><i style={{ width: share * 100 + '%' }} /></span>
        <span>{(share * 100).toFixed(2)}%</span>
      </div>)}</div>}
      <strong>{answer}</strong>{note}
    </div>
    <footer>
      <button type="button" onClick={() => replay(lab.start)}>▶ Watch at {formatClock(lab.start)}</button>
      <button type="button" onClick={() => setValues(defaults())}>Reset</button>
    </footer>
  </div>;
}

export default function KvWorkshop({ replay }) {
  const [index, setIndex] = useState(0);
  return <section className="tw" aria-label="KV cache workshop">
    <div className="tw-tools">
      <a href="/notes/genai/kv-cache.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/kv-demo.py" download>Python code ↓</a>
      <a href="/downloads/genai/kv-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/2305.13245#page=2" target="_blank" rel="noopener noreferrer">GQA paper ↗</a>
      <a href="https://arxiv.org/pdf/2309.06180" target="_blank" rel="noopener noreferrer">PagedAttention ↗</a>
    </div>
    <div className="tw-body">
      <div className="lecture-h">Interactive labs · {index + 1} / {experiments.length}</div>
      <div className="tw-tabs" role="group" aria-label="Choose an exercise">
        {experiments.map(({ name }, i) => <button key={name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{name}</button>)}
      </div>
      <Experiment key={index} lab={experiments[index]} replay={replay} />
    </div>
    <nav aria-label="Related lessons">
      <a href="/genai/00-genai-foundations/06-the-transformer-moment/">← Attention Is All You Need</a>
      <a href="/genai/00-genai-foundations/08-how-llms-actually-generate-text/">Next concept · How LLMs generate text →</a>
    </nav>
  </section>;
}
