# Build an AI Agent From Scratch

BackendRoadmap · Episode 13 · Michael (synthetic voice). Fictional fares and simulated approvals.

## 00:00:00  Can an agent plan a weekend in Goa?

You've found a room in Goa for twenty two hundred rupees a night. You've got five thousand for two nights, including the ride from the station. Your train leaves in ten minutes. The assistant says, great news, it's within budget. Would you tap confirm? Hold on. We haven't even asked what the driver charges yet.

The driver wants six hundred for the trip. That puts us exactly on the line. Now a little twist. The hotel lets you cancel for free until two days before arrival. Your friend might have to work tomorrow. Suddenly the cheapest acceptable room and the most useful room might be two different things. That tradeoff is where our project begins.

Welcome to BackendRoadmap. I'm Michael. We're building a small travel assistant for Maya. Watch the finished interaction first. She selects Palm for two nights. The system collects the rate, computes the whole trip, checks a piece of hotel policy and returns a draft. Look closely at the last word on the screen. A draft leaves Maya in control.

Now take just one rupee off the budget. The destination hasn't changed. The hotel hasn't changed. The words in our request are almost identical. Yet that last step must disappear. The program can show the amount, explain the problem and wait. Even a wildly enthusiastic language model should be unable to push this quote through.

Maya switches to Fort. Eighteen hundred a night, same pickup. We have eight hundred left at the original budget. There's a catch in this hotel's cancellation terms. We'll uncover it by searching a tiny collection of documents. Then we'll deliberately break that search and see whether the assistant confuses a missing answer with an attractive answer.

By the end you'll have this running as Python files you can open, edit and test. We'll give it a local language model, expose a small web endpoint and package the service in a container. All the fares and policies are invented for this lesson. Even our approval step produces only a local receipt. You can follow along without a credit card.

If your computer struggles to run a model, stay with me. We'll start with a predictable decision function. It gives everyone the same trace while we learn. Later we'll put a real model behind exactly the same interface. You'll see which parts of the program need to change, and how surprisingly many of them can stay exactly where they are.

Open an empty folder in your editor. Keep the companion project somewhere separate. Every major coding step has a saved version so you can compare files or pick up after a break. When a line lights up, read it from left to right with me. When the terminal appears, try running the command yourself before you look at my result.

Here's your first prediction. Suppose Maya decides to stay Sunday night as well. The car still makes one trip. Imagine she changes only the number of nights and hits run. Which two numbers do you expect to change? And what's the last thing the assistant should be allowed to show her?

Three nights come to sixty six hundred. Add the ride once and it's seventy two hundred. The new shortfall is twenty two hundred. We should see a budget stop, with no draft to approve. Save those values. We've just designed a test before writing a single function. Now let's work backwards from that test and decide what actually makes our program an agent.

## 00:04:33  When a chatbot becomes an agent

Ask a language model to recommend a hotel. You might get a lovely paragraph. Now ask how many rooms are left at this instant. For that answer to be trustworthy, something has to talk to a source of inventory. The model can suggest looking up Palm. A different piece of software has to perform that lookup and report what actually happened.

Picture a receptionist with a phone and a notebook. Maya asks for a room. The receptionist calls reservations, writes down the rate, then calls the driver. Nobody expects the person at the front desk to remember every change to every fare. What matters is knowing whom to ask next and knowing when there's enough information to stop.

Label the notebook state. Label the receptionist's decision choose. The phone call becomes execute. What comes back is an observation. Draw a line from that last box back to the notebook. The next choice gets to use what we just learned. This little feedback loop will survive every change we make today, including the switch to a language model.

Would you use a model to add the pickup charge? I wouldn't. A perfectly good workflow can always read the form, look up a rate and compute the price. For a price widget I'd stop right there. A workflow gives us a useful baseline. We'll give a planner some discretion over the order of independent tasks and measure what that costs.

Watch these two paths. On the left we fetch the rate before reading the terms. On the right we read the terms before fetching the rate. Both can work. But an attempt to compute the quote before finding the rate is different. That arrow is missing for a reason. We want the program to express which moves make sense at this exact moment.

Imagine handing a student a menu with just two entries, search and policy. Ask for one entry back. We can let the model do precisely that. It can choose the next action. It can't change the hotel, invent a lower rate, or add a payment button to our menu. We'll build the menu again after each observation.

That's the scope of this first agent. We give it a structured request. We are leaving free form date interpretation and live inventory for future work. A narrower task lets us see a subtle failure. The system can take several individually reasonable steps and still finish with an answer that violates the user's original constraint. We need an independent check at the finish.

Count what's possible. We'll have three information tools. A successful call fills one missing field. Once all three fields are present, we can offer a final action called finish. Four good decisions should be enough. Later we'll give a temporary read failure one extra try inside a tool. That distinction matters when we calculate how much work one request can cause.

Pause for a second. The planner asks for a rate. The network goes quiet. We know the name of the tool and the time we called it. We even have a convincing guess from yesterday. Should quote appear in the next menu? What observation would you demand before you let it back in?

We need a successful result for this trip. A request alone proves nothing about what came back. Keep that sentence close while we code. It's one of those tiny rules that makes a complicated system easier to reason about. Next let's turn the boxes on the screen into boundaries between files, so we know exactly where to put that rule.

## 00:09:12  Draw the architecture before coding

Let's put a map beside the editor. Start with the simplest path across the page. The terminal creates an object called Trip. An ordinary Python function called plan accepts that object and returns a result. Keep your finger on that function. When we add the web server, everything to its left will change. Most of what happens on its right will stay put.

Write three fields inside the request. Hotel, nights and budget. The destination is always Goa for now. All prices are whole rupees. That's a design decision we can actually test. If a tool hands us a value in a different currency, a bare number becomes dangerous. A larger system would carry a currency code and a small, precise unit with each amount.

Inside plan, draw two small containers. One holds facts like the price and refund terms. The other holds a trace, a list of action names in execution order. A fact helps us decide what to do. A trace helps us explain how we got here. They answer different questions, so give them different names even in a tiny example.

Above those containers, place a function named choose. It receives the trip, a copy of the facts, and a copy of the current menu. One action name comes back. Think of this as a socket in a circuit board. We can plug in a rule, a model, or even a deliberately bad function that always asks to finish too soon.

Below the containers sit three small functions. Search needs a hotel. Quote needs a rate and a number of nights. Policy needs a hotel and can use a default query. Notice what's absent from every signature. None needs the user's entire chat history. Narrow arguments are easier to inspect, easier to test, and far less likely to carry irrelevant information.

Let's walk one lap very slowly. Choose returns search. The dispatcher takes Palm from the original trip and calls search with it. A number comes back. The dispatcher pairs that number with the key rate. Plan records the pair. Only now can the next menu offer a quote. One word from a model became one carefully defined change to state.

Draw a vertical line after the draft. On the far side put a separate review object. It can display the exact trip, ask a person to confirm and recheck the facts. Keep that object out of the planner's list of tools. If you can't draw a path from model output to confirmation, it's much harder to connect them accidentally while refactoring.

Now read the map as imports. The web entry point will import the agent. The agent imports the tools. A tool reads a fixture or performs a calculation. It never needs to import the web server. If two modules both need Trip, give it a neutral home called config. That way importing a price function doesn't also construct a web application.

Suppose you shut down the model server completely. Which parts could you still exercise? Try tracing the arrows back from the calculator. Could you still test the budget boundary? Could you still prove that a planner asking to finish on turn one gets rejected? What might you pass as the choose function in each case?

Use the rules for the price check. Pass a tiny function returning finish for the rejection check. Neither test needs a server. That gives us quick feedback every time we save a file. Let's keep this diagram, open the explorer, and turn those arrows into a Python package one directory at a time.

## 00:13:58  Set up the project and validate a trip

Create a folder called ai dash agent. Change into it. Open that folder in your editor so the terminal and file explorer agree about the root. Check your Python version. I'm targeting Python three twelve or three thirteen. If your machine uses the command python three, use that name until you've activated the virtual environment.

Type python, dash m, venv, then dot venv. That second name is the directory you want Python to create. Give it a moment. In PowerShell, run the activation script under Scripts. On a Mac or Linux machine, source the activate file under bin instead. Use the line for your platform. You don't need both of them.

Here's a trick that saves a lot of frustration. Ask Python to print the executable it's using. Look for the environment folder in that path. If your editor still displays a different interpreter, select the one inside this project. You can also invoke that executable directly. Activation is a convenience that changes which program your shell finds first.

At the root create app and tests. Inside app, make three more directories called tools, memory and prompts. In each of those directories, including app and tests, create an empty file with two underscores, init, and two more underscores before the Python extension. This makes the package boundaries explicit. Keep the dependency list at the project root.

Open requirements dot text. These four direct dependencies are pinned to the versions used for this build. FastAPI receives requests. Pydantic checks the body. Uvicorn runs the server. The last library is our HTTP test client. You can postpone their installation until we get to the web chapter if you want to finish the core project completely offline.

Use python dash m pip install dash r requirements dot text. Running pip through Python connects the installer to the interpreter you just checked. While that runs, open app, create config dot py and save it. We'll put the input contract there. You can follow along from the first checkpoint if your environment is already set up.

Import data class from the standard library. Add the decorator directly above class Trip and set frozen to true. Give the hotel a string default of Palm. The integer defaults for nights and budget are two and five thousand. The decorator creates the initializer for us. Frozen helps us avoid silently changing this particular trip halfway through a calculation.

Here's a trap. Type hints alone allow a caller to pass a negative stay. Add the post initialization method with the double underscores. First reject unknown hotels. Then make sure nights is an actual integer between one and fourteen inclusive. Apply the same kind of check to the budget. Zero is a valid budget even though it can't buy a room here.

Create the first test file. Import unit test and Trip. Inside a test case, loop over zero, fifteen and the Boolean value true. Ask the test framework to expect a value error for each construction. Why include true? In Python a Boolean is a subclass of integer. A casual integer check can accidentally turn a checkbox into a one night stay.

Run this short command from the root. Python imports the class, creates a trip with no arguments and prints its representation. Compare all three fields. Now run test discovery against the tests folder. One passing method can cover several inputs. Try removing the strict type check temporarily and observe which input stops raising the expected error.

If you see a message saying Python can't find app, look at your current directory. Are you already inside app? Move up until app and tests are siblings. Check file extensions too. A text editor can quietly leave an extra extension on a filename. Repeating the same install command won't fix either of those problems.

Save the first checkpoint. You already have a small piece of production thinking in your project. A bad input stops at the entrance, where the error still makes sense to the caller. The next question is how to turn an accepted trip into a reliable number. Let's write the two functions that own the money.

## 00:20:19  Build and test the first tools

Under tools create search dot py. At the top, write a dictionary named rates. Use the string Palm as a key and twenty two hundred as its value. Give Fort a rate of eighteen hundred. This is our whole hotel supplier for the first version. Keeping the data visible makes a wrong calculation very easy to spot.

Directly below that dictionary define search. It takes a single hotel name and returns the value at that key. Calling search with Palm gives an integer. If the name is missing, indexing raises an exception. Returning zero as a friendly default would be a terrible idea here. Think about what a zero price would do to the budget check.

Save the file and open a Python prompt from the root. Import search from app dot tools dot search. The last name refers to the function inside the file. Try both hotel keys. See the two numbers? Change just the capitalization of Palm. Our trip contract uses exact labels. In a real interface you might display friendly names and submit stable identifiers.

Create calculator dot py next to search. Give pickup its own constant at the top. Now define quote with two arguments, rate and nights. Multiply those values first. Add the pickup once at the end. Read that line aloud. It's a useful way to discover whether the expression describes the agreement you actually made with the driver.

Let's make the common mistake on purpose. Put the rate and pickup together inside parentheses. Multiply the entire sum by two. The answer becomes fifty six hundred. A perfectly affordable trip has just been rejected. If nobody tells you which part of the total is wrong, you might spend an hour adjusting the prompt for a bug in basic arithmetic.

Why wouldn't testing one night have caught it? Both expressions multiply by one. That leaves exactly the same result. An excellent test case is one on which two competing interpretations disagree. Here changing just one night to two separates the formulas. We can do that with a tiny test and keep the lesson forever.

Open test tools in the tests directory. Import search and quote. Inside the test method, nest a call to search inside a call to quote. The outer assertion compares that result with five thousand, a value we worked out separately. If the test calculates its expected answer by calling quote again, the same bug can appear on both sides.

With the bad parentheses still in place, run the tool test. Read the failure starting at the bottom. The actual amount is fifty six hundred. The expected amount is five thousand. Subtract the two. The difference equals exactly one pickup. That clue points to the placement of the multiplication. Restore the original expression and rerun the test.

Keep the Palm example. Add Fort at two nights for forty two hundred. Then add Palm for three nights at seventy two hundred. The second check can expose a hard coded room price. The third can expose a hard coded number of nights. Each assertion has a reason to exist beyond making the test file longer.

A travel assistant might also check the weather. Should the whole assistant stop if the weather feed is down? That depends on our promise. Maya needs an accurate quote and cancellation terms. Weather is an optional extra. We'll leave it as a project extension so you can practice adding a tool that can fail without blocking the essentials.

Run discovery again. There are two test methods now. We have a validated request and two callable tools. Still, somebody has to decide which one runs first. Look at the quote signature. It needs a number we don't have at the beginning. Let's use that single missing argument to design our entire action menu.

## 00:25:53  Function calling without magic

Create app slash agent dot py. Start with menu. It accepts a dictionary of observations. Make an empty list called choices. If the key rate is missing, append search. Watch the next keyword carefully. We want an else if here. Only when a rate already exists and total is missing should we append quote.

The policy lookup doesn't need a price. Give it a separate if statement. Whenever terms is missing, append policy. Finally return choices or a list containing finish. In Python an empty list counts as false in this expression. That gives us a compact way to offer finish only when there's no work left in the menu.

Trace four states by hand. Empty facts allow search and policy. Add a rate and the first option changes to quote. Add terms and only quote remains. Add total and finish finally appears. Each time, look at the keys rather than the amounts. Even a legitimate zero would still be an observation. Checking truthiness of the value would blur that distinction.

We need something for policy to call. Under tools, create policy dot py. For now use a tiny dictionary of strings. Palm has document P one and free cancellation forty eight hours ahead. Fort has document F one and no refund. Keep the document label attached. Later we'll replace this exact function with a retrieval algorithm without rewriting the controller.

Below menu add a function called act. Give it the name, trip and facts. For search, return a pair. The first element is the literal key rate. The second is the result of looking up the hotel on the trip. Putting that label here means the planner can't decide to store an arbitrary value under a trusted key.

For quote, read the rate from our dictionary and the nights from our frozen request. For policy, use the same original hotel. Reject anything else. This is a manual dispatcher. We've written out every mapping so that you can audit it in a few lines. There's no need to interpret a model generated expression as Python.

In a larger function calling system, the model might return both the tool name and proposed arguments as structured data. Our contract is deliberately smaller. All the arguments are already available in trusted state. We ask for just the action name. That leaves fewer places for a hotel name or a number to change accidentally between steps.

Now create app slash L L M dot py. Define rules with three parameters, trip, facts and options. Return the first item in options. That's the whole first decision maker. We're keeping the other two parameters even though this version ignores them. The local model will need the same interface when it takes over a few chapters from now.

Back in agent, import rules, search, quote and policy from their respective modules. Look at the explorer. The three functions doing the domain work live together under tools. The planner sits beside agent. If a price changes we'll edit search. If we change our preferred order we'll edit the planner. You can already tell where a bug probably lives.

In the Python prompt, import menu from app dot agent. Call it with an empty dictionary, then a dictionary containing only terms. In the first case we see two entries. In the second we see search alone. Getting this little check right is more useful than starting a server and staring at a long error message several layers away.

Suppose a broken planner keeps replying finish. The dispatcher rejects unknown tools, but finish is special. It's supposed to return from the loop before we even call act. Where should we check that the reply was legal? Think about a line which every proposed action must pass, including the last one.

Put that guard immediately after choose, before either logging a successful choice or branching on finish. That single ordering prevents a premature answer. Now we have our pieces and a clear place for the check. It's time to join them into a loop and watch a whole trip run through it.

## 00:31:49  Write the agent loop

At the bottom of agent define plan. The first argument is the trip. The second is a function named choose with rules as its default. Notice there's no pair of parentheses after rules. We're passing the function itself. Inside, create a new dictionary and a new list. Every request starts with its own empty facts and trace.

Write a for loop over a range of four. Each iteration begins by asking menu what's available. Pass the trip and copies of the collections into choose. Copying is a small precaution against an ordinary helper modifying our menu by accident. It's a shallow copy. If we ever nest mutable objects inside facts, this line won't isolate those inner objects.

Immediately test membership. If the name is absent from options, raise a value error saying invalid choice. Otherwise append the name to the trace. The order here is important. Someone reading the trace should see actions the controller accepted. A production audit log could separately record rejected proposals and the reason we stopped.

Now handle finish. Compare the total with the original budget. Use strictly greater than. If it's greater, set status to over. Otherwise use draft. Return a dictionary with the status, facts and trace. Pause here and picture the two requests we tried at the beginning. An equals sign in the wrong place would quietly change the answer for exactly one of them.

Below that branch call act. Unpack the returned pair into key and value. If the value is missing, raise a specific error. Otherwise store the new fact and let the next iteration rebuild the menu. At the very bottom, outside the loop, raise a step limit error. Falling off the end and implicitly returning nothing would hide the reason for failure.

Here's a small proof you can give in an interview. Initially three facts are missing. Every legal information action supplies exactly one of those missing facts or raises an error. We never delete a fact inside this loop. After three successes the only choice is finish. That fourth decision needs its own iteration, even though it calls no information tool.

Create demo dot py under app. Import Trip, plan and rules. Define show to accept a trip and a planner, then capture the result. Join the trace with little arrows. Print the hotel, the total and the status on one line. Print terms separately. We now have a way to inspect both the route and the answer without opening a debugger.

Add the familiar main guard. When Python runs this module as the entry point, call show three times. Use the default trip, change only the budget to forty nine ninety nine, then use Fort at the default budget. Importing show from a test should stay quiet. Running the module is what triggers the demonstration.

At the terminal type python dash m app dot demo. On the first line search leads to quote, then policy, then finish. Read past the repeated trace. The first two totals match, yet the statuses differ. The third total is forty two hundred, and there's the catch we promised Maya. Fort offers no refund. A lower total doesn't answer every travel question.

In the test file call plan with our two boundary cases. Then pass a small anonymous function that ignores all its inputs and returns finish. We expect an exception. That test checks the guard independently of anything the real planner happens to do. Try moving the guard below the finish branch in a scratch copy. Which dictionary lookup would fail first?

Total would be missing. Restore the guard. This time choose the last allowed option at every step. The first decision becomes policy. Search comes next, then quote. Compare the facts dictionaries with the original run. They agree even though insertion order and the traces differ. That's a much stronger check than requiring one particular sequence of words.

We're at checkpoint three. Keep those two traces on screen. The next question is where the idea of alternating a decision and a real observation came from, and what modern systems can borrow from it. Let's open a research paper with a specific purpose. We're going to read one figure and translate it back into our Python loop.

## 00:38:08  Read the ReAct paper with a running example

Open the ReAct paper by Shunyu Yao and colleagues. The link is in your guide. Turn to page two and look at figure one. The print is small, so I've redrawn the idea using our hotel example. We're going to compare several ways a system could approach the same question, then look for the piece we actually implemented.

Ask which hotel fits the budget and allows free cancellation if we cancel three days ahead. This question needs a price calculation and a piece of policy. Imagine somebody says Fort, because it's cheap. They've answered only half the question. This is the kind of problem where a fluent final sentence can hide a missing step.

In the first comparison, a direct answer can come entirely from what the model already associates with the question. That's fast. For our fictional hotels the model has no reliable way to know today's policy. A plausible hotel name still sounds good. If your evaluation only checks whether it mentioned Goa, you might even give it a passing grade.

Now imagine a carefully written calculation. Fort costs forty two hundred. That's less than five thousand. The assistant assumes a typical cancellation window and recommends Fort. Every arithmetic step can be impeccable while that unsupported premise ruins the answer. More explanation by itself cannot supply a missing document. We need an observation from outside the model.

A system can also keep taking actions. Look up Palm. Look up Fort. Look up Palm again. The log is full of successful calls and we're still missing the terms. In the paper's second example, an agent interacts with a simulated environment. Repeated attempts that make no progress are much easier to spot when you watch how the environment responds.

The research idea is to interleave reasoning and actions so an observation can change what happens next. In our example reading Fort's policy removes it from consideration. Palm deserves a closer look. Its price fits exactly and seventy two hours is more than forty eight. Two different kinds of evidence now support the recommendation.

Our implementation borrows the feedback pattern. We plan one selected hotel per run, so comparing the hotels takes two runs. We encode progress as explicit missing fields and keep an observable action log. The original paper explored prompting with reasoning text as well. This narrower implementation doesn't attempt to reproduce its training, prompts or benchmark results.

Here's the whole update in plain language. Given the state at this moment, choose a legal action. Execute it to obtain an observation. Combine that observation with the old state to form the next state. Read the small letter tee as a step number. After search, the next state has one extra key. That's all our transition needs.

Want to try a research style experiment yourself? Hold the hotel data fixed and run both trip requests using the first option rule and the last option rule. Write down the result, the order, the number of calls and elapsed time separately. A change in the order is interesting, but it doesn't automatically count as a better answer.

Here's a variation. Maya now asks if she can cancel for free right this minute. We know the policy says forty eight hours. Are we ready to answer? What would have to go into the request to turn that sentence into a decision about a particular reservation?

We need an arrival timestamp, a reliable current time and an unambiguous interpretation of the cutoff, including its time zone and the rule at equality. Our sample prints the policy instead of guessing. Knowing which question the available evidence can answer is a remarkably useful design skill. Let's carry that caution into the model integration.

Leave the dispatcher and budget comparison exactly as they are. Next we'll replace just the function connected to choose. We'll ask a small model to return one structured decision, inspect both layers of the response and compare the route it selects with the predictable one we've just studied.

## 00:43:45  Connect a real local language model

For this chapter you'll need Ollama running locally. After installing it, pull the model shown here. I used the half billion parameter version of Qwen two point five. It's small enough for a CPU demonstration. This first download needs a connection. Once the model is available locally, our Python client talks to a loopback address. There's no paid service in this path.

Open the prompts directory and create system dot py. Define a constant with short neighboring strings inside parentheses. Python joins them. Leave spaces at the ends of the sentences. Explain what each action does and add a preference for reading the policy first. That preference will give us something concrete to evaluate when we run the model.

Open the example settings at the project root. The planner defaults to rules. Model names the installed model. Model port defaults to eleven thousand four hundred thirty four. This file documents the settings. Our program reads the process environment directly, so editing the example file alone won't switch anything. I'll show both shell versions of the switch shortly.

Go back to our planner file. Keep the rules function. Import JSON and the operating system module, the data class conversion helper and the request utilities. Add our system prompt import. We're using the standard library deliberately. It lets us see exactly what goes over the wire, right down to where a Python object becomes bytes.

Define local with the same three parameters as rules. Read the port and convert it to an integer. Build the address for the local chat endpoint. Convert the trip with the data class helper. Put that dictionary, the current facts and the allowed choices into one state object. On the first call, facts will be empty and choices will contain two items.

Build a JSON schema. The outer type is object. Inside properties, put a field named action. Its value must be a string from the current options. Mark action required. Turn off additional properties. That last line expresses how small we want this reply to be. Send this schema with each request because the available actions change during the run.

Now make the request body. Use the installed model name. The first message contains our system instruction. The second carries the serialized state. Keep the roles visible as you type. This separation helps describe the job to the model. It doesn't grant permission to perform an action. The membership check back in Python still does that work.

Turn streaming off for this little decision. We want a complete object before we try to parse it. Put the schema under format. Set temperature to zero, use two inference threads and limit generation to thirty two tokens. A single short action should fit comfortably. If the response ends halfway through a string, parsing should fail and stop the run.

Encode the body and attach the JSON content type. Open the request with a timeout. The response is an envelope. First decode that envelope and extract message content. That content is itself text containing the structured decision. Decode the text again and take action. Mixing up these two layers is an easy way to get a string indexing error.

At the end of the file define planner. Use a dictionary mapping two setting names to two functions. Index it with the environment setting. Look for the missing parentheses again. We want to return a callable. In demo import planner and pass its result into the first call to show. Leave the other two on the rules path as controls.

Set the environment variable for your shell and run the demo. On my machine the model chose search, quote, policy and finish. Wait a second. Didn't we ask for policy first? We did. The choice was legal and the result correct, but our preference was ignored. If reading the policy first were mandatory, we'd need to change the menu.

Our first integration run also hit a forty five second timeout. We limited inference threads and output length and gave the request a ninety second socket timeout. The next run completed. Several settings changed together, so we can't credit just one. Switch back to rules now. We're going to give Maya a second turn without carrying a stale price into it.

## 00:50:11  Memory without stale answers

Maya has a follow up. She wants to stay another night. You already know the answer should be seventy two hundred. But imagine an agent that remembers absolutely everything. It remembers a rate, some terms and a total of five thousand. Our menu sees all three keys. Which action will it offer if we accidentally reuse that dictionary?

Finish. That's the uncomfortable answer. We carefully designed a menu, and the menu faithfully obeyed the wrong input. A fact has a scope. The old total was true for two nights. Reusing it for three nights turns yesterday's correct answer into today's bug. We need to decide which information should actually cross the boundary between turns.

For this project carry the current trip and a short history of accepted requests. Throw away computed observations between turns. Fetching everything again is cheap with our fixtures. At scale you might cache more selectively, but starting with a clean computation gives us something to compare every optimization against. Let's make a session object to own those choices.

Create conversation dot py inside memory. Import replace from data classes and plan from our agent. Define the Session class. In the initializer, store the starting trip and allocate an empty history on the instance. If you put one shared list on the class, two customers might contribute to the very same notebook. That's a real bug with a very small cause.

Define turn with a double star before changes. That collects named arguments into a dictionary. Use replace to make a new version of the frozen trip with only those changes. Python runs the validation again. Call plan on that candidate. We still haven't changed the current trip on this session. Why do you think we're waiting?

Imagine the user enters zero nights. If we changed the session first, the next valid question could inherit that invalid value. Here an exception interrupts the method before assignment. After success, store the new trip and append the candidate and result status to history. Keep only the last three entries using a negative slice. Finally return the result.

Watch the list after four successful turns. It grows to three, briefly gets a fourth element, then the slice keeps entries two, three and four. We haven't erased somebody's long term account record. This is a small in memory convenience for the current session. Restart the process and these objects disappear. That's appropriate for this exercise.

Open a fresh Python prompt. Import Session and Trip. Construct a session from a default trip. Call turn with no changes and inspect the total. Now call turn with nights equal to three and inspect the new total. Notice that we didn't repeat the hotel or budget. The session carried the inputs and the planner regenerated the evidence.

In the test file create two separate sessions. Change the first one to three nights. The second should still quote five thousand. Next send zero nights to the first. Expect a value error, then inspect its last accepted number of nights. It should still be three. That's a test of recovery, which is stronger than checking for an exception alone.

There are two separate questions here. What does the application remember, and what does the model see? Our session calls plan with the default rules. Even the local planner we used earlier receives only the current trip, observations and choices. We aren't feeding it a transcript of every conversation. This keeps the example small enough to inspect.

Want a quick extension? Give the session constructor a planner argument with a default of rules. Store it and pass it into plan inside turn. Test that with a fake chooser that records how many times it's called. If you ran two successful trips, how many decisions would you expect the fake to observe?

Eight decisions. The information tools run three times per successful trip, and finish accounts for the fourth choice. Keep that distinction for the scaling chapter. We now remember exactly which hotel Maya selected. Next we need to make sure we retrieve that hotel's policy, even when a different hotel's document looks like a much better match.

## 00:56:17  Retrieve evidence from hotel policies

Suppose Maya asks about breakfast at Fort. Our tiny collection contains a sentence that says breakfast is included. It even uses exactly her word. Should we show it? Look at the owner. The sentence belongs to Palm. This is a retrieval mistake you can make with a keyword search, a vector database, or a beautifully trained reranker.

Open policy dot py. Save a copy of the old checkpoint first. Replace the static lookup with a list called docs. Each row contains an owner, a document reference and a short body. Type the two cancellation records from before. Add one more Palm document about breakfast. This extra record is the distraction that will tell us if our filter works.

Define words. Lowercase the input, then use a regular expression to find runs of English letters. Turn the result into a set. That means repeating refund three times still gives it one vote. This is intentionally tiny. It drops numbers and misses many languages. We keep the original body for display, so forty eight still appears in the returned evidence.

Keep the public function name policy. Add an optional query whose default contains cancel and refund. Begin with an empty list of scored candidates. Unpack each row. If its owner differs from the requested hotel, continue immediately. This is a relevance filter for our public examples. Real access permissions would have to come from authenticated server side context.

Use the ampersand between the two sets of words. It computes their intersection. Take its length to get the score. Only append a candidate when that score is positive. Notice the tuple order. Score comes first, followed by reference and body. That order will determine how Python compares two candidates when we pick a winner.

For Palm, the query contains two distinct words. Document P one shares cancel. Its score is one. The breakfast document shares neither word, so its score is zero. F one would share refund, but it was removed by the hotel filter. We end with a single eligible result. You can reproduce that with pencil circles around the matching words.

If the scored list is empty, return none. Back in plan, remember the explicit missing evidence check. That's where an empty retrieval stops a draft. Otherwise take the maximum tuple, discard the score, and return the reference and body together. When scores tie, the reference can break the tie alphabetically. That isn't a freshness guarantee.

Let's search for cancellation. You and I can see the connection to cancel. Our exact token matcher can't. Try the command on the screen. The result is none. Change the query to cancel and the policy reappears. This is a useful failure. We've located a vocabulary problem before any model has had the chance to compose an answer.

In the retrieval tests, verify that asking Fort about breakfast yields nothing. Check that Palm and Fort return the appropriate references for the default question. Finally record the limitation with a test for cancellation. When you eventually add synonyms, deliberately update that last test. Tests should document the behavior your application currently promises.

How does this connect to retrieval augmented generation? In local mode the next decision receives retrieved evidence in facts. The user facing line is still assembled directly from the matching source. We aren't asking a generator to paraphrase a legal policy. For a more open question, you could add a separate answer writer and check the claims against the cited passage.

If you have a thousand documents per hotel, try semantic retrieval inside the correct scope. Compare it with this baseline on real questions. Track missed paraphrases, wrong hotel matches and stale versions separately. A higher average similarity score won't tell you whether a single policy crossed a customer boundary. Make those failures visible in your evaluation.

Run the demo again. The visible result should match the old lookup for all three examples. What's changed is how we obtained the evidence and how we handle an empty result. That brings us to a new kind of boundary. Maya might like the draft. Who is allowed to turn it into something more?

## 01:02:31  Approval and bounded retries

A quote button can usually be clicked twice without buying two rooms. A purchase button is different. Our sample never contacts a booking provider. We'll use a simulated receipt to learn where a human decision belongs. Even then, keep the confirmation prompt out of the agent's menu. The program that assembles a proposal shouldn't also supply the person's consent.

Create review dot py. Import plan. Inside the Review initializer, store the trip and compute a pending result. Keep a receipt field initialized to none. Think of this object as one review of one particular trip. If Maya changes the hotel, start a new review. Reusing an old approval for a new amount would defeat the whole point.

Define confirm with a decision argument. If we've already issued a receipt, return it. Otherwise require a draft and the exact confirmation word in capitals. Anything else returns no action. This is a teaching example of a local user interaction. A string supplied by a remote caller would tell you nothing about who actually approved the request.

Now recompute the plan for the same trip and compare the whole result with the pending version. If anything differs, ask for another review. We're using deterministic rules here, so the trace order stays predictable. For a model driven production path you would compare the business fields and versions separately. A harmless reorder shouldn't invalidate an unchanged offer.

Below the main guard create a review from the default trip. Print the request and pending result before asking for input. Only then pass the typed answer to confirm. Run python dash m app dot review. Try a lowercase answer first. Start a fresh run and enter the uppercase word. The resulting receipt is clearly labeled simulated.

Here's a deliberately strict choice. The rate drops by one hundred per night between review and confirmation. That's good news for Maya. Should we accept automatically? In this implementation we ask again. We're checking that the offer is identical. A more flexible contract could allow a lower price under specified conditions, but the person should understand those conditions before approving.

In the test, construct the review first. Then temporarily replace search where the agent looks it up. Make the replacement return twenty one hundred. Inside that block confirm the review and expect review again. Outside the block the test library restores the original function. That's how we simulate a price change without a live supplier or a sleep.

Create retry dot py. Define read twice with a callable and a key. Try the read. Catch only a timeout and call the read one more time. If the second attempt fails, let that failure travel up. This tiny helper gives us a bound we can calculate. It's for our repeatable rate lookup. Keep it away from purchases.

Import read twice at the top of agent. Change just the search branch. Pass the search function itself and the hotel key. If you accidentally call search inside the argument list, the timeout can happen before our helper even starts. The difference between a function and the result of a function matters once again.

Build a mock with two successive outcomes. First a timeout exception, then twenty two hundred. Assert the returned rate and assert a call count of two. Our action trace still contains search just once. A dashboard counting only trace entries would miss half the actual supplier traffic in this particular run.

The receipt prevents repeated work on one object in a single sequential process. Two workers can each see an empty receipt. A restart loses it entirely. A real service needs durable operation identity, coordination for concurrent requests and a way to check the provider's outcome when a response is lost. We'll revisit that design in the scaling chapter.

Save checkpoint seven. The retry sits inside the read. The human step sits outside the agent. Our next move is to expose a single web operation for planning. Look back at the map and notice where we're drawing the new line. The web client will get a draft and evidence. There will be no web button to confirm a booking.

## 01:08:39  Expose the planner through FastAPI

Let's put a web address in front of our Python function. The body of the request will look familiar. Hotel, nights and budget arrive together. The server checks them, creates a trip and calls plan. It returns the result as JSON. By keeping the route thin, we can use the same examples from the terminal to verify the web interface.

If you skipped the dependencies earlier, install them now. Create main dot py inside app. Import FastAPI and the HTTP exception type. Bring in the model base class and configuration helper from Pydantic. Import our plan function, Trip and planner. Finally create an application object named app. We'll refer to that name when we start the server.

Below the application define a class called Request that inherits from base model. Set strict to true and forbid extra fields. Declare hotel as a string, nights and budget as integers. Unlike the defaults in Trip, these three fields are required on the wire. A client shouldn't accidentally ask for Palm just because it forgot to send the selection.

What's the point of checking twice? The web model checks the shape of an external message. Trip protects our business rules even when somebody calls the Python package directly. In a moment we'll try a string containing the digit two. We'll also try the integer zero. Both fail, but at different boundaries. That's worth understanding when you debug an integration.

Use the get decorator with slash health and a function returning a dictionary whose up field is true. This deliberately shallow endpoint tells us a process can answer a request. It doesn't test the model or the hotel supplier. If we contacted both every time an infrastructure probe ran, the probes could create a surprising amount of background work.

Add the post decorator for slash plan. Give the function a body parameter annotated with Request. Inside a try block convert the validated body to a dictionary and unpack those fields into Trip. Translate an invalid trip into status four twenty two. The error messages we wrote in config are short and explain what the user needs to change.

Start a separate try block. Call planner to select the function, then pass that function to plan. If a dependency fails or the planner produces an unusable reply, return a generic unavailable message with status five oh three. This is a coarse classroom mapping. Production code should distinguish a transient dependency failure from an internal programming mistake and record the difference.

In the first terminal return to the project root. Make sure rules is selected. Start Uvicorn with app dot main, a colon, then app. The part before the colon locates a module. The part after it selects the application object we created inside. Bind it to the loopback address on port eight thousand. Leave this terminal running.

Open a second terminal in the same project. Activate the same environment. In client dot py import our HTTP library and write the address of the planning route. Build a dictionary using the usual Palm inputs. Pass it as JSON to post. The long client timeout leaves room for several local model calls during experiments. It isn't a recommended user experience target.

Run the client module. We get two hundred, a status of draft, the three observed facts and a trace. Look at the two different meanings of status. Two hundred describes a successful web exchange. Draft is a business outcome. A trip over budget can still be a perfectly successful web exchange. Don't show a technical error for that case.

You can also open the local docs route while the server is running. Expand the planning operation, choose try it out and paste the three fields. Change the budget to forty nine ninety nine. Execute again. The status inside the response should become over while the web status stays two hundred. Leave that example open for the next chapter.

This endpoint is stateless. Each request includes the full trip. The earlier conversation object is a separate Python example and isn't secretly storing history across web calls. That's an important deployment choice. Save checkpoint eight. Next we'll repeat these requests without keeping a browser open, including one failure that's hard to reproduce by clicking around.

## 01:15:05  Debug a bad request and a missing model

Two customers report that their forms failed. One sent the number two as a string. The other asked for zero nights. Both saw four twenty two. Start by predicting which of these requests reached the trip constructor. We'll use the response details and a small test client to separate the two paths. You can stop the development server for this part.

Inside tests create test API. Import the test client and our application. Use the patch dictionary decorator on the test class to set the planner to rules while each test runs. Even if your shell is still configured to use a model, we want the same predictable integration tests. The client can exercise this application directly in the current process.

Inside the request test construct the client. Build a good dictionary. Post it to slash plan. Extract the response JSON and check for draft. Establishing a known good input first gives the remaining comparisons meaning. Otherwise a broken route and a good validator can both look like a series of rejected requests.

Loop over three little dictionaries. One supplies zero nights. One supplies a string. The last tries to add an approval flag. The vertical bar combines dictionaries into a new one, with values on the right taking precedence. This preserves our original successful example for the next iteration. Check the response code inside the loop.

The string fails the strict web schema. Zero is an integer, so it reaches Trip and fails the range check. An extra approval flag is rejected by the web model. None of those cases needs an expensive model call. Returning early protects both the user's time and our compute budget. Try printing each response body to see the different details.

In a second method, patch plan in app dot main. Have it raise a timeout every time it's called in that block. Send a valid request for Fort and expect five oh three. The test is quick because no network has to stall. A test that sleeps for an actual ninety seconds would make everyone reluctant to run it.

Why patch the name in main? The route imported plan directly. That import bound a name in the route's own module. Replacing the original definition somewhere else after the import might leave our route pointing at the old function. A good debugging trick is to look at the expression on the line that makes the call and follow that name.

Start test discovery with the verbose flag. Read the method names as an outline of the contract. On the complete project twelve methods pass. There's a lot hidden inside that small number. We exercise invalid lengths, alternative decision orders, retrieval boundaries, stale approvals and a timeout. Method count alone tells us surprisingly little about coverage.

Now make a tiny change in a disposable copy. Put an equals sign next to the greater than comparison in the finish branch. Before running anything, name one test you expect to fail. This is a mutation. We deliberately introduce a plausible defect and ask whether our checks can detect it. Which input sits exactly on the dividing line?

Palm at five thousand should be a draft. With the altered comparison it's over. The web test using that same trip also detects the problem. A lower budget alone wouldn't catch this change. Restore the strict comparison and run again. If your suite was green even with the mutation, inspect which copy of the project you actually imported.

We still need a different kind of check for the model itself. Send a small collection of real requests and record legal outputs, correct totals, preferred order and response times as separate measurements. A successful mocked test can't tell us the model follows preferences. The real run we saw earlier makes a handy first example of that gap.

Everything works on our development machine. Here's what a teammate will ask next. Do I need your exact Python installation? Which directory do I run this from? Why does my terminal choose a different environment? Let's package one way to run the service that answers all three questions with an executable recipe.

## 01:21:03  Package and run the service in Docker

Think of the Dockerfile as a recipe, the built image as a prepared package, and a container as one running instance of that package. We're going to build it from the project root and test the same Palm request. You can still use the previous Python command if you don't have Docker. Both paths call the same application.

Create a file spelled Dockerfile with no extension. Start from a slim Python three twelve image based on Debian Bookworm. Set the working directory to slash service. Copy only the dependency list into that directory first. The dot on the right refers to our working directory inside the image. On the left, paths come from the build context.

Run pip install using the requirements file. The no cache directory option keeps pip's download cache out of this layer. Then copy the app directory. Why separate those copies? When we change a single line in the planner, Docker can often reuse the earlier dependency layer. Changing the requirements should force that installation step to run again.

Set a numeric user for the application process. Our sample only needs to read code and listen on a high port. Finish with the command array. Inside the container the server listens on all its network interfaces on port eight thousand. On the host we'll publish that port only to the local loopback address. Those are two different network boundaries.

Create a Docker ignore file. Start by ignoring everything. Bring back the application directory, its contents and requirements. Exclude bytecode caches and local environment files. That keeps tests, notes and your virtual environment out of the application copy. Read the final list before adding new data files. A missing policy file can otherwise be a surprise at runtime.

From the root run docker build with a local tag and a final dot. That dot tells the builder which directory supplies the files. If the copy step says requirements is missing, check the context and the ignore file before changing Python code. The first build may download the base image and packages. Later builds can reuse local layers.

Let's run on host port twenty one thousand eight hundred thirteen. I chose a different number so a development server on eight thousand won't compete with it. Read the mapping from left to right. Local host address, host port, then container port. We'll use automatic removal when the container stops and a name we can recognize in a second terminal.

Visit the health address using the host port. We get true. Now try the docs page on that same port and post the Palm example. During the recording build we checked this against a running container. The response includes five thousand, draft and the policy reference. That's stronger evidence than a successful image build alone.

Here's the networking surprise. Inside a container, loopback points back to that container. A model server running on your laptop isn't at that address from the container's point of view. Our packaged demonstration uses the rules planner. For the local model exercise use the Python process on the host. Connecting two services needs an explicit network configuration.

In a deployed version we could run a model service on a private network and configure a trusted address for the application. Keep that address under operator control. Give the dependency a separate readiness signal, limit concurrent requests and monitor how long the queue gets. Our simple local port setting would need to become an actual service configuration first.

When you're finished, stop the named container we just created. The automatic removal option cleans up this instance and leaves the local image available. Running the same command again creates a new process. There's no stored trip database inside this image. Any conversation object you created in a different Python process is entirely separate.

This is the ninth checkpoint. We can build, run and exercise one instance. A travel company wants to put this behind a busy weekend promotion. Before we promise that it will handle the traffic, let's work out how much inference one apparently simple button click creates. The number surprised me the first time I drew the call tree.

## 01:27:15  Measure latency, capacity and cost

The promotion opens at noon. Suppose thirty travelers submit a plan every second. These are illustrative numbers, separate from our local timings. In the unoptimized local model version, how many model requests does that create each second once the system is flowing steadily? Don't forget the decision that finishes the plan without running a tool.

Each successful plan makes four decisions. With every choice going to the model, thirty times four gives a demand of one hundred twenty model calls per second. Three tools per trip give ninety logical tool invocations. Only the rate lookup has our little retry wrapper. If every first read times out and the second succeeds, supplier attempts double.

Let's assign some simple durations. A model decision takes a quarter of a second. Four sequential calls take one second. Add eighty milliseconds for the rate and seventy for policy. Ignore our tiny calculation and network overhead for now. That's one point one five seconds for a traveler before waiting in any shared queue. Your machine will have different values.

How many model calls are in service on average? Multiply a hundred twenty completions per second by a quarter second of service per call. The seconds cancel, leaving thirty active calls in a stable system under our assumptions. That's average work in service. It doesn't tell us how many physical GPUs we need or guarantee a fast response during bursts.

Look at those menus again. Sometimes the model has exactly one valid answer. What do we gain by sending that decision to a large server? Very little in this design. Try returning the only option directly whenever the list has length one. You can make that change in a chooser wrapper and still keep the controller's validation.

Search first leaves quote and policy as alternatives. That's two real choices in the whole run. Policy first leaves only search, then only quote, then finish. That's one. With an even split, average the two counts to get one and a half calls per trip. At thirty trips a second, demand falls from a hundred twenty to forty five.

Suppose instead we keep the original version and offer a steady hundred twenty calls a second to a pool that completes a hundred. In a simple open queue the gap is twenty calls each second. A minute adds twelve hundred calls. Real sequential clients can slow the offered rate as they wait. Test the actual arrival pattern before making a capacity promise.

Imagine an internal accounting rate of one paisa per model call. This is a teaching assumption. Ten thousand trips originally use forty thousand calls. At one and a half each they use fifteen thousand. That's twenty five thousand calls avoided, or two hundred fifty rupees at our illustrative rate. Real invoices may depend on input and output tokens separately.

A socket timeout is only one part of the user experience. Four successive slow replies can add up to far more than one timeout window. Start a request with an overall deadline. Before every attempt, calculate how much time remains. Skip a retry that can't reasonably complete in that time. Return a clear incomplete response rather than leaving an ambiguous draft.

On the dashboard I'd graph decisions per completed trip, time waiting for inference, actual inference duration and correct draft outcomes. Split the graphs by planner version. A release that shortens trips by dropping evidence can look wonderful on latency. An outcome check catches the missing policy. Always ask what work disappeared when a graph improves.

If a real booking were added, give the proposal a durable identity tied to the customer, itinerary, amount and terms. Persist its review state. Where supported, reuse a provider operation key for retries. After an uncertain response, reconcile against the provider before taking another action. Our tiny local receipt doesn't solve that distributed problem. It simply shows where it begins.

The product team now has a new idea. Let's give price, policy and itinerary planning to three different agents and have them talk to one another. It sounds like a sophisticated architecture. But we just saved a lot of money by making fewer decisions. Let's draw the alternatives and work out which kind of parallelism actually helps Maya.

## 01:33:12  One agent or a team?

Imagine two clerks standing beside Maya. One can call the hotel for a rate while the other opens the policy binder. They can begin at the same time because both already know the hotel. The calculator has to wait for the rate. The final review has to wait for both results. That's a dependency graph hiding inside our story.

Bring back the illustrative service times. Sequentially the two reads take a hundred fifty milliseconds. Run them concurrently and the slower one finishes after eighty. Ignoring coordination overhead, the saving is seventy milliseconds. We didn't need two language models to do that. We needed two independent reads and a way to wait for both results.

What if both lookups use the same single connection and the supplier handles one request at a time? Your application can launch both tasks and still wait for a hundred fifty milliseconds. Concurrency at one layer doesn't promise parallel execution at another. Measure the time between actual starts and finishes, including where work waits for a connection.

Now change the problem. Maya wants a two day itinerary that respects accessibility preferences, cancellation deadlines and a long list of opening hours. Different components might need very different evidence. One can retrieve venue schedules. Another can search detailed hotel documents. A writer can assemble a readable plan. An explicit coordinator still owns the final constraints.

Before letting specialists communicate, define a handoff. Include a trip identifier, the selected hotel, a source reference and the extracted condition. A paragraph that says everything looks fine is hard to validate. A record with fields lets the coordinator notice that a policy belongs to Fort while the price came from Palm. That's an error we can name.

Watch what happens when Maya changes her mind. A policy search for Palm is already in flight. She selects Fort and starts a new request. The Fort quote comes back. Then Palm's policy finally arrives. If you simply append the last result to the current conversation, you've mixed two trips. Compare the revision before accepting the late answer.

A second failure is more subtle. The quote is ready and the policy service is unavailable. Can we show the price? Possibly, as a clearly incomplete estimate. Should we present an approvable draft? Our product promise requires a policy. The current Python example fails the plan. A richer interface might keep the good observation visible while explaining what's missing.

Try counting a team design. One model call assigns work to three specialists. Each specialist takes one call and asks one follow up. A final model call combines the findings. That's eight calls before a single retry. If they all share a four call budget, who decides which question gets dropped? A coordinator needs a real stop rule.

For our small application I'd compare the existing rule path, the model path and the shortcut for single choices. Use the same trips each time. Count calls and time them. Then inspect the facts. If the outputs tie and one path is simpler, that is a useful engineering result. A design review should make room for a very small solution.

When someone asks whether to use several agents, start with four questions. Do the tasks actually require different expertise? Can they fail independently? Who owns the authoritative state? Who can approve a consequential action? If the only benefit you can describe is running two independent price queries, start with ordinary concurrent functions.

For your first independent build, add weather as an optional tool. Define a tiny fixture. Give it a short deadline and decide how the interface should label unavailable weather. Keep the calculated amount independent of a forecast. Then test a sunny response, an unavailable response and an old response arriving after a trip change. The worksheet lays out the acceptance criteria.

We started with a travel question. We've now seen how the same question leads to state machines, web contracts, inference costs and coordination problems. Let's go back to the small project for one final rehearsal. This time we'll take a number nobody has typed into the demo yet and predict every change before we run it.

## 01:39:05  Final build, interview and assignment

A new traveler picks Fort for three nights. The total budget is six thousand rupees, including that one ride. Before touching the keyboard, predict the exact status, the document reference and how many decisions the rules planner will make. If you've been following along, try saying the full four step trace aloud while the diagram fills in.

Eighteen hundred times three gives fifty four hundred. One pickup takes us to six thousand exactly. The greater than comparison is false. We expect a draft. The terms should carry F one and say no refund. Our rules still pick search, quote, policy and finish. Changing a number inside the request hasn't changed the dependency graph.

From the root of the final project open a Python prompt. Import Trip and show. Call show with Fort, three nights and six thousand. Compare the three lines with our prediction. Now reduce the budget by one. Notice how little text changes. That's a good reason for a user interface to emphasize the status and amount separately.

Open check dot py. The outer loop pairs each hotel with its independently calculated two night cost. Inside, try one rupee below, exactly equal and one above. Construct a trip for each budget. Finally try two chooser functions, one taking the first available option and the other taking the last. We now have two times three times two scenarios.

For each route compare the observed status with the sign of the budget change. Also verify the total, then increment the counter. Use a normal Python run with assertions enabled for this little script. Run python dash m app dot check. You should see twelve routes checked. That's separate from the twelve test methods in our full suite.

Open the companion lab. Pick Palm, choose the reverse order and step through one action at a time. Watch the allowed choices shrink as facts arrive. Lower the budget to forty nine ninety nine and run again. Then try the early finish fault. Can you explain why the controller refuses it before a single hotel lookup?

Imagine you have one minute at a whiteboard. I would draw a structured trip entering a bounded controller. A planner chooses from a menu. Python supplies the arguments, calls a tool and records the observation. At the end the controller independently checks the amount. A separate review can create a simulated receipt. Every arrow on that board corresponds to a file you now own.

Now comes my favorite interview question. Why do you need a language model for this particular problem? A perfectly good answer is that the pricing workflow alone doesn't need one. We used a constrained task to isolate the difference between proposing an action and enforcing a rule. We'd justify more flexibility with a harder task and measured improvements.

Ready for something harder? Build a comparison function that runs both hotel plans for the same duration and budget. Add a requirement for free cancellation three days ahead. Use structured policy information for that decision. Keep a reason for each rejection. A cheap nonrefundable room should never silently win when refundability was a condition of the request.

We're back at the station. Maya has two nights and five thousand rupees. Palm fits exactly. Fort leaves eight hundred. With a possible change of plans three days before arrival, Palm offers something Fort doesn't. The assistant can explain the price and show the policy. Maya gets to decide whether that flexibility is worth eight hundred rupees.

One detail remains. Every tool we've built lives in the same Python project. What if another assistant, perhaps inside a code editor, wants to discover and call the same tools? How would it learn their names and their inputs? That question leads directly to the Model Context Protocol. In a future project we can take our local tools across that boundary.

For now, close the finished solution. Rebuild the menu from a blank file. Make the early finish test fail, then put the guard back where it belongs. If you can explain that single change to a friend, you've understood the most important design choice in this project. Thanks for building with me. I'll see you in the next BackendRoadmap workshop.
