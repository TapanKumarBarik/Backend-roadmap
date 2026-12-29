# Agent engineering interview practice

Try answering aloud before opening each explanation.

## 1. What hidden requirement can make Fort ineligible?

<details><summary>Show answer</summary>

A guest who must be able to cancel 72 hours before arrival cannot use a nonrefundable rate. Store that requirement explicitly before comparing prices. The sample displays terms and leaves this choice to the traveler.

</details>

## 2. Can two successful runs disagree about the route?

<details><summary>Show answer</summary>

Yes. The rate and policy are independent. Quote needs rate and finish requires all three facts. Compare the final facts separately from the trace and record both when debugging.

</details>

## 3. Why copy the menu before passing it into choose?

<details><summary>Show answer</summary>

A helper that mutates a shared list could accidentally expand the allowed action set. The copy limits ordinary mutation. It does not create a sandbox for arbitrary Python plugins or isolate nested data.

</details>

## 4. Why reject a Boolean when an integer is expected?

<details><summary>Show answer</summary>

True is an instance of int in Python. With a range check alone, it could silently become one night. Use an exact type check when the contract distinguishes these values.

</details>

## 5. What property should hold for consecutive stay lengths?

<details><summary>Show answer</summary>

For a fixed hotel and pickup, adding one night increases the total by exactly one room rate. The pickup cancels in the subtraction. Test this even if the fixture prices later change.

</details>

## 6. Why retain a dispatcher if the schema already restricts action names?

<details><summary>Show answer</summary>

The dispatcher binds authoritative arguments and spells out what each name can do. A syntactically allowed name still has to be legal at this stage. Schema validation and state validation serve different purposes.

</details>

## 7. Would a fourth required fact fit the same step budget?

<details><summary>Show answer</summary>

No. Four independent facts, each produced by one action, need four information steps plus finish. Update the bound, the menu and the tests together. An optional read needs its own explicit skip condition.

</details>

## 8. How would you evaluate whether a new planner helps?

<details><summary>Show answer</summary>

Use identical requests and available tools. Compare correct outcomes, missing evidence, tool attempts, latency and cost. Randomize test order and separate cold starts. A longer explanation is not a correctness measure.

</details>

## 9. What did the model smoke test prove?

<details><summary>Show answer</summary>

The tested local model returned a complete legal route for one Palm trip. It chose search first despite the prompt preference for policy. One successful run says little about the quality of a model on new requests.

</details>

## 10. Which cache key would a saved quote require?

<details><summary>Show answer</summary>

At least hotel or rate identifier, stay length, applicable dates, currency, pickup terms and price version. If budget is excluded from the price cache, recompute the decision on every request.

</details>

## 11. Why is a matching passage insufficient for an action?

<details><summary>Show answer</summary>

A hit can belong to the wrong entity or describe an expired policy. The score only measures shared words. A business decision also needs an applicable version, sufficient context and an explicit interpretation of its terms.

</details>

## 12. Does the local receipt guarantee exactly-once execution?

<details><summary>Show answer</summary>

No. The receipt is held on one object and assumes sequential calls. Independent workers may both see a pending operation. A durable workflow must coordinate attempts and recover unknown outcomes.

</details>

## 13. Why avoid returning raw provider errors to the client?

<details><summary>Show answer</summary>

Internal addresses and implementation details may be present. Return a stable user-facing error category and retain diagnostic information in an appropriately restricted log with a correlation identifier.

</details>

## 14. What makes a mutation test useful here?

<details><summary>Show answer</summary>

It asks whether the assertions detect a meaningful wrong implementation. Swapping greater than for greater than or equal tests the exact budget boundary. One successful ordinary request would miss that distinction.

</details>

## 15. Why does the Python client work locally but fail against this Docker mapping?

<details><summary>Show answer</summary>

app.client uses port 8000. The example publishes port 21813 on the host. Open the mapped docs page or point a separate client at 21813. Loopback inside the container is a different address space.

</details>

## 16. What is the value of eliminating forced decisions?

<details><summary>Show answer</summary>

With equal traffic on the first and last option paths the average drops to 1.5 model calls per trip, so demand becomes 45 per second. Continue checking all decisions in the controller, including forced ones.

</details>

## 17. When is a specialist model justified?

<details><summary>Show answer</summary>

Consider it when it needs different expertise, context or evaluation. If independent reads are the only reason, ordinary concurrent functions avoid another layer of model calls and coordination.

</details>

## 18. Could this be a straightforward workflow?

<details><summary>Show answer</summary>

Yes. The rules planner is a credible solution for the fixed itinerary. A model earns its cost when input variety or evidence selection improves outcomes enough to justify it. Measure the difference before scaling.

</details>
