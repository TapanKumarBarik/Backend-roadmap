import { useState } from 'react';
import { retryBudget, retryWindows } from '../../lib/retryWindows.js';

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
  const [deadline, setDeadline] = useState(1000);
  const [timeout, setTimeoutMs] = useState(100);
  const windows = retryWindows(base, cap, count);
  const { waiting, expectedWait, requests, worst, remaining } = retryBudget(windows, deadline, timeout);
  return (
    <section className="tp-sec tp-retry" aria-labelledby="retry-title">
      <h3 id="retry-title">How long could retries take?</h3>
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
      <p><strong>{expectedWait} ms</strong> average wait with full jitter · <strong>{waiting} ms</strong> without jitter</p>
      <div className="tp-retry-controls">
        <Slider label="Timeout per call" min={10} max={1000} step={10} value={timeout} onChange={setTimeoutMs} unit=" ms" />
        <Slider label="Total deadline" min={50} max={5000} step={50} value={deadline} onChange={setDeadline} unit=" ms" />
      </div>
      <p className="tp-retry-result" role="status">
        <strong>{remaining < 0 ? `Over by ${-remaining} ms` : remaining === 0 ? 'No time to spare' : `${remaining} ms to spare`}</strong>
        {count + 1} calls × {timeout} ms = {requests} ms. Add up to {waiting} ms of waiting for a total of {worst} ms.
      </p>
      <p className="tp-note">This assumes every call runs to its timeout. Leave room for processing and check the remaining deadline before each retry.</p>
      <a href="/system-design/03-api-design/18-retries-exponential-backoff-jitter/">See the Python example</a>
      {' · '}<a href="/notes/system-design/SD-C-018.pdf">Download the PDF</a>
    </section>
  );
}
