# Quantization · 18 interview questions

## 01 · Would sparse activation make an eight-billion-weight file smaller?

00:00:00 Can eight billion weights fit? · Guide page 2

<details><summary>Answer</summary>

Routing changes which tensors a request touches. Unless the deployment omits, compresses or offloads some tensors, the collection of stored weights still needs space. Ask which bytes must be resident.

Divide decimal bytes by 1,073,741,824 to compare a file with a GiB display. Which unit is larger?

</details>

## 02 · Why does 0.73 change even in FP32?

00:04:14 What FP32 actually stores · Guide page 4

<details><summary>Answer</summary>

The denominator of 73/100 contains factors of five. No finite sum of binary fractions is exactly that rational number. A binary32 conversion under nearest rounding gives 0.7300000190734863.

Can you identify the fields that change when the magnitude doubles to 6.5?

</details>

## 03 · Why use a wider accumulator with half precision inputs?

00:08:29 FP16 and the missing increment · Guide page 6

<details><summary>Answer</summary>

A wider sum reduces repeated rounding during reduction. Input conversion can already have discarded information, and casting the final result may round it again. Specify operands, accumulator and output separately.

What changes if each update is 0.0011? Use the local spacing above two.

</details>

## 04 · Why would an exporter avoid code −128?

00:12:44 Build an INT8 ruler · Guide page 8

<details><summary>Answer</summary>

A symmetric scale using 127 steps in each direction has exactly opposite endpoints. A different convention may exploit all 256 codes. Inspect the operator and its bounds before reproducing an export.

Does the guarantee include a rounding tie? Does it include a point two steps beyond an endpoint?

</details>

## 05 · How do you unpack a negative four-bit code?

00:16:59 INT4 and the vanishing signal · Guide page 10

<details><summary>Answer</summary>

Mask the nibble. For ordinary signed two's complement subtract 16 from unsigned values 8 through 15. Check the unused code explicitly if the format reserves it. Then multiply by the scale.

How many bytes of packed labels do you need for five values if each group starts on a fresh byte?

</details>

## 06 · Can the order of shifting and rounding matter?

00:21:13 Shift the grid with a zero point · Guide page 12

<details><summary>Answer</summary>

With ties to even and an odd offset it can. Round 2.5 to 2 and add 3 to get 5. Shift first and round 5.5 to get 6. Specify the ordering in a portability test.

Can the grid represent real zero exactly if the integer zero point is outside the allowed range?

</details>

## 07 · Why might a smaller group improve a layer?

00:25:28 Outliers and group size · Guide page 14

<details><summary>Answer</summary>

A large magnitude affects fewer neighbors. The price is more metadata and possibly more operations or awkward alignment. A different grouping axis can also change which values share a range.

What changes if the next row is allowed to continue the previous partial group?

</details>

## 08 · How can a tiny weight dominate the decision?

00:29:43 When rounding changes an answer · Guide page 16

<details><summary>Answer</summary>

Its feature can be large. With ten failures, a weight change of −0.04 contributes −0.4. The largest weight saw a zero input and therefore had no influence on this example.

What threshold between 0.81 and 0.827 separates the reference and INT8 at six failures?

</details>

## 09 · Is the most common activation range always best?

00:33:57 Calibration and clipping · Guide page 18

<details><summary>Answer</summary>

Frequency matters, but loss depends on magnitude and task cost. Measure rare examples separately, especially when missing one expensive event can dominate the impact of many small wins.

Would weighting the exceptional example twice as heavily change both thresholds?

</details>

## 10 · What does fake quantization simulate?

00:38:12 After training or during training? · Guide page 20

<details><summary>Answer</summary>

It makes the forward pass see rounded and clipped values, often in floating point storage. A surrogate backward rule lets master weights change. Export still requires checking the target runtime.

Can a single combined scale move outside the sum when every product uses unrelated scales?

</details>

## 11 · How do GPTQ and AWQ use calibration differently?

00:42:27 GPTQ and AWQ by example · Guide page 22

<details><summary>Answer</summary>

GPTQ uses input information to compensate for quantization error in remaining weights. AWQ uses activation statistics to select useful channel scalings. Both require checking downstream quality.

Which candidate minimizes total squared error if each input appears exactly once?

</details>

## 12 · How does SmoothQuant differ from an outlier path?

00:46:42 Activation outliers and SmoothQuant · Guide page 24

<details><summary>Answer</summary>

SmoothQuant rescales operands before quantization. LLM.int8() separates exceptional feature dimensions for a higher precision contribution. Compare the supported arithmetic, overhead and actual error.

What would happen to a shared weight scale if the third weight grew to 300?

</details>

## 13 · Which parameters move in QLoRA?

00:50:58 NF4 and QLoRA · Guide page 26

<details><summary>Answer</summary>

Low rank adapters are optimized while the quantized base remains frozen. Computation can use wider operands. Include activation storage and adapter optimizer state when estimating training memory.

Which costs disappear per weight as the number of blocks grows? Which remain constant?

</details>

## 14 · Why can a model start successfully and fail later?

00:55:13 Where the other gigabytes went · Guide page 28

<details><summary>Answer</summary>

A growing cache and temporary buffers can push an already loaded model above the available memory. A fixed allocation policy can move the same failure to startup.

Would your admission limit double if only half of the model layers used this cache?

</details>

## 15 · When might an INT4 model be slower than FP16?

00:59:28 Smaller weights and actual speed · Guide page 30

<details><summary>Answer</summary>

An inefficient kernel may unpack too much data, use expensive conversions or lose vectorization. A compute-bound workload may benefit little from lower traffic. Inspect fallback paths and batch sizes.

How would halving the bandwidth change the two traffic terms if everything else stayed fixed?

</details>

## 16 · How would you defend a mixed precision deployment?

01:03:44 Three experiments and a verdict · Guide page 32

<details><summary>Answer</summary>

Identify a sensitive layer or group from held-out errors, restore its precision and retest. Include kernel availability, actual peak memory, throughput and rollback criteria in the recommendation.

What evidence would convince you that the change generalizes beyond these 100 tickets?

</details>

## 17 · How would you test a new packed format?

Start with known positive, negative and zero codes. Verify the nibble order and scale bytes. Compare a single dot product with a high precision reference and check an incomplete final block. See guide pages 10 and 15.

## 18 · What if the median improves but the 95th percentile gets worse?

Check warm-up, queuing, batch shapes, fallback kernels and cache pressure. Compare repeated runs on the same prompt mix and check the service target before rollout. See guide page 37.
