# Knowledge distillation · Two experiments and 16 chapter exercises

## 1. A teacher with an obsolete rule

Keep temperature at 2. Use the helpful teacher, the old policy and labels only. Compare after one and two updates. Record the first step at which refunds wins and explain whether these results tell us anything about other customers.

<details><summary>Solution</summary>

Helpful guidance changes the team on step two. Old policy still chooses delivery on step two. Labels alone change it on step one. At step two the probability of refunds is about 59.30%, 39.44% and 65.65% respectively. These are three free logits. Evaluate a trained network on held-out tickets before claiming generalization.

</details>

## 2. Find a pricing limit and a latency limit

Use Serving at one million tickets. Compare 5%, 6%, 20% and 75% escalation. Compute savings and the 95th percentile. Which rates meet both a positive saving and a p95 of at most 110 ms?

<details><summary>Solution</summary>

Savings are $2,800, $2,760, $2,200 and $0 per month respectively. Under the fixed delay example p95 is 20 ms at 5% and 120 ms at the other three rates. Only 5% meets the two stated tests. Check quality separately.

</details>

## Chapter practice

### 00:00:00 What does the runner-up know?

Two teachers both predict refunds. A returns [0.75, 0.20, 0.05] and B returns [0.75, 0.05, 0.20]. Rank them using only the confirmed label. What extra evidence could separate them?

<details><summary>Worked answer</summary>

Both assign 0.75 to the correct label, so they tie on this example under hard cross entropy. Compare their results on messages that change the requested action, including delivery and billing variants.

</details>

### 00:04:10 Build the classroom

The service returns billing, delivery, refunds in that order. The values are [0.05, 0.19, 0.76]. Convert to the student order and identify the wrong winner if the raw array were used.

<details><summary>Worked answer</summary>

Read by name and return [0.76, 0.19, 0.05]. The raw ordering would assign the largest value to billing in the student interface. Both rows still sum to one.

</details>

### 00:08:26 From raw scores to soft targets

Take scores [1002, 1001, 1000]. Compute their softmax without evaluating exp(1002). Then subtract 1000 from the original scores and compare.

<details><summary>Worked answer</summary>

Shift by the largest logit. The votes are about 1, 0.367879 and 0.135335. Normalize to [0.665241, 0.244728, 0.090031]. Starting from [2, 1, 0] yields the same three shares.

</details>

### 00:12:41 Temperature changes the lesson

The original refund to delivery odds are four to one. At what temperature do they become two to one? At what positive temperature can delivery become first?

<details><summary>Worked answer</summary>

The gap is ln 4. Solving ln 4 divided by T equals ln 2 gives T = 2. No positive finite temperature reverses a strictly ordered pair. An exact tie stays tied.

</details>

### 00:16:56 Measure the disagreement

For p = [4, 2, 1] divided by seven and q = [1, 2, 1] divided by four, calculate the three terms in the forward KL sum. Is any term negative?

<details><summary>Worked answer</summary>

The terms are approximately 0.47239, −0.15989 and −0.07995. Only their sum has to be nonnegative. The exact expression gives about 0.23255 nats, using natural logarithms.

</details>

### 00:21:11 Mix the losses and take a step

Reconstruct the gradient for delivery with alpha 0.5 and T = 2. Why do we subtract this value from the delivery score?

<details><summary>Worked answer</summary>

The hard part contributes one third. The soft part contributes 0.5 minus 2/7. The sum is 23/42 or 0.547619. A positive derivative means increasing this logit locally increases loss. Gradient descent moves the other way.

</details>

### 00:25:26 From one example to a network

Suppose the refund logit has gradient −0.6 for features [1, 1] and +0.2 for [1, 0]. Average the two weight gradients. Use a learning rate of 0.1 on weights [0.2, 0.5].

<details><summary>Worked answer</summary>

The two gradients are [−0.6, −0.6] and [0.2, 0]. Their mean is [−0.2, −0.3]. New weights are [0.22, 0.53]. A tracking-only example now scores 0.22, up from 0.20.

</details>

### 00:29:41 When a confident teacher is wrong

At T = 2 compare helpful and old targets before training. Then inspect the old policy after two steps. Can the total loss fall while the soft KL rises?

<details><summary>Worked answer</summary>

Yes. Old-policy KL rises from 0.03451 to 0.05189 as the student moves toward refunds. The hard loss falls enough for the total to drop from 0.96490 to 0.56892. Delivery still leads.

</details>

### 00:33:56 Teaching with hidden features

For the projection [a, b, a+b], evaluate [2, 1] against [2, 1, 3] and [1, 1] against [1, 1, 5]. Compute the mean squared error over all six entries.

<details><summary>Worked answer</summary>

The first triplet matches exactly. The second has errors zero, zero and −3. Their total squared error is nine. Divide by six entries to obtain 1.5. Fitting one example did not verify the projection.

</details>

### 00:38:11 DistilBERT and three teaching signals

In the film’s toy encoder keep 20 million embedding parameters and halve twelve blocks costing five million each. Add a two-million-parameter task head to both versions. What fraction is saved?

<details><summary>Worked answer</summary>

The original has 82 million parameters and the smaller one has 52 million. The saving is 30 divided by 82, about 36.59 percent. Measure latency separately on the intended device.

</details>

### 00:42:27 Distillation when you only have text

Use conditional student probabilities 0.8, 0.5, 0.6 and 0.9 for a three-word reply and its stop token. Calculate the sequence probability, total negative log likelihood and average over four targets.

<details><summary>Worked answer</summary>

The product is 0.216. Negative natural log gives about 1.53248 nats. Divide by four to get about 0.38312 nats per target. Omitting the stop token would change both quantities.

</details>

### 00:46:42 Learning on the student's own path

Use teacher [0.9, 0.1] and student [0.99, 0.01]. Calculate the total in each direction. Which direction charges more here for overlooking the second choice?

<details><summary>Worked answer</summary>

Forward is about 0.14448 nats. Reverse is about 0.07133. The neglected alternative receives more weight under the teacher. This pair illustrates asymmetry, not a universal ordering of KL values.

</details>

### 00:50:57 Teach with evidence and explanations

Write two targets for “I already received a refund. Why did you charge me twice?” Include a destination and a short supporting span. Explain why extracting the first noun fails.

<details><summary>Worked answer</summary>

The destination is billing under the example policy. The supporting span is “charge me twice”. The refund is a completed event, not the requested action. A keyword approach can miss the time relationship.

</details>

### 00:55:12 Two models with 98 percent accuracy

Using 950 routine and 50 urgent tickets, compute the extra cost of the student if a routine miss costs one unit and an urgent miss costs five. Find the break-even urgent weight.

<details><summary>Worked answer</summary>

Teacher cost is 18 + 2 × 5 = 28. Student cost is 10 + 10 × 5 = 60. The difference is 32 units. For urgent weight w the difference is 8w − 8, equal to zero at w = 1.

</details>

### 00:59:28 What does a smaller model save?

At 500,000 requests per month and 50 percent escalation, how long does a 4,400 dollar investment take to recover? Use the prices from the film.

<details><summary>Worked answer</summary>

Teacher alone costs 2,000 dollars monthly. The student costs 500 and extra teacher calls cost 1,000. Savings are 500 per month, giving 8.8 months to payback. A six-month contract would end too early.

</details>

### 01:03:44 Three experiments and a verdict

Your policy permits three urgent misses per fifty and a p95 of 110 ms. Compare the standalone student and the hypothetical 20 percent cascade. Which can ship today?

<details><summary>Worked answer</summary>

The student fails on ten urgent misses. Cascade quality is unmeasured and the fixed serial example has a p95 of 120 ms. Neither qualifies. Test a revised routing policy before reconsidering deployment.

</details>
