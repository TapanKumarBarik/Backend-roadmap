# Knowledge distillation · 18 interview questions

## 01 · What does the student receive beyond a class name?

00:00:00 What does the runner-up know? · Guide page 2

<details><summary>Answer</summary>

A distribution can rank plausible alternatives. A hidden feature or a generated response can expose different information. Which signal you can use depends on the teacher interface and permissions.

The runner-up can be a clue or an artifact. Test whether the relationship persists on independent examples.

</details>

## 02 · How could a model improve its training loss and get worse at routing?

00:04:10 Build the classroom · Guide page 4

<details><summary>Answer</summary>

If the student receives probabilities in the wrong class order, it can become better at reproducing mislabeled targets. A versioned class map and a known test ticket detect this early.

A sum-to-one assertion cannot detect a permutation. Add fixtures covering each possible winner.

</details>

## 03 · Why can two different logit vectors produce the same distribution?

00:08:26 From raw scores to soft targets · Guide page 6

<details><summary>Answer</summary>

Softmax discards a common shift. A squared error between uncentered scores can penalize a difference that has no effect on the output probabilities.

At very low temperature a small vote can underflow. For a loss, prefer a stable log-softmax operation.

</details>

## 04 · Does a higher temperature create more knowledge?

00:12:41 Temperature changes the lesson · Guide page 8

<details><summary>Answer</summary>

It exposes smaller probabilities and changes the training signal. For positive temperatures it preserves score ordering in exact arithmetic. The teacher saw no new input.

A higher probability for a rare alternative can coexist with a smaller ratio between the top two probabilities.

</details>

## 05 · Why can we optimize cross entropy or forward KL here?

00:16:56 Measure the disagreement · Guide page 10

<details><summary>Answer</summary>

The teacher entropy is constant with respect to the student on a fixed input. Their gradients then agree. When targets or sampled prefixes depend on the student, recheck that assumption.

A tiny negative total from floating point rounding is possible. A substantial negative value suggests a sign, normalization or reduction error.

</details>

## 06 · Why does the soft gradient contain T rather than T squared?

00:21:11 Mix the losses and take a step · Guide page 12

<details><summary>Answer</summary>

Softmax received a score divided by T. The chain rule contributes 1 divided by T, which cancels one of the factors. At high temperature the remaining probability gap typically shrinks too.

The three components sum to zero. Adding the same constant to every logit leaves the objective unchanged.

</details>

## 07 · How do the lab gradients reach a real matrix?

00:25:26 From one example to a network · Guide page 14

<details><summary>Answer</summary>

For a linear layer multiply each output derivative by the corresponding input features. This outer product is the per-example weight gradient. Combine examples before applying the optimizer.

Only inactive features get zero direct contribution from that example. Regularization or optimizer state may still change their weights.

</details>

## 08 · Should a confident teacher override a reviewed label?

00:29:41 When a confident teacher is wrong · Guide page 16

<details><summary>Answer</summary>

Investigate policy version, annotation quality and intent. A confident model can reflect a stale rule. Preserve reliable labels and evaluate refreshed supervision on held-out examples.

KL and total loss measure different quantities. Always record the coefficients and temperature when logging them.

</details>

## 09 · Can an auxiliary projection be removed at inference?

00:33:56 Teaching with hidden features · Guide page 18

<details><summary>Answer</summary>

Yes, when it only contributes to a training loss. If the prediction head consumes its output, removing it changes the function that produces the answer.

Cosine similarity treats positive rescaling differently from squared distance. State how a zero-length vector is handled.

</details>

## 10 · Why can halving depth save less than half the parameters?

00:38:11 DistilBERT and three teaching signals · Guide page 20

<details><summary>Answer</summary>

The embedding table and other fixed components may stay the same size. Savings depend on which tensors are deleted, shared, narrowed or added.

The arithmetic is a classroom example. Architecture counts alone cannot predict end-to-end speed.

</details>

## 11 · Which information disappears when only a generated answer is saved?

00:42:27 Distillation when you only have text · Guide page 22

<details><summary>Answer</summary>

You keep one path through the output space. Unless provided separately, the teacher’s alternative token probabilities, full logits and internal features remain unknown.

A legal paraphrase may have low probability under exact matching. Verify the requested action and any promises separately.

</details>

## 12 · Is reverse KL just forward KL with a different name?

00:46:42 Learning on the student's own path · Guide page 24

<details><summary>Answer</summary>

The weights and the ratio both change. In an on-policy setting the training examples visited can change too. Inspect the sampling procedure before comparing objectives.

If the student assigns zero to a teacher-supported event, the mathematical forward KL is infinite. Distinguish missing data from genuine zeros.

</details>

## 13 · Does a plausible explanation prove how the model made its prediction?

00:50:57 Teach with evidence and explanations · Guide page 26

<details><summary>Answer</summary>

No. Treat the explanation as another prediction. Validate the facts and compare answer quality with and without that auxiliary task.

Check negation, past tense, multiple requests and unsupported promises. A copied phrase can exist and still support the wrong decision.

</details>

## 14 · If both systems make twenty mistakes, how many decisions changed correctness?

00:55:12 Two models with 98 percent accuracy · Guide page 28

<details><summary>Answer</summary>

You need the overlap. If both fail on eight of the same cases, twelve failures are exclusive to each system. Twenty-four cases changed correctness. Predictions on the eight shared errors may differ too.

The urgent fraction in your test sample may differ from live traffic. Reweight the slices before estimating total operational cost.

</details>

## 15 · When is the cheaper model more expensive overall?

00:59:28 What does a smaller model save? · Guide page 30

<details><summary>Answer</summary>

High fallback volume, repeated training, idle hardware and integration costs can erase savings. A faster mean can coexist with a slower high percentile.

Escalation rate r is a fraction from zero to one. In this example 75 percent eliminates serving savings at every volume.

</details>

## 16 · What evidence would justify a limited deployment?

01:03:44 Three experiments and a verdict · Guide page 32

<details><summary>Answer</summary>

Measure the complete policy on unseen reviewed requests and a realistic traffic replay. Set limits for urgent misses and latency. Monitor a small rollout with an explicit rollback rule.

Keep an independent test collection for the revised policy. Repeatedly tuning against the original test turns it into validation data.

</details>

## 17 · Can two different tokenizers share a token-level KL loss?

First align the events that vocabulary positions represent. Identical integer IDs need not mean the same thing. Without a reliable mapping, a simpler baseline is to use complete validated teacher replies tokenized with the student tokenizer.

## 18 · How would you compare a cascade with a student deployed alone?

Use identical unseen requests and apply the actual fallback rule. Count repaired errors, new errors, unresolved errors, cost per request and high-percentile delay. A referral percentage does not specify quality.
