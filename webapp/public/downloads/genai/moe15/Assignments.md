# Mixture of Experts · Experiments and worked answers

## 1. Cross a routing boundary

Select two winners. Keep x = 1. Try y = 1.99, 2 and 2.01. Record both expert names, both weights and the mixed output for each run. Why might the update jump even though the percentages stay close?

<details><summary>Solution</summary>

B wins first. A is second at 1.99 and at the exact tie. C overtakes A at 2.01. The weight on the second expert stays close to 27 percent but the function behind it changes. Confirm with python router.py 1 2.01 2.

</details>

## 2. Rescue the last token

Choose Capacity and two slots. Compare Original, Reordered and Balanced. Record the number of dropped assignments and the number of original tokens without any expert update. Repeat with three slots and the skewed batch.

<details><summary>Solution</summary>

The first two orders lose two tickets each. Only Original loses both tickets of the same token. Balanced has no losses. The skewed batch drops one ticket at capacity three, leaving five reserved positions empty.

</details>

## Chapter practice

### 00:00:00 How can both numbers be true?

Three passengers receive tickets for counters (2, 5), (5, 7) and (2, 7). Then a fourth gets (1, 5). Count visits, distinct counters and the busiest counter before and after.

<details><summary>Worked answer</summary>

Start with six visits across three counters. Each has two visits. After the fourth passenger, eight visits span four counters and counter 5 has three. Two visits per person tell us neither the union nor the longest queue.

</details>

### 00:04:49 Where experts live in a transformer

Compare “The bank was muddy” with “The bank was closed”. Assume identical tokenization through bank. Then compare “river bank” with “central bank”. Which is the better test of context at bank?

<details><summary>Worked answer</summary>

The first pair has the same visible prefix at bank. Later words cannot help that decision. The second pair changes the prefix. Control token boundaries, position, layer and randomness before attributing a route change to meaning.

</details>

### 00:09:50 Counting weights and counting work

Each of eight experts has 16 weights. A two-coordinate router has 16 weights. Two experts run and another 48 weights are shared. Compute total and active counts, then repeat with four active experts.

<details><summary>Worked answer</summary>

Storage is 192. Two winners use 96 weights and four use 128. The routed fraction doubles from a quarter to a half, while the whole-layer active fraction rises from one half to two thirds.

</details>

### 00:14:51 Calculating router scores by hand

For positive x, solve the boundary between A and C. Set x to 1.5. Predict the winning pair when y is 2.99, 3.00 and 3.01. Earlier letters win exact ties.

<details><summary>Worked answer</summary>

Set x equal to y minus x. The boundary is y equal to twice x. B wins first at all three points. A wins second below the boundary and at equality under our convention. C wins just above it.

</details>

### 00:19:51 Turning scores into a mixture

The full distribution is 0.50, 0.25, 0.15, 0.10. Take two. Let A return 3 and B return 0. Compute the update under both rules.

<details><summary>Worked answer</summary>

Retaining the original probabilities gives 1.5. Renormalizing divides the two weights by 0.75. They become two thirds and one third, giving 2. The residual, if present, gets added afterwards.

</details>

### 00:24:52 Inside the winning experts

Suppose A returns (6, 0), B returns (0, 2) and A receives 25 percent. Compute the update and add a residual of (1, 2). Which point lies on the original line?

<details><summary>Worked answer</summary>

The scaled vectors are (1.5, 0) and (0, 1.5). Their sum is (1.5, 1.5). It satisfies the line equation. The final row (2.5, 3.5) need not satisfy it.

</details>

### 00:29:53 From one token to a batch

Expert A processes positions 1, 3 and 4 and returns scalar values 7, 10 and 9. D returns 2 for position 3. That token sends a quarter of its mass to A. Recover its update.

<details><summary>Worked answer</summary>

Position 3 occupies the second slot of the A group. Select 10 and combine it with 2. Multiplying 10 by a quarter and 2 by three quarters gives 4. Using the third slot by mistake gives 3.75.

</details>

### 00:34:49 Capacity and overflow

For loads (3, 3, 1, 1) with capacity two, compare the original order and Reordered in the lab. State the route loss, the fraction of tokens affected and the fraction without any route.

<details><summary>Worked answer</summary>

The original order rejects both routes of T4. A quarter of tokens are affected and a quarter lose all routes. The other order rejects one route each for T2 and T3. Half are affected but none lose both.

</details>

### 00:39:50 How the router learns

Compute half the squared error at shares 0.49 and 0.51. Subtract the first loss from the second and divide by 0.02. Compare with the derivative at 0.50.

<details><summary>Worked answer</summary>

The outputs are 1.98 and 2.02. The losses are 0.5202 and 0.4802. Their difference is negative 0.04. Dividing by the step span gives negative 2, agreeing with the analytic derivative.

</details>

### 00:44:51 Balancing without losing specialization

Four experts receive winning fractions (0.5, 0.25, 0.25, 0). Mean gate probabilities are (0.4, 0.3, 0.2, 0.1). Evaluate the Switch expression with coefficient 0.01.

<details><summary>Worked answer</summary>

The four products are 0.20, 0.075, 0.05 and 0. Multiplying their sum by four gives 1.3. The training objective receives 0.013. Compare with 0.01 for uniform counts and probabilities.

</details>

### 00:49:52 From sparse gates to Switch Transformers

A winner returns 8 with probability 0.6. A competing score rises and the winner now has probability 0.51. Its identity stays unchanged. Compare the two updates and a selected-only top-one gate.

<details><summary>Worked answer</summary>

The original contribution is 4.8. It falls to 4.08. A selected-only top-one gate would give 8 both times. The change of 0.72 comes entirely from the scale of the retained share.

</details>

### 00:54:53 Mixtral and the myth of job titles

Fit a toy accounting model with common weights S and eight equal expert groups P. Use the two rounded Mixtral counts. Estimate S and P in billions.

<details><summary>Worked answer</summary>

Subtract the active equation from the stored equation. Six groups explain 33.8 billion. P is about 5.63 billion and S about 1.63 billion. These are aggregate estimates from rounded figures, not a reconstruction of individual tensors.

</details>

### 00:59:54 DeepSeek and the shared path

A, B and C have affinities 0.8, 0.6 and 0.55. Ranking biases are 0, −0.1 and +0.1. Select two. What error results from normalizing the adjusted values?

<details><summary>Worked answer</summary>

A and C win. The correct relative share for C is 0.55 divided by 1.35, about 40.74 percent. Using 0.65 divided by 1.45 gives 44.83 percent, an excess of about 4.09 percentage points.

</details>

### 01:04:54 When experts live on different GPUs

A batch has 512 positions. Each makes two visits, of which one quarter are remote. Each remote visit sends and receives 4096 two-byte values. Count the raw payload in MiB.

<details><summary>Worked answer</summary>

There are 1024 visits and 256 remote visits. A round trip costs 16384 bytes. Multiplying gives 4194304 bytes, exactly 4 MiB. This excludes metadata, padding and retransmission.

</details>

### 01:09:55 Memory and speed are different budgets

Start at 100 ms, with 60 ms spent on expert work. Improve that work by a factor of four. How much extra serial overhead can be added before losing the entire speedup?

<details><summary>Worked answer</summary>

The optimized portion needs 15 ms. With 40 ms unchanged, the new subtotal is 55 ms. At 45 ms overhead you break even. For an actual speedup the added serial cost must stay below 45 ms.

</details>

### 01:14:57 Nine lines of Python

Run the script with x equal to 1, y equal to 3 and k equal to 2. Predict the order and compute the update using the added C expert, which returns the positive parts of (y, x).

<details><summary>Worked answer</summary>

B returns (0, 7) and C returns (3, 1). Their shares are about 0.7311 and 0.2689. The update is (0.807, 5.386). Add the input to obtain (1.807, 8.386).

</details>

### 01:19:58 Try the routing simulator

At (2, 1) select one expert. Compute the surviving weight from the full softmax. Compare with the result when only selected scores are normalized.

<details><summary>Worked answer</summary>

A wins. Subtract 2 from all four logits. The full denominator is about 1.5530 and the share is about 64.39 percent. A softmax over A alone gives 100 percent.

</details>

### 01:24:58 The interview and the bigger picture

A model keeps 12 billion common weights plus sixteen groups of 2 billion each. It activates three groups. Estimate total weights, active weights and raw two-byte storage.

<details><summary>Worked answer</summary>

Total is 44 billion. Active is 18 billion. Raw storage is 88 decimal GB. The active fraction is about 40.9 percent even though the router selects only 18.75 percent of candidates.

</details>
