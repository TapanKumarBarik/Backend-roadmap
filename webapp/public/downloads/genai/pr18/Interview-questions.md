# Pruning and sparsity · 18 interview questions

## 01 · What evidence supports a pruning speedup?

00:00:00 Half the weights, twice the speed? · Guide page 2

<details><summary>Answer</summary>

Show which operator ran, how much time it occupied before pruning and the distribution of full request times on identical hardware and traffic. Compare task quality on the same examples.

A profile of the new model alone cannot tell you how much time the old operation consumed.

</details>

## 02 · Can a small coefficient dominate a large one?

00:04:10 Follow one parcel through a layer · Guide page 4

<details><summary>Answer</summary>

Yes. The row sums products. Ten retries contribute 0.50 through a weight of 0.05, more than one mismatch contributes through 0.40. A coefficient only makes sense together with the units of its input.

A score of 1.50 is an unnormalized decision score. Interpreting it as a probability would be a mistake.

</details>

## 03 · Does a denser mask always reproduce a row more accurately?

00:08:26 Make a mask and count the zeros · Guide page 6

<details><summary>Answer</summary>

Two omitted terms can cancel. Restoring only one exposes the full error of the other. A proof based on the sum of absolute contributions gives an upper bound rather than the actual signed error.

The closest score and the same decision are different tests. Always record the threshold.

</details>

## 04 · Why might a global cutoff erase an entire row?

00:12:41 Magnitude pruning and its blind spot · Guide page 8

<details><summary>Answer</summary>

Rows can operate at very different scales. A single global cutoff can spend every surviving connection on one row. A row quota protects coverage but can also force the model to keep a weak connection.

Protecting the second output costs more total squared error here. Ask which output matters downstream.

</details>

## 05 · How can calibration change the mask for an unchanged test parcel?

00:16:56 Wanda and the size of an input · Guide page 10

<details><summary>Answer</summary>

The sample sets the column lengths used for ranking. A sample with few retries gives the retry input a small norm. The selected weights can therefore change before inference starts.

The calibration examples choose a mask. Keep a separate sample for the final claim about quality.

</details>

## 06 · Why can a smaller dense layer be easier to deploy?

00:21:11 Remove a neuron without breaking the layer · Guide page 12

<details><summary>Answer</summary>

After removing matching dimensions, a smaller matrix can use ordinary dense kernels. Actual efficiency still depends on shape, alignment and the runtime. Changing a shared width requires updating every dependent operation.

Zeroing a row while leaving its bias active can still produce a nonzero hidden activation.

</details>

## 07 · How would you validate a two-out-of-four export?

00:25:26 The two out of four rule · Guide page 14

<details><summary>Answer</summary>

Inspect the actual operand layout. Walk groups along the axis the kernel consumes, count nonzeros and check shape, data type and packing requirements. Then confirm that the runtime selected the expected implementation.

A group with fewer than two nonzeros may be accepted by a particular runtime. The exercise counts exactly two.

</details>

## 08 · When can recovery training fail even with perfect optimization?

00:29:39 Recover accuracy after pruning · Guide page 16

<details><summary>Answer</summary>

If two inputs become identical after masking but require different outputs, a deterministic model seeing only the surviving signals must return one answer for both. More training cannot recover the missing distinction.

The derivative of half squared error differs by a factor of two from the derivative of squared error.

</details>

## 09 · How do you isolate the effect of initialization?

00:33:54 The lottery ticket experiment · Guide page 18

<details><summary>Answer</summary>

Train the same discovered mask twice, once with the original surviving initial values and once with a fresh draw from the same distribution. Repeat over seeds and compare validation performance at a fixed training budget.

Report the compute spent finding the mask separately from the cost of a single sparse training run.

</details>

## 10 · Why does the local reconstruction problem need care with correlated inputs?

00:38:10 SparseGPT and local compensation · Guide page 20

<details><summary>Answer</summary>

Redundant columns can make the Gram matrix singular. Damping improves numerical conditioning, but a stable calculation still needs representative data. Output reconstruction measures only the layer and inputs under study.

This scalar least-squares fit illustrates compensation. SparseGPT uses a scalable approximate procedure across blocks of weights.

</details>

## 11 · Why can a matrix with many zeros take more space?

00:42:25 Why a sparse file can be larger · Guide page 22

<details><summary>Answer</summary>

A survivor can cost more than one dense entry because it carries an address. Fixed row offsets add another charge. The break-even point depends on both index width and matrix shape.

Check that the index type represents the final offset as well as the largest column number.

</details>

## 12 · Why might an eligible layer still run a dense kernel?

00:46:41 How hardware skips the work · Guide page 24

<details><summary>Answer</summary>

The runtime can compare available implementations and choose the fastest for that shape. Packing, alignment and small batches can erase an arithmetic advantage. Inspect the chosen tactic in the built engine.

The four-bit map is a classroom encoding. Verify the actual device layout before budgeting memory.

</details>

## 13 · How can a kernel that runs twice as fast still miss an 80 ms target?

00:50:56 Why the stopwatch barely moves · Guide page 26

<details><summary>Answer</summary>

The unchanged operations and any extra work set a floor. Start from the full time, subtract only the time actually saved and add recurring overhead. Measure a complete request to validate the prediction.

Adding separate p95 values does not generally recover the p95 of a request. Measure the end-to-end distribution.

</details>

## 14 · How can precision rise while recall falls?

00:55:12 Which mistakes can you afford? · Guide page 28

<details><summary>Answer</summary>

A model that asks for fewer inspections can eliminate false alarms while missing more real incidents. Precision divides by requested inspections. Recall divides by all incidents that required inspection.

A single case moves recall by five percentage points when there are only twenty positives. Treat the example as a small audit.

</details>

## 15 · What goes wrong if you write integer zero into every pruned slot?

00:59:27 Pruning plus quantization and distillation · Guide page 30

<details><summary>Answer</summary>

Under affine quantization a stored code q decodes as scale times q minus the zero point inside parentheses. If the zero point is three, code zero is negative. An explicit masked slot needs the code for real zero.

A runtime must support the combined representation to exploit it. Separate support for each technique is insufficient evidence.

</details>

## 16 · What would you do if a candidate meets latency but fails recall?

01:03:43 Three experiments and a verdict · Guide page 32

<details><summary>Answer</summary>

Keep the baseline in service. Inspect disagreements by slice, change the calibration mix or pruning budget, tune on validation data and evaluate a frozen replacement on an untouched set before a limited rollout.

Keep a tested fallback and the original checkpoint. A smaller file cannot compensate for a failed safety or quality gate.

</details>

## 17 · Is the whole network 50% sparse if you remove half the feed-forward weights?

Count the original slots. If feed-forward layers contain 60% of all parameters and every other weight stays dense, then 30% of the original slots have been removed. Report the denominator, along with any excluded embeddings or shared tensors.

## 18 · What if a checkpoint grows after you apply a mask?

Inspect the serialized tensors for both the original weights and a stored mask. Count their bytes, plus any training state. Export a clean inference artifact, verify that its outputs agree with the masked reference and measure its storage separately from loaded device memory.
