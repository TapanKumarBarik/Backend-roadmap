# Memory in LangChain

> **Prerequisites:** [Models and Messages](../02-models-and-messages/README.md), [LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md), and [Memory: Short-Term and Scratchpad](../../10-ai-agents/10-memory-short-term-and-scratchpad/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Memory in LangChain:**
> **A model remembers nothing, so "memory" is the list of messages you send it, and the only design question is who stores that list, under which key, and how much of it you send back.** In the current release the answer is: a LangGraph **checkpointer** stores the list per `thread_id` (short-term memory), a LangGraph **store** keeps facts across threads (long-term memory), and a small function, a middleware, decides what to trim or summarise before each model call. The old memory classes (`ConversationBufferMemory` and relatives) and even `RunnableWithMessageHistory` now print deprecation warnings that point there.

---

After this lesson you can say what happened to LangChain's memory classes and read the framework's own deprecation messages, keep a conversation across calls and across a process restart with a checkpointer, keep two tenants' conversations apart, measure what each memory strategy sends to the model over twenty turns (keep everything, keep the last few messages, summarise), see exactly which fact a trimmer forgets, avoid the orphaned tool message that a careless cut creates, and store facts across threads with real embeddings. The code runs on **langchain 1.7.1, langchain-core 1.9.7, langchain-classic 1.1.0, langgraph 1.3.6, langgraph-checkpoint-sqlite 3.2.0, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model: where a model is needed it is either a scripted stand-in (said each time; the framework around it is real) or a small local Qwen2.5 model (said each time).

## 1. The question this lesson answers

A chat model is stateless: every request must carry everything the model should know. "Memory" in an application is therefore three decisions made around the model: **where the message list is stored** (in a variable, a file, a database), **which key finds it again** (a session id, a user id, a thread id), and **how much of it is sent** on the next call (all of it, the last few messages, a summary plus the last few). The question is: **in the current LangChain, which objects make these three decisions for you, what do they cost in tokens, and what do they quietly forget or leak when they are set wrong?**

The answer changed. Most tutorials and a lot of model-generated code teach `ConversationBufferMemory`, `ConversationSummaryMemory` and `ConversationChain`, or the `RunnableWithMessageHistory` wrapper that replaced them in 2024. On the versions installed for this lesson, all of these print a `LangChainDeprecationWarning` that names the replacement, and the replacement is not another chain wrapper: it is the persistence layer of LangGraph, reached through `langchain.agents.create_agent(..., checkpointer=...)`. Program 1 prints the warnings so that you read the framework's own words and not a summary of them. The rest of the lesson teaches the current way by running it: Program 2 keeps a conversation across turns, threads and a process restart; Program 3 measures what three strategies send; Program 4 shows what a trimmer forgets and how a cut can break a tool exchange; Program 5 stores long-term facts with real embeddings; Program 6 puts a real small model behind the same agent.

---

## 2. Visual Mental Models

### Where the message list lives now

```mermaid
flowchart TD
    A["Your call: invoke with a new message and a thread_id"] --> B["Checkpointer loads the saved messages for that thread"]
    B --> C["Middleware: trim or summarise the list"]
    C --> D["Chat model sees the list and answers"]
    D --> E["Checkpointer saves the longer list under the same thread_id"]
```

Everything that matters sits in two places. The **thread_id** is the key: the same id gives the same conversation, a different id gives a fresh one, and a mistake in how you build it is a data-leak bug (Program 2 shows one). The **middleware** step is where you decide how much of the stored list the model receives. Note that the checkpointer stores whatever the graph state holds *after* the middleware ran, so a trimmer that removes messages from the state removes them from storage too, a point that the lab measures.

### Short-term and long-term memory are different stores

```mermaid
flowchart TD
    T["Thread A: its messages, saved by the checkpointer"] --> X["Gone when you use another thread_id"]
    S["Store: facts under a namespace like user_17 and facts"] --> Y["Visible from every thread of that user"]
    T --> Z["Short-term memory: one conversation"]
    S --> W["Long-term memory: what we know about the user"]
```

The LangGraph persistence page, opened for this lesson on 2026-12-28, draws the same line: a checkpointer saves snapshots of one thread's graph state, a store saves application-defined data outside the graph state and can be read from any thread, and most applications use both. The two have different failure modes. Short-term memory fails by growing (cost) or by being cut (forgetting). Long-term memory fails by retrieving the wrong fact or by storing one that should never have been stored.

### What each strategy sends

```mermaid
flowchart TD
    K["Keep everything: size grows by the same amount every turn"] --> Q["Total over n turns grows with n squared"]
    L["Keep the last k messages: size stops growing at k"] --> F["Forgets everything older, including facts"]
    M["Summarise old messages: size drops after each summary"] --> R["Adds extra model calls and can drop details"]
```

Section 4 puts numbers on all three. The shapes to remember are the quadratic total (the history is re-sent at every call, so the total is the sum of a growing sequence), the flat line of a window, and the saw tooth of a summary.

---

## 3. Worked Example: A Name, Eight Filler Turns and a Window of Six

> [!NOTE]
> **A constructed conversation, not a real incident.** The name Priya, the catalogue and the filler turns are made up. The token counts are real, measured with the `cl100k_base` encoding of `tiktoken` as a ruler.

**The conversation.** Turn 1: "My name is Priya." Turns 2 to 8: seven filler messages ("Filler turn 2." and so on). Turn 9: "What is my name?" Each turn adds two messages (the user's and the assistant's), so before turn 9 the stored list holds 16 messages, and the new question makes 17.

**Keep everything.** The model receives all 17 messages, finds "My name is Priya." and answers correctly. The size of the prompt at turn 9 is 77 tokens, and every turn before it sent less.

**Keep the last six messages.** A trimmer that keeps the last six leaves turns 6 to 8 and the question, so the first message is gone. The model answers "I do not know your name." The prompt at turn 9 is 26 tokens: a third of the size, and the one fact that mattered is missing. Nothing raised an error. This is the characteristic failure of a window, and the lab finds the exact boundary: any window below 17 forgets the name, and 17 keeps it.

**Pin the first message.** A trimmer that always keeps the first message plus the last five fixes this test at a cost of 29 tokens at turn 9. It is a patch for this conversation, not a solution: it works because the name happened to be in the first message. A summary, or a store of facts, is the structural answer, and each has its own costs.

**The cost side of the same story.** If every turn adds the same number of tokens `d` after a first prompt of `a` tokens, the prompt at turn `k` is `a + d(k-1)` and the total sent over `n` turns is `n*a + d*n(n-1)/2`. In Program 3, `a` is 18 and `d` is 35 tokens, so twenty turns send 360 + 35 x 190 = 7,010 tokens in total for 700 tokens of new text: ten times as much. Doubling the length of the conversation roughly quadruples the bill, which is the reason memory is a design problem and not a feature toggle.

**Where it goes wrong, and the fix.** The mistake is to judge a memory strategy only by its size or only by its answers. The window above is the cheapest and fails the one test that matters; the full history passes and costs the most. A useful test set for any memory setup has questions whose answers sit at known distances back in the conversation (1 turn, 5 turns, 20 turns), and you report both the token cost and which of them are answered. The fix for the leak side is an explicit key: a thread id built from tenant, user and session, not a bare counter.

---

## 4. Runnable Python Example: The Old Way, the New Way, Four Measurements

The programs are plain code blocks that need `langchain`, `langgraph` and `langgraph-checkpoint-sqlite` (Program 5 also needs `sentence-transformers`, Program 6 `transformers` and `torch`). In Programs 1 to 5 the model is a **scripted stand-in**: a small `BaseChatModel` subclass whose reply is a function of the messages it receives. That is what makes memory testable: the stand-in can only say "Your name is Priya." if the name reached it in the messages, so the answer is evidence about the memory layer and says nothing about any model's skill.

### Program 1: the old classes and what the framework says about them

```python
# Program 1: the old memory classes (langchain-classic) next to the current way. The model is a scripted stand-in whose answer depends on the
# messages it actually receives, so we can see whether memory worked. The framework around it is real.
import re, warnings, importlib.metadata as md, platform
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.output_parsers import StrOutputParser
from langchain_core.chat_history import InMemoryChatMessageHistory
from langchain_core.runnables.history import RunnableWithMessageHistory

for p in ["langchain", "langchain-core", "langchain-classic", "langgraph", "langgraph-checkpoint-sqlite"]: print(f"{p:<28}{md.version(p)}")
print("python", platform.python_version())

class Echo(BaseChatModel):
    """Answers 'What is my name?' from the history it is given; records how many messages each call received."""
    seen: list = []
    last: list = []
    @property
    def _llm_type(self): return "echo"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        self.seen.append(len(messages)); self.last = [(m.type, m.content) for m in messages]
        said = [m.content for m in messages if isinstance(m, HumanMessage)]
        name = next((m.group(1) for t in said if (m := re.search(r"name is (\w+)", t))), None)
        q = said[-1].lower() if said else ""
        reply = (f"Your name is {name}." if name else "I do not know your name.") if "what is my name" in q else "Noted."
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])

# 1. the old way, in langchain-classic: ConversationChain + ConversationBufferMemory
from langchain_classic.chains import ConversationChain
from langchain_classic.memory import ConversationBufferMemory
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    old_model = Echo()
    old = ConversationChain(llm=old_model, memory=ConversationBufferMemory())
for x in w: print("warning:", type(x.message).__name__, "|", str(x.message))
print("old turn 1:", old.invoke({"input": "My name is Priya."})["response"])
print("old turn 2:", old.invoke({"input": "What is my name?"})["response"])
print("old memory variables:", list(old.memory.load_memory_variables({})))
print("old: what the model received on turn 2:", old_model.last)

# 2. the 2024 replacement: a stateless chain plus RunnableWithMessageHistory, history keyed by session id
store: dict[str, InMemoryChatMessageHistory] = {}
def get_history(session_id: str) -> InMemoryChatMessageHistory: return store.setdefault(session_id, InMemoryChatMessageHistory())
model = Echo(); model.seen = []
chain = ChatPromptTemplate.from_messages([("system", "You are a helpful assistant."), MessagesPlaceholder("history"), ("human", "{input}")]) | model | StrOutputParser()
with warnings.catch_warnings(record=True) as w2:
    warnings.simplefilter("always")
    with_memory = RunnableWithMessageHistory(chain, get_history, input_messages_key="input", history_messages_key="history")
for x in w2: print("warning:", type(x.message).__name__, "|", str(x.message))
cfg = lambda s: {"configurable": {"session_id": s}}
print("A turn 1:", with_memory.invoke({"input": "My name is Priya."}, cfg("A")))
print("A turn 2:", with_memory.invoke({"input": "What is my name?"}, cfg("A")))
print("B turn 1:", with_memory.invoke({"input": "What is my name?"}, cfg("B")))
print("messages the model received per call:", model.seen)
print("stored for A:", [(m.type, m.content) for m in store["A"].messages])
```

**Output (a scripted stand-in for the model; the classes, the history store and the warnings are the framework's own):**

```text
langchain                   1.7.1
langchain-core              1.9.7
langchain-classic           1.1.0
langgraph                   1.3.6
langgraph-checkpoint-sqlite 3.2.0
python 3.12.14
warning: LangChainDeprecationWarning | The class `ConversationBufferMemory` was deprecated in LangChain 0.3.1 and will be removed in 2.0.0. Use `langchain.agents.create_agent` instead. For agents that need to remember prior interactions, use `create_agent` with checkpointing or the `Store` API. See https://docs.langchain.com/oss/python/langchain/short-term-memory and https://docs.langchain.com/oss/python/langchain/long-term-memory
warning: LangChainDeprecationWarning | The class `InMemoryChatMessageHistory` was deprecated in LangChain 1.6.4 and will be removed in 2.0.0 See the short-term memory documentation for recommended alternatives: https://docs.langchain.com/oss/python/langchain/short-term-memory
warning: LangChainDeprecationWarning | The class `ConversationChain` was deprecated in LangChain 0.2.7 and will be removed in 2.0.0. Use `langchain.agents.create_agent` instead. Build a conversational agent with `langchain.agents.create_agent` and persist message history via a LangGraph checkpointer.
old turn 1: Noted.
old turn 2: Your name is Priya.
old memory variables: ['history']
old: what the model received on turn 2: [('human', 'The following is a friendly conversation between a human and an AI. The AI is talkative and provides lots of specific details from its context. If the AI does not know the answer to a question, it truthfully says it does not know.\n\nCurrent conversation:\nHuman: My name is Priya.\nAI: Noted.\nHuman: What is my name?\nAI:')]
warning: LangChainDeprecationWarning | RunnableWithMessageHistory is deprecated. Use LangGraph's built-in persistence instead.
A turn 1: Noted.
A turn 2: Your name is Priya.
B turn 1: I do not know your name.
messages the model received per call: [2, 4, 2]
stored for A: [('human', 'My name is Priya.'), ('ai', 'Noted.'), ('human', 'What is my name?'), ('ai', 'Your name is Priya.')]
```

Read the three blocks in order. **The warnings** are the framework's official position, printed at run time on these versions. `ConversationBufferMemory` was deprecated in 0.3.1, `ConversationChain` in 0.2.7, `InMemoryChatMessageHistory` (the history store that `RunnableWithMessageHistory` used in every 2024 tutorial) in 1.6.4, and `RunnableWithMessageHistory` itself carries the line "Use LangGraph's built-in persistence instead". Each message names the replacement: `create_agent` with a checkpointer, or the `Store` API. All of it is scheduled for removal in 2.0.0, so the code still runs today and is the wrong thing to start a new project with.

**The old chain's mechanism** is visible in the "what the model received" line. The legacy `ConversationChain` did not send message objects: it rendered the whole history into one **text** block with `Human:` and `AI:` prefixes and sent that as a single human message, preceded by a fixed paragraph about "a friendly conversation". That is why the model received **one** message on turn 2, and why the history was a string, not a list of typed messages. It worked here only because the stand-in reads text. A single string has no place for the structure of a tool-call message and its result, which is a limit of that design.

**The 2024 replacement** kept message objects: the model received 2 messages on turn 1 (the system prompt and the question), 4 on turn 2 (system, question, answer, question) and 2 on session B's first turn, where it correctly did not know the name because session B has its own history. The history lives in a dict keyed by `session_id`, which the lesson wrote by hand: in-process storage that disappears on restart and is not shared between worker processes. That limitation is the thing the checkpointer fixes.

### Program 2: the current way, across threads, restarts and tenants

```python
# Program 2: the current way. create_agent + a checkpointer; the thread_id is the conversation. Scripted stand-in model, real framework.
import re, sqlite3, os, tempfile
from langchain.agents import create_agent
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.sqlite import SqliteSaver

class Echo(BaseChatModel):
    seen: list = []
    @property
    def _llm_type(self): return "echo"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        self.seen.append(len(messages))
        said = [m.content for m in messages if isinstance(m, HumanMessage)]
        name = next((m.group(1) for t in said if (m := re.search(r"name is (\w+)", t))), None)
        reply = (f"Your name is {name}." if name else "I do not know your name.") if "what is my name" in said[-1].lower() else "Noted."
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])

def ask(agent, text, thread):
    out = agent.invoke({"messages": [{"role": "user", "content": text}]}, {"configurable": {"thread_id": thread}})
    return out["messages"][-1].content, len(out["messages"])

# 1. in-memory checkpointer: same thread remembers, another thread does not
m = Echo(); m.seen = []
agent = create_agent(m, tools=[], checkpointer=InMemorySaver())
print("t1 turn 1:", ask(agent, "My name is Priya.", "t1"))
print("t1 turn 2:", ask(agent, "What is my name?", "t1"))
print("t2 turn 1:", ask(agent, "What is my name?", "t2"))
print("messages the model received per call:", m.seen)
state = agent.get_state({"configurable": {"thread_id": "t1"}})
print("saved state keys:", list(state.values), "| messages:", [(x.type, x.content) for x in state.values["messages"]])

# 2. a SQLite checkpointer survives a 'restart': a new agent object, the same file
path = os.path.join(tempfile.mkdtemp(), "memory.sqlite")
with SqliteSaver.from_conn_string(path) as saver:
    a1 = create_agent(Echo(), tools=[], checkpointer=saver)
    print("run 1 :", ask(a1, "My name is Priya.", "u1"))
with SqliteSaver.from_conn_string(path) as saver:        # new connection, new agent
    a2 = create_agent(Echo(), tools=[], checkpointer=saver)
    print("run 2 :", ask(a2, "What is my name?", "u1"))
con = sqlite3.connect(path)
print("tables:", [r[0] for r in con.execute("select name from sqlite_master where type='table'")])
print("checkpoints for thread u1:", con.execute("select count(*) from checkpoints where thread_id='u1'").fetchone()[0], "| file size:", os.path.getsize(path), "bytes")

# 3. the thread_id is the only key: two tenants that both use "1" share one conversation; a composite id keeps them apart
shared = create_agent(Echo(), tools=[], checkpointer=InMemorySaver())
ask(shared, "My name is Priya.", "1")                                       # tenant acme, thread "1"
print("tenant globex, thread '1'            :", ask(shared, "What is my name?", "1"))
key = lambda tenant, user, session: f"{tenant}:{user}:{session}"
ask(shared, "My name is Priya.", key("acme", "u7", "1"))
print("tenant globex, thread 'globex:u9:1'  :", ask(shared, "What is my name?", key("globex", "u9", "1")))
```

**Output (a scripted stand-in for the model; the agent, the checkpointers and the SQLite file are real):**

```text
t1 turn 1: ('Noted.', 2)
t1 turn 2: ('Your name is Priya.', 4)
t2 turn 1: ('I do not know your name.', 2)
messages the model received per call: [1, 3, 1]
saved state keys: ['messages'] | messages: [('human', 'My name is Priya.'), ('ai', 'Noted.'), ('human', 'What is my name?'), ('ai', 'Your name is Priya.')]
run 1 : ('Noted.', 2)
run 2 : ('Your name is Priya.', 4)
tables: ['checkpoints', 'writes']
checkpoints for thread u1: 6 | file size: 28672 bytes
tenant globex, thread '1'            : ('Your name is Priya.', 4)
tenant globex, thread 'globex:u9:1'  : ('I do not know your name.', 2)
```

Part 1 is the whole API. `create_agent(model, tools=[], checkpointer=InMemorySaver())` returns a compiled graph, and the only memory-specific thing you pass at call time is `{"configurable": {"thread_id": ...}}`. The second turn of thread `t1` returned 4 messages (the whole thread) and the stand-in knew the name; thread `t2` started at 2 messages and did not. The model received 1, 3 and 1 messages: no system message was added because none was configured, and on turn 2 the model got the first question, the first answer and the second question, which are exactly what the checkpointer loaded plus the new input. The saved state has one key, `messages`; you can add keys by extending the state class, which the next lessons use.

Part 2 is the reason to prefer a checkpointer to a dict. The first block created an agent on a SQLite file, asked one question, and left the `with` block, which closes the connection. The second block built a **new** agent on a **new** connection to the same file, and the stand-in still knew the name. The file holds two tables, `checkpoints` and `writes`, and six checkpoint rows for thread `u1` after two calls, 28,672 bytes in all. Six rows for two calls is the subject of Step 2 of Section 5: a checkpoint is saved at every step of the graph, not once per call. SQLite is the development choice. The LangGraph persistence page names `PostgresSaver` for production, and the database is a deployment decision outside this lesson.

Part 3 is the leak. Two tenants that both used the thread id `"1"` shared one conversation: the second tenant asked for "my name" and received the first tenant's answer. This used a bare id because tutorials do; the second query used a composite `tenant:user:session` id and got no answer, which is the correct behaviour. A checkpointer does not know what a tenant is, so the only isolation it provides is the one your key provides. In a real service the id should also be derived from the authenticated user on the server, never accepted from the client, or any client can read any thread by guessing a string.

### Program 3: what three strategies send over twenty turns

```python
# Program 3: what each memory strategy sends to the model over 20 turns. Scripted stand-in model; it records the tokens (tiktoken cl100k_base, a ruler) it is sent.
import tiktoken
from typing import Any
from langchain.agents import create_agent, AgentState
from langchain.agents.middleware import before_model, SummarizationMiddleware
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, RemoveMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph.message import REMOVE_ALL_MESSAGES
from langgraph.runtime import Runtime

enc = tiktoken.get_encoding("cl100k_base")
class Meter(BaseChatModel):
    """Replies with a fixed-length sentence and records the size of every prompt it receives."""
    sent: list = []
    @property
    def _llm_type(self): return "meter"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        n = sum(len(enc.encode(str(m.content))) for m in messages)
        self.sent.append(n)
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content="Item noted. The constructed catalogue entry has been recorded for this turn of the chat."))])

class Summariser(BaseChatModel):
    """A scripted summariser: ignores its input and returns a fixed summary (a real one would be a model call)."""
    calls: list = []
    @property
    def _llm_type(self): return "summariser"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.calls.append(sum(len(enc.encode(str(m.content))) for m in messages))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content="SUMMARY: the user asked about items 1 to n of the constructed catalogue and got short answers."))])

@before_model
def keep_last_six(state: AgentState, runtime: Runtime):
    msgs = state["messages"]
    if len(msgs) <= 6: return None
    return {"messages": [RemoveMessage(id=REMOVE_ALL_MESSAGES), *msgs[-6:]]}

def run(label, **kw):
    m = Meter(); m.sent = []
    agent = create_agent(m, tools=[], checkpointer=InMemorySaver(), **kw)
    cfg = {"configurable": {"thread_id": label}}
    for k in range(1, 21): agent.invoke({"messages": [{"role": "user", "content": f"Turn {k}: please record catalogue item number {k}, which is a constructed example."}]}, cfg)
    final = agent.get_state(cfg).values["messages"]
    print(f"{label:<22} sent per call at turns 1,5,10,15,20: {[m.sent[i-1] for i in (1,5,10,15,20)]}  total={sum(m.sent):>5}  messages kept={len(final)}")
    return final

run("keep everything")
run("keep last 6 messages", middleware=[keep_last_six])
summ = Summariser(); summ.calls = []
final = run("summarise at 12 msgs", middleware=[SummarizationMiddleware(model=summ, trigger=("messages", 12), keep=("messages", 4))])
print("summariser calls:", len(summ.calls), "| prompt tokens it received:", summ.calls)
print("first kept message:", final[0].type, "|", str(final[0].content)[:140])
```

**Output (scripted stand-ins; token counts with tiktoken cl100k_base as a ruler; the middleware, the checkpointer and the message handling are the framework's):**

```text
keep everything        sent per call at turns 1,5,10,15,20: [18, 158, 333, 508, 683]  total= 7010  messages kept=40
keep last 6 messages   sent per call at turns 1,5,10,15,20: [18, 105, 105, 105, 105]  total= 1944  messages kept=7
summarise at 12 msgs   sent per call at turns 1,5,10,15,20: [18, 158, 206, 101, 136]  total= 2712  messages kept=8
summariser calls: 4 | prompt tokens it received: [715, 728, 728, 728]
first kept message: human | Here is a summary of the conversation to date:

SUMMARY: the user asked about items 1 to n of the constructed catalogue and got short answers.
```

**Keep everything** is the straight line: 18 tokens at turn 1 and then 35 more per turn (158, 333, 508, 683), 7,010 in total, and all 40 messages are still in storage. **Keep the last six** is the flat line: after turn 3 the prompt is 105 tokens at every turn, the total is 1,944 (28 percent of the first) and storage holds 7 messages after the last call (the six kept plus the newest answer). The `keep_last_six` function is the pattern from the LangChain short-term-memory page: a `@before_model` hook returns a state update, and `RemoveMessage(id=REMOVE_ALL_MESSAGES)` followed by the messages to keep replaces the stored list. It is deliberately naive: it can cut between a tool call and its result, which Program 4 shows.

**Summarise** is the saw tooth, from `SummarizationMiddleware` in `langchain.agents.middleware`. With a trigger of 12 messages and 4 kept, the size climbed to 206 tokens at turn 10, fell to 101 at turn 15 and was 136 at turn 20, and the total was 2,712, 39 percent of keeping everything. The middleware called the summariser four times, and each call received 715 to 728 tokens: summarising is itself a model call over the old messages, so its cost is part of the bill, and a real summariser's answer is not fixed text. The first message in storage afterwards is a human message that begins "Here is a summary of the conversation to date:", so the summary replaced the old messages in the checkpoint: the original wording is gone, which matters when a user later asks "what exactly did I say".

All three are valid. The choice is whether you can afford to lose the old turns exactly (window), approximately (summary) or not at all (everything), set against what each costs in tokens and calls.

<!-- play: genai-lc-memory -->

### Program 4: what a trimmer forgets, and the orphaned tool message

```python
# Program 4: what trimming forgets, and the orphaned tool message. Real langchain-core trim_messages; scripted stand-in model for the first half.
import re
from langchain.agents import create_agent, AgentState
from langchain.agents.middleware import before_model
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage, BaseMessage, RemoveMessage, trim_messages
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph.message import REMOVE_ALL_MESSAGES
from langgraph.runtime import Runtime

class Echo(BaseChatModel):
    @property
    def _llm_type(self): return "echo"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        said = [m.content for m in messages if isinstance(m, HumanMessage)]
        name = next((m.group(1) for t in said if (m := re.search(r"name is (\w+)", t))), None)
        reply = (f"Your name is {name}." if name else "I do not know your name.") if "what is my name" in said[-1].lower() else "Noted."
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])

@before_model
def keep_last_six(state: AgentState, runtime: Runtime):
    msgs = state["messages"]
    return None if len(msgs) <= 6 else {"messages": [RemoveMessage(id=REMOVE_ALL_MESSAGES), *msgs[-6:]]}

def conversation(**kw):
    agent = create_agent(Echo(), tools=[], checkpointer=InMemorySaver(), **kw); cfg = {"configurable": {"thread_id": "x"}}
    turns = ["My name is Priya."] + [f"Filler turn {k}." for k in range(2, 9)] + ["What is my name?"]
    for t in turns: out = agent.invoke({"messages": [{"role": "user", "content": t}]}, cfg)
    return out["messages"][-1].content
print("keep everything      :", conversation())
print("keep last 6 messages :", conversation(middleware=[keep_last_six]))

# the orphaned tool message: cut a history between a tool call and its result
def valid(msgs):
    issued = set()
    for m in msgs:
        if isinstance(m, AIMessage): issued |= {c["id"] for c in m.tool_calls}
        if isinstance(m, ToolMessage) and m.tool_call_id not in issued: return f"INVALID: tool message {m.tool_call_id!r} has no matching call before it"
    return "valid"
history = [SystemMessage("Be brief."), HumanMessage("Weather in Oslo?"),
           AIMessage("", tool_calls=[{"name": "weather", "args": {"city": "Oslo"}, "id": "call_1"}]), ToolMessage("4 C, rain", tool_call_id="call_1"),
           AIMessage("Oslo: 4 C and rain."), HumanMessage("And in Rome?")]
show = lambda ms: [m.type for m in ms]
print("history             :", show(history), valid(history))
naive = history[-4:]
print("naive last 4        :", show(naive), valid(naive))
keep = trim_messages(history, strategy="last", max_tokens=4, token_counter=len, include_system=True)
print("trim last 4         :", show(keep), valid(keep))
ok = trim_messages(history, strategy="last", max_tokens=4, token_counter=len, include_system=True, start_on="human")
print("trim, start_on human:", show(ok), valid(ok))
```

**Output (a scripted stand-in for the model in the first two lines; the rest is `trim_messages` from langchain-core):**

```text
keep everything      : Your name is Priya.
keep last 6 messages : I do not know your name.
history             : ['system', 'human', 'ai', 'tool', 'ai', 'human'] valid
naive last 4        : ['ai', 'tool', 'ai', 'human'] valid
trim last 4         : ['system', 'tool', 'ai', 'human'] INVALID: tool message 'call_1' has no matching call before it
trim, start_on human: ['system', 'human'] valid
```

The first two lines are Section 3 as code. The remaining lines are a different bug. The history has a tool exchange: an AI message that asks for the `weather` tool (id `call_1`), then a `tool` message carrying the result for `call_1`. `valid` checks the rule that chat APIs enforce in some form, that a tool message must follow an AI message that issued its call id. A plain slice of the last four messages happened to start at the AI message, so it was fine here, but slices land anywhere. `trim_messages(..., max_tokens=4, token_counter=len, include_system=True)`, which keeps the system message and counts messages (not tokens, because `token_counter=len`), produced `system, tool, ai, human`: the AI message with the call was dropped and its result kept, an orphan that most providers reject with an error. The reference page for `trim_messages`, opened for this lesson, says `start_on` ignores messages before the first occurrence of the given type, applies after trimming to `max_tokens`, and does not affect a system message at index 0 when `include_system=True`. With `start_on="human"` the result is `system, human`: valid, and it dropped the entire weather exchange to get there. That trade is the honest cost of cutting a history, you lose an exchange to keep the structure legal. The orphan rule is provider-specific in its wording and I did not test it against a hosted API here (no keys), so treat the check as the shape of the rule, and confirm it against your provider's error.

### Program 5: long-term memory across threads, with real embeddings

```python
# Program 5: long-term memory, across threads: a LangGraph store with real embeddings (sentence-transformers all-MiniLM-L6-v2), read by a tool through ToolRuntime.
# The model is a scripted stand-in that calls the tool once and then repeats its result; the store, the embeddings, the agent and the tool runtime are real.
import time, numpy as np
from dataclasses import dataclass
from sentence_transformers import SentenceTransformer
from langchain.agents import create_agent
from langchain.tools import tool, ToolRuntime
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore

emb = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
def embed(texts): return emb.encode(list(texts), normalize_embeddings=True).tolist()
store = InMemoryStore(index={"embed": embed, "dims": 384})
ns = ("user_17", "facts")
facts = ["The user prefers answers in short bullet points.", "The user's dog is called Biscuit and is 4 years old.", "The user works in Rotterdam as a data engineer.",
         "The user is allergic to peanuts.", "The user's favourite programming language is Python.", "The user is learning Dutch and practises on Sundays."]
t0 = time.time()
for i, f in enumerate(facts): store.put(ns, f"fact-{i}", {"text": f})
print(f"stored {len(facts)} facts, embedded with all-MiniLM-L6-v2 (384 dims) in {time.time()-t0:.2f}s on this machine's CPU")
for q in ["what pet does the user have", "dietary restrictions", "which city does the user live in"]:
    hits = store.search(ns, query=q, limit=2)
    print(f"{q!r:<36}", [(h.value["text"][:38], round(h.score, 2)) for h in hits])
print("another user's namespace:", store.search(("user_99", "facts"), query="pet", limit=2))

@dataclass
class Ctx: user_id: str
@tool
def recall(query: str, runtime: ToolRuntime[Ctx]) -> str:
    """Search what we remember about this user."""
    hits = runtime.store.search((runtime.context.user_id, "facts"), query=query, limit=1)
    return hits[0].value["text"] if hits else "nothing stored"

class Scripted(BaseChatModel):
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        last = messages[-1]
        if isinstance(last, ToolMessage): msg = AIMessage(content=f"From memory: {last.content}")
        else: msg = AIMessage(content="", tool_calls=[{"name": "recall", "args": {"query": last.content}, "id": "call_1"}])
        return ChatResult(generations=[ChatGeneration(message=msg)])

agent = create_agent(Scripted(), tools=[recall], store=store, context_schema=Ctx, checkpointer=InMemorySaver())
for thread, user, text in [("thread-A", "user_17", "what pet does the user have"), ("thread-B", "user_17", "any food allergy"), ("thread-C", "user_99", "what pet does the user have")]:
    out = agent.invoke({"messages": [{"role": "user", "content": text}]}, {"configurable": {"thread_id": thread}}, context=Ctx(user_id=user))
    print(f"{thread} as {user}: {out['messages'][-1].content}")
```

**Output (real embeddings and a real store; the model is a scripted stand-in that calls the tool once):**

```text
stored 6 facts, embedded with all-MiniLM-L6-v2 (384 dims) in 0.30s on this machine's CPU
'what pet does the user have'        [("The user's dog is called Biscuit and i", 0.39), ('The user is allergic to peanuts.', 0.22)]
'dietary restrictions'               [('The user is allergic to peanuts.', 0.22), ("The user's dog is called Biscuit and i", 0.1)]
'which city does the user live in'   [('The user works in Rotterdam as a data ', 0.32), ('The user is allergic to peanuts.', 0.15)]
another user's namespace: []
thread-A as user_17: From memory: The user's dog is called Biscuit and is 4 years old.
thread-B as user_17: From memory: The user is allergic to peanuts.
thread-C as user_99: From memory: nothing stored
```

This is the long-term half, built as the LangChain long-term-memory page describes: an `InMemoryStore` with an index (`embed` and `dims`) so that `search(namespace, query=...)` ranks by embedding similarity, and a tool that reaches the store through a `ToolRuntime` parameter, which the model never sees in the tool's schema. The facts are constructed. The numbers are real: six short facts embedded with all-MiniLM-L6-v2 (384 dimensions) in 0.30 seconds on this machine's CPU.

Read the scores with care. The three searches each found the right fact first (the dog for "pet", the allergy for "dietary restrictions", Rotterdam for "city") with scores of 0.39, 0.22 and 0.32. Those are cosine similarities of a small embedding model between a short question and a short statement, and they are low in absolute terms: the right fact for "dietary restrictions" scored 0.22 and the wrong runner-up for "which city..." scored 0.15. The margin is what carries the answer, and a search that always returns the best hit will also return a wrong one when the right fact is absent. For that reason a real tool should apply a threshold below which it says "nothing stored" (Step 4 of the lab measures one). The last two lines show the isolation the namespace gives: thread B, a new thread of the same user, found a fact stored without it ever being in its messages, and `user_99`, whose namespace is empty, got "nothing stored" from the same code. The namespace is the access boundary, so it is built from the authenticated user id on the server.

### Program 6: a real small model behind the same agent

```python
# Program 6: a real local model (Qwen2.5 Instruct) behind create_agent with a checkpointer: same thread vs a new thread.
# usage: python p6.py MODEL
import sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain.agents import create_agent
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver

NAME = sys.argv[1]
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
ROLE = {"system": "system", "human": "user", "ai": "assistant"}
sent = []
class Local(BaseChatModel):
    @property
    def _llm_type(self): return "local-qwen"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        ids = tok.apply_chat_template([{"role": ROLE[m.type], "content": m.content} for m in messages], add_generation_prompt=True, return_tensors="pt", return_dict=True)
        with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=40, do_sample=False)
        sent.append((len(messages), ids["input_ids"].shape[1]))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()))])

agent = create_agent(Local(), tools=[], checkpointer=InMemorySaver())
def ask(text, thread):
    t0 = time.time(); out = agent.invoke({"messages": [{"role": "user", "content": text}]}, {"configurable": {"thread_id": thread}})
    print(f"[{thread}] {text!r} -> {out['messages'][-1].content!r}  ({time.time()-t0:.1f}s)")
ask("Hi, my name is Priya and I live in Rotterdam.", "A")
ask("What is my name and where do I live?", "A")
ask("What is my name and where do I live?", "B")
print("(messages sent, prompt tokens) per call:", sent)
```

**Output 1: `Qwen/Qwen2.5-0.5B-Instruct`, float32, this machine's CPU, greedy decoding, at most 40 new tokens, `transformers` 5.27.1, `torch` 2.16.0, 2026-12-28:**

```text
[A] 'Hi, my name is Priya and I live in Rotterdam.' -> "Hello Priya! It's nice to meet you. As an AI language model, I don't have personal experiences or physical locations like humans do. However, I can help answer questions about your city"  (4.4s)
[A] 'What is my name and where do I live?' -> 'Your name is Priya, and you live in Rotterdam. Rotterdam is a city located in the Netherlands, which is known for its beautiful architecture, vibrant culture, and rich history. If you have any'  (5.9s)
[B] 'What is my name and where do I live?' -> 'I am Qwen, an artificial intelligence language model created by Alibaba Cloud. My name is Qwen, and I was designed to assist with various tasks such as answering questions, generating text, and providing'  (5.0s)
(messages sent, prompt tokens) per call: [(1, 42), (3, 102), (1, 39)]
```

**Output 2: the same program with `Qwen/Qwen2.5-1.5B-Instruct`:**

```text
[A] 'Hi, my name is Priya and I live in Rotterdam.' -> "Hello Priya! It's nice to meet you. Rotterdam is indeed an exciting city with many attractions. Is there anything specific you'd like to know or discuss? Whether it's about the local culture"  (12.2s)
[A] 'What is my name and where do I live?' -> 'Your name is Priya and you live in Rotterdam.'  (6.0s)
[B] 'What is my name and where do I live?' -> "I'm sorry, but as an AI language model, I don't have access to your personal information or location data. My purpose is to assist you with general knowledge and provide helpful responses based on the"  (12.9s)
(messages sent, prompt tokens) per call: [(1, 42), (3, 102), (1, 39)]
```

The same agent code, with a real model in the slot, behaves as the stand-in did, which is the point of having tested the memory layer with a stand-in first. On thread A both models answered from the history: the model received 3 messages and 102 prompt tokens (against 42 on the first call: the 60 extra tokens are the first question and answer carried forward), and it gave the name and the city. On thread B, with 1 message and 39 tokens, neither model had the information, and what they did instead is the human-visible side of "no memory": the 0.5B model announced that it is Qwen and its name is Qwen, and the 1.5B model said it has no access to personal information. The first call is 42 tokens for a 13-token sentence because the Qwen chat template adds a default system message ("You are Qwen, created by Alibaba Cloud. You are a helpful assistant.") when none is given; I printed the rendered template to check this. One run each, greedy, so these show behaviour and not rates; the cut-off answers are the 40-token cap.

---

## 5. Practical CLI Workflows: Reading What Memory Actually Holds

When a conversation "forgets" or "mixes up users", the model is rarely the cause; the stored state is. These are the commands to look at it, with the output of the run on this machine.

### Step 1: which memory classes does this install warn about

```text
$ python -W error -c "from langchain_classic.memory import ConversationBufferMemory; ConversationBufferMemory()"
...pydantic\main.py:280: LangChainDeprecationWarning: The class `InMemoryChatMessageHistory` was deprecated in LangChain 1.6.4 and will be removed in 2.0.0 See the short-term memory documentation for recommended alternatives: https://docs.langchain.com/oss/python/langchain/short-term-memory
  validated_self = self.__pydantic_validator__.validate_python(data, self_instance=self)
```

Turning warnings into errors with `-W error` stops at the first deprecated class that gets constructed, which is the quickest way to find every deprecated memory use in a codebase: run your test suite with it and read the first failure. Note which class it named: not `ConversationBufferMemory`, the one in the command, but `InMemoryChatMessageHistory`, which the memory class builds inside its constructor. The warning for the class you wrote comes after the one for the class it uses, so after you fix the first, run again and expect the next. Program 1 printed all of them with `warnings.catch_warnings` instead of stopping at the first.

### Step 2: the checkpoints behind a thread

```python
# lab2.py: read the checkpoints behind a thread.
from langchain.agents import create_agent
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langgraph.checkpoint.memory import InMemorySaver
agent = create_agent(FakeListChatModel(responses=["Noted.", "Still noted."]), tools=[], checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "demo"}}
for t in ["first message", "second message"]: agent.invoke({"messages": [{"role": "user", "content": t}]}, cfg)
for s in agent.get_state_history(cfg):
    print("step", s.metadata["step"], "| source", s.metadata["source"], "| messages", len(s.values.get("messages", [])), "| next", s.next)
```

```text
step 4 | source loop | messages 4 | next ()
step 3 | source loop | messages 3 | next ('model',)
step 2 | source input | messages 2 | next ('__start__',)
step 1 | source loop | messages 2 | next ()
step 0 | source loop | messages 1 | next ('model',)
step -1 | source input | messages 0 | next ('__start__',)
```

`get_state_history` lists the checkpoints of the thread, newest first. Two calls produced six checkpoints: for each call, one when the input is written, one after the user message is in the state (the model is next), and one after the model answered. This is why the SQLite file of Program 2 held six rows. The `FakeListChatModel` here is a real class of `langchain-core` that returns the strings you give it in turn. Each checkpoint is a full snapshot you can load with `get_state`, which is how you ask "what exactly did the model see at this point".

### Step 3: the file on disk

```text
$ python -c "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print([r[0] for r in c.execute(\"select name from sqlite_master where type='table'\")]); print(c.execute('select count(*) from checkpoints').fetchone())" memory.sqlite
['checkpoints', 'writes']
(6,)
```

This was run on the file that Program 2 wrote (run again with a fixed file name). The checkpoint store is an ordinary SQLite file with two tables, so the usual tools apply: `sqlite3 memory.sqlite ".schema"`, a row count per `thread_id`, the file size. A checkpoint table with no cleanup policy grows with every turn of every thread. Program 2 measured one thread: 6 rows and 28,672 bytes after two short calls. Measure growth with your own message sizes before you decide how long to keep threads.

### Step 4: what does the deprecation say to do

The two documentation pages the warnings point to (short-term memory and long-term memory, both opened on 2026-12-28) give the current recipe: add a checkpointer and a `thread_id` for short-term memory; use `@before_model` or `@after_model` with `RemoveMessage` to trim or delete; use `SummarizationMiddleware` for summaries; use a store with a namespace and `ToolRuntime` for long-term memory. The short-term page also warns that after deleting messages the remaining history must stay valid for your provider, which is the orphan problem of Program 4.

---

## 6. Going Deeper

**Memory is a prompt-construction problem.** Every strategy in this lesson is a function from the stored list to the list sent. In Program 3 that function was a few lines of Python in a middleware, and the framework's job was to run it before each model call and to store the result. This framing keeps you honest about the costs: tokens (what is sent), calls (summaries), storage (what the checkpointer keeps), and information (what each strategy forgets). It also explains the old classes: `ConversationBufferWindowMemory` was the window, `ConversationSummaryMemory` the summary, `VectorStoreRetrieverMemory` the long-term store, each as a class with hidden state. They are all still importable from `langchain-classic`, where the reference page's banner says the package will be maintained for security vulnerabilities until December 2026.

**Stored state is not the same as sent state.** A window implemented with `RemoveMessage` rewrites storage, so the old messages are gone for good, and a user who says "scroll up" has nothing to scroll to. The alternative is to leave storage alone and trim only what goes to the model, with `trim_messages` inside a function that builds the prompt (or a model-call hook that edits the request without editing state). That keeps the full transcript for audit and for building a summary later, at the price of storage that grows without bound. Decide which copy is the record: if the stored list is the legal or support record, do not trim it in place.

**What `trim_messages` can and cannot count.** `token_counter=len` counts messages, a function counts what you tell it, and a model object counts with that model's tokenizer when it has one. The reference page also offers `'approximate'` for fast estimates. For a budget that must hold against a provider's limit, count with the provider's tokenizer or leave a margin: a count made with a different tokenizer, like the `cl100k_base` ruler of this lesson, is a good estimate for relative comparisons and not an exact fit for another model.

**Summaries lose and distort.** The summarising call is a model call, and the previous lesson's real-model runs showed what a merge step does to numbers and names. A summary should be tested the way Section 3 tests a window: ask for a fact from before the summary and see if it survives. A common remedy is to keep a few structured fields (the user's name, the open task, the constraints) in the state or the store and to give the summariser only the free-form remainder, so facts that must not drift are not left to paraphrase.

**Retrieval makes long-term memory fallible in a new way.** Program 5's search always returns the nearest facts, whether or not one is relevant. A fact that was never stored is invisible; a fact that was stored but phrased differently from the query may score lower than an irrelevant one. Test long-term memory with queries whose answers you know to be absent, set a score threshold from those tests, and treat what comes back as input to a model that may use it wrongly. What the store holds about a person is also personal data: storing less, with a deletion path, is part of the design.

**Concurrency and ordering.** A checkpointer saves a thread's state at each step, and two simultaneous calls on the same thread can interleave. Serialise calls per thread (a per-thread lock or a queue) unless your deployment documentation says otherwise; I did not test concurrent writes here, so this is a design caution and not a measured result.

**Why `RunnableWithMessageHistory` was replaced.** It bolted a history store onto a stateless chain by reading the history before and writing it after, keyed by whatever the config provided. A checkpointer stores the whole graph state, so it also holds what is not a chat message: tool results in flight, a pending approval, extra fields. Lessons 15 and 16 build on exactly that.

---

## 7. Hands-On Lab: Find the Boundary and Read the Checkpoints

**Goal.** Measure what a trimmer forgets, find the window size at which the fact survives, and pay for a fix. Every output below was produced by running the lab code (a scripted stand-in model with a tiktoken ruler; the agent, the middleware and the checkpointer are real).

### Step 1: sweep the window size

Use the conversation of Section 3 (the name at turn 1, seven filler turns, the question at turn 9) with a trimmer that keeps the last `n` messages, for several `n`.

```python
# Lab: how many messages must a trimmer keep before the name survives, and what does pinning the first message cost?
import re, tiktoken
from langchain.agents import create_agent, AgentState
from langchain.agents.middleware import before_model
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, BaseMessage, RemoveMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph.message import REMOVE_ALL_MESSAGES
enc = tiktoken.get_encoding("cl100k_base")

class Echo(BaseChatModel):
    sent: list = []
    @property
    def _llm_type(self): return "echo"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        self.sent.append(sum(len(enc.encode(str(m.content))) for m in messages))
        said = [m.content for m in messages if isinstance(m, HumanMessage)]
        name = next((m.group(1) for t in said if (m := re.search(r"name is (\w+)", t))), None)
        reply = (f"Your name is {name}." if name else "I do not know your name.") if "what is my name" in said[-1].lower() else "Noted."
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])

def trimmer(n, pin):
    @before_model
    def trim(state: AgentState, runtime):
        msgs = state["messages"]
        if len(msgs) <= n: return None
        tail = msgs[-(n - 1):] if pin else msgs[-n:]
        return {"messages": [RemoveMessage(id=REMOVE_ALL_MESSAGES), *([msgs[0]] if pin else []), *tail]}
    return trim

def run(n, pin):
    m = Echo(); m.sent = []
    agent = create_agent(m, tools=[], checkpointer=InMemorySaver(), middleware=[trimmer(n, pin)] if n else [])
    cfg = {"configurable": {"thread_id": "x"}}
    for t in ["My name is Priya."] + [f"Filler turn {k}." for k in range(2, 9)] + ["What is my name?"]:
        out = agent.invoke({"messages": [{"role": "user", "content": t}]}, cfg)
    return out["messages"][-1].content, m.sent[-1]
for n, pin in [(0, False), (6, False), (10, False), (16, False), (17, False), (6, True)]:
    ans, tok = run(n, pin)
    print(f"keep={n or 'all':<4} pin_first={str(pin):<5} -> {ans!r:<28} tokens sent on the last call: {tok}")
```

```text
keep=all  pin_first=False -> 'Your name is Priya.'        tokens sent on the last call: 77
keep=6    pin_first=False -> 'I do not know your name.'   tokens sent on the last call: 26
keep=10   pin_first=False -> 'I do not know your name.'   tokens sent on the last call: 44
keep=16   pin_first=False -> 'I do not know your name.'   tokens sent on the last call: 71
keep=17   pin_first=False -> 'Your name is Priya.'        tokens sent on the last call: 77
keep=6    pin_first=True  -> 'Your name is Priya.'        tokens sent on the last call: 29
```

**Reading.** Keeping 16 messages forgets the name even though it costs 71 of the 77 tokens, because the very first message is the one cut. Keeping 17 keeps it, and then the window is the same as keeping everything. The boundary is the whole conversation length, so for a fact stated once at the start, a window saves nothing until it is large enough to be useless. Pinning the first message with a window of six passes at 29 tokens.

### Step 2: break the pin

Ask the question about a fact stated at turn 2 and not turn 1 (change the first message to "Hello." and the second to "My name is Priya."), with `n=6, pin=True`. Predict the answer, then run it and write down what happened.

### Step 3: read the checkpoints

Run the `lab2.py` of Section 5 (Step 2) and compare the counts of checkpoints with the counts of messages. Then change the thread id for the second call and print the history of each thread.

### Step 4: choose a threshold

In Program 5 add a query about something that was not stored ("what is the user's shoe size") and print the top two scores. Write down the highest score a wrong answer got, and choose a threshold between it and the lowest score of a right answer in the earlier queries (0.22).

### Change one thing and predict

In Program 3, change the trimmer's window from 6 to 12 messages (edit `msgs[-6:]` and the length test). **Predict** the size of the prompt at turn 20 and the number of messages kept at the end.

<details>
<summary>Answer</summary>

Each turn adds 35 tokens (two messages), and a window of six messages held 105 tokens, which is the flat value Program 3 printed (three turns of 35). Twelve messages are six turns, so the flat value is 6 x 35 = **210 tokens**, and the number of messages kept at the end is 12 plus the newest answer, **13**. I ran it: the sizes at turns 1, 5, 10, 15 and 20 were [18, 158, 210, 210, 210], the total was 3,573 tokens against 1,944 for the window of six and 7,010 for everything, and 13 messages were kept. The cost of a window is proportional to its size once it is full, while the cost of keeping everything grows with the square of the conversation length.
</details>

### Stretch

Write a middleware that keeps the system message, the first human message and the last six messages, and never starts the kept tail on a tool message (use the `start_on` idea of Program 4). Test it on a thread that contains tool calls, and count the messages it keeps. No solution is given.

### What you should have noticed

A window forgets silently and by position, not by importance. The cost of memory is the re-sent history, so it grows faster than the conversation. A thread id is the only boundary between conversations. Summaries and long-term stores each add a failure that the window does not have (a wrong paraphrase, a wrong retrieval). And a good memory test asks about a fact at several distances back and prints the token cost beside the answer.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The assistant forgets the user's name after a long conversation.</b></summary>

**Situation.** Users report that the assistant forgets what they said at the start of a long chat. The model is unchanged and the first twenty messages are fine.

**Question.** What do you check first, and how do you confirm?

**Answer.** Read the stored state for one affected thread (`agent.get_state(config)`) and check whether the early message is still there. If a trimming middleware is in the agent, the message was removed from storage (Program 4: "keep last 6 messages" gave "I do not know your name."). Confirm by replaying a scripted conversation of the same length with the window raised past the length (the lab found the boundary at 17 messages for a 9-turn conversation). Then choose a fix on purpose: pin the facts that must survive, summarise, or store them in a long-term store; do not just raise the window, since the cost grows with it.
</details>

<details>
<summary><b>Checkpoint 2: Two users see each other's conversation.</b></summary>

**Situation.** A support tool shows a customer a reference to another customer's order. Threads are identified by a counter that each worker process increments.

**Question.** What is wrong, and what is the check?

**Answer.** The thread id is not unique across processes, or not tied to the user. Program 2 part 3 reproduced the failure in one process: two tenants with thread id "1" shared one history. Build the id from tenant, user and session on the server, from the authenticated identity and never from client input, and add a test that runs two identities with the same session number against one checkpointer and asserts that neither sees the other's messages. Also check the long-term store's namespaces the same way (Program 5's `user_99` returned nothing).
</details>

<details>
<summary><b>Checkpoint 3: After trimming, the provider rejects the request.</b></summary>

**Situation.** After adding a message trimmer, some conversations that use tools fail with an error from the model provider about a tool result without a matching tool call.

**Question.** What is the cause and what is the fix?

**Answer.** The trimmer cut between an AI message that issued a tool call and the tool message that answers it, leaving an orphaned tool message (Program 4: `system, tool, ai, human`). Add the validity check from Program 4 as a test over real histories, trim with `start_on="human"` (or drop the tool exchange as a unit), and keep the tool call and its result together when you delete messages. The exact error text and rule come from your provider, which this lesson could not call, so reproduce the failure against the provider in a test environment and keep that test.
</details>

---

## Key takeaways

- **What happened to LangChain's old memory classes?** On langchain 1.7.1 `ConversationBufferMemory`, `ConversationChain`, `InMemoryChatMessageHistory` and `RunnableWithMessageHistory` all print `LangChainDeprecationWarning` and point to `create_agent` with a checkpointer or the `Store` API; the classes live in `langchain-classic` and are scheduled for removal in 2.0.0.
- **What is short-term memory now?** The messages of one thread saved by a checkpointer such as `InMemorySaver` or `SqliteSaver` and found again by `thread_id`; a new agent object on the same SQLite file still knew the name.
- **What is the only isolation between conversations?** The thread id: two tenants that both used `"1"` shared one conversation, and a composite `tenant:user:session` id built on the server fixed it.
- **What does keeping everything cost?** A prompt that grows by the same amount each turn and a total that grows with the square of the turns: 7,010 tokens over twenty turns for 700 tokens of new text.
- **What does a window forget?** Whatever is older than it, with no error: a window of 16 messages forgot a name from the first of 17, and only a window of 17 kept it.
- **What does a summary add?** A flatter cost (2,712 tokens against 7,010) paid for with extra model calls (four summaries of about 720 tokens each) and with paraphrase, since the stored original is replaced.
- **How do you cut a history safely?** Never between a tool call and its result: `trim_messages` with `start_on="human"` produced a valid history where the plain trim left an orphaned tool message.
- **What is long-term memory?** A store read from any thread through a namespace such as the user id, searched with embeddings; the right fact scored 0.22 to 0.39 in this run, so use a threshold and an explicit "nothing stored".

## Glossary: terms in one line

- **checkpointer**: the LangGraph component that saves a snapshot of a thread's state after each step, such as `InMemorySaver` or `SqliteSaver`.
- **thread_id**: the string key in the run config that selects which thread's checkpoints to load and extend.
- **checkpoint**: one saved snapshot of a thread's state; two calls of one thread made six in this lesson.
- **store**: LangGraph's key-value store for data shared across threads, organised by namespace and key.
- **namespace**: a tuple such as `("user_17", "facts")` that groups items in a store and acts as the access boundary.
- **middleware**: a hook around the model call in `create_agent`, such as `before_model`, where trimming and summarising happen.
- **RemoveMessage**: a state update that deletes a message by id, or all of them with `REMOVE_ALL_MESSAGES`, so a trimmed list replaces the stored one.
- **trim_messages**: a langchain-core function that keeps the first or last messages within a budget, with `start_on` and `include_system` controls.
- **orphaned tool message**: a tool result whose matching tool call was cut from the history, which providers reject.
- **summarisation middleware**: the built-in middleware that replaces old messages with a model-written summary once a trigger is reached.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [Short-term memory (LangChain docs)](https://docs.langchain.com/oss/python/langchain/short-term-memory) - checkpointer and `thread_id`, trimming and deleting with `@before_model` and `RemoveMessage`, `SummarizationMiddleware`, custom state.
- [Long-term memory (LangChain docs)](https://docs.langchain.com/oss/python/langchain/long-term-memory) - stores, namespaces, `put`, `get` and `search`, vector search with an index, `ToolRuntime` and `runtime.store`.
- [Persistence (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/persistence) - threads, checkpoints, the difference between a checkpointer and a store, and the checkpointer packages (`InMemorySaver`, `SqliteSaver`, `PostgresSaver`).
- [trim_messages (LangChain reference)](https://reference.langchain.com/python/langchain-core/messages/utils/trim_messages) - `strategy`, `max_tokens`, `token_counter`, `start_on`, `end_on`, `include_system`, `allow_partial`.
- [langchain-classic memory (LangChain reference)](https://reference.langchain.com/python/langchain_classic/memory/) - the memory classes that remain in the legacy package and its maintenance banner.
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - what moved to `langchain-classic` and `create_agent` in place of `create_react_agent`.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the models of Programs 5 and 6.
- Related lessons: [Chains](../06-chains/README.md), [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md) and [Memory: Long-Term and Vector-Backed](../../10-ai-agents/11-memory-long-term-and-vector-backed/README.md).

---

## Next

Continue to **[Tools and Toolkits](../08-tools-and-toolkits/README.md)** to give the model things to do as well as things to remember: how a tool is defined, described to the model and run.
