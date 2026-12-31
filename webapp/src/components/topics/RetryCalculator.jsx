import { useState } from 'react';
import { retryWindows } from '../../lib/retryWindows.js';

function Slider({ label, value, onChange, min, max, step = 1, unit = '' }) {
  return <label>
    <span>{label} <strong>{value}{unit}</strong></span>
    <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
      aria-valuetext={value + unit} onChange={(e) => onChange(e.target.valueAsNumber)} />
  </label>;
}

export default function RetryCalculator() {
  const [base, setBase] = useState(100);
  const [cap, setCap] = useState(250);
  const [count, setCount] = useState(3);
  const windows = retryWindows(base, cap, count);
  const total = windows.reduce((a, b) => a + b, 0);
  return (
    <section className="tp-sec tp-retry" aria-labelledby="retry-title">
      <h3 id="retry-title">Exponential backoff calculator</h3>
      <p className="tp-note">Double the delay after each failure until it reaches the cap. With full jitter, pick a random delay anywhere in each bar.</p>
      <div className="tp-retry-controls">
        <Slider label="Base" min={10} max={500} step={10} value={base} onChange={setBase} unit=" ms" />
        <Slider label="Cap" min={50} max={2000} step={50} value={cap} onChange={setCap} unit=" ms" />
        <Slider label="Retries" min={1} max={8} value={count} onChange={setCount} />
      </div>
      <ol>{windows.map((limit, i) => (
        <li key={i}>Retry {i + 1}
          <span aria-hidden="true"><i style={{ width: (100 * limit / cap) + '%' }} /></span>
          0–{limit} ms
        </li>
      ))}</ol>
      <p aria-live="polite"><strong>{total / 2} ms</strong> average wait with full jitter · <strong>{total} ms</strong> without jitter</p>
      <p className="tp-note">Assumes all {count + 1} attempts run. The waits exclude time spent making requests. Even with jitter, budget for up to {total} ms of waiting.</p>
    </section>
  );
}
