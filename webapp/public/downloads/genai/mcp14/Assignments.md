# Two extensions for Night Shelf

## A · Branch policies

In app/server.py add two explicit resources for library://east/policy and library://west/policy. Use one day for East and three days for West. Let the client choose one of the two addresses. Show a selection error for an unknown branch. Preserve the original policy.

Prove that the second lookup in an East → West sequence returns the correct policy, that an unknown branch cannot silently fall back to East and that neither read writes a receipt. Include a real client test.

## B · Two copies

Start from a disposable test database. Replace the one-winner-per-title assumption with stock capacity. Within the same transaction, check the operation key, decrement the count only if positive and record the result. Plan a migration for the old unique index and any existing active holds.

Test 20 new operations on two copies. Expect two distinct winners, eighteen unavailable, zero free. Repeat both winners, reject a changed title for the same key and restart the process. Stock must stay at zero. Add a rollback test that fails just after the decrement and before the receipt is saved.

## Review rubric

Award 4 points for correct behavior, 3 for reproducible automated tests including failures, 2 for explaining why a retry cannot change the result and 1 for a clear run command and sample trace. Keep secrets and real reader data out of the examples.

## Chapter drills

### 00:00:00 One book, two readers

Draw two lanes. Maya reads at 09:00:01 and Ravi at 09:00:02. Ravi commits at 09:00:03. Maya submits at 09:00:04. What does each reader see?

<details><summary>Worked solution</summary>

Both reads return one. Ravi receives held. Maya receives unavailable. Swapping only the read times changes neither receipt. Swapping the order of the successful claim attempts changes the winner.

</details>

### 00:05:29 Who speaks MCP?

Both libraries expose search_books and each returns B1. Design an unambiguous key and decide what the confirmation dialog should say.

<details><summary>Worked solution</summary>

Use the pair of library identity and book code. Show the selected library, title, action and reader. B1 alone identifies neither a unique book across libraries nor the intended account.

</details>

### 00:11:09 Create the project and test the catalog

Add two tests using 60 and 61 copies of the letter x. Repeat the first test with spaces around it. Predict the result before running.

<details><summary>Worked solution</summary>

Sixty passes the length check and returns an empty list. Padding changes nothing after trimming. Sixty-one raises ValueError. For other alphabets remember that case folding can change length.

</details>

### 00:17:29 Build the first MCP server

Predict the difference between importing app.server from a test and running python -m app.server from a terminal. Diagnose a terminal that appears to hang.

<details><summary>Worked solution</summary>

An import registers functions and returns. Running the module starts the stdio reader, which waits for protocol input. Exit with Ctrl+C and run app.client from checkpoint 03 to give the server a real peer.

</details>

### 00:23:30 Write a Python client that starts the server

Move the call to list_tools below both context managers. Predict the symptom and repair the lifetime of the caller.

<details><summary>Worked solution</summary>

The session has already closed. Perform discovery inside the async context. Return the data you need after cleanup rather than handing callers a session whose resources have been released.

</details>

### 00:29:53 Watch the JSON-RPC conversation

Annotate the trace with the JSON-RPC version and the negotiated protocol revision. Which value could change when upgrading the MCP SDK?

<details><summary>Worked solution</summary>

The envelope uses JSON-RPC 2.0. The example negotiates 2025-11-25 independently. Check the selected revision before continuing. A robust client must also route unrelated incoming messages while awaiting a response.

</details>

### 00:36:12 Design a result the client can trust

Create three fixtures for the consumer. Use an empty matches list, an object missing matches, and a tool error. Which one reaches the list renderer?

<details><summary>Worked solution</summary>

Only the first reaches the renderer. The second fails model validation. For the third inspect isError before attempting to parse structured content. Report the category without exposing server internals.

</details>

### 00:42:08 Publish and read an MCP resource

Suppose branch East has a one-day pickup window and West has three days. Describe a cache entry that cannot show East the West policy.

<details><summary>Worked solution</summary>

Use a branch-specific URI plus locale, authorization scope and policy revision. Check that a revision is current before displaying it. Refresh on expiry and surface a missing policy instead of silently substituting another branch.

</details>

### 00:48:03 Create a reusable reading prompt

Request a reading plan first for Comets at Dawn and then Moon Atlas. Design a test that still works if the wording changes slightly.

<details><summary>Worked solution</summary>

Assert that each message names its requested book, asks for questions and preserves the no-spoilers instruction. Assert the second contains no previous title. No generated answer is required.

</details>

### 00:53:57 Connect a local model and inspect its mistakes

Imagine ten requests. Nine proposals parse, eight run successfully and six return the expected book. Report end-to-end success and conditional retrieval success.

<details><summary>Worked solution</summary>

End-to-end success is six out of ten or 60 percent. Among successful tool calls it is six out of eight or 75 percent. Keep denominators explicit so a parser change cannot conceal a retrieval regression.

</details>

### 01:00:10 Give the library a SQLite ledger

Trace requests A for B1, B for B1, B for B1 again and A for B2. Count stored rows and state which operations change stock.

<details><summary>Worked solution</summary>

A wins B1. B saves unavailable and its replay reads that same decision. Reusing A for B2 raises a mismatch. Two rows exist, one is held and B2 remains free.

</details>

### 01:06:34 Add a hold tool with explicit approval

A reader approves B1, then changes the selection to B2 before submission. What parts of the request must change?

<details><summary>Worked solution</summary>

Cancel the earlier pending intent. Present the new title for confirmation and use a fresh operation key. A transport retry of the original B1 intent would retain its original key.

</details>

### 01:12:47 Race two readers and test recovery

Repeat the winning request twice and a losing request once. Count successful replies, distinct winning operations and receipt rows for twenty original operations.

<details><summary>Worked solution</summary>

Three replies say held, yet only one distinct operation won. Twenty receipts remain. Counting successful replies as allocated inventory would overstate stock consumption by two.

</details>

### 01:18:56 Switch to Streamable HTTP

Run the HTTP client against one service on port 8140. Then stop that service and run the stdio client. Compare their tool lists.

<details><summary>Worked solution</summary>

HTTP lists search_books. The final stdio service also lists place_hold. A connection failure on port 8140 does not prevent the local child process from running.

</details>

### 01:25:18 Package the reading service with Docker

Name two kinds of files that must stay out of a shared image. Then explain why the container cannot be treated as a durable receipt store.

<details><summary>Worked solution</summary>

Exclude personal environment files and local databases. Review both the ignore file and explicit copy instructions. Removing a disposable container drops its writable layer. Real persistence needs an independently managed store.

</details>

### 01:31:34 When the hold works but the client fails

Construct a regression test that passes through the transport. Which assertion would have caught the original type error earlier?

<details><summary>Worked solution</summary>

Check the real result has a structured object containing the requested code, operation and status. Reopen the same database through a new session and replay the same key. The status must remain stable.

</details>

### 01:37:31 Budget the work before you scale

A host has 2,000 ms. Planning used 600 ms. Display needs 200 ms. A failed read uses 700 ms and backoff uses 100 ms. How much can a retry consume?

<details><summary>Worked solution</summary>

The remaining budget is 400 ms. Skip a retry unlikely to fit. A timed-out write needs reconciliation with the same operation key, even if time remains for another request.

</details>

### 01:43:11 Rebuild the story and take it further

Plan a migration for B1 when it already has one winning receipt and capacity is increasing from one to two. What is the initial free count?

<details><summary>Worked solution</summary>

Begin with one free copy. Derive it from capacity minus active holds under a protected migration. Replaying the old winner must leave one free. Admit one new winner and reject the next new reader.

</details>
