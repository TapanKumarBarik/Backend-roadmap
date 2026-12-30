# Pruning and sparsity · Two experiments and 16 chapter exercises

## 1. Change the calibration traffic

In Connections, set ten retries and keep the threshold at 1.25. Try Magnitude, Wanda with Original and Wanda with Quiet. Repeat at five retries. Can any of the three masks reproduce the dense route at both points?

<details><summary>Solution</summary>

Magnitude and Quiet both select damage and mismatch, giving 1.20 for either parcel. Original selects damage and retries, giving 1.30 and 1.05. The dense model inspects both at 1.50 and 1.25. Only Original agrees on the first parcel. None agree on the second. Try keeping three wires and restoring mismatch to the Original choice. Both now go to inspection, but zero retries gives 1.20 instead of 1.00. Check the full range before trusting this change.

</details>

## 2. Negotiate a time budget

In Timing, start with Opening puzzle. Then use 60% eligible and Erase the gain. With 60% eligible and a twofold kernel speedup, what is the maximum recurring overhead allowed for a target of 80 ms?

<details><summary>Solution</summary>

The presets give 99, 70 and 100 ms. The 60 ms operation now costs 30 ms. Add the unchanged 40 ms. A deadline of 80 ms leaves 10 ms for overhead. A measured tail latency requirement needs real request traces.

</details>

## Chapter practice

### 00:00:00 Half the weights, twice the speed?

A 50 ms request spends 6 ms in a layer. The layer gets three times faster. Packing adds 1 ms per request. Find the new time and the fraction saved.

<details><summary>Worked answer</summary>

The rest takes 44 ms. Add 2 ms for the layer and 1 ms for packing. Saving 3 out of 50 ms gives 6%. A one-time conversion at startup would change this calculation.

</details>

### 00:04:10 Follow one parcel through a layer

With damage 1, clean reads 2 and mismatch 1, compare four and five retries. How does a third clean read move the boundary?

<details><summary>Worked answer</summary>

At four retries the score is 1.20. At five it reaches 1.25. An extra clean read subtracts 0.10, so two additional retries are needed. The new boundary is seven.

</details>

### 00:08:26 Make a mask and count the zeros

Compare the absolute errors for AD, ABD and ACD. Use the original parcel with ten retries and the dense score of 1.50. Which three-wire choice is closest among those two?

<details><summary>Worked answer</summary>

AD gives 1.20 and misses by 0.30. Restoring B gives 1.00 and misses by 0.50. Restoring C gives 1.70 and misses by 0.20. Of the two restorations, C is better on this parcel.

</details>

### 00:12:41 Magnitude pruning and its blind spot

Rank the absolute weights in two rows, [8,7,6,5] and [4,3,2,1]. Keep four globally and then two per row. Use all-one inputs. Compute both output vectors.

<details><summary>Worked answer</summary>

The dense outputs are 26 and 10. Global selection keeps the first row intact and gives [26,0]. The local quota gives [15,7]. Neither result establishes which task will perform better.

</details>

### 00:16:56 Wanda and the size of an input

Hold the mismatch column at [1,0]. The first retry count is six. What is the smallest whole second count that puts retries strictly above mismatch?

<details><summary>Worked answer</summary>

The retry norm must exceed eight. Squaring both sides leaves the second count squared greater than 28. Five fails and six works. The other two scores stay near 1.13 and 0.28.

</details>

### 00:21:11 Remove a neuron without breaking the layer

A 3 → 4 → 2 network has biases in both layers. Add a parallel one-output head with its own bias reading the same hidden layer. Remove one hidden unit. Count both models.

<details><summary>Worked answer</summary>

The original has 16 parameters in the first layer, 10 in the second and 5 in the extra head. After surgery these counts become 12, 8 and 4. The output biases survive.

</details>

### 00:25:26 The two out of four rule

How many ways can you keep exactly four of eight positions? Of those, how many keep exactly two in each four-position group? Assume fixed groups and distinct slots.

<details><summary>Worked answer</summary>

Choose four of eight for 70 masks. Each group admits six pairs, giving 36 legal masks. Only about 51.4% of uniformly sampled four-survivor masks meet this exact quota.

</details>

### 00:29:39 Recover accuracy after pruning

Keep only A and D, both equal to one. Two parcels have dense targets 1.00 and 1.50. Find the shared prediction that minimizes mean squared error and route both parcels.

<details><summary>Worked answer</summary>

The mean target is 1.25. Each error has magnitude 0.25 and the mean squared error is 0.0625. Both parcels are inspected at equality, so one route disagrees with the teacher.

</details>

### 00:33:54 The lottery ticket experiment

Start at [0.2,−0.3,0.1,0.6]. End at [0.8,−0.1,0.05,0.4]. Retain A and D. Compare the initial output after resetting with the output from continued fine-tuning before its first update. Use all ones.

<details><summary>Worked answer</summary>

Resetting restores 0.2 and 0.6. Continuing keeps 0.8 and 0.4. Their scores differ by 0.4 before any new updates. Training from scratch with a fresh draw is a third experiment.

</details>

### 00:38:10 SparseGPT and local compensation

The row [0.6,0.2] acts on [1,2], [2,4] and [1,0]. Delete the second weight. Fit one coefficient by least squares on all three examples and compare it with fitting only the first two.

<details><summary>Worked answer</summary>

The targets are 1, 2 and 0.6. Using all three gives 5.6 divided by 6, about 0.9333. The first two alone give 1. Including the exception reduces its absolute error from 0.4 to about 0.3333.

</details>

### 00:42:25 Why a sparse file can be larger

Take an 8 by 8 matrix with two-byte values and four-byte indices and offsets. Find the largest integer number of survivors that makes CSR strictly smaller. Test the next integer.

<details><summary>Worked answer</summary>

Dense storage is 128 bytes. Nine offsets cost 36. At 15 survivors the total is 126 bytes. At 16 it is 132. Removing three quarters of the entries still loses this comparison.

</details>

### 00:46:41 How hardware skips the work

Pack seven groups of four FP16 weights. Each group keeps two values plus four map bits. Compare tight packing across groups with rounding every group separately to whole bytes.

<details><summary>Worked answer</summary>

Seven groups require 252 bits, rounded once to 32 bytes. Rounding each 36-bit group separately costs 5 bytes per group or 35 bytes. The original occupies 56 bytes.

</details>

### 00:50:56 Why the stopwatch barely moves

A 100 ms service must finish within 80 ms. The candidate doubles kernel speed and adds 6 ms. What is the smallest original kernel time that can meet the target?

<details><summary>Worked answer</summary>

The kernel must save 26 ms. Doubling speed saves half its old time, so it must originally occupy at least 52 ms. At 52 the total is 48 plus 26 plus 6.

</details>

### 00:55:12 Which mistakes can you afford?

An unnecessary check costs one unit. Let a missed inspection cost c units. Dense misses two and adds eight checks. Pruned misses six and adds four checks. Find the crossover.

<details><summary>Worked answer</summary>

The costs are equal at c equal to one. Above one the dense model wins on error cost. At c equal to two, the totals are 12 and 16. A separate recall floor may decide the choice first.

</details>

### 00:59:27 Pruning plus quantization and distillation

Store 128 four-bit weights. Use a 16-bit scale per 32 original positions. Compare dense and two-of-four packed payloads with a four-bit map per group and the same four scales.

<details><summary>Worked answer</summary>

Four scales use eight bytes. Dense values use 64 bytes. The packed version needs 32 groups of 12 bits or 48 bytes. The saving is 16 out of 72 bytes, about 22.2%.

</details>

### 01:03:43 Three experiments and a verdict

A candidate has 14 true positives out of 20 and takes an estimated 78 ms. The gates are at least 85% recall and measured p95 at most 80 ms. How many additional positives are needed and which gate is unresolved?

<details><summary>Worked answer</summary>

Seventeen positives are required, a deficit of three. The arithmetic estimate cannot establish p95. The candidate fails recall and has no measured latency verdict. Keep the dense baseline while collecting evidence.

</details>
