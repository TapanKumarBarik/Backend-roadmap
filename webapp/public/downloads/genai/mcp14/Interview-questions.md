# Night Shelf · interview practice

Answer first, then open the explanation. The page numbers refer to Guide.pdf.

## 01 · Could refreshing both screens just before checkout solve this race?

00:00:00 One book, two readers · page 2

<details><summary>Sample answer</summary>

Both refreshes can finish before either write starts. Even a perfectly fresh snapshot becomes stale. The store must serialize the competing decisions and enforce the one-copy rule.

</details>

## 02 · How would you add a second library without changing both servers?

00:05:29 Who speaks MCP? · page 4

<details><summary>Sample answer</summary>

Give the host another client connection. Qualify tool names with the library before presenting them together. Route each call to the correct session. Keep approval tied to the selected library and book.

</details>

## 03 · Which inputs distinguish invalid requests from unsuccessful searches?

00:11:09 Create the project and test the catalog · page 6

<details><summary>Sample answer</summary>

Whitespace becomes an empty term and raises an error. Oceans is a valid term with no matches. Mixed case and padding should still find a title. Test all three because a single empty-list assertion hides important differences.

</details>

## 04 · What does a passing direct function test leave unproven?

00:17:29 Build the first MCP server · page 8

<details><summary>Sample answer</summary>

It says nothing about discovery, serialization or the process launch. Add a real session test that finds the tool by name and reads its public output. Keep direct tests for fast feedback.

</details>

## 05 · Why can a command work in one terminal and fail from an editor?

00:23:30 Write a Python client that starts the server · page 10

<details><summary>Sample answer</summary>

The editor may start a different interpreter or working directory. Record sys.executable, verify the installed distribution and resolve the root relative to the source file. Keep credentials out of logs.

</details>

## 06 · How many envelopes does our minimal discovery and search trace contain?

00:29:53 Watch the JSON-RPC conversation · page 12

<details><summary>Sample answer</summary>

Three requests, three replies and one notification give seven. The notification has no ID. An implementation that waits for an eighth message can block indefinitely.

</details>

## 07 · Why avoid treating every failure as an empty result?

00:36:12 Design a result the client can trust · page 14

<details><summary>Sample answer</summary>

A valid empty collection tells a reader there are no matches. An invalid query requires correction. A broken contract requires investigation. Conflating them makes an outage look like an empty library.

</details>

## 08 · When would the same policy need more than one URI?

00:42:08 Publish and read an MCP resource · page 16

<details><summary>Sample answer</summary>

A branch may have different terms or publish translations. Identify the branch and locale explicitly, then decide how a revision is identified. A shared address must never bypass access checks.

</details>

## 09 · What should a client test before adding a prompt to a conversation?

00:48:03 Create a reusable reading prompt · page 18

<details><summary>Sample answer</summary>

Check the advertised arguments, returned roles, message count and content types. Confirm the title appears in the expected location. Review contributed instructions before giving the conversation access to actions.

</details>

## 10 · How do you reproduce a search failure without the model?

00:53:57 Connect a local model and inspect its mistakes · page 20

<details><summary>Sample answer</summary>

Record the exact proposed query in a controlled fixture and pass it directly to find. Compare with a known matching keyword. This isolates the matching rule from generation and transport.

</details>

## 11 · Why would an unconditional unique constraint on code be wrong?

01:00:10 Give the library a SQLite ledger · page 22

<details><summary>Sample answer</summary>

Many readers can receive unavailable for the same book. Those negative answers also need durable receipts. Only records whose status is held compete for the one winning slot.

</details>

## 12 · Does a confirmation prompt in one client protect the server from other clients?

01:06:34 Add a hold tool with explicit approval · page 24

<details><summary>Sample answer</summary>

No. Any caller that can reach the demo tool could bypass that prompt. Keep this exercise local. Enforce authorization at the service boundary before trusting a real write.

</details>

## 13 · Which assertion would survive a different thread schedule?

01:12:47 Race two readers and test recovery · page 26

<details><summary>Sample answer</summary>

Assert exactly one successful new operation and nineteen unavailable outcomes. Any reader could win. Repeating the test increases coverage of schedules without constituting a proof for all possible deployments.

</details>

## 14 · Why test the discovered tool set instead of checking only that search works?

01:18:56 Switch to Streamable HTTP · page 28

<details><summary>Sample answer</summary>

A server may correctly answer search and accidentally expose writes too. An exact allowlist test catches added tools. Check the registered resources and prompts separately when their exposure matters.

</details>

## 15 · Why can a healthy container be unreachable from the host?

01:25:18 Package the reading service with Docker · page 30

<details><summary>Sample answer</summary>

Check the listener inside the container, published port, accepted Host header and exact endpoint. A running process alone does not prove that a client can initialize a session.

</details>

## 16 · How can a failing client coexist with a committed hold?

01:31:34 When the hold works but the client fails · page 32

<details><summary>Sample answer</summary>

The store commits before the reply is serialized and displayed. In the early build a broad annotation left structuredContent empty. The caller indexed None. A receipt lookup distinguishes a lost reply from an absent write.

</details>

## 17 · What is the break-even cost of a batch after a 40 ms search?

01:37:31 Budget the work before you scale · page 34

<details><summary>Sample answer</summary>

Twenty separate 40 ms detail calls cost 800 ms. Search is common to both plans. A batch below 800 ms saves time for these assumptions. Include serialization and queueing in any real measurement.

</details>

## 18 · What must change when there are two copies of a title?

01:43:11 Rebuild the story and take it further · page 36

<details><summary>Sample answer</summary>

Replace the one-winner index with a stock row or individually claimed copies. Preserve operation uniqueness. Update inventory conditionally and write the corresponding receipt within the same transaction.

</details>
