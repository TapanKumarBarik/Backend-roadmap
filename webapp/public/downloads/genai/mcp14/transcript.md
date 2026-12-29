# Build Your Own MCP Server

BackendRoadmap · Episode 14 · Michael (synthetic voice). Fictional catalog and simulated holds.

## 00:00:00  One book, two readers

At nine o'clock on Saturday morning, two people ask the library assistant for the same book. Both see one copy available. Both tap reserve. Both receive a cheerful message saying, it's yours. An hour later they're standing at the same desk. There's one book on the counter. Which of those two messages would you trust?

Welcome to BackendRoadmap. I'm Michael. Today we're building our own Model Context Protocol server in Python. We'll use a little library called Night Shelf. Maya wants a book about comets. Our assistant needs to search the catalog, read a borrowing policy and ask whether she wants a hold. We'll make every part of that trip visible.

Here's the detail that changes the entire design. A sentence can describe a reservation. A database entry can actually record one. Those two events can happen at different times, and one of them might never happen at all. We're going to follow a request across a process boundary, all the way to that entry, and then follow the reply back.

Now imagine the library also has a study app. A student there wants to find the exact same book. Should that team copy our Python dictionary, validation checks and reservation logic into a second codebase? What happens next month when the librarian changes one rule? This is where a shared interface begins to earn its keep.

Watch the first run. We submit the word comets. Our server finds Comets at Dawn and returns a stable identifier, B one. Availability is one at the moment we looked. Keep your eye on that word, moment. The search result is a snapshot. It doesn't reserve anything while Maya walks away to get her library card.

Maya accepts. We give this particular decision a name and send it to the server. Now imagine the response gets lost. We try the same operation again. We want the same receipt back. If another reader makes an independent request for the last copy, that reader should get a different outcome. We'll reproduce both situations with working code.

There's more to the protocol than calling a function. We'll expose a search tool, give the borrowing policy a readable address and provide a reusable prompt for planning a reading session. Our client will discover all three. A little later we'll add the operation that changes the database and examine why that one deserves extra care.

You'll be able to run the full exercise without an API key. Our host will make explicit decisions so you can predict every request. We'll also connect a small local language model as an optional experiment. The books and holds are fictional. Nothing in this project touches a real library account or sends a message to another person.

First we'll connect two local programs using pipes. Then we'll run a read only version on a loopback web address. You'll see which parts of the Python client can stay the same when the transport changes. We'll even inspect the messages underneath the helper functions. That makes an unfamiliar protocol feel much more like ordinary backend engineering.

Keep a terminal and an empty editor window handy. The workshop download contains a finished project and separate snapshots. Try typing the highlighted blocks yourself. If an import stops working or a result surprises you, open the nearest snapshot beside your version. You can also use the interactive lab to step through the exchange without installing Python.

Let's make one prediction before opening the editor. Maya searches first. Ravi searches a second later. They both see one available copy. Ravi's confirmation reaches the database first and succeeds. Maya's confirmation arrives next. Should the system honor the earlier search, the later search, or the successful change to the database?

In our library, the successful hold wins. We haven't promised a queue position just for looking. Ravi gets the book and Maya should see that it's unavailable. The protocol helps us communicate that decision. We still have to implement it. Let's start by sketching who talks to whom and which part of the system owns each decision.

## 00:05:29  Who speaks MCP?

Imagine the entire library lives in one Python file. Maya types a word. We call search and pass the word as an argument. Python returns a list. There's no mystery and very little overhead. If your entire application fits in that picture, you already have an excellent solution. Keep it. The interesting question begins when another application wants that same capability.

Draw three assistants on the left and four services on the right. With a custom adapter for every pair you could end up maintaining twelve different connections. With a common protocol, imagine three applications that speak it and four services that expose it. That's seven implementations in this simplified picture. We still have twelve possible relationships to configure and test.

Think about plugging a camera into a laptop. You expect a familiar way to connect and discover the device. You still need software that understands what a picture is. The analogy is useful up to that point. MCP describes how to exchange messages and advertise capabilities. It doesn't settle whether our word available means on the shelf, in transit or already promised.

Start at the user. The application Maya interacts with is the host. It owns the experience. It can present a choice, show an error and decide when to ask for permission. It might include a language model. Our first host is a Python program in a terminal. That keeps the decisions visible and lets us repeat the same exercise several times.

Inside that host draw a small connector for the library. That's the client. It manages the protocol conversation with our server. If we also connect a calendar, we can create another client for that server. Both can live in the same host. A client in this diagram is a piece of software. Maya is still the person using the whole system.

Our server advertises what the library can do. It translates a protocol request into a call to one of our functions. That function owns the catalog rules. Later it will talk to a database. There's no requirement that a server live on another computer. Our very first server will be a child process on the same laptop as the client.

A tool is an operation with inputs. A resource is content a client can read by address. A prompt is a reusable way to prepare messages. Picture a search form, a page of borrowing rules and a template a librarian uses to start a discussion. We'll implement all three so the boundaries are easier to remember.

A model might suggest searching for comets. The host can check that proposal against the tools it actually discovered. The client sends a request. The server performs the search. A result comes back through the client, and the host can display it or give it to the model. Calling an MCP server doesn't require the server to run a model.

If you've already implemented function calling, you might wonder what changed. A model provider can define a format for a suggested function call. MCP defines a conversation with a server that offers capabilities. The host can sit between those interfaces. It maps the proposal to a discovered tool and handles the response. Neither interface magically implements the other.

Now follow the arrows backwards. The database tells us whether a hold actually exists. The server packages that outcome. The client receives the result. Finally the host chooses words Maya can understand. At which point would you feel comfortable displaying a green confirmation? And what should the host display if the connection disappears before that point?

Wait for a verified result. A missing reply means the outcome is unknown. The server might have finished just before the connection dropped. We'll give each intended hold its own stable operation key so we can check the same request again. Notice how a user interface question has already changed the design of our database.

Keep the diagram beside your editor. We'll start at the far end, with two tiny books and a search function. Then we'll put a server around that function, connect a real client and slow down the first exchange. If any step goes wrong, the previous one gives us a working boundary we can test independently.

## 00:11:09  Create the project and test the catalog

Create a folder called night dash shelf. Change into it and open that directory in your editor. In a moment we'll launch Python from inside Python. A little discipline about the working directory will save us a lot of confusion. Keep this project root at the top of the explorer, with the terminal directly below your code.

Check the version of Python in your terminal. I'm using Python three thirteen on the desktop. Our container example uses three twelve. Create a virtual environment named dot venv. Use the activation line for your shell. If activation is unavailable, you can call the Python executable inside that environment directly for every command we run today.

Create requirements dot text at the project root. Type the package name MCP, two equals signs, and the version shown here. We're using the official Python SDK at version one point thirty point zero. This matters when you come back months later. A different major version may expose a different interface, even when the protocol ideas sound familiar.

Install the requirements through the active Python interpreter. Now ask pip to show MCP. Look at the version and the location. That path should point into this project's environment. If an editor underlines the import while the terminal works, compare the two interpreters before reinstalling anything. Our first test actually uses only the Python standard library.

Create app and tests beside requirements. Give each directory an empty Python file called init with two underscores on either side. Under app, add catalog dot py. Under tests, add test catalog. We'll introduce the server and client in separate chapters. Keeping the catalog independent gives us a quick way to check a reported search problem without starting another process.

Type the two entries in the books dictionary. B one points to Comets at Dawn. B two points to Moon Atlas. Give the short codes to our program and show the titles to people. Think about correcting a typo in the title next week. A hold that uses the stable code can survive that correction. A hold keyed by the old title might disappear from view.

Define find with a string argument and a list of strings as its return annotation. Strip surrounding whitespace and fold the case. Save that normalized value as term. Check its length after normalization. Why after? A query with three spaces looks long enough until you strip it. If we allow an empty substring, Python can match every title in the library.

Return a list built from the dictionary entries. For each pair, keep the key when the normalized term appears inside the folded title. Read the last line first if list comprehensions feel unfamiliar. It describes the condition. Then look at the word key near the opening bracket. That tells you what we collect for each successful comparison.

Imagine the query arrives in capital letters with a space at either end. We trim and fold it. The word comets occurs inside the first title. Append B one. It doesn't occur in Moon Atlas, so we skip B two. The final list has just one item. Notice we didn't need a vector database or a model for this example.

In the test file import unit test and find. Define a class derived from test case. Inside the first test compare the capitalized query with a one element list. Then ask for oceans. This second request is perfectly valid even though our collection has no match. The distinction between an empty answer and an invalid question will matter throughout the episode.

Write another method for rejected input. Try whitespace and a string containing sixty one copies of the same letter. For each one, use the assertion that expects a value error. A useful extra exercise is to try exactly sixty characters. It may return no books. It should still pass the length check. That single boundary separates two different behaviors.

Run test discovery from the project root. Two methods should pass. If Python reports zero tests, check the filename and method prefixes before trusting that green result. We've just proved that our catalog can answer a question. Now let's make it possible for another program to discover that ability without importing the catalog itself.

## 00:17:29  Build the first MCP server

Here's our design goal. Another program should be able to learn the name of our search operation, see that it accepts a piece of text and invoke it without knowing which Python file contains the catalog. We'll achieve that in a small server module. Keep the first checkpoint nearby. The original search function won't need to learn anything about the protocol.

Create server dot py under app. Import FastMCP from the server package shown here. Import the books dictionary and find from our catalog. We'll need the titles a little later. Create one FastMCP object and give it the human readable name Night Shelf. Set logging to warning for the demo, so routine messages don't crowd the terminal.

Think of this object as a small front desk. During application startup we register the operations it can handle. During a session it receives requests, identifies the method and dispatches the call. It also takes care of turning our reply into a protocol message. We'll look underneath that abstraction in chapter six, so you can recognize the exchange in a trace.

Type the tool decorator above a function named search books. In Python a decorator gets a chance to work with a function when its definition is evaluated. Here that gives our server the information it needs to register the tool. Notice the parentheses after tool. Leave them in place. The next line defines the callable we want to expose.

Add one parameter named query with a string annotation. The function returns a dictionary. Put a short description inside the triple quoted string. A caller reading the published tool description should understand that we search by a fragment of a title. We aren't promising author search, recommendations or a full text index. A small accurate description prevents a large amount of guessing.

Return a dictionary whose matches field contains the list from find. Why wrap a list? Suppose we want to add a continuation token later. An object gives us a place to add it without changing the top level shape. Today a successful search for comets returns a matches field with the code B one. We'll refine the individual items in chapter seven.

Move down beneath the function. Add Python's main guard and call run on our server object. Choose the standard input and output transport. The guard lets another Python module import the decorated function without accidentally starting a server that waits for messages forever. That will matter in the very next test and again when we build the web version.

In tests create the server test module. Import search books directly. Call it with Moon, take the matches list and check that its length is one. This test is intentionally small. It proves the wrapper maps a query into the expected shape. It hasn't even tried to open a connection yet. Keep that limitation in mind when the test goes green.

Start the module from the project root. Something slightly unsettling happens. There's no web page. There may be no greeting at all. The program is waiting for a message on its input stream. That's normal. A standard input server expects a client to send a properly formed protocol request. You can stop this manual run with control C.

Imagine a client expecting the next line to start with a JSON object. Instead it reads welcome to my library. That's a lovely greeting and an invalid protocol message. Reserve standard output for protocol traffic. Send your diagnostics to standard error or a separate logging destination. Printing in the host is fine because that process has its own output stream.

The wrapper test passes. The manual process starts. Have we proved that a client can discover our tool? Consider a tiny mistake. Somebody removes the decorator and leaves the function exactly as it was. Which of the checks we've run so far would notice that the public tool had disappeared?

Neither check is enough. The direct function can still run and the server can still wait for input. We need a test that asks the server for its list of tools. Keep your terminal at the project root. Next we're going to create a client that starts its own server, introduces itself and asks exactly that question.

## 00:23:30  Write a Python client that starts the server

We want one command to start the client, launch a fresh server, run our request and clean up both sides. Think of it like borrowing a room for a meeting. You open the door, hold your conversation and close the room when everyone leaves. Python's context managers are a natural way to express that lifetime, including the case where the meeting ends unexpectedly.

Create connect dot py under app. Import the interpreter information from sys, Path for the project directory and the asynchronous context manager helper. Then import Client Session and the standard input server parameters from MCP. The final import gives us the transport helper that actually starts the child process. Keep these details in one place so our examples can share them.

Decorate our asynchronous connect function. Let the module name default to app dot server. Use the current interpreter as the executable and supply dash m and the module as separate arguments. This is the same command we typed by hand, except now we're selecting the exact interpreter the host is using. It makes a surprising number of missing package errors disappear.

Read the expression starting at file. Resolve the full path of connect dot py. The first parent is app. The next parent is our project directory. Pass that directory as the child's working directory. We've also allowed an optional environment mapping. Later our integration test will use it to point two different server processes at the same temporary database.

Enter the first asynchronous context. The transport gives us a reader and a writer. These are named from the perspective of our client. The client writes requests and reads replies. The child sees the opposite end of each pipe. The second context creates a session that understands how to associate incoming protocol messages with calls our code is waiting for.

Call initialize on the session and await the result. We're giving the protocol a chance to establish the conversation before sending ordinary work. Save the returned information as hello. Yield both the session and hello to the caller. This is the point at which connect pauses, leaving both contexts open while the rest of our program runs.

Create client dot py and import asyncio and our connection helper. Inside an asynchronous main function enter connect. Print the server name and the negotiated protocol version. This output belongs to our client terminal. Our server's own standard output still belongs exclusively to the protocol. There are two processes here even though you launched only one command.

Await list tools. The result is a page with a tools collection. Use a list comprehension to print the name of each entry. Our tiny server fits on one page. A general client should inspect the continuation cursor and fetch remaining pages when one is returned. Assuming the first page is complete can hide a perfectly good tool from a user.

Pass search books as the tool name and a dictionary containing query as the arguments. Await the result. Inspect the error flag before touching structured content. The difference matters because a tool failure can arrive inside a perfectly valid response envelope. We'll deliberately trigger that path. First let's see what a successful run looks like.

Add the main guard. Pass the coroutine from main into the event loop runner. When our work finishes, control returns through the connection helper. The session closes, then the child transport closes. If you see a warning about a coroutine never being awaited, look for a call where you forgot the await keyword. Creating the coroutine alone doesn't execute its body.

Save both files and run the client module. Our server identifies itself as Night Shelf. The negotiated version in this run is the November twenty fifth, twenty twenty five revision. The list contains search books. Finally the matches object contains B one. The full run starts and stops a child server without asking you to open a second terminal.

Three output lines make it look like we asked one simple question. In reality both sides exchanged several messages before the answer appeared. How did the server know this was a tool call? How did the client tell the search response apart from the discovery response? Next we'll put a magnifying glass on the wire and reconstruct that conversation one message at a time.

## 00:29:53  Watch the JSON-RPC conversation

Let's run a second, deliberately tiny client. This one is a teaching instrument. We'll send exactly one request at a time to our quiet local server and print each message. It assumes the next line is the reply we expect. Real sessions can receive other messages while they're waiting. Keep using the SDK for your application.

Create wire dot py. Import JSON, subprocess and sys. Define send with the process, method, parameters and an optional number. Build a dictionary with the JSON RPC version, method and parameters. When a number is present add an identifier. The envelope version is two point zero. It's separate from that date shaped MCP revision we saw in the terminal.

Print a copy to the parent's terminal. Serialize the dictionary, append a newline, write to the child's input and flush. The newline gives the receiver a complete message boundary on this transport. Flushing makes buffered data available promptly. Missing either step can leave two healthy programs waiting on one another. A socket timeout won't explain which line you forgot.

Here is a useful mental test. A request is like asking a question and writing its number on the envelope. A notification announces something without asking for a reply. In our helper, a missing number means we return immediately after writing. Waiting for a response to that notification would stall the demonstration, because the other end owes us no answer.

For a numbered request, read one line and parse the JSON. Check the identifier and the presence of a result, then print the envelope. These assertions describe the happy path of this controlled trace. They don't implement error recovery. A real dispatcher also has to handle error envelopes, concurrent requests and messages initiated by the server.

Define trace. Use the subprocess context manager with the same Python interpreter and server module as before. Ask for pipes on input and output. Select text mode with the encoding shown on screen. Standard error is inherited here, so a server diagnostic won't become a candidate response. Run this script from the project root. We rely on that working directory.

Look at initialize. Our little client proposes the protocol revision we're studying. It advertises an empty set of optional client capabilities. It identifies itself as desk, version one. Give this request identifier one. Right now we're asking whether the two programs can work together. We haven't asked for a single book or even looked at a tool definition.

The server replies using identifier one. Inspect its protocol version, server information and capabilities. A capability says that a family of operations is supported. It doesn't tell us the names of all our tools. If a server selects a revision this teaching client doesn't support, we stop. A date in a response isn't something we can safely ignore.

After checking the revision send the initialized notification. There's no fourth argument to send, so there's no request identifier. Next send tools slash list with identifier two. The server describes search books, including its arguments. Watch the sequence at the bottom of your screen. It goes request, reply, notification, request, reply. That little gap is intentional.

Send tools slash call. This is the protocol method. Inside its parameters put the specific tool name and an arguments object. Query belongs inside arguments. If you put query next to method, you're describing a different message. The envelope can still be valid JSON while the operation inside it is completely unusable. Start with the shape when debugging.

Close the child's input in a finally block and wait for it to exit. With this server and these messages, how many lines are exchanged? We sent three numbered requests and one notification. We received three replies. That's seven protocol messages, ignoring diagnostic output. Run the wire module and count the send and receive labels in the terminal.

We now know how to find the envelope, pair it with a request and reach the tool result. The first version returns a list of codes. The front desk still needs a title and an availability count. Let's give those fields a precise contract and see what happens when a successful search returns nothing at all.

## 00:36:12  Design a result the client can trust

The librarian sees B one on the terminal. She still has to look up the title, check the shelf and decide how to display the result. Let's give the client a small record that contains the information needed for a useful search card. It should have a code, a display title and a number representing current availability.

Create models dot py. Import Base Model from Pydantic, which came with our SDK installation. Declare Book as a subclass. Use a string for the code and title and an integer for the availability count. These types give the server a machine readable description. They also give our client a concrete object it can validate when a response arrives.

Below Book add a second model named Matches. It has a field also called matches, containing a list of Book objects. The capital letter names a type. The lowercase word names a field. Keeping a top level object preserves the structure of our first response, although changing each list item from a string into an object is still a breaking change.

Suppose the study app still compares the first result directly with the string B one. The comparison will now fail. When we control both programs, we can update them together. When other teams own clients, consider keeping the old operation and exposing a versioned replacement until they're ready. Publishing a schema helps detect a change. It doesn't make the change compatible.

Return to server dot py. Import Book and Matches, then change the return annotation on search books. Iterate over the keys from find. Construct one Book per key, using the key for the code and the dictionary lookup for the title. Each title starts with one available copy. We'll replace that constant when we introduce stored holds.

The direct test now receives a model instance. Replace the dictionary lookup with a dot followed by matches. That tiny change illustrates two views of the same result. Inside the Python server we have a typed object. After a trip over the wire the client receives decoded structured data. We can explicitly validate it back into our chosen model.

Create check dot py. Reuse the connection helper. Iterate over comets, oceans and a single space. For each input call the search tool. These three examples represent a successful match, a valid query without a match and an input that our application rejects. Predict how many of the three should have the error flag set.

If the result reports an error, print a short diagnostic and continue. Otherwise pass the structured content through the validation method on Matches. Now print the code on each book. A validation failure here would be a different event. It would tell us the returned content doesn't match our expected object, even though the tool claimed success.

Run the check module. We see a list containing B one, then an empty list, then tool error. Only the whitespace request was rejected. If a user searches for oceans, show a normal empty state. If a user submits whitespace, ask for a search term. Turning both outcomes into a generic red banner makes the interface much harder to use.

A protocol level error can appear in the outer response. A tool can also run and report a problem inside a result, as our whitespace example did. A third case is a normal result with no matches. Keep those branches distinct in your client. An SDK may surface a protocol error as an exception before you receive a tool result at all.

Is an integer enough to describe availability? Imagine the server returns negative three. The type is correct. The library rule is broken. For a one copy catalog you could constrain the field to zero or one. Put that extension on your list. The database will also need to enforce the underlying rule when two requests arrive together.

Save checkpoint four. Maya can now see the title and availability. She asks a much better question. If I can see a copy, does that mean you've saved it for me? The answer belongs in a policy the library can maintain in one place. Let's give that policy an address and read it through the same session.

## 00:42:08  Publish and read an MCP resource

A library solves some problems with a conversation and others with a sign on the wall. The sign is useful because every reader can consult the same wording. Maya wants the borrowing rule. We already know exactly which document answers her question. Asking another model to invent that rule would introduce uncertainty where none is needed.

Type the address on the screen. The part before the colon is our library scheme. Desk names the authority in this example. Slash policy identifies the item. Together these form a resource identifier, often called a URI. Your browser doesn't have to understand that scheme. The connected MCP server knows what to return when its client requests it.

Go to server dot py. Put a new definition above the main guard. Use the resource decorator with the full address. Define a function called policy that takes no arguments and returns text. Add a description and return the borrowing rules. The combination of decorator and function connects one named resource to the code that supplies its contents.

A small ordering mistake can be confusing. If you append the decorated function after the blocking call to run, Python may never reach that definition while the server is active. The file looks complete in your editor and the resource still doesn't appear. Keep registrations above the entry point. Restart a long running server when you change its startup code.

Open client dot py. Stay inside the existing connection context. After printing the search result, await list resources. Loop over the resources in that page and convert each address to text for display. In this example the list contains just one address. In a larger catalog you could let a reader choose among several policy documents before fetching any content.

Now await read resource with our address. The result contains a collection of contents. We know our fixture returns a single text item, so take the first one and print its text. A client that handles arbitrary servers should inspect the returned content types and lengths. Some resources carry binary content. A universal dot text assumption would be fragile.

Run the client again and follow the last two lines. First the address. Then the statement that a search does not reserve a copy. There's an important distinction between knowing a resource exists and loading the content. Discovery can help a host build a menu while delaying larger reads until the user actually needs them.

A reader asks for the borrowing policy. We know the address, so read it. Another reader remembers a word from a title. We need to compute which records match, so call search. Both operations read data. The useful design question is what the client knows at the start. A named piece of content and a parameterized operation offer different interfaces.

Suppose each branch publishes a different rule. A fixed address for every store might become unwieldy. MCP also supports resource templates. A template can describe an address with a branch parameter. Our implementation stays with a single fixed resource. If you try the extension, map a branch identifier to an approved record and define what happens for an unknown branch.

Imagine the library changes its rule while a reader has the page open. A cache can make that page feel instant and still leave it stale. A useful extension is to attach an edition identifier to the policy and check it when a decision depends on the wording. If the edition changed, present the updated terms before proceeding.

Look at the resource portion of this asynchronous test. It connects through our helper, requests the policy by address and checks for the phrase about reserving. Checking one phrase is enough to catch a swapped document in the fixture. It wouldn't certify an entire legal agreement. For a real policy, test approved versions and exact identifiers as well.

Maya understands the rule. Now she's planning a reading group. She'd like a couple of starter questions about whichever book she selects. We could type the same instruction into a new conversation every week. Or we could give the library a reusable way to prepare that instruction. That brings us to our third server primitive.

## 00:48:03  Create a reusable reading prompt

It's the first meeting of Maya's reading group. She wants two discussion questions, and she's very clear about one thing. Don't reveal the ending. A librarian can express that request once as a reusable template. Each week the group chooses a different title. Let's turn that small habit into a prompt our client can discover by name.

In the same server file, add the prompt decorator. Define reading plan with one required string argument named title. The description tells the host it's a discussion exercise. Return a formatted string that inserts the title into our instruction. Look at the return line. Have we actually called a language model anywhere inside this function?

We haven't. We prepared a message. The helper wraps the string in a form a host can use. The host can show that message for editing, send it to a model or ignore it. This distinction makes a wonderful debugging shortcut. If you expected generated questions and saw the instruction itself, you may have stopped at exactly the correct output of the prompt operation.

Move to the client. Remain inside our session and call list prompts. Print the names. A host could build a small menu from these entries. When Maya selects reading plan, a real interface could use the prompt's argument description to show her a title field. In the workshop we're going to supply that value explicitly so every run is easy to compare.

Await get prompt with the registered name. Pass a dictionary containing the title Comets at Dawn. Read the messages collection on the result, take the first message and print the text of its content. These accesses describe the particular response we're building. A more general host would preserve the role, order and type of every message it receives.

Run the client. Notice the three discoveries in one session. A search tool, an address for the rules and a reading plan prompt. The last line asks for two questions about Comets at Dawn and asks the writer to avoid spoilers. You should see an instruction rather than two finished discussion questions. That's exactly what we intended.

Try the prompt again with Moon Atlas. Keep the template itself unchanged. The new title should appear exactly where the old title appeared. If you still see Comets at Dawn, inspect the formatted string. Perhaps the title was typed into the template as a constant. Perhaps the client is sending the same arguments every time. The next test separates those mistakes.

Finish the integration test that read the policy. Ask the live server for reading plan using Moon Atlas. Check that the returned text includes that title. Choosing a different title from the demonstration is very deliberate. A hard coded example could pass the demonstration all day. This second value forces the server to use its argument.

Put three cards beside each other. Search expects a query and returns matching records. Read expects an address and returns policy content. Get prompt expects a template name and arguments and returns prepared messages. If you can describe these three calls without looking at the editor, you've learned most of the vocabulary a beginner needs to read this server.

An important caution. A title can contain odd punctuation or text that looks like an instruction. A description can be poorly written. Treat content crossing the boundary as data to review. The host still decides which tools are available and what actions require consent. Returning some text from a server should never grant the sender extra authority.

Run test discovery again. At this point we have the catalog tests, the local wrapper test and two tests that speak to a child process. Five methods in all. The little suite now exercises all three primitives. If a registration is missing, you have a much better chance of catching the mistake before opening an assistant application.

Until now we've supplied exact arguments. A reader is more likely to say, find books about comets. Can a small language model turn that sentence into the right search request? Let's make the model optional, watch what it actually returns, and examine one failure I ran into while building this episode.

## 00:53:57  Connect a local model and inspect its mistakes

Create host dot py. Before involving a model, put a dictionary in main with a single query field containing comets. That's our baseline proposal. If the command line includes the model flag, we'll replace that dictionary with one generated locally. Both proposals pass through the same validator. This gives us a way to locate a failure without guessing which component caused it.

To follow the model experiment, start Ollama and pull the small Qwen model shown on screen. The initial download requires a connection. After that the host can call a model on your machine. If you prefer to stay with the standard demonstration, simply leave off the model flag. Every other exercise in this video still works.

At the top of the file import the modules shown in the checkpoint. Define propose. Read the local port from the environment and build a loopback address for the chat endpoint. Define a schema requiring an object with one string called query. We don't ask the model for a program or even a tool name. The host has already selected the task.

Ask for one title keyword from the reader's request. Pass our message in the user role. Use the schema as the format and turn streaming off. We're generating a tiny object that we need to parse in one piece. I used a low generation limit and two inference threads on this machine. Treat those settings as starting points for a local experiment.

Construct the web request with the JSON body and the content type header. Open it with a timeout. First decode the response from the local model server. Inside message, content is a string. Decode that string again to get the proposed dictionary. The model conversation ends here. We still haven't made an MCP call. Keep those two network boundaries separate.

Let's implement validate. Check that the object is a dictionary and its set of keys is exactly the one we requested. Read the value. Require a string, strip outer whitespace and check that its length is between one and sixty. Return the cleaned text. The catalog also validates its own inputs. It has no reason to assume every possible host uses this helper.

Return to main. The local web request is a blocking operation, so use the thread helper from asyncio and await its result. Pass the function and the sentence separately. Calling propose first would do the slow work before handing anything to the helper. Once the query is validated, enter our usual connection context and discover the available tools.

Check that search books appears on the tool list. Call that exact operation with our validated query. Check the error flag. Validate the result as Matches and display the titles. The optional model has just one job. Extract text. It can't choose a reservation operation through this path, even when the connected server offers one later.

Run the host without a flag. We see comets and our book. In one real model run I saw something different. The generated string contained two words, comets books. Our validator accepted it. The search ran successfully. The result was an empty list. Look carefully at the title Comets at Dawn. Can you see why the search couldn't match?

The two words never occur together in the title. Reproduce that without any inference by calling find with the exact two word phrase. Then call find with comets alone. In another model run I got the shorter keyword. A low temperature setting doesn't give this application a guarantee about which phrase the model will choose on every system.

Let's give this example three scores. Valid shape, yes. Successful protocol call, yes. Expected title found, no. If your monitoring only measures request success you'll celebrate an interaction that disappointed the reader. Record a small set of questions with expected titles and evaluate the final hits. An improved prompt should earn its place by improving that score.

What should we do for a two word miss? We could offer a shorter query for the reader to confirm or improve our search algorithm. We shouldn't quietly broaden every search without measuring relevance. Put that on the assignment list. For now Maya has found her book. It's time to replace the permanent number one with an availability check that can change.

## 01:00:10  Give the library a SQLite ledger

Let's return to the mistake at the beginning. Imagine two programs each read the number one and independently decide there's a book to give away. Each program looks correct in isolation. Draw their steps on a shared timeline. The gap between a read and the later write is where the promise can break. We need a single place where the winner is decided.

Our catalog has exactly one copy per title. We'll store the outcome of every accepted reservation request in a small ledger. A successful row claims the copy. An unsuccessful row records that it was unavailable. The operation key identifies the reader's intent in this toy example. A retry can look up the row and return the earlier outcome.

Create store dot py. Import SQLite, the closing context helper and our dictionary of known books. Define a function to open the database at a given path. We'll use a five second busy timeout for this local example. That gives a competing connection a short opportunity to finish. It doesn't guarantee a write will always succeed. A busy database can still reject our attempt.

Create the receipts table if it's missing. The first field is our text operation key and serves as the primary key. Code and status must both be present. Notice we don't store an entire prompt, a conversation transcript or a person's contact information. The little table only needs enough information to repeat a decision and identify a conflict.

Here's the most important database line in the project. Create a unique index on the book code for rows whose status is held. Read the condition twice. Many people can be told a title is unavailable. At most one successful row can exist for the title. A unique constraint over every code without that condition would also block recording the later disappointments.

Define available. Open a connection inside closing. Ask whether a held row exists for this code, supplying the value separately from the SQL statement. Fetch one row. If the result is none, converting that comparison to an integer gives one. If a row exists we get zero. This function tells us what we saw during this read. That's still just a snapshot.

Now define hold with a database path, book code and operation key. Reject an unknown book or an empty or excessively long key. Open the connection, arrange for it to close, and use its transaction context. Begin immediate asks SQLite to start a write transaction now. We want to establish the order of competing writers before making our decision.

Our first query looks up the operation key. Why start there instead of checking whether the shelf is empty? If Maya already holds the last copy, a fresh availability check would tell her it's gone. We need to recognize her retry first. When the saved book code matches, return the recorded status. When it differs, reject the reuse of that key.

If this is a new operation, check for an existing successful claim on the book. Choose unavailable when we find one and held otherwise. Insert the key, code and outcome together. The return statement leaves the transaction context, which commits on success. An exception during this process prevents us from returning a falsely reassuring result. The connection is closed as the outer context exits.

Trace three deliveries. Maya one gets the first successful row. Ravi one gets an unavailable row. Then Maya one arrives again. Look up the first row and return held. No third insert. The number of deliveries is three. The number of distinct recorded operations is two. The number of copies claimed is one. Keep those three counts separate.

Back in server, import available and hold. Use a configurable path for the database. Now replace the constant inside the Book constructor with a call to available for this key. This is intentionally straightforward for two titles. Opening a connection per result won't scale to a large catalog. We'll count that cost and redesign the read path near the end.

Our one copy model has no returns or expiration. A successful row keeps the copy for the life of this database. To teach repeatable exercises we'll use a temporary database for the approval demonstration. In a real circulation system you'd model physical copies, expiration and release explicitly. Next we'll expose the hold through MCP and see why a request identifier alone can't protect a retry.

## 01:06:34  Add a hold tool with explicit approval

Imagine an envelope gets lost. You send another envelope with a new tracking number. Inside is a copy of the same order. Which number should the shop use when deciding whether to ship again? That's the distinction between a protocol request identifier and our operation key. One matches messages. The other represents an intended change that can outlive a connection.

At the top of server dot py bring in the operating system module, Path and the two storage functions. Define the database path using the shelf database environment setting. If that setting is absent, use a file named shelf dot database, with the short extension shown on screen. The host will override it for the rehearsal. The model never supplies a filesystem path.

Add a second tool named place hold. It takes a book code and an operation string. Declare the result as a dictionary with string keys and string values. Call our storage function and return a small receipt containing the operation, book code and status. Those three fields let the caller check what actually happened. A generic success sentence would hide the difference between an accepted and an unavailable hold.

Create reserve dot py. Import asyncio, Path, a temporary directory helper and connect. Define an asynchronous request function that receives a session and an operation key. We're rehearsing one title, so bind the code to B one. In a general host you'd bind it to the exact item a reader reviewed. Keep that choice stable across retries.

Check the tool error flag first. On this known contract, take status from the structured result. Unavailable is a normal business decision. The server understood the operation and returned an answer. A malformed key is different. That request can't be processed as written. Your user interface should give the reader different next steps for those cases.

Define the demo coroutine. Tell the person at the keyboard that this will simulate holds on B one in a temporary database. Require an exact uppercase yes. Anything else prints no action and returns before opening the connection. Try that path first. The safest way to understand a confirmation is to verify what happens when the person declines.

There's a limit to this check. It lives in our trusted demo host. A different client connected to the same write capable server could call the tool directly. The prompt is a useful user experience, but it isn't a server authorization system. That's why the web version we'll publish on loopback later will expose only the reading operations.

Open a temporary directory and construct a database path inside it. Put that path into the environment mapping for connect. The server still uses our normal module. What changes is the file it opens. Inside the first connection, send the three operation keys in sequence. Two represent the same intention from Maya. The third represents a request from Ravi.

Leave the first connection context. Its child process ends. Stay inside the temporary directory and create a second connection with the same database setting. Send Maya's original key again. This is the difference between keeping a value in an ordinary Python dictionary and writing it to disk. The process is new. The database is still there.

Run the reserve module. Enter yes in capitals. The first line says held. The repeat says held again. Ravi gets unavailable. The final line after restart says held. That last result comes from the recorded operation. When the entire demonstration exits, the temporary directory goes away. Run the command again and you'll get a clean rehearsal.

You may have noticed Ravi won the opening thought experiment and Maya won the coded example. We deliberately changed the arrival order. The database knows nothing about who clicked search first. It knows which successful claim was committed. If your library promises a fair waiting list, you'll need a distinct queue and an explicit ordering policy to implement that promise.

We have now tested three different things in one run. Repeated delivery, a genuinely different request and a fresh process using the same ledger. What we haven't tested is simultaneous competition. Sequential code can look perfect and still fail under overlap. Let's write a test that doesn't know in advance who will win.

## 01:12:47  Race two readers and test recovery

We're going to ask two workers to reserve B one using different keys. Can we predict which worker will get it? On a particular laptop one worker may win most of the time. That's an accident of scheduling. What we can require is exactly one held response and one unavailable response. That's the property our test should express.

Create a test case for holds. In setup allocate a temporary directory and register its cleanup with the test framework. Store a fresh path on the test instance. A passing test should never depend on the state a previous test left in somebody's personal database. That becomes especially important when the entire business rule is about a resource running out.

First test one caller. Assert that B one is initially available. Invoke hold twice with key A and expect held both times. Now the available count must be zero. Submit a different key for the same book and expect unavailable. Reading these lines aloud gives you a compact specification of what we mean by a retry.

Use the same original key again, this time with B two. The stored request was for a different title. Returning the first receipt would mislead the caller. Performing a second operation would make the key meaningless. Expect a value error. If the request later includes a branch or a pickup date, those fields may also belong in the identity check.

Inside the competition test define a small helper taking a key. Each invocation calls hold with the same path and book code. Open a thread pool with two workers. Map our helper over Maya and Ravi and collect the returned values. Both calls open their own database connections. The shared thing is the database file, rather than a Python object passed between threads.

Use the assertion that compares element counts without caring about order. We want one occurrence of each outcome. Checking that the first item in the list is held would accidentally require the first submitted task to win. Converting the answers to a set could hide duplicates in a larger run. Counting is a better match for the invariant.

Now add an isolated asynchronous test case. Make another temporary database and pass its location to connect. In the first session submit Maya's request and check for held. Then end the context. That ends the first server process. Notice we deliberately keep the temporary directory open across the next connection. Otherwise this wouldn't test recovery at all.

Open the new connection, submit Maya's key again and check her receipt. Send Ravi's key and expect unavailable. Finally search for comets. Examine the first matching book and verify its available count is zero. We're using a different operation to check the effect of the write. That catches a server that simply echoes success while forgetting to update its reads.

Let's turn the dial up slightly. The release checkpoint includes a script called race. Open it beside your tests. We use a fresh directory, four worker threads and twenty distinct operation keys. Each operation targets the same title. Make a prediction before looking at the terminal. How many recorded operations do we expect and how many successful claims?

The run gives one held response and nineteen unavailable responses. All twenty operations have distinct keys, so a completed run records twenty outcomes. If we reused the exact same operation key twenty times instead, all twenty callers could hear held while only one row existed. Successful replies and distinct physical claims are different measurements.

This test exercises contention on one local database. It doesn't force every possible interleaving. It doesn't measure performance across regions. The underlying transaction and the unique index provide the important protection. The test helps us catch regressions in how our code uses them. Keep both pieces when you explain this in an interview.

Our local librarian now has a server she can start when needed. The study app team wants a service that's already running when its program opens. We could share the same functions without exposing the hold operation. Next let's move the reading features onto a loopback HTTP endpoint and see which pieces of the client survive the change.

## 01:18:56  Switch to Streamable HTTP

With standard input, our host starts a child process and connects to it directly. With HTTP we start a service separately. A client can connect, finish its work and leave while the service stays up. The transport changes how messages travel and how the service lives. The library still needs a search field, a borrowing policy and a reading prompt.

Under app create the HTTP server module. Import the FastMCP class again and bring in the transport security settings. From our existing server module import three functions. Search books, policy and reading plan. The old main guard is doing us a favor here. Importing this file registers the original definitions but doesn't start a second process waiting on standard input.

Keep this workshop on your own machine. Configure the accepted host names and browser origins for the local port shown on screen. We're using eighty one forty. Those checks help restrict which requests the transport accepts. They don't verify a reader's identity. A shared deployment would need authentication, authorization and a review of the data it can expose.

Create a fresh FastMCP object named Night Shelf Reads. The bind address defaults to the loopback interface. Set the port, enable the stateless HTTP option and select JSON responses for our straightforward exchanges. Pass in the transport settings. Stateless here describes server session handling. It doesn't erase the database or make every function in the service mathematically pure.

Look carefully at the registration syntax. Calling tool with parentheses gives us the decorator. We apply it directly to the existing search function. Do the same with the policy address and reading prompt. This is the functional equivalent of writing the decorator above a fresh definition. We deliberately leave place hold off this second registry.

At the bottom add the main guard and run with the streamable HTTP transport. Start the server module in terminal one. Leave it running. Our MCP endpoint ends in slash MCP. Pasting the address into a normal browser tab isn't equivalent to calling a tool. We need a protocol client that can initialize and send the right messages.

Create a separate client file. Import asyncio, Client Session and the streamable HTTP client helper from the module on screen. Set the URL to our loopback endpoint. Enter the transport context. This helper exposes a reader, a writer and an additional session related helper we don't need for the exercise. Bind that last value to an underscore.

Create a Client Session using the two streams. Initialize as before. Print the server name and retrieve its tools. We expect a list containing only search books. The policy and reading plan are still present under their respective discovery methods. Leaving them out of the tool list is correct. Placing a hold through this server is intentionally unavailable.

Call search books with moon. Check for an error and print the structured result. Run this second terminal with the same environment activated. We expect Moon Atlas and code B two. Using a different title here helps expose a subtle mistake. A test that always uses comets might miss a server that always returns the first book.

The name Streamable HTTP sometimes suggests every call has to be a long stream. For this selected protocol revision a request can receive a JSON response or a server sent event stream, depending on the exchange. We've chosen JSON responses. Let the SDK handle the transport details. Your search function should be able to return the same domain result on either path.

Add a small test that inspects the reading server's registered tools. Compare the exact list against the one operation we intended. This test runs against the server object. The client exercise separately verifies a real HTTP connection. Keeping those checks distinct lets us tell a missing registration apart from a port or connection problem.

Stop the local listener before the next exercise. We'll use the same host port for a container. Keep the HTTP client open in your editor. We're going to rerun that file without changing a single line. If the result stays the same, we'll have a very practical demonstration of a stable interface across two deployment environments.

## 01:25:18  Package the reading service with Docker

Our project now has several moving parts. The Python version, the installed SDK, the application files and the startup command. We'd like a teammate to be able to reproduce the reading service without copying our virtual environment. Let's write a short Dockerfile that makes those choices visible. We'll keep the client outside the container as an independent check.

Create Dockerfile at the root, with no extension. Start from the slim Python three twelve image based on Debian Bookworm. Set the working directory to slash service. Copy requirements into that directory. Notice the source is relative to the build context, while the destination dot uses the working directory we just set inside the image.

Run pip install from the requirements file and leave its download cache out of the image. Then copy the application folder. This order gives Docker a chance to reuse the installation layer when you edit a Python function but leave requirements unchanged. A direct version pin is helpful for this class. A fully reproducible release would also control indirect dependency versions and the base image.

Set the database location to a file under the temporary directory inside the container. Our reading server still needs to create its local example tables. Give the process a numeric user and start Python with the HTTP server module. We don't need to copy a personal database into this image. The fixture data comes with the code.

Inside this container we listen on all its interfaces so that traffic from the mapped port can reach the process. On the host we'll publish only to loopback. These are different decisions. Keep the distinction clear. Binding a service inside the container and publishing a host port are two separate steps with different consequences for reachability.

Add a Docker ignore file. Begin by ignoring everything, then include the application directory and requirements explicitly. Exclude Python bytecode and database files. Keep your virtual environment out of the build. If you later move the catalog into a separate data folder, remember to update the context and copy steps. Otherwise a local test can work while the container has no catalog.

Run docker build from the directory containing the Dockerfile. Give the image the local tag shown here. Keep the final dot. The dot selects our current directory as the build context. Read the output for the dependency step and then the application copy. If pip fails, the Python server hasn't even started yet. Debug the failing stage first.

Start the container in detached mode, give it the name on screen and request automatic removal on stop. Publish the host loopback port to the same numeric port inside. If you see an address already in use, check the listener you started in chapter fourteen. Stop your own previous example before retrying. Don't shut down an unrelated service to free a port.

Run the Python HTTP client from the host. Here's the result we got from the running container. Night Shelf Reads, a single search tool, and Moon Atlas with one available copy. We checked discovery and an actual operation. A build can succeed even when the entry point is wrong. A process can start even when the catalog is broken. This exercise checks both.

Why might the container show a copy available after a desktop test claimed it? Look at the two paths. Those processes use different files. The containers don't automatically share a catalog with the host. For a real library you'd arrange for a common authoritative store and an explicit consistency policy. For this local reading exercise, isolation is deliberate.

Stop just the named container we created. The automatic removal flag cleans up that instance. The image remains on your machine. A new container created from it starts without our previous temporary database. If you're practicing local changes, remember that rebuilding the image and restarting an old process are different operations. Check the running version when results look stale.

You have the ninth and final source checkpoint now. Everything else in this workshop is about becoming a better operator of the project you just built. Let's start with a real mistake from the build. The database had done the right thing. The client still crashed. I want you to see the exact line that made those two facts compatible.

## 01:31:34  When the hold works but the client fails

Suppose Maya sees a spinning button and then an error. Your first instinct might be to tell her to click again. Please resist that instinct for a minute. We already know the response goes through several hands. A failure to display a receipt tells us surprisingly little about whether the library actually accepted her request.

Open reserve dot py. The last line indexes structured content with the word status. In the early build, Python raised a type error right here. None is not subscriptable. That's the entire meaning of the exception. We tried to open a particular drawer inside something that didn't even have drawers. Which value was missing?

Just above the return, print three facts. Did the tool report an error? Is there a structured object? How many content blocks arrived? In our failing version we got false, no structured object, and a text result. That's useful. The session was working. Looking for a broken network cable at this point would have wasted our afternoon.

My original function advertised a plain dictionary. In this version of the Python kit that wasn't a precise enough return annotation to produce the structured result our caller expected. I changed the annotation to a dictionary with string keys and string values. Both our fields fit. This is a property of this adapter and version. Other servers can legitimately return only text.

How did this get past the earlier checks? A direct call to the storage function returns a perfectly ordinary Python object. It never travels through the protocol. You need at least one test that starts a real client, invokes the registered tool, and checks the field your application actually reads. Leave the faster storage tests in place as well.

After fixing the annotation, start a fresh rehearsal. We get held twice, unavailable once, and held again after the restart. When recovering a real operation, first find its original identifier and existing receipt. Starting a fresh rehearsal proves the code works. It doesn't tell you the state of yesterday's transaction. That distinction matters to the reader at the desk.

Now let's sort a few different symptoms. If there's no successful initialization, go back to the executable and working folder. In an editor, your terminal might be at the project root while a background process starts elsewhere. Print your interpreter path in the launching application. Can that exact interpreter import our server module from the folder you chose?

Here's a second trap. Someone adds a friendly startup banner to the standard output of the child. The client tries to interpret that line as a protocol message. Put diagnostic output on standard error. Our parent program is free to print a friendly summary in its own terminal. It's the child's protocol stream that we have to keep clean.

Imagine a successful search with zero results. Ask for comets on its own. Now ask for comets followed by the word books. You can reproduce our earlier model incident without running a model. The answer changed because our catalog matches a continuous piece of the title. Improving that matching rule belongs in the application, with its own tests.

For a helpful trace I would record a request correlation label, the selected tool, how long it ran, and a coarse outcome. I wouldn't store every prompt and every reader's book history just to make debugging convenient. You can diagnose a surprising number of problems with counts and timings. Give any deeper diagnostic capture a clear purpose and lifetime.

Here's your incident. Listing works. Searching works. A hold returns a structured status of unavailable. Which service would you restart? I wouldn't restart any of them yet. A second reader may have arrived earlier. A valid negative business answer is different from a broken session. Show the reader the answer and offer a fresh search.

We can follow one request now. But imagine twenty students walking up together and asking for recommendations from a shelf of a hundred books. Everything looks green on the dashboard and the assistant feels painfully slow. How do we find the wasted work? Let's count the times our request crosses a boundary before we buy a faster computer.

## 01:37:31  Budget the work before you scale

A student asks for twenty recommendations. Imagine we redesign search to return just identifiers. The host calls search once, then calls a details tool for each of the twenty titles, one after another. Stop and count. One search, twenty lookups. Twenty one trips for a single list. That's the pattern people call one plus N.

Put forty milliseconds beside each of those calls. For simplicity that includes the trip and the server work. Twenty times forty is eight hundred. Add forty for the first call. Eight hundred and forty milliseconds before the model starts to write. These numbers are an exercise, not a measurement of the little program on your machine.

Look again at our book model. Returning enough fields to draw the initial list can save a whole family of follow up requests. That's a product decision. If readers only need a title and a code, keep a summary small. If they also need availability, attach it with a clear understanding of when it was observed.

Suppose the details are genuinely expensive and only needed in a second step. One batch for all twenty identifiers makes two trips. At our assumed price that's eighty milliseconds, saving seven hundred and sixty. A batch could itself cost more than forty. Measure it. Cap the batch size and decide what to return if one book disappeared.

For a hundred matches at twenty five per page we have four pages, assuming the set stays still. Choose a stable order and a tie breaker such as the unique book code. Make the next cursor opaque to the caller. The protocol can page discovery results. Paging our own search results is a separate contract that we have to design.

Which facts could you reuse tomorrow? The title probably hasn't changed. Policy needs a version. Availability could change before you finish reading this sentence. The receipt belongs to one operation and one authorized reader. A single cache rule for all four is asking for trouble. In particular, the decision to reserve must still happen at the source of truth.

Let's switch to writes. Imagine a serialized writer spends twenty five milliseconds inside each transaction. One thousand divided by twenty five gives an optimistic ceiling of forty writes a second. If sixty arrive each second for ten seconds, about two hundred are left waiting. That's before accounting for any other overhead. What could you move outside that transaction?

Ask the person for approval before you take the lock. Prepare the arguments first. Make the availability decision and save its receipt together. Once the database commits, release the writer and format the reply. Waiting on a language model inside the transaction would leave every other reader standing in line while our assistant thinks of a polite sentence.

A different budget. Our host has two seconds, and planning already took six hundred milliseconds. Fourteen hundred remain. If we reserve two hundred for displaying the response, the next operation has at most twelve hundred. Giving every nested call a fresh two seconds breaks the promise at the front door. Pass down the remaining budget.

A timeout means the caller stopped waiting. It can't prove a write vanished. A real host needs a way to look up a pending operation after reconnecting. That requires a durable operation identifier, appropriate authorization, and a retention policy. Our exercise keeps the receipt within a demo database. You would need to design that recovery experience before offering this publicly.

In a hundred searches, ninety five finish quickly and five take ten seconds. A median alone hides those five unhappy readers. Look at a distribution and a high percentile alongside the error rate. Separate time spent waiting to start from time doing the work. Otherwise you might tune a query when the real problem is a long line outside it.

We've drawn some generous assumptions on the board. Let's finish with things you can actually prove tonight. Take the project into a clean folder, explain each boundary in your own words, and let someone else play the second reader. In our final chapter I'll give you a little challenge that changes one fundamental assumption about this library.

## 01:43:11  Rebuild the story and take it further

Download the Python project from the lesson. Extract it somewhere new. Open the folder containing requirements dot text, create and activate a fresh virtual environment, and install the pinned kit. If you want to build from a particular lesson, the numbered snapshots are separate complete folders. Pick one. You won't need to paste nine versions over one another.

Run the test suite from the root. If you're following the final version, you'll see ten tests. Now run the client. It starts its own child process, so there's no need to leave an extra standard input server waiting in a second terminal. The container and the local language model are both optional for this run.

Picture yourself at an interview. Someone asks what happens when the reader types a sentence. The host owns the user experience. A client connects to the library server and negotiates the session. The host can discover which operations are available. It can pick one using ordinary code or ask a model to propose a choice. Where would you enforce approval?

Try explaining our three primitives without using the word context. Search is an operation you can invoke with an argument. The desk policy is something you can read by its address. The reading plan is a reusable way to prepare a conversation. The host decides which pieces to include and whether any proposed action is allowed to proceed.

Open the interactive lab on the lesson page. You can also open the offline version from the workshop. Choose Ravi to go first. Advance one message at a time. Find the notification that doesn't need a response. Before moving past search, predict whether the green availability result gives Ravi any special claim on the book.

Now decline the proposed hold. The interesting part of this run is the message that never happens. Without an approved action, our simulated host has no reason to send a write. Start again with approval enabled. Watch the available count and the saved receipt separately. Which of those values should change if the same operation arrives a second time?

Return to the terminal and run the reservation example. This script always starts with Maya. It uses a temporary database, so its restart happens inside this one demonstration. Saying yes here authorizes a fictional exercise. When the process finishes, the folder goes away. The lab illustrates the sequence. This terminal run exercises real protocol calls against our Python server.

Here's your assignment. Give the library two copies of the book. Three different people ask for it. One of the successful requests is delivered a second time. Write down the expected answer first. Two distinct holds can succeed. One new reader must lose. The repeated request should return its earlier receipt without consuming a third copy.

Our original design assumed a single winner per book. For two copies, think about a stock row with a remaining count. Decrease it only when it's positive. Check how many rows changed. Keep that change and the new receipt in one transaction. Look up a previous operation first. A separate unique rule on the book alone would now be too strict.

Extend the race test. Launch twenty distinct operations against two copies. Assert two winners and eighteen unavailable answers. Replay both winners, then read the stock again. It must still be zero. Finally, try reusing an identifier with another title. A good solution rejects the mismatch. The assignment notes give you a review checklist when you're ready.

Let's go back to that Saturday morning. Maya and Ravi both saw a copy. Both searches could have been completely honest. Only one reservation could win. We fixed the contradiction by giving the library one place to make that decision, preserving the outcome, and teaching the assistant to report what actually happened. That's the part I hope you remember.

For your next server, pick a workflow you know well. Start with one useful read. Show the exact messages. Add one action only when you can explain who approves it and what happens after a lost reply. In the next project, try connecting two servers to one host. Thanks for building Night Shelf with me. I'll see you on Backend Roadmap.
