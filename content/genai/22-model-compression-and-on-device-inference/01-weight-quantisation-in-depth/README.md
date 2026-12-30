# Quantization Explained — FP32, FP16, INT8 and INT4

You load a 4 GB model on a device with 8 GB free. The first chat works. After you paste a long document, the next request runs out of memory. To see why, follow one weight from its bits to a decision, then count everything that grows as you chat.

## How much of 0.73 survives?

A clothing tag might list a length in centimeters or inches. A quantized weight needs its units too. In the [interactive lab](/downloads/genai/q16/lab.html), start with a weight of 0.73 and a maximum magnitude of 1.4.

| Format | How it stores a number | Reconstructed value | Raw size for 8B weights |
| --- | --- | --- | --- |
| FP32 | 1 sign, 8 exponent and 23 fraction bits | 0.7300000191 | 32 GB |
| FP16 | 1 sign, 5 exponent and 10 fraction bits | 0.72998046875 | 16 GB |
| INT8 | Code 66 at a step of 1.4 / 127 | 0.7275590551 | 8 GB |
| INT4 | Code 4 at a step of 1.4 / 7 | 0.8 | 4 GB |

The integer examples use a signed symmetric grid. Leave the most negative code unused, divide each weight by the shared step, round to nearest with ties to even and clamp to the endpoints. Multiply the code by the step to decode. An affine grid also needs a zero point. Its decoder subtracts that offset before multiplying.

**Predict the jump.** Choose 0.69 and then 0.71 in Ruler. With a step of 0.2, the closest ticks are 0.6 and 0.8. The output jumps ten times as far as the input moved.

## When does a support ticket get missed?

A toy classifier sends a ticket for review at a score of 0.8 or above. The third input counts repeated failures. All three versions see the same input of `[0, 1, 10, 1]`.

| Representation | Weights or integer codes | Score | Review |
| --- | --- | --- | --- |
| Reference | −1.4, −0.16, 0.04, 0.73 | 0.97 | Yes |
| INT8 | −127, −15, 4, 66 | 91 × 1.4 / 127 ≈ 1.00315 | Yes |
| INT4 | −7, −1, 0, 4 | 3 × 0.2 = 0.6 | No |

The largest weight contributes nothing because its input is zero. Losing the small weight of 0.04 removes 0.4 from the score. Switch to **Ticket**, start at zero failures and work upward. At six failures the reference reaches 0.81. The INT4 score stays at 0.6.

## Why a long chat changes the budget

Assume tightly packed INT4 codes and one two-byte scale for each group of 128 weights. The scales add 0.125 GB. Reserve another 1 GB for runtime costs. On our imaginary 8 GB device there are now 2.875 GB left for the KV cache.

For full attention with 32 layers, 8 KV heads, 128 elements per head and two bytes per element, a cached token costs **2 × 32 × 8 × 128 × 2 = 131,072 bytes**. The first factor counts keys and values.

| Independent chats | Tokens per chat | Total estimate |
| --- | --- | --- |
| 1 | 16,384 | 7.272 GB |
| 1 | 24,576 | 8.346 GB |
| 2 | 12,288 | 8.346 GB |

Try **Memory** to compare the last two rows. This estimate assumes no shared prefixes, padding or extra workspace beyond the reserve. Measure the actual loading peak and runtime behavior before choosing a limit.

## Choose a paper by the problem you see

- When rounding changes the layer output, compare [GPTQ](https://arxiv.org/pdf/2210.17323) and [AWQ](https://arxiv.org/abs/2306.00978).
- When one activation dominates the range, compare the separate outlier path in [LLM.int8()](https://arxiv.org/pdf/2208.07339) with channel rescaling in [SmoothQuant](https://arxiv.org/pdf/2211.10438).
- For nonuniform four-bit values, frozen base weights and adapters, read [QLoRA](https://arxiv.org/pdf/2305.14314).

Use the [illustrated guide](/downloads/genai/q16/Guide.pdf) to work through the calculations, then test yourself with the [formula sheet](/downloads/genai/q16/Cheat-sheet.pdf). For more on file formats, see [INT8, INT4 and GGUF](../../04-training-fine-tuning-and-alignment/15-quantization-int8-int4-gguf/README.md).

Continue with [Knowledge Distillation](../04-distillation-for-smaller-serving-models/README.md) to train a smaller model from a teacher’s predictions and check when its mistakes matter.

[Return to Model Compression and On-Device Inference](../README.md)
