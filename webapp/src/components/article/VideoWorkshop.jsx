import { useState } from 'react';
import { formatClock } from '../../lib/curriculum/videos.js';
import '../../styles/transformerWorkshop.css';

const palette = ['#72eed4', '#b49bff', '#ffb986', '#83bfff', '#ff98c5'];

function Control({ spec, value, change }) {
  const [label, initial, min, max, step = 1] = spec;
  if (min === 'text') {
    return <label>{label} <input type="text" value={value} maxLength={28} autoComplete="off" spellCheck={false}
      style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 8, color: 'inherit', background: 'inherit', border: '1px solid var(--border)' }}
      onChange={e => change(e.target.value)} /></label>;
  }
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

function VectorPlot({ vectors }) {
  const migration = vectors[0][0] < 2;
  const origin = migration ? 135 : 19;
  const scale = migration ? 78 : 23;
  const labels = ['Query', 'River', migration ? 'Branch' : 'Cash'];
  const colors = ['#83bfff', '#72eed4', '#ffb986'];
  return <div>
    <svg width="100%" viewBox="0 0 270 136" role="img" aria-label={vectors.map((v, i) => labels[i] + ' [' + v.join(', ') + ']').join(', ')}>
      <path d={'M5 112 H265 M' + origin + ' 6 V128'} stroke="#637896" fill="none" />
      {vectors.map(([x, y], i) => <g key={i} transform={'translate(' + origin + ' 112) rotate(' + (-Math.atan2(y, x) * 180 / Math.PI) + ')'}>
        <line x2={scale * Math.hypot(x, y)} stroke={colors[i]} strokeWidth={i === 0 ? 7 : 3} />
        <circle cx={scale * Math.hypot(x, y)} r={i === 0 ? 6 : 3} fill={colors[i]} />
      </g>)}
    </svg>
    <div className="tw-chips">{vectors.map((v, i) => <b key={i} style={{ color: colors[i] }}>{labels[i]} [{v.join(', ')}]</b>)}</div>
  </div>;
}

function Experiment({ lab, replay, Grid }) {
  const defaults = () => lab.controls.map(c => c[1]);
  const [values, setValues] = useState(defaults);
  const { lines, bars, rows, answer, note, draw, vectors, grid } = lab.run(...values);
  return <div className="tw-experiment">
    <div><h4>{lab.title}</h4><p>{lab.task}</p>
      {lab.controls.map((spec, i) => <Control key={spec[0]} spec={spec} value={values[i]}
        change={v => setValues(old => old.map((item, j) => j === i ? v : item))} />)}
    </div>
    <div className="tw-readout" style={{ overflowWrap: 'anywhere' }} aria-live="polite">
      {grid && Grid && <Grid grid={grid} />}
      {vectors && <VectorPlot vectors={vectors} />}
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

export default function VideoWorkshop({ experiments, replay, label, resources, children, Grid }) {
  const [index, setIndex] = useState(0);
  return <section className="tw" aria-label={label}>
    <div className="tw-tools">{resources}</div>
    <div className="tw-body">
      <div className="lecture-h">Interactive labs · {index + 1} / {experiments.length}</div>
      <div className="tw-tabs" role="group" aria-label="Choose an exercise">
        {experiments.map(({ name }, i) => <button key={name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{name}</button>)}
      </div>
      <Experiment Grid={Grid} key={index} lab={experiments[index]} replay={replay} />
    </div>
    <nav aria-label="Related lessons">{children}</nav>
  </section>;
}
