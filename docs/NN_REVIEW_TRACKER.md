# Neural Networks review status

This records the December 2026 verification pass for `content/neural-networks/`. It separates checks that ran from claims that still need an executable or editorial review.

## Verified in this pass

| Area | Evidence |
| --- | --- |
| Curriculum coverage | 68 lesson pages across 7 tracks: 10, 11, 10, 9, 10, 9, and 9 lessons. |
| Assessment coverage | Each lesson links a distinct quiz file; all 68 mapped quizzes contain 16 questions. |
| Lesson aids | All 68 lesson pages contain a cheat-sheet block and an interactive lab marker; 22 distinct labs are referenced. |
| Capstone starters | Seven downloadable Python starters exist, one per capstone. All seven parse as Python. |
| Sources and local links | All 68 lesson pages include an external source link. A scan of local Markdown and capstone download links found no missing targets. |
| Repository checks | `npm run lint`, `npm run typecheck`, and `npm run check` passed after the first corrections. Run them again after any later edit. |

## Findings corrected

- Corrected false `float32` underflow claims in gradient clipping and weight initialization, including the distinction between normal and subnormal values.
- Corrected FP16 subnormal and LayerNorm epsilon explanations in the mixed-precision and debugging lessons.
- Replaced universal gradient, update-ratio, and ReLU inactivity thresholds with diagnostic guidance tied to the model and data.
- Replaced dataset-independent perplexity, SNR, latent-activity, and latency targets in the sequence, generative, and deployment capstones with same-split baselines and documented measurements.
- Moved the sequence and generative capstone assignments to the opening, with links to their rubrics.
- Corrected the deployment capstone's model counts to 596,484 teacher and 33,540 student parameters. Its idealized raw-weight compression is about 71.14×; the actual ONNX file and latency ratios must be measured.
- Distinguished dynamic ONNX quantization and an in-process ASGI benchmark from static calibration and a networked production load test. Added ONNX Runtime and FastAPI references.
- Removed unsupported universal INT8 speed and energy claims and absolute generative-model coverage claims.

## Validation still required for a full technical certification

- Execute PyTorch, ONNX, and FastAPI examples against pinned versions in a reproducible Python environment. The available Python interpreter has none of those packages, so syntax checks are the limit of this pass for the seven capstone starters and the deployment example.
- Review each mathematical derivation and external performance claim in the 68 lessons against its cited source. A source link on a page is not proof that every number on that page is sourced.
- Test all 22 labs on a narrow screen and with keyboard navigation. The content checks verify markers and links, not usability.
- Benchmark capstones on stated datasets and hardware before publishing any numeric performance target. The in-process ASGI example is a teaching demonstration.

The 68/68 authored status is verified. This tracker does **not** certify that every lesson's code, numerical claim, or interface has been independently validated.
