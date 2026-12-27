import { useState } from 'react';
import { formatClock } from '../../lib/curriculum/videos.js';
import { cacheCost, decoderRow, normalizePair, probabilities, riverAttention } from '../../lib/curriculum/transformerWorkshop.js';
import '../../styles/transformerWorkshop.css';

const labs = [
  ['Paper map', 180, 'Where does the English context enter?', 'Follow Figure 1 from the source and the shifted target. Choose a stage to replay the explanation.'],
  ['Attention', 843, 'How much of “river” reaches “bank”?', 'Change the key first. Then halve the value. Which control changes the distribution?'],
  ['Heads', 1362, 'Which axis grows?', 'Join the head outputs for one token. Try to reconstruct the original width of 512.'],
  ['Add & norm', 1542, 'What survives the shortcut?', 'Add an update to [2, 4]. Make both sums equal and check what happens.'],
  ['Mask', 1886, 'Can the decoder see the answer?', 'The row for “la” predicts “rive”. Raise the future score, then remove the mask.'],
  ['Decode', 2319, 'Translate one token at a time', 'Switch the source and step through the illustrative scores. The previous choice becomes the next input.'],
  ['Beam search', 2586, 'Can a weaker start win?', 'A starts at 0.6 and B at 0.4. Multiply each by its best continuation probability.'],
  ['Loss', 2775, 'What does a confident mistake cost?', 'The correct token is “rive”. Move its probability close to zero and compare the loss.'],
  ['Scaling', 3037, 'How many scores fit?', 'Double the length. Compare logical scores with the space needed to store one dense 16-bit score table.'],
  ['KV cache', 3325, 'What can the next token reuse?', 'Count keys and values for one decoder sequence. Assume 64 features per head, 16-bit elements and standard multi-head attention.']
];

function Bars({ labels, weights }) {
  return <div className="tw-bars">{labels.map((name, i) => (
    <div key={name}><span>{name}</span><span className="tw-track"><i style={{ width: weights[i] * 100 + '%' }} /></span>
      <span>{(100 * weights[i]).toFixed(1)}%</span></div>
  ))}</div>;
}

function Experiment({ index, replay }) {
  const [values, setValues] = useState({});
  const [round, setRound] = useState(0);
  const [label, seconds, title, prompt] = labs[index];
  const read = (key, initial = true) => values[key] ?? initial;
  const change = (key, v) => setValues((old) => ({ ...old, [key]: v }));
  const slider = (name, initial, min, max, step = 1) => (
    <label>{name}<output>{read(name, initial)}</output>
      <input type="range" min={min} max={max} step={step} value={read(name, initial)}
        aria-label={name} onChange={(e) => change(name, Number(e.target.value))} />
    </label>
  );
  const check = (name) => <label className="tw-check"><input type="checkbox" checked={read(name)}
    onChange={(e) => change(name, e.target.checked)} />{name}</label>;
  let controls, result;
  switch (label) {
    case 'Paper map':
      controls = <a href="https://arxiv.org/pdf/1706.03762#page=3" target="_blank" rel="noopener noreferrer">Read Figure 1 in the paper ↗</a>;
      result = <div className="tw-map">
        {[[343, 'Source + position'], [1886, 'Shifted target + mask'], [1796, 'Encoder × 6'], [2144, 'Cross-attention'], [1720, 'Feed-forward'], [2413, 'Vocabulary scores']].map(([t, text]) =>
          <button key={t} type="button" onClick={() => replay(t)}>{text} <small>▶ {formatClock(t)}</small></button>)}
        <span>Decoder queries → encoder keys and values → source context</span>
      </div>;
      break;
    case 'Attention': {
      const value = read('River value', 10);
      const { scores, weights, output } = riverAttention(read('River key', 2), value, read('Divide by √4'));
      controls = <>{slider('River key', 2, -3, 5, .5)}{slider('River value', 10, 0, 30)}{check('Divide by √4')}</>;
      result = <>Scores [{scores.join(', ')}]<Bars labels={['the', 'river', 'bank']} weights={weights} />
        <strong>{weights[1].toFixed(4)} × {value} ≈ {output.toFixed(3)}</strong>One feature, with other values set to zero.</>;
      break;
    }
    case 'Heads': {
      const n = read('Heads', 8), width = read('Head width', 64);
      controls = <>{slider('Heads', 8, 1, 16)}{slider('Head width', 64, 16, 128, 16)}</>;
      result = <><div className="tw-chips">{Array.from({ length: n }, (_, i) => <span key={i}>{width}</span>)}</div>
        <strong>{n} × {width} = {n * width} features</strong>Concatenation keeps each column. Addition would leave {width} features.</>;
      break;
    }
    case 'Add & norm': {
      const x = read('First update', 1) + 2, y = read('Second update', 3) + 4;
      const { mean, row } = normalizePair(x, y);
      controls = <>{slider('First update', 1, -6, 6)}{slider('Second update', 3, -6, 6)}</>;
      result = <>Residual sum [{x}, {y}] · mean {mean}<strong>[{row.map((v) => v.toFixed(3)).join(', ')}]</strong>
        Before gain and bias. A small epsilon keeps equal inputs finite.</>;
      break;
    }
    case 'Mask': {
      const masked = read('Hide future keys');
      controls = <>{slider('Future score', 9, -3, 18)}{check('Hide future keys')}</>;
      result = <><Bars labels={['START', 'la', 'rive']} weights={decoderRow(read('Future score', 9), masked)} />
        <strong>{masked ? 'No future leakage' : 'Target exposed'}</strong>{masked ? 'The future weight is zero.' : 'Even a score of zero receives a positive share.'}</>;
      break;
    }
    case 'Decode': {
      const finance = read('source', 'river') === 'central';
      const tokens = ['START', 'la', finance ? 'banque' : 'rive', 'STOP'];
      controls = <><label>Source <select value={read('source', 'river')} onChange={(e) => { change('source', e.target.value); setRound(0); }}>
        <option value="river">the river bank</option><option value="central">the central bank</option></select></label>
        <button type="button" disabled={round === 3} onClick={() => setRound(round + 1)}>Next token →</button></>;
      result = <><strong>{tokens.slice(0, round + 1).join(' · ')}</strong>{round === 3 ? 'Generation stopped.' :
        <Bars labels={['la', 'rive', 'banque', 'STOP']} weights={probabilities([[4, 0, 0, 0], [-8, finance ? 1 : 3, finance ? 3 : 1, 0], [0, 0, 0, 5]][round])} />}</>;
      break;
    }
    case 'Beam search': {
      const a = .6 * read('After A', .3), b = .4 * read('After B', .8);
      controls = <>{slider('After A', .3, .1, 1, .05)}{slider('After B', .8, .1, 1, .05)}</>;
      result = <><Bars labels={['Path A', 'Path B']} weights={[a, b]} /><strong>{Math.abs(a - b) < 1e-8 ? 'Tie' : a > b ? 'A wins' : 'B wins'}</strong>
        Greedy always takes A first. Two beams can keep both prefixes.</>;
      break;
    }
    case 'Loss': {
      const p = read('Correct probability', .3);
      controls = slider('Correct probability', .3, .01, 1, .01);
      result = <><Bars labels={['rive', 'other']} weights={[p, 1 - p]} /><strong>−ln({p}) = {Math.abs(Math.log(p)).toFixed(3)}</strong>One-hot target · natural log</>;
      break;
    }
    case 'Scaling': {
      const n = read('Tokens', 1024), count = n * n * read('Heads', 8);
      controls = <>{slider('Tokens', 1024, 128, 8192, 128)}{slider('Heads', 8, 1, 16)}</>;
      result = <>{count.toLocaleString('en-US')} scores per layer<strong>{(2 * count / 2 ** 20).toFixed(2)} MiB</strong>One sequence. Tiled kernels can avoid storing the full table.</>;
      break;
    }
    case 'KV cache': {
      const n = read('Tokens', 1024), layers = read('Layers', 6), heads = read('KV heads', 8);
      const { bytes, reads } = cacheCost(n, layers, heads);
      controls = <>{slider('Tokens', 1024, 128, 8192, 128)}{slider('Layers', 6, 1, 48)}{slider('KV heads', 8, 1, 32)}</>;
      result = <>2 × {layers} × {heads} × {n} × 64 × 2 bytes<strong>{(bytes / 2 ** 20).toFixed(2)} MiB</strong>
        The next query can reuse {reads.toLocaleString('en-US')} past K/V pairs across heads and layers. Allocator overhead is excluded.</>;
      break;
    }
  }
  return <div className="tw-experiment">
    <div><h4>{title}</h4><p>{prompt}</p>{controls}</div>
    <div className="tw-readout" aria-live="polite">{result}</div>
    <footer><button type="button" onClick={() => replay(seconds)}>▶ Watch at {formatClock(seconds)}</button>
      <button type="button" onClick={() => { setValues({}); setRound(0); }}>Reset</button></footer>
  </div>;
}

export default function TransformerWorkshop({ replay }) {
  const [index, setIndex] = useState(1);
  return <section className="tw" aria-label="Transformer workshop">
    <div className="tw-tools">
      <a href="/notes/genai/attention-is-all-you-need.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/attention.py" download>Python code ↓</a>
      <a href="/downloads/genai/attention-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/1706.03762" target="_blank" rel="noopener noreferrer">Original paper ↗</a>
    </div>
    <div className="tw-body">
      <div className="lecture-h">Interactive labs · {index + 1} / {labs.length}</div>
      <div className="tw-tabs" role="group" aria-label="Choose an exercise">
        {labs.map(([name], i) => <button key={name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{name}</button>)}
      </div>
      <Experiment key={index} index={index} replay={replay} />
    </div>
    <nav aria-label="Related lessons">
      <a href="/genai/00-genai-foundations/05-the-attention-breakthrough/">← Attention basics</a>
      <a href="/genai/14-inference-and-serving-vllm/03-the-kv-cache/">Next concept · KV cache →</a>
    </nav>
  </section>;
}
