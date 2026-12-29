# Independent builds

## A. Optional weather
Add an app/tools/weather.py fixture. Use a destination and a request revision. Show a forecast when available. Keep the same price and terms if the forecast is missing. If a stale reply comes in for a former revision it must leave the current trip unchanged.

Submit three tests for sunny, unavailable and late results. If you change the action menu, explain why it terminates within the new bound. Check that an exception from optional enrichment cannot make a draft look approved.

## B. Which room should Maya choose?
Compare both hotels using the same nights and budget. Add explicit refundable and cutoff_hours fields to an authoritative policy fixture. Include a reason for each rejected room and return no match if neither qualifies. Pick the cheapest eligible room with a deterministic tie break.

For this assignment, a cancellation exactly at the cutoff qualifies. Two nights and 72 hours of notice should return Palm at ₹5,000, neither room at ₹4,999. With ₹5,000 and only 47 hours, neither room qualifies. Show your assumptions about time zones and include a test for exactly 48 hours.

## Rubric
- 4 points for correct edge cases and evidence
- 3 points for meaningful tests including a deliberately broken version
- 2 points for explaining how state, permissions and retries are handled
- 1 point for a reproducible command and sample result

## Chapter drills
### 00:00:00 Can an agent plan a weekend in Goa?

Set a budget of ₹4,199 for Fort and two nights. Now increase it by one. What should the UI change?

<details><summary>Check your answer</summary>

Both runs cost ₹4,200. The first is over budget by ₹1. The second reaches a draft with ₹0 left. The evidence remains F1. A price sort alone misses this boundary.

</details>

### 00:04:33 When a chatbot becomes an agent

Write down every legal order before finish. How many routes do the first and last option choosers cover?

<details><summary>Check your answer</summary>

Search, quote, policy. Search, policy, quote. Policy, search, quote. The two example choosers cover the first and last routes. Add a chooser that selects policy immediately after the rate to cover the middle route.

</details>

### 00:09:12 Draw the architecture before coding

Replace choose with a function that appends finish to its options and returns finish immediately.

<details><summary>Check your answer</summary>

The controller checks against its original list. It must raise invalid choice. If the fake receives the original list, the membership test can be corrupted and the program may reach the total lookup prematurely.

</details>

### 00:13:58 Set up the project and validate a trip

Try nights of 0, 1, 14, 15 and True. Then try a valid trip with a budget of zero.

<details><summary>Check your answer</summary>

Only 1 and 14 pass the nights check. A zero budget is valid input. A positive quote against that budget produces over. Invalid input and an unaffordable trip are different outcomes.

</details>

### 00:20:19 Build and test the first tools

Compare the faulty formula with the correct one at four nights. Derive the general size of the overcharge.

<details><summary>Check your answer</summary>

The bad formula bills four pickups. The extra three cost ₹1,800. For n nights the excess is (n − 1) × 600. One-night tests never expose it.

</details>

### 00:25:53 Function calling without magic

Start with only a rate in facts. Predict the options, then remove the elif and make the quote test independent.

<details><summary>Check your answer</summary>

The correct menu offers quote and policy. A separate unguarded total check would offer quote even from empty facts. Test both the initial state and the intermediate state to detect this defect.

</details>

### 00:31:49 Write the agent loop

Allow policy to return None without raising. Suppose you store it as terms anyway. Can the next run finish?

<details><summary>Check your answer</summary>

Presence checks would treat the key as complete even though it carries no evidence. Reject missing results before assignment. For richer tools also validate shape and content, including empty strings and stale editions.

</details>

### 00:38:08 Read the ReAct paper with a running example

A user asks if they can cancel now. List three pieces of information the application still needs.

<details><summary>Check your answer</summary>

Collect the arrival instant, a trusted current instant and the policy cutoff semantics, including time zone and equality. Until then quote the document and identify the missing input instead of deciding eligibility.

</details>

### 00:43:45 Connect a real local language model

Feed the parser a valid action embedded in the wrong response envelope. Which checks see it?

<details><summary>Check your answer</summary>

Extraction of message content fails before the membership check. Test the transport contract separately from valid JSON that contains an unavailable action. A retry cannot fix a permanent parser mismatch.

</details>

### 00:50:11 Memory without stale answers

Make four successful turns, then attempt an invalid fifth. Predict the latest trip and history length.

<details><summary>Check your answer</summary>

The fourth accepted trip remains current. History contains turns two through four. The invalid candidate fails before assignment. Retention of three requests does not make a process restart durable.

</details>

### 00:56:17 Retrieve evidence from hotel policies

Search for free breakfast at Palm. Which reference wins? Does it answer the complete question?

<details><summary>Check your answer</summary>

P1 matches free and P2 matches breakfast. Both score one. Tuple ordering picks P2 here. It mentions inclusion, yet ranking has not established that all query conditions refer to one offer. Split the question and verify conditions.

</details>

### 01:02:31 Approval and bounded retries

The approved rate decreases before confirmation. Then confirm a second time on an unchanged completed review.

<details><summary>Check your answer</summary>

The changed quote asks for another review, even when the price falls. The already completed object returns its prior receipt. A production system must also check expiry, identity and ownership before returning a stored receipt.

</details>

### 01:08:39 Expose the planner through FastAPI

Send nights as a string, then as zero, then send a valid request one rupee under budget.

<details><summary>Check your answer</summary>

The string fails strict validation. Zero reaches Trip and fails its range check. Both are 422. The third gets HTTP 200 with status over. A retry with identical data will not fix any of these three cases.

</details>

### 01:15:05 Debug a bad request and a missing model

Create a fake sequence of two timeouts and a third success. Can read_twice reach that success?

<details><summary>Check your answer</summary>

It raises the second timeout after exactly two attempts. Assert both the exception and the call count. An accidental unbounded loop would continue to the third result and hide the defect.

</details>

### 01:21:03 Package and run the service in Docker

Stop the container while leaving the local development server running. Which health URL survives?

<details><summary>Check your answer</summary>

The host development server remains on port 8000. Port 21813 disappears when its container stops. Health only checks the application process. A model failure can coexist with a successful health probe.

</details>

### 01:27:15 Measure latency, capacity and cost

If 80% of trips choose search first and 20% choose policy first, recalculate demand after the shortcut.

<details><summary>Check your answer</summary>

The average is 0.8 × 2 + 0.2 × 1 = 1.8 decisions per trip. At 30 trips per second this needs 54 model calls per second. Recheck any capacity estimate when the route mix shifts.

</details>

### 01:33:12 One agent or a team?

Rate takes 80 ms and policy takes 70 ms. Running both in parallel adds 15 ms of coordination. Estimate the saving.

<details><summary>Check your answer</summary>

Serial time is 150 ms. Parallel time with the extra work is 95 ms. The saving is 55 ms assuming both reads can overlap completely. A shared connection pool may invalidate that assumption.

</details>

### 01:39:05 Final build, interview and assignment

Run Fort for three nights at ₹6,000 and ₹5,999. Reverse the route. Which properties are invariant?

<details><summary>Check your answer</summary>

The total remains ₹6,000. The policy stays F1. The status changes from draft to over as the budget drops. Reversing the chooser changes the action order but preserves these business facts.

</details>
