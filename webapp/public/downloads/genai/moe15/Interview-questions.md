# Mixture of Experts · 18 interview questions

## 01 · Can the inactive weights be discarded after the first token?

00:00:00 How can both numbers be true? · Guide page 2

<details><summary>Answer</summary>

A later token can need them. A system may store them elsewhere and transfer them on demand, but must still provide access. Deleting weights changes the model unless their use has been ruled out.

A count of distinct experts hides repeated use of the busiest expert.

</details>

## 02 · Would a later disambiguating word affect an earlier causal routing decision?

00:04:49 Where experts live in a transformer · Guide page 4

<details><summary>Answer</summary>

With ordinary causal masking, later positions cannot influence earlier ones in a forward pass. A system could separately process a revised prefix, which is a new computation.

A changed prefix permits a different route. It does not force one.

</details>

## 03 · How can storage grow faster than per-token arithmetic?

00:09:50 Counting weights and counting work · Guide page 6

<details><summary>Answer</summary>

Increasing E while holding k and expert width fixed adds dormant capacity. The router still scores a larger candidate set. Communication and utilization can change even with the same k.

The ledger excludes biases, dispatch and activation functions.

</details>

## 04 · Can two implementations disagree near a tie even when their arithmetic is close?

00:14:51 Calculating router scores by hand · Guide page 8

<details><summary>Answer</summary>

Yes. A small rounding difference near the cutoff can exchange two candidates. Compare raw logits and winning IDs as well as output tolerances. Specify the tie rule for reproducible tests.

Exactly equal scores still require a deterministic convention for this exercise.

</details>

## 05 · Which operation makes a full softmax agree with a selected-only softmax?

00:19:51 Turning scores into a mixture · Guide page 10

<details><summary>Answer</summary>

Retain the same winning indices and divide each surviving probability by the sum over those indices. The original denominator cancels. This assumes finite logits and a nonzero retained sum.

Zeroing a losing logit before exponentiation still gives it mass.

</details>

## 06 · Can a small gate weight still matter a great deal?

00:24:52 Inside the winning experts · Guide page 12

<details><summary>Answer</summary>

Yes. The contribution depends on both weight and output magnitude. In the video, the smaller weight supplies the entire second coordinate. A large output could dominate a coordinate even with a small coefficient.

Retain full precision until display time.

</details>

## 07 · Why is restoring order insufficient on its own?

00:29:53 From one token to a batch · Guide page 14

<details><summary>Answer</summary>

Two selected experts create two returned rows per position. Restore the mapping, multiply by the corresponding gates and accumulate. Overwriting the first value with the second silently loses work.

A correct output shape can conceal an incorrect return address.

</details>

## 08 · Can excess space at one expert rescue a different expert’s assignment?

00:34:49 Capacity and overflow · Guide page 16

<details><summary>Answer</summary>

An idle expert has different weights. Sending a ticket there changes the function. Rerouting requires an explicit policy. Increasing capacity or using flexible groups has different runtime costs.

A residual can carry the original row in either case.

</details>

## 09 · What fails at a discrete selection boundary?

00:39:50 How the router learns · Guide page 18

<details><summary>Answer</summary>

A derivative computed inside a fixed set describes local weight changes. Crossing the boundary can introduce a different function abruptly. The local derivative alone cannot predict that jump.

This slope is with respect to a probability. The score gradient has another factor.

</details>

## 10 · Do equal assignment counts guarantee distinct expertise?

00:44:51 Balancing without losing specialization · Guide page 20

<details><summary>Answer</summary>

No. Two networks can produce the same function while splitting the traffic evenly. Inspect task quality, interventions and route behavior across contexts separately from utilization.

A batch average can conceal persistent spikes in individual groups.

</details>

## 11 · How does this differ from a one-element softmax?

00:49:52 From sparse gates to Switch Transformers · Guide page 22

<details><summary>Answer</summary>

A one-element softmax is identically one. Its derivative with respect to its single logit is zero. A winning full-softmax probability still depends on all the competing logits.

See Switch Transformers, figure 2 and section 2.1.

</details>

## 12 · Does one expert routing frequently on code make it a code expert?

00:54:53 Mixtral and the myth of job titles · Guide page 24

<details><summary>Answer</summary>

First check base rates, formatting and repeated token patterns. Compare matched prompts and multiple layers. Strong routing association alone cannot show what would change if the expert were removed.

The approximation assumes the same common portion in both counts.

</details>

## 13 · Why separate the ranking bias from the original affinity?

00:59:54 DeepSeek and the shared path · Guide page 26

<details><summary>Answer</summary>

The training controller can encourage underused destinations without directly replacing the underlying affinity for a route that survives. Changing membership can still change the final output.

This isolates relative shares and omits any common output scale.

</details>

## 14 · Why might two equal route counts cause different traffic?

01:04:54 When experts live on different GPUs · Guide page 28

<details><summary>Answer</summary>

The fraction of remote assignments, node placement, duplication and local combining all matter. A per-device breakdown can reveal congestion hidden in the sum of all transfers.

Payload alone cannot determine latency without topology and overlap.

</details>

## 15 · Could expert arithmetic fall while end-to-end latency rises?

01:09:55 Memory and speed are different budgets · Guide page 30

<details><summary>Answer</summary>

Yes. Smaller matrix groups can reduce utilization, or the added communication and synchronization may exceed the saved compute. Compare under the same batch and hardware conditions.

As the expert time approaches zero, the no-overhead ceiling is 2.5 times.

</details>

## 16 · Why is checking only the sum of weights insufficient?

01:14:57 Nine lines of Python · Guide page 32

<details><summary>Answer</summary>

A faulty router can return a perfectly normalized distribution over the wrong experts. Check names, order, scale and the final weighted vector separately.

The included tests also exercise invalid inputs and ties.

</details>

## 17 · What would you record in a reproducible routing bug report?

01:19:58 Try the routing simulator · Guide page 34

<details><summary>Answer</summary>

Record the input row, candidate ordering, raw scores, selected IDs, precision, tie rule and normalization. Include both the expected weights and the observed output.

Both implementations agree on the expert and disagree on its influence.

</details>

## 18 · What would you ask before accepting an MoE speed claim?

01:24:58 The interview and the bigger picture · Guide page 36

<details><summary>Answer</summary>

Ask about the baseline, measured quality, precision, batch size, input and output lengths, expert placement and hardware. Separate throughput from time to first token and later token gaps.

The closing question about order leads into rotary position embeddings.

</details>
