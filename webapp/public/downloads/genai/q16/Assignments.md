# Quantization · Two experiments and 16 chapter exercises

## 1. Find the first missed review

In Ticket fix the threshold at 0.8. Compare the scores at five, six and ten failures. Which product explains the discrepancy? Repeat at a threshold of 0.82. Use python quantize.py 6 to inspect the original threshold.

<details><summary>Solution</summary>

The reference is 0.77, 0.81 and 0.97 respectively. INT4 stays at 0.60 because 0.04 becomes zero. The first missed review occurs at six. At 0.82 the reference first calls for review at seven. INT8 already calls for review at six, when it reaches about 0.82677.

</details>

## 2. Can smaller groups fit?

In Memory compare group sizes 128 and 32 for INT4 at 16,384 cached tokens. Then change the token count to 20,480. Explain which cost changed.

<details><summary>Solution</summary>

Metadata grows from 0.125 GB to 0.5 GB. At 16,384 tokens the totals are 7.272 and 7.647 GB. At 20,480 tokens they become 7.809 and 8.184 GB. Only the larger group fits the 8 GB estimate at the longer length.

</details>

## Chapter practice


### 00:00:00 Can eight billion weights fit?

Estimate a 3.2 billion parameter model at four precisions. Can a 3 GB device hold the INT8 payload?

<details><summary>Worked answer</summary>

FP32 takes 12.8 GB, FP16 takes 6.4 GB, INT8 takes 3.2 GB and INT4 takes 1.6 GB. The INT8 payload alone exceeds the budget. INT4 leaves 1.4 GB before metadata and runtime costs.

</details>

### 00:04:14 What FP32 actually stores

Write the FP32 fields for negative 3.25. Decode them back to verify the exponent offset.

<details><summary>Worked answer</summary>

The magnitude is 11.01 in binary, normalized to 1.101 times two. The sign is one. The exponent field is 128, written 10000000. The fraction begins 101 and has twenty trailing zeros.

</details>

### 00:08:29 FP16 and the missing increment

Starting at two, add 0.0008 four times, rounding to nearest FP16 after each addition. Compare with rounding once after an exact sum.

<details><summary>Worked answer</summary>

Half a step above two is 0.0009765625. Each small addition disappears. The exact sum 2.0032 rounds to 2.00390625, the second tick above two.

</details>

### 00:12:44 Build an INT8 ruler

Quantize −0.16 with magnitude 1.4. Check the error against half a step. Then try a new input of −1.6 with the same frozen scale.

<details><summary>Worked answer</summary>

The first scaled value is about −14.5143. Code −15 decodes to −0.1653543, missing by about 0.00535. The second input clips to −1.4 and misses by 0.2.

</details>

### 00:16:59 INT4 and the vanishing signal

Unpack hexadecimal 0xD2 and 0x70 using the film convention. Decode all four codes at scale 0.2.

<details><summary>Worked answer</summary>

The unsigned nibbles are 13, 2, 7 and 0. Their signed codes are −3, 2, 7 and 0. The real approximations are −0.6, 0.4, 1.4 and 0. Reversing the nibble order swaps positions in each pair.

</details>

### 00:21:13 Shift the grid with a zero point

Use a grid covering [−1, 2] with 16 unsigned codes. Encode zero, 0.31 and −1.4. What does padding with code zero represent?

<details><summary>Worked answer</summary>

The step is 0.2 and the zero point is 5. The codes are 5, 7 and 0. Decoding yields 0, 0.4 and −1. Code zero means −1, so choose code 5 for a zero border.

</details>

### 00:25:28 Outliers and group size

A row has 130 four-bit weights. Use groups of 64 and one two-byte scale per group. Compare tight packing with padding every group to full width.

<details><summary>Worked answer</summary>

Three groups need six scale bytes. Tight packing uses 65 payload bytes and 71 total. Full blocks use 96 payload bytes and 102 total. The last two weights created a third scale in both cases.

</details>

### 00:29:43 When rounding changes an answer

Find the first integer failure count where the reference requests review at 0.8. Find the first count for INT8 too.

<details><summary>Worked answer</summary>

The reference crosses at six failures. INT8 has a constant contribution of 51 scale units and adds four units per failure. Five failures give about 0.783 and six give about 0.827. INT4 stays at 0.6.

</details>

### 00:33:57 Calibration and clipping

At what integer N does the tighter range first win for total absolute error? What about total squared error?

<details><summary>Worked answer</summary>

For absolute error the break-even point is 14. The tighter range wins from 15. For squared error the break-even point is 196, so the tighter range wins from 197.

</details>

### 00:38:12 After training or during training?

Use codes [7, 5] at scale 0.2 with offset 3. Pair them with [6, 1] at scale 0.1 with offset 2. Compute the dot product in both representations.

<details><summary>Worked answer</summary>

The centered integer dot product is 16 minus 2, or 14. The joint scale is 0.02. In real units, 0.8 times 0.4 plus 0.4 times −0.1 gives 0.28 too.

</details>

### 00:42:27 GPTQ and AWQ by example

Take [0.73, 0.31], nearest [0.8, 0.4] and adjusted [0.8, 0.2]. Compare each candidate for inputs [1, 1] and [1, −1].

<details><summary>Worked answer</summary>

For the sum the target is 1.04. Nearest gives 1.2 and adjusted gives 1.0. For the difference the target is 0.42. Nearest gives 0.4 while adjusted gives 0.6. The preferred candidate reverses.

</details>

### 00:46:42 Activation outliers and SmoothQuant

Keep the weights exact. Quantize [0.2, 0.3, 50] at eight bits. Compare the output with [0.2, 0.3, 5] and a final weight of 1 instead of 0.1.

<details><summary>Worked answer</summary>

The original dot product is 6.3. The first two old codes are both 1, yielding about 6.9685. The new first codes are 5 and 8. The new score is about 6.3386. Weight rounding could change the comparison.

</details>

### 00:50:58 NF4 and QLoRA

Assume 64 weights per group. Each first-level scale uses eight bits. Every 256 groups also share one 32-bit scale. Compute effective bits per weight.

<details><summary>Worked answer</summary>

First-level storage costs 0.125 bits per weight. The extra scale adds 0.001953125. The total is 4.126953125 bits per weight before any padding, codebook storage or other metadata.

</details>

### 00:55:13 Where the other gigabytes went

Estimate the largest whole number of cached positions under the film assumptions. Check both that count and one more.

<details><summary>Worked answer</summary>

There are 2,875,000,000 bytes after the fixed reserve and grouped weights. Floor division by 131,072 gives 21,934 positions. This is a mathematical limit with no safety margin. A real service needs headroom.

</details>

### 00:59:28 Smaller weights and actual speed

A 100 ms request has 60 ms unchanged work. After compression the read takes 10.3125 ms. How much additional serial unpacking time can you tolerate for a 1.25 times speedup?

<details><summary>Worked answer</summary>

The target time is at most 80 ms. Subtract 60 and 10.3125. At most 9.6875 ms of extra serial work remains. This assumption changes if compute and memory traffic overlap.

</details>

### 01:03:44 Three experiments and a verdict

A four-bit candidate fits but misses six urgent tickets in a set of 100. The agreed limit is one. A larger candidate exceeds memory. Which should ship as configured?

<details><summary>Worked answer</summary>

Neither meets both limits. Try smaller groups or higher precision on sensitive rows, then recheck memory and accuracy on fresh examples. A shorter context limit is a separate product decision.

</details>
