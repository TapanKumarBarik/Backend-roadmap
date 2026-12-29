// Lesson 00 of the LangChain and LangGraph track: Program 2 (amplification.py) written out in JavaScript, and the eight rows of Program 1 as the lesson recorded them.
// Layers multiply: a worker that redelivers, a framework retry and the SDK's own retries each repeat the whole layer below.

/** Program 2's constants: a made-up 10 s timeout on every attempt, and one shared backoff curve (0.5 s doubling, capped at 8 s). */
export const TIMEOUT_S = 10;
export const BASE_S = 0.5;
export const CAP_S = 8;

/** The attempts of each layer the lesson starts from: the SDK's 1 + 2 retries, with_retry(stop_after_attempt=3), a worker that delivers 3 times. */
export const DEFAULTS = { sdk: 3, framework: 3, worker: 3 };

/** The most HTTP requests one logical call can send: the product of the attempts of every layer, (1 + R_sdk) x (1 + R_fw) x (1 + R_app). */
export const maxRequests = ({ sdk, framework, worker }) => sdk * framework * worker;

/** Program 2's worst_case(layers): `layers` lists the retries each layer adds, so the attempts are 1 + r for each and they multiply. Returns the requests and a rough worst wall time in seconds (not a measurement). */
export function worstCase(layers, timeout = TIMEOUT_S, base = BASE_S, cap = CAP_S) {
  let attempts = 1;
  for (const r of layers) attempts *= 1 + r;
  let wait = 0;
  for (let i = 0; i < attempts - 1; i += 1) wait += Math.min(cap, base * 2 ** Math.min(i, 6));
  return { attempts, seconds: attempts * timeout + wait };
}

/** The same, from the three attempt counts the piece's sliders hold. */
export const worstOf = ({ sdk, framework, worker }) => worstCase([sdk - 1, framework - 1, worker - 1]);

/** The layers from the outside in, each with the number of calls that reach the layer below it. */
export function ladder({ sdk, framework, worker }) {
  const jobs = worker;
  const modelCalls = jobs * framework;
  return [
    { layer: 'worker', attempts: worker, below: jobs },
    { layer: 'framework', attempts: framework, below: modelCalls },
    { layer: 'sdk', attempts: sdk, below: modelCalls * sdk }
  ];
}

/** The four rows Program 2 printed, with the layers as lists of retries. */
export const PROGRAM_2 = [
  { label: 'SDK default only', layers: [2], requests: 3, seconds: 31.5 },
  { label: 'SDK default + with_retry(3 attempts)', layers: [2, 2], requests: 9, seconds: 129.5 },
  { label: '... + worker redelivers 3 times', layers: [2, 2, 2], requests: 27, seconds: 453.5 },
  { label: 'one owner: SDK 0, worker 2', layers: [0, 2], requests: 3, seconds: 31.5 }
];

/** Program 1 as the lesson pasted it (a local stand-in that always answers 429, run on 2026-12-28): a recorded run, never recomputed. `attempts` is the same row as the piece's three sliders. */
export const RECORDED = [
  { label: 'openai SDK, defaults', attempts: { sdk: 3, framework: 1, worker: 1 }, requests: 3, error: 'RateLimitError', seconds: 0.08 },
  { label: 'openai SDK, max_retries=0', attempts: { sdk: 1, framework: 1, worker: 1 }, requests: 1, error: 'RateLimitError', seconds: 0.02 },
  { label: 'ChatOpenAI, defaults', attempts: { sdk: 3, framework: 1, worker: 1 }, requests: 3, error: 'OpenAIRateLimitError', seconds: 0.02 },
  { label: 'ChatOpenAI, max_retries=0', attempts: { sdk: 1, framework: 1, worker: 1 }, requests: 1, error: 'OpenAIRateLimitError', seconds: 0.0 },
  { label: 'ChatOpenAI defaults + .with_retry(stop_after_attempt=3)', attempts: { sdk: 3, framework: 3, worker: 1 }, requests: 9, error: 'OpenAIRateLimitError', seconds: 3.55 },
  { label: 'ChatOpenAI max_retries=0 + .with_retry(stop_after_attempt=3)', attempts: { sdk: 1, framework: 3, worker: 1 }, requests: 3, error: 'OpenAIRateLimitError', seconds: 3.87 },
  { label: 'defaults + .with_retry(3) + worker redelivers 3 times', attempts: { sdk: 3, framework: 3, worker: 3 }, requests: 27, error: 'OpenAIRateLimitError', seconds: 11.32 },
  { label: 'one owner: max_retries=0, worker redelivers 3 times', attempts: { sdk: 1, framework: 1, worker: 3 }, requests: 3, error: 'OpenAIRateLimitError', seconds: 0.01 }
];

/** Rows of the recorded run that have exactly these attempts at each layer (the same shape as the sliders). */
export const recordedFor = (a) => RECORDED.filter((r) => r.attempts.sdk === a.sdk && r.attempts.framework === a.framework && r.attempts.worker === a.worker);

/** Starting points: the three the lesson multiplies by hand (Program 2's rows, Checkpoint 1, and the "change one thing" row of the lab). */
export const PRESETS = [
  { id: 'default', attempts: { sdk: 3, framework: 1, worker: 1 } },
  { id: 'stacked', attempts: { sdk: 3, framework: 3, worker: 1 } },
  { id: 'redelivery', attempts: { sdk: 3, framework: 3, worker: 3 } },
  { id: 'owner', attempts: { sdk: 1, framework: 1, worker: 3 } },
  { id: 'checkpoint', attempts: { sdk: 3, framework: 4, worker: 3 } },
  { id: 'predict', attempts: { sdk: 2, framework: 2, worker: 1 } }
];
