import { useState } from 'react';
import { formatClock } from '../../lib/curriculum/videos.js';
import '../../styles/transformerWorkshop.css';

const palette = ['#72eed4', '#b49bff', '#ffb986', '#83bfff', '#ff98c5'];

function Control({ spec, value, change }) {
  const [label, initial, min, max, step = 1] = spec;
  if (typeof initial === 'boolean') {
    return <label className="tw-check"><input type="checkbox" checked={value} onChange={e => change(e.target.checked)} />{label}</label>;
  }
  if (Array.isArray(min)) {
    return <label>{label} <select value={value} onChange={e => change(typeof initial === 'string' ? e.target.value : Number(e.target.value))}>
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
  const { lines, bars, rows, answer, note, draw } = lab.run(...values);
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
      {draw != null && <div aria-hidden="true" style={{ position: 'relative', display: 'flex', height: 15 }}>
        {bars.map(([word, share], i) => <span key={word} style={{
          background: palette[i], width: share * 100 + '%'
        }} />)}
        <span style={{ position: 'absolute', top: -4, bottom: -4, left: draw * 100 + '%', borderLeft: '3px solid white', boxShadow: '0 0 0 1px #11243d', transform: 'translateX(-50%)' }} />
      </div>}
      {bars && <div className="tw-bars">{bars.map(([label, share], i) => <div key={label}>
        <span style={{ fontSize: 12 }}>{label}</span><span className="tw-track"><i style={{ width: share * 100 + '%', background: draw == null ? undefined : palette[i] }} /></span>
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

export default function VideoWorkshop({ experiments, replay, label, resources, children }) {
  const [index, setIndex] = useState(0);
  return <section className="tw" aria-label={label}>
    <div className="tw-tools">{resources}</div>
    <div className="tw-body">
      <div className="lecture-h">Interactive labs · {index + 1} / {experiments.length}</div>
      <div className="tw-tabs" role="group" aria-label="Choose an exercise">
        {experiments.map(({ name }, i) => <button key={name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{name}</button>)}
      </div>
      <Experiment key={index} lab={experiments[index]} replay={replay} />
    </div>
    <nav aria-label="Related lessons">{children}</nav>
  </section>;
}
