# Streaming Responses

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Streaming:**
> **Streaming moves the first word earlier; it does not make the answer finish sooner, and it moves failures inside the body.** The HTTP status line (200) is sent before the model has produced anything, so an error, a dropped connection or a content flag arrives *after* the client has already shown text. A streaming client therefore needs three things a plain call does not: a parser that does not depend on how the bytes were cut, a rule for deciding whether the stream really finished, and a policy for the partial text it already has.

---

After this lesson you can read a stream of server-sent events byte by byte, write an incremental parser that gives the same events however the network cuts the bytes (and check that claim at every cut position), explain why the first token can arrive about ten times earlier while the whole answer takes the same time, say what a reverse proxy does to a stream and measure it, tell apart four ways a stream can end (finished, failed, cut, dropped) and know what the official SDK does in each, and name the events of the two OpenAI streaming dialects. As in the earlier lessons **no key and no paid call are used**: the event and chunk shapes come from the provider's streaming guide (opened 2026-12-26), from the descriptions in the `openai` Python SDK 3.76.1 (generated from the API description), and from the WHATWG standard for server-sent events; every stream shown is produced by a local stand-in. Its "model" is a loop that emits `w0 w1 w2 ...` on a timer, and the timer values are invented.

## 1. The question this lesson answers

A long answer takes seconds to generate, and a user who stares at a spinner for ten seconds leaves. Streaming sends the answer as it is produced. What exactly is sent, what must the receiving code do that a plain call never needed to, what do proxies and networks do to it, and how do you know at the end whether you hold a complete answer or the first half of one?

---

## 2. Visual Mental Models: Time to First Token, the Wire, and Four Endings

### Plain call against stream

```mermaid
flowchart TD
    A["Request sent"] -- "stream false: the server holds everything" --> B["One response after the whole answer"]
    A -- "stream true: headers at once, then events" --> C["First event after the first token"]
    C --> D["More events, one per piece"]
    D --> E["A terminal event: the answer is complete"]
```

Streaming changes *when* the client may start showing text, not how long the model takes. The timer arithmetic in Section 3 makes that exact. What streaming adds is cost on the wire, and a new way to fail: after event 20 of 50 the connection can die, and the client already has 20 pieces on the screen.

### From bytes to events

```mermaid
flowchart TD
    N["Network chunks<br/>cut anywhere, even inside a character"] -- "decode UTF-8 incrementally" --> T["Text"]
    T -- "split on LF, CR or CRLF" --> L["Lines"]
    L -- "a blank line ends an event" --> V["Events: event name and data"]
    V -- "data is JSON, or the literal [DONE]" --> J["Chunks of the answer"]
```

The format is the one defined by the WHATWG HTML standard for server-sent events, which the standard says has the MIME type `text/event-stream`. The rules that matter for a parser, from the standard: the stream "must always be encoded as UTF-8"; lines end with CRLF, LF or a lone CR; a **blank line dispatches the event**; a line starting with a colon is a comment and is ignored; the recognised fields are `event`, `data`, `id` and `retry`; a single space after the colon is removed; several `data` lines are joined with a line feed; the default event type is `message`; and "if the file ends in the middle of an event, before the final empty line, the incomplete event is not dispatched". The network chunks (TCP segments, HTTP chunks, whatever the proxy produced) have nothing to do with event boundaries.

### Four endings of a stream

```mermaid
flowchart TD
    S["The stream stops delivering bytes"] -- "terminal event seen" --> OK["Finished: completed, or a finish_reason and [DONE]"]
    S -- "an error event or chunk" --> ER["Failed: show an error, keep the partial text as partial"]
    S -- "connection reset" --> DR["Dropped: the SDK raises, same handling"]
    S -- "clean end, no terminal event" --> CU["Cut: no exception, the dangerous one"]
```

The last box is the one this lesson spends time on. The provider's streaming guide says it in so many words: "Keep streamed text provisional until you receive" `response.completed`; handle `response.incomplete`, `response.failed` and `error` separately; and "the iterator can end without an exception even when the response is unfinished", in which case you should report the response as interrupted and keep the partial text marked as incomplete. Section 5 reproduces all four endings with the real SDK.

### The two dialects

| | Chat Completions stream | Responses API stream |
| :--- | :--- | :--- |
| Switch | `stream: true`, optional `stream_options.include_usage` | `stream: true` |
| Framing | `data:` lines only | an `event:` line and a `data:` line whose JSON has a `type` |
| Piece of text | `choices[0].delta.content` of an object of type `chat.completion.chunk` | an event `response.output_text.delta` with a `delta` string |
| End of an answer | a chunk whose `finish_reason` is set (`stop`, `length`, `tool_calls`, `content_filter`) | `response.output_text.done`, then `response.completed` |
| End of the stream | the literal line `data: [DONE]` | the terminal event itself |
| Usage | with `include_usage`, a last chunk with an empty `choices` and a `usage` object | in the final response object carried by the terminal event |
| Failure | an `error` object in a data line (the SDK raises on it) | `response.failed`, `response.incomplete`, `error` |

Everything in the table's left column comes from the SDK's description of `ChatCompletionChunk`: each chunk has the same `id` and `created`, `choices` "can also be empty for the last chunk if you set `stream_options: {"include_usage": true}`", and the `usage` field contains a null value "except for the last chunk". The right column comes from the guide and from the list of event types in the SDK (more than sixty names, among them `response.created`, `response.in_progress`, `response.output_item.added`, `response.content_part.added`, `response.output_text.delta`, `response.output_text.done`, `response.function_call_arguments.delta`, `response.reasoning_text.delta`, `response.refusal.delta`, `response.completed`, `response.incomplete` and `response.failed`). Each text delta event carries `item_id`, `output_index`, `content_index`, `sequence_number` and `delta`, per the SDK's `ResponseTextDeltaEvent`.

---

## 3. Worked Example: What Streaming Buys and What It Costs

> [!NOTE]
> **A constructed scenario, not a real incident.** The prefill delay (0.30 s) and the generation speeds (20 and 80 tokens per second) are invented round numbers. The byte counts are real: they are the lengths of the JSON envelopes this lesson's stand-in writes, which follow the documented chunk shape but are not a measurement of any provider.

**Setup.** An assistant answers with 50, 200 or 800 tokens at two generation speeds. Without streaming the user waits for the whole answer. With streaming the user waits for the first token. The program also measures what streaming costs on the wire, by writing the same words as one response and as one chunk per word.

```python
import json

# CONSTRUCTED numbers: prefill delay and generation speed are invented, only the arithmetic is the point.
PREFILL = 0.30                                    # seconds before the first token exists
print(f"{'answer':>7} {'speed':>10} {'wait, no stream':>16} {'first token, stream':>20} {'whole answer, stream':>21}")
for n_tokens in (50, 200, 800):
    for rate in (20, 80):                         # tokens per second
        total = PREFILL + n_tokens / rate
        first = PREFILL + 1 / rate
        print(f"{n_tokens:>7} {rate:>7}/s {total:>14.2f} s {first:>18.2f} s {total:>19.2f} s")

# What streaming costs on the wire: every token travels in its own JSON envelope.
def chunk(text):
    return {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": text}, "finish_reason": None}]}
def stream_bytes(words):
    return sum(len(("data: " + json.dumps(chunk(w)) + "\n\n").encode()) for w in words)
def whole_bytes(words):
    return len(json.dumps({"id": "chatcmpl-demo", "object": "chat.completion", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": "".join(words)}}]}).encode())
print()
for n in (50, 200, 800):
    words = [f"w{i} " for i in range(n)]
    s, w = stream_bytes(words), whole_bytes(words)
    print(f"{n:>4} tokens: streamed {s:>6} bytes, one response {w:>5} bytes, ratio {s / w:.1f}x ({s / n:.0f} bytes per token)")
```

**Output:**

```text
 answer      speed  wait, no stream  first token, stream  whole answer, stream
     50      20/s           2.80 s               0.35 s                2.80 s
     50      80/s           0.93 s               0.31 s                0.93 s
    200      20/s          10.30 s               0.35 s               10.30 s
    200      80/s           2.80 s               0.31 s                2.80 s
    800      20/s          40.30 s               0.35 s               40.30 s
    800      80/s          10.30 s               0.31 s               10.30 s

  50 tokens: streamed   7290 bytes, one response   343 bytes, ratio 21.3x (146 bytes per token)
 200 tokens: streamed  29290 bytes, one response  1043 bytes, ratio 28.1x (146 bytes per token)
 800 tokens: streamed 117490 bytes, one response  4043 bytes, ratio 29.1x (147 bytes per token)
```

**Reading the timing table.** The wait without streaming is `prefill + tokens / rate`, and the time to the first token with streaming is `prefill + 1 / rate`. For 200 tokens at 20 tokens per second that is 10.30 s against 0.35 s; for 800 tokens at the same speed it is 40.30 s against 0.35 s. The last column repeats the first one: **the whole answer arrives at the same time either way**, because the model generates one token after another regardless of how you receive them. Streaming is a perceived-latency tool, and its value grows with the length of the answer and shrinks with the speed of the model: for the 50-token answer at 80 tokens per second the wait falls only from 0.93 s to 0.31 s.

**Reading the byte table.** One chunk per word costs about 146 bytes per token in this envelope, so 50 tokens travel as 7,290 bytes against 343 bytes for the same text in one response, 21 times as many, and 800 tokens cost 29 times. The provider's chunks add a field called `obfuscation`: the SDK describes it as "an obfuscation string added to normalize the size of streamed chunks as a mitigation to certain side-channel attacks", included by default and omitted when `stream_options.include_obfuscation` is `false`. For a chat in a browser that is irrelevant; for a service that streams thousands of answers per second through a gateway, it is bandwidth, parsing work and log volume.

<!-- play: genai-api-stream -->

---

## 4. Runnable Python Example: A Parser That Does Not Care Where the Bytes Were Cut

The program below is standard-library Python, so the Run button works. It has a **sender** (`sse`, `chat_stream`) that writes a Chat Completions style stream with a role chunk, one chunk per piece, a finish chunk, a usage chunk and `[DONE]`; a **receiver** (`SSEParser`) that follows the WHATWG rules incrementally; and tests. The words include "café" and an emoji, written as raw UTF-8 (the sender does not escape them, and whether a given provider escapes non-ASCII text as `\u` sequences is not something the pages read for this lesson say, so the code assumes the harder case).

Three experiments follow. The stream is cut at **every** byte position into two pieces and the events compared with the uncut parse; it is cut at 200 random places into seven pieces; and it is fed byte by byte. Then the multi-byte trap: a cut that falls between the two bytes of the letter "é", decoded per chunk and decoded incrementally. Last, the stream is read the way a client must read it, for a complete stream, one without the usage option, one cut before its finish chunk, and one that ended with `length`.

```python
import codecs, json, random

# ---- the sender: what a server writes ------------------------------------------------------------------
def sse(data, event=None):
    """One event: optional `event:` line, one `data:` line, then a blank line (the delimiter)."""
    head = f"event: {event}\n" if event else ""
    return (head + "data: " + (data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)) + "\n\n").encode("utf-8")

def chat_stream(words, include_usage=True, finish="stop"):
    """A Chat Completions style stream: role chunk, one chunk per piece, finish chunk, usage chunk, [DONE]."""
    chunk = lambda delta, fr=None: {"id": "chatcmpl-demo", "object": "chat.completion.chunk",
                                    "choices": [{"index": 0, "delta": delta, "finish_reason": fr}]}
    out = [sse(chunk({"role": "assistant", "content": ""}))]
    out += [sse(chunk({"content": w})) for w in words]
    out.append(sse(chunk({}, finish)))
    if include_usage:
        out.append(sse({"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [],
                        "usage": {"prompt_tokens": 9, "completion_tokens": len(words), "total_tokens": 9 + len(words)}}))
    out.append(sse("[DONE]"))
    return b"".join(out)

# ---- the receiver: an incremental parser that follows the WHATWG rules --------------------------------
class SSEParser:
    def __init__(self):
        self.buf = ""                                   # decoded text not yet split into lines
        self.dec = codecs.getincrementaldecoder("utf-8")()
        self.event, self.data = None, []
    def feed(self, chunk: bytes):
        self.buf += self.dec.decode(chunk)              # keeps a half-received multi-byte character for the next chunk
        events = []
        while True:
            cut = [i for i in (self.buf.find("\n"), self.buf.find("\r")) if i >= 0]
            if not cut:
                return events
            i = min(cut)
            line, rest = self.buf[:i], self.buf[i + 1:]
            if self.buf[i] == "\r" and rest.startswith("\n"):
                rest = rest[1:]
            elif self.buf[i] == "\r" and rest == "":
                return events                           # a lone CR at the end: wait, a LF may follow
            self.buf = rest
            if line == "":                              # a blank line dispatches the event
                if self.data:
                    events.append((self.event or "message", "\n".join(self.data)))
                self.event, self.data = None, []
            elif line.startswith(":"):
                pass                                    # a comment: ignored (servers use it as a keep-alive)
            else:
                name, _, value = line.partition(":")
                value = value[1:] if value.startswith(" ") else value
                if name == "data": self.data.append(value)
                elif name == "event": self.event = value

def parse_all(parts):
    p = SSEParser(); out = []
    for part in parts:
        out += p.feed(part)
    return out


words = ["The", " parcel", " is", " at", " the", " café", " depot", " 🚚", "."]
raw = chat_stream(words)
print(f"stream: {len(raw)} bytes, {raw.count(b'data:')} data lines; first 3 lines of the wire:")
for line in raw.decode().split("\n\n")[:3]:
    print("  ", line)

# 1. Boundaries do not matter: cut the same bytes at EVERY position, and at random places, and byte by byte.
whole = parse_all([raw])
cuts_ok = all(parse_all([raw[:i], raw[i:]]) == whole for i in range(1, len(raw)))
rng = random.Random(0)
random_ok = 0
for _ in range(200):
    pos = sorted(rng.sample(range(1, len(raw)), 6))
    parts = [raw[a:b] for a, b in zip([0] + pos, pos + [len(raw)])]
    random_ok += parse_all(parts) == whole
print(f"\nevents parsed in one piece: {len(whole)}")
print(f"every one of {len(raw) - 1} two-piece cuts gives the same events: {cuts_ok}")
print(f"200 random six-cut splits give the same events: {random_ok} of 200")
print("byte by byte gives the same events:", parse_all([raw[i:i + 1] for i in range(len(raw))]) == whole)

# 2. The multi-byte trap: decoding each network chunk on its own
cafe = raw.index("é".encode())
parts = [raw[:cafe + 1], raw[cafe + 1:]]                    # the cut falls between the two bytes of 'é'
try:
    [p.decode("utf-8") for p in parts]
except UnicodeDecodeError as e:
    print("\nnaive per-chunk decode:", type(e).__name__, "-", e)
print("incremental decoder, same cut:", "".join(json.loads(d)["choices"][0]["delta"].get("content", "") for _, d in parse_all(parts) if d != "[DONE]" and json.loads(d)["choices"]))

# 3. Reading the stream the way a client must
def consume(raw_bytes):
    text, finish, usage, done = [], None, None, False
    for _, data in parse_all([raw_bytes]):
        if data == "[DONE]":
            done = True; continue
        obj = json.loads(data)
        if obj.get("usage"): usage = obj["usage"]
        for ch in obj["choices"]:
            text.append(ch["delta"].get("content") or "")
            finish = ch["finish_reason"] or finish
    return "".join(text), finish, usage, done

print("\ncomplete stream  :", consume(raw))
print("no usage option  :", consume(chat_stream(words, include_usage=False)))
cut_stream = raw[:raw.index(b"data: " + b'{"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {}')]
print("connection lost  :", consume(cut_stream))
print("length finish    :", consume(chat_stream(words[:4], finish="length")))
```

**Output:**

```text
stream: 1780 bytes, 13 data lines; first 3 lines of the wire:
   data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": null}]}
   data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "The"}, "finish_reason": null}]}
   data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": " parcel"}, "finish_reason": null}]}

events parsed in one piece: 13
every one of 1779 two-piece cuts gives the same events: True
200 random six-cut splits give the same events: 200 of 200
byte by byte gives the same events: True

naive per-chunk decode: UnicodeDecodeError - 'utf-8' codec can't decode byte 0xc3 in position 1009: unexpected end of data
incremental decoder, same cut: The parcel is at the café depot 🚚.

complete stream  : ('The parcel is at the café depot 🚚.', 'stop', {'prompt_tokens': 9, 'completion_tokens': 9, 'total_tokens': 18}, True)
no usage option  : ('The parcel is at the café depot 🚚.', 'stop', None, True)
connection lost  : ('The parcel is at the café depot 🚚.', None, None, False)
length finish    : ('The parcel is at', 'length', {'prompt_tokens': 9, 'completion_tokens': 4, 'total_tokens': 13}, True)
```

**What the numbers say.** The stream is 1,780 bytes and holds 13 events (the role chunk, 9 pieces, the finish chunk, the usage chunk and `[DONE]`). All 1,779 possible two-piece cuts give the same 13 events, the 200 random seven-piece splits all do, and so does byte-by-byte delivery. A parser that works only when each network read holds whole events fails in production on the day a proxy, a TLS record boundary or a slow client cuts the stream in a new place. The test costs one loop.

**The multi-byte trap.** "é" is two bytes (`0xc3 0xa9`). The cut between them makes a per-chunk `decode("utf-8")` raise `UnicodeDecodeError: 'utf-8' codec can't decode byte 0xc3 in position 1009: unexpected end of data`, the real message of this run. The standard library's incremental decoder holds the first byte until the second arrives and yields the correct "The parcel is at the café depot 🚚." The SDK's own parser works on bytes for the same reason (its source reads each network chunk into a line decoder, and decodes whole lines).

**Reading the endings.** For the complete stream the client gets the text, `finish_reason` of `stop`, the usage (9 prompt and 9 completion tokens in this toy) and the `[DONE]` marker. Without the usage option, `usage` is `None`. For the stream cut before its finish chunk (here the pieces all arrived, so the text even looks complete) `finish_reason` is `None`, there is no usage and no `[DONE]`: all three signals of a normal end are missing, and the client must see that as "interrupted" and not as "done". Text that looks complete proves nothing; a real cut would typically also lose pieces. The last stream ended with `length` after four pieces: the answer is cut by design, and the usage is present. **A stream that ended is not the same as a stream that finished**, and the finish reason, not the closing of the connection, is the verdict.

---

## 5. Practical CLI Workflows: Real Sockets, a Buffering Proxy, the Real SDK

These ran on this machine on 2026-12-26 with Python 3.12.14 and `openai` 3.76.1 in a virtual environment, over real localhost sockets. Timing numbers are medians of three runs on a laptop that was doing other work, so read them as "about", not as benchmarks. The "model" is the stand-in below, and its timings (100 ms prefill, 20 ms per token, 50 tokens) are invented.

### Step 1: a streaming server with failure modes

```python
"""A streaming stand-in for POST /v1/chat/completions and POST /v1/responses over real HTTP (localhost).
The 'model' is a loop that emits one word every PER_TOKEN seconds after a PREFILL delay. Both numbers are
made up; they only give the timing experiment something to measure. Model names pick a behaviour:
  demo-model   completes normally          break-model   drops the connection after 20 tokens
  cut-model    ends the HTTP body cleanly after 20 tokens, with no terminal event
  error-model  sends an error event after 20 tokens"""
import json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PREFILL, PER_TOKEN, N_TOKENS = 0.10, 0.02, 50
WORDS = [f"w{i}" for i in range(N_TOKENS)]

def sse(obj, event=None):
    head = f"event: {event}\n" if event else ""
    return (head + "data: " + (obj if isinstance(obj, str) else json.dumps(obj)) + "\n\n").encode()

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def _chunk(self, b):
        self.wfile.write(f"{len(b):x}\r\n".encode() + b + b"\r\n"); self.wfile.flush()
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        model, stream = req["model"], req.get("stream", False)
        time.sleep(PREFILL)
        if not stream:
            time.sleep(PER_TOKEN * N_TOKENS)
            body = json.dumps({"id": "chatcmpl-demo", "object": "chat.completion", "choices": [{"index": 0, "finish_reason": "stop",
                  "message": {"role": "assistant", "content": " ".join(WORDS)}}],
                  "usage": {"prompt_tokens": 9, "completion_tokens": N_TOKENS, "total_tokens": 9 + N_TOKENS}}).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream"); self.send_header("Cache-Control", "no-cache")
        self.send_header("Transfer-Encoding", "chunked"); self.end_headers()
        responses = self.path.endswith("/responses")
        if responses:
            self._chunk(sse({"type": "response.created", "sequence_number": 0, "response": {"id": "resp_demo", "status": "in_progress"}}, "response.created"))
        else:
            self._chunk(sse({"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": None}]}))
        for i, w in enumerate(WORDS):
            time.sleep(PER_TOKEN)
            if model == "break-model" and i == 20:
                self.close_connection = True; self.wfile.flush(); self.connection.close(); return    # no terminal chunk, no [DONE]
            if model == "cut-model" and i == 20:
                self._chunk(b""); return                                                               # a clean end, but no finish_reason, no [DONE]
            if model == "error-model" and i == 20:
                self._chunk(sse({"error": {"message": "The server had an error while processing your request.", "type": "server_error", "code": None}}))
                self._chunk(b""); return
            piece = w + " "
            if responses:
                self._chunk(sse({"type": "response.output_text.delta", "sequence_number": i + 1, "item_id": "msg_demo", "output_index": 0, "content_index": 0, "delta": piece, "logprobs": []}, "response.output_text.delta"))
            else:
                self._chunk(sse({"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": piece}, "finish_reason": None}]}))
        if responses:
            self._chunk(sse({"type": "response.output_text.done", "sequence_number": N_TOKENS + 1, "item_id": "msg_demo", "output_index": 0, "content_index": 0, "text": " ".join(WORDS), "logprobs": []}, "response.output_text.done"))
            self._chunk(sse({"type": "response.completed", "sequence_number": N_TOKENS + 2, "response": {"id": "resp_demo", "status": "completed"}}, "response.completed"))
        else:
            self._chunk(sse({"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}))
            if (req.get("stream_options") or {}).get("include_usage"):
                self._chunk(sse({"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [], "usage": {"prompt_tokens": 9, "completion_tokens": N_TOKENS, "total_tokens": 9 + N_TOKENS}}))
            self._chunk(sse("[DONE]"))
        self._chunk(b"")

class Quiet(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass                                                   # a client that hangs up is not news

def start(port):
    srv = Quiet(("127.0.0.1", port), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv
```

It speaks both dialects: a chat stream (data lines, a finish chunk, optional usage chunk, `[DONE]`) and a Responses stream (`response.created`, one `response.output_text.delta` per word, `response.output_text.done`, `response.completed`). The model name chooses the behaviour: `break-model` drops the TCP connection after 20 tokens, `cut-model` ends the body cleanly with no terminal event, and `error-model` sends a data line holding an `error` object. The error shape is the stand-in's choice, and the SDK's source treats such a line as an error.

### Step 2: a toy proxy that buffers

```python
"""A toy reverse proxy to show what response buffering does to a stream. NOT nginx: it only mimics the
idea of 'hold the upstream bytes until a buffer is full or the upstream ends' (nginx's default
proxy_buffering is on). buffer_bytes=0 forwards every chunk at once."""
import http.client, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

def make(upstream_port, buffer_bytes):
    class P(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        def log_message(self, *a): pass
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            up = http.client.HTTPConnection("127.0.0.1", upstream_port)
            up.request("POST", self.path, body, {"Content-Type": "application/json"})
            r = up.getresponse()
            self.send_response(r.status)
            self.send_header("Content-Type", r.getheader("Content-Type")); self.send_header("Transfer-Encoding", "chunked"); self.end_headers()
            held = b""
            def send(b):
                if b: self.wfile.write(f"{len(b):x}\r\n".encode() + b + b"\r\n"); self.wfile.flush()
            while True:
                piece = r.read1(65536)
                if not piece: break
                held += piece
                if len(held) >= buffer_bytes:
                    send(held); held = b""
            send(held); self.wfile.write(b"0\r\n\r\n"); self.wfile.flush()
    return P

class Quiet(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass

def start(port, upstream_port, buffer_bytes):
    srv = Quiet(("127.0.0.1", port), make(upstream_port, buffer_bytes))
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv
```

This is not nginx. It imitates one behaviour: hold the upstream bytes until a buffer of a chosen size is full (or the upstream ends), then forward them. The nginx documentation says that `proxy_buffering` is **on by default** ("Enables or disables buffering of responses from the proxied server"), that buffering "can also be enabled or disabled by passing yes or no in the X-Accel-Buffering response header field", and that by default the buffer size "is equal to one memory page. This is either 4K or 8K, depending on a platform". The toy proxy's 4,096 bytes is the same order of magnitude, nothing more.

### Step 3: measure with the official SDK

```python
import time, openai
from openai import OpenAI
import stream_server, proxy

stream_server.start(8791)
proxy.start(8792, 8791, 4096)          # holds bytes until 4096 are queued (a toy imitation of buffering)
proxy.start(8793, 8791, 0)             # forwards every chunk at once
print("openai", openai.__version__)
print(f"stand-in model: {stream_server.PREFILL * 1000:.0f} ms before the first token, then one token every {stream_server.PER_TOKEN * 1000:.0f} ms, {stream_server.N_TOKENS} tokens (all made up)\n")

def client(port): return OpenAI(base_url=f"http://127.0.0.1:{port}/v1", api_key="sk-test-not-a-real-key", max_retries=0)

def measure(port, stream, model="demo-model", n=3):
    rows = []
    for _ in range(n):
        c, t0 = client(port), time.perf_counter()
        if not stream:
            c.chat.completions.create(model=model, messages=[{"role": "user", "content": "hi"}])
            rows.append((time.perf_counter() - t0, time.perf_counter() - t0, 1))
            continue
        first, chunks = None, 0
        for ev in c.chat.completions.create(model=model, messages=[{"role": "user", "content": "hi"}], stream=True):
            if first is None and ev.choices and ev.choices[0].delta.content:
                first = time.perf_counter() - t0
            chunks += 1
        rows.append((first, time.perf_counter() - t0, chunks))
    best = lambda i: sorted(r[i] for r in rows)[len(rows) // 2]       # the median of three runs
    return best(0), best(1), rows[0][2]

print(f"{'route':<34}{'first token':>12}{'whole answer':>14}{'chunks seen':>13}")
for label, port, stream in (("stream=false, direct", 8791, False), ("stream=true, direct", 8791, True),
                            ("stream=true, proxy that buffers 4 KB", 8792, True), ("stream=true, proxy that forwards", 8793, True)):
    f, t, k = measure(port, stream)
    print(f"{label:<34}{f:>10.2f} s{t:>12.2f} s{k:>13}")

# What the SDK does when the stream breaks
c = client(8791)
print("\nbroken streams:")
for model in ("break-model", "cut-model", "error-model"):
    got, finish = [], None
    try:
        for ev in c.chat.completions.create(model=model, messages=[{"role": "user", "content": "hi"}], stream=True):
            if ev.choices:
                got.append(ev.choices[0].delta.content or ""); finish = ev.choices[0].finish_reason or finish
        print(f"  chat   {model:<12}: loop ended normally after {len(got)} chunks, finish_reason={finish!r}")
    except openai.OpenAIError as e:
        print(f"  chat   {model:<12}: {type(e).__name__} after {len(got)} chunks: {e}")
    types, text = [], ""
    try:
        for ev in c.responses.create(model=model, input="hi", stream=True):
            types.append(ev.type)
            if ev.type == "response.output_text.delta": text += ev.delta
        print(f"  resp   {model:<12}: loop ended normally, {len(text.split())} words, last event {types[-1]!r}, completed seen: {'response.completed' in types}")
    except openai.OpenAIError as e:
        print(f"  resp   {model:<12}: {type(e).__name__} after {len(text.split())} words: {e}")

# the Responses events of one normal run
ev_types = [ev.type for ev in c.responses.create(model="demo-model", input="hi", stream=True)]
print("\nresponses event order:", [ev_types[0], ev_types[1], "...", ev_types[-2], ev_types[-1]], f"({len(ev_types)} events)")
```

**Output:**

```text
openai 3.76.1
stand-in model: 100 ms before the first token, then one token every 20 ms, 50 tokens (all made up)

route                              first token  whole answer  chunks seen
stream=false, direct                    1.11 s        1.11 s            1
stream=true, direct                     0.12 s        1.14 s           52
stream=true, proxy that buffers 4 KB      0.69 s        1.14 s           52
stream=true, proxy that forwards        0.13 s        1.14 s           52

broken streams:
  chat   break-model : APIConnectionError after 21 chunks: Connection error.
  resp   break-model : APIConnectionError after 20 words: Connection error.
  chat   cut-model   : loop ended normally after 21 chunks, finish_reason=None
  resp   cut-model   : loop ended normally, 20 words, last event 'response.output_text.delta', completed seen: False
  chat   error-model : APIError after 21 chunks: The server had an error while processing your request.
  resp   error-model : APIError after 20 words: The server had an error while processing your request.

responses event order: ['response.created', 'response.output_text.delta', '...', 'response.output_text.done', 'response.completed'] (53 events)
```

**Reading the timing block.** Without streaming the first byte of the answer reaches the client after 1.11 s, which is 100 ms prefill plus 50 tokens at 20 ms. With streaming it arrives after 0.12 s, nine times sooner, and the whole answer still takes about 1.14 s. The 52 chunks seen are the role chunk, 50 pieces and the finish chunk. **Through the toy proxy that holds 4,096 bytes the first token arrives after 0.69 s**, because the proxy held the first 28 or so chunks (4,096 divided by about 146 bytes) until the buffer filled; the whole answer is again 1.14 s, so a user sees a frozen screen followed by a burst of text. A proxy that forwards each chunk restores 0.13 s. This is the constructed version of a classic production problem, and the nginx documentation names its two cures: switch buffering off for that location, or have the application send `X-Accel-Buffering: no`.

**Reading the broken streams.** There are three real results, and one of them is the surprise:

- `break-model` (TCP dropped after 20 tokens): the SDK raises `APIConnectionError`, after 21 chunks in the chat stream and 20 words in the Responses stream. The exception is the signal.
- `error-model` (an error object in the stream): the SDK raises `APIError` with the server's message, again after the pieces already delivered.
- `cut-model` (a clean end of the HTTP body with no terminal event): **no exception**. The chat loop "ended normally after 21 chunks" with `finish_reason` of `None`; the Responses loop ended normally with 20 words, the last event `response.output_text.delta` and no `response.completed`. This is exactly the case the guide warns about. A client that treats "the `for` loop ended" as "the answer is complete" will save and display half an answer, with no error anywhere.

The last line lists the order of one normal Responses stream in the stand-in: `response.created`, the deltas, `response.output_text.done`, `response.completed`, 53 events in total (the 50 pieces plus three). A real server sends more event types (item and content-part events, for instance); the stand-in sends the minimum.

### Step 4: curl for the first byte

`curl` can show the same timing without any SDK: `-N` switches off its own output buffering, and `%{time_starttransfer}` is the time to the first byte.

```bash
for st in false true; do
  curl -s -N -o /dev/null \
    -w "stream=$st: time to first byte %{time_starttransfer}s, total %{time_total}s, bytes %{size_download}\n" \
    http://127.0.0.1:8794/v1/chat/completions -H "Content-Type: application/json" \
    -d "{\"model\":\"demo-model\",\"messages\":[{\"role\":\"user\",\"content\":\"hi\"}],\"stream\":$st}"
done
```

```text
stream=false: time to first byte 1.103059s, total 1.103145s, bytes 418
stream=true: time to first byte 0.102941s, total 1.132912s, bytes 7598
```

The first byte arrives after 1.10 s without streaming and 0.10 s with it, and the streamed body is 7,598 bytes against 418 for the whole response: an 18-fold overhead from one JSON envelope per word, the same order as the 21-fold of Section 3 (a different stand-in with different words and fields, so the ratio differs). To see the events themselves, `curl -N -D -` prints the response headers and then each event as it arrives:

```text
HTTP/1.1 200 OK
Server: BaseHTTP/0.6 Python/3.12.14
Date: Sat, 26 Dec 2026 04:15:57 GMT
Content-Type: text/event-stream
Cache-Control: no-cache
Transfer-Encoding: chunked

data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": null}]}

data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "w0 "}, "finish_reason": null}]}

data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "w1 "}, "finish_reason": null}]}

data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "w2 "}, "finish_reason": null}]}

data: {"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": "w3 "}, "finish_reason": null}]}
```

The headers show the two that matter to a proxy: `Content-Type: text/event-stream` and `Cache-Control: no-cache`, and a chunked transfer encoding. Each event is a `data:` line followed by an empty line.

---

## 6. Going Deeper: Usage, Moderation, Resuming, Keep-Alives and Proxies

**Usage can be lost.** With `stream_options.include_usage` the last chunk has an empty `choices` list and a `usage` object, and the SDK's description adds: "If the stream is interrupted or cancelled, you may not receive the final usage chunk which contains the total token usage for the request." So your own token accounting for streamed calls is incomplete exactly when streams fail, and the provider's invoice and your logs will disagree in those cases. Count what you received (the pieces, an approximate token count) and mark the entry as estimated.

**Moderation and streaming do not mix easily.** The guide says that streaming output in production makes it "more difficult to moderate the content of the completions", and that moderation scores requested with a generation call arrive only after the full output is ready: they "aren't included with partial output deltas". If your policy requires that unsafe text never reaches a user, a streaming UI has to hold back or retract text, or run its own check on the accumulated text before showing the next piece. A `content_filter` finish reason arrives at the end.

**Resuming.** For background responses the guide says to resume from the last saved event cursor rather than create a new response. Every Responses event has a `sequence_number`, which is what a cursor is made of. For ordinary streaming there is nothing to resume: the WHATWG standard defines `id` fields, a `Last-Event-ID` request header and a `retry` field for browsers' `EventSource`, but the OpenAI streams are consumed by `POST` requests and an SDK, and nothing in the pages read says a dropped chat stream can be continued. Your options are to retry from the start, or to send the partial text back as an assistant message and ask the model to continue, and in both cases you pay for the input again (Lesson 01).

**Silence is not death, but a proxy may think so.** The default `proxy_read_timeout` of nginx is 60 s, and a model that thinks for a long time before the first token (Lesson 05) sends nothing in that time. The standard allows comment lines (`: keep-alive`) that a parser ignores, and a gateway can send them to keep a connection open; the provider's behaviour here is not described in the pages read, so test your own path with a long-thinking model before trusting a default.

**Backpressure.** A slow reader does not slow the model down. The bytes pile up in buffers on the server, in the proxy and in your process, until a limit or a timeout closes the connection. A browser tab in the background can throttle its timers, and a mobile network can stall for seconds. A server that streams to many clients needs a bounded queue per client and a decision about what to drop.

**Tool calls and structured output stream too.** In Chat Completions the arguments of a function call arrive as fragments in `delta.tool_calls` and must be concatenated before they are parsed; in the Responses stream the SDK lists `response.function_call_arguments.delta` and `.done`. The same rule applies as for text: **do not parse JSON from a partial buffer**, and do not act on a tool call before its `.done` or `finish_reason` of `tool_calls`. Lesson 06 builds on this.

**Keep the layers separate.** A clean design has three layers: a byte-to-event parser (Section 4), an event-to-answer reducer (accumulate deltas, record finish reason, usage and errors) and a policy (what to show, what to save, when to retry). The tests of the first layer are the cut-everywhere test; the tests of the second are a table of the four endings; the tests of the third are product decisions.

---

## 7. Hands-On Lab: Cut It Everywhere, Then Break It Four Ways

**Goal.** By the end you will have shown that a parser is independent of chunk boundaries, measured what a buffering proxy does to the first token, and written the check that separates a finished stream from an ended one.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `pip install openai` and the three files of Section 5.

### Step 1: break your parser on purpose

In the Section 4 program replace the incremental decoder with `chunk.decode("utf-8")` and rerun the cut-everywhere test. How many of the 1,779 two-piece cuts now raise `UnicodeDecodeError`? Predict first by counting the bytes of the stream that are not the first byte of a character.

<details>
<summary>Answer</summary>

Four. "é" has two bytes, so one cut position falls inside it; the four-byte emoji has three positions inside it; every other position falls between characters. The stand-in's check on this machine (decode both halves of every cut, count the failures) gave 4 of 1,779. The rare, character-specific nature of the failure is why such a bug survives testing with English text.
</details>

### Change one thing and predict

In Step 3's measurement, change the proxy's buffer from 4,096 to 1,024 bytes and then to 16,384 bytes. **Predict** the time to the first token for each. Use: a chunk is about 150 bytes, the server waits 100 ms and then sends one chunk every 20 ms, and the whole stream is about 7,600 bytes.

<details>
<summary>Answer</summary>

With 1,024 bytes the proxy releases its first block after about 7 chunks (7 x 150 = 1,050), so the first token arrives at about 0.10 + 7 x 0.02 = 0.24 s. Measured on this machine (median of three): 0.25 s. With 4,096 bytes it needs about 28 chunks, so 0.10 + 28 x 0.02 = 0.66 s, and the measured median was 0.68 s. With 16,384 bytes the buffer is larger than the whole stream (about 7,600 bytes), so nothing is released until the upstream ends: the first token arrives with the last one, about 1.14 s, and the measured median was 1.15 s. The time to the first token grows with the buffer, and when the buffer exceeds the answer streaming has no effect at all, which is what a user sees as "it stopped streaming after we put the new gateway in front".
</details>

### Step 2: the four endings in a table

Write `verdict(events)` for a chat stream that returns one of `finished`, `finished_by_length`, `failed`, `interrupted`, using only the events (no exception). Test it with the four streams of Section 4's last block. What must be true for `finished`?

### Step 3: reproduce the surprise

Run the Section 5 program. Then change the model name to `cut-model` and read the loop's last event yourself. Add the check `"response.completed" in types` and show that it separates the cut stream from the complete one.

### Step 4: keep the partial text honestly

Extend your reducer so that the accumulated text is returned together with a status, and print the text with a visible `[interrupted]` marker when the status is not `finished`. Decide what your application stores in its transcript for an interrupted answer and what it sends as history on the next turn.

### Stretch

Make the server send a comment line (`: keep-alive`) every 10 ms when it has nothing to say, and show that the parser ignores it and the SDK does not raise. Then make the proxy forward comment lines but hold data, and describe what the user would see. No solution is given.

### What you should have noticed

The parser's correctness is a property you can test exhaustively on a small stream. The time to first token depends on every hop between the model and the user, not just on the model. The SDK raises on a dropped connection and on an error line, and says nothing on a clean end without a terminal event, so the terminal event, not the loop's exit, is the signal.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Streaming works locally and arrives in bursts in production.</b></summary>

**Situation.** In development the text appears word by word. Behind the production ingress it appears in blocks, after a pause.

**Question.** What do you check, in order?

**Answer.** Measure the time to the first byte directly against the application and through the ingress with `curl -N -s -o /dev/null -w "%{time_starttransfer}"`. If the second number is much larger, a hop is buffering. Check `proxy_buffering` on the ingress (on by default in nginx), set it off for the streaming location or have the application send `X-Accel-Buffering: no`, and check any other hop (a CDN, a service mesh sidecar, a compression filter) for the same behaviour. A pass is a time to first byte within a small multiple of the direct one, and a test that streams 50 events with a delay and asserts that the first arrives before the last is produced.
</details>

<details>
<summary><b>Checkpoint 2: Saved answers are sometimes the first half of an answer.</b></summary>

**Situation.** The application saves each streamed answer when the `for` loop ends. A small share of saved answers end in mid-sentence, with no error in the logs.

**Question.** What is the cause and what is the rule?

**Answer.** A clean end of the body with no terminal event does not raise in the SDK (the `cut-model` run), which the provider's guide warns about. The rule: keep the text provisional and commit it only when `response.completed` (Responses) or a `finish_reason` followed by `[DONE]` (Chat Completions) was seen; on any other end, mark the answer interrupted, log the request id and the number of pieces, and decide whether to retry. A pass is a unit test with a stream cut after 20 pieces that ends up marked interrupted, not saved as final.
</details>

<details>
<summary><b>Checkpoint 3: Token counts of streamed calls do not match the invoice.</b></summary>

**Situation.** Your dashboard sums `usage` from streamed calls and is lower than the provider's bill by a few percent.

**Question.** Where can the difference come from and how do you check?

**Answer.** Usage arrives in the last chunk only when `include_usage` is set, and the SDK says it may not arrive if the stream is interrupted or cancelled, so every cancelled or failed stream is missing from your sum, and so is every stream for which nobody set the option. Check: count streams that ended without a usage chunk, and set `include_usage` for all streams. For the rest, estimate from the delivered text, labelled as an estimate, and reconcile against the invoice monthly. A pass is a dashboard that shows the share of streams with missing usage and keeps estimated and reported numbers apart.
</details>

---

## Key takeaways

- **What does streaming improve?** The time to the first token, not the time to the whole answer: in the constructed table 200 tokens at 20 tokens per second take 10.30 s without streaming and give the first token after 0.35 s, and the whole answer still finishes at 10.30 s.
- **What does streaming cost?** Wire overhead: one JSON envelope per piece. The lesson's stand-in used about 146 bytes per token, and 7,598 bytes against 418 for a 50-token answer, and the provider's chunks may add an `obfuscation` field.
- **How is a stream parsed safely?** Incrementally, by the WHATWG rules: UTF-8 decoder that keeps partial characters, lines split on LF, CR or CRLF, a blank line dispatching the event, comments ignored. The lesson's parser gave identical events at all 1,779 cut positions.
- **What does a proxy do to a stream?** Buffering holds bytes: with a 4,096-byte buffer the first token arrived after 0.69 s instead of 0.12 s. nginx buffers by default, and the documented cures are `proxy_buffering off` or the `X-Accel-Buffering: no` header.
- **How can a stream end?** Finished (terminal event), failed (error event, SDK raises `APIError`), dropped (SDK raises `APIConnectionError`), or cut cleanly with no terminal event, where the SDK raises nothing.
- **When is the answer complete?** When `response.completed` arrives (Responses) or a `finish_reason` and `[DONE]` have arrived (Chat Completions). The provider's guide says to keep streamed text provisional until then.
- **What can be lost?** The usage chunk, if the stream is interrupted or cancelled, and with it exact accounting. Set `include_usage` and mark the rest as estimated.
- **Which events carry the Responses text?** `response.output_text.delta` with a `delta` string (plus `item_id`, `output_index`, `content_index` and `sequence_number`), closed by `response.output_text.done`, and the whole response by `response.completed`.

## Glossary: terms in one line

- **server-sent events (SSE)**: a text format, `text/event-stream`, in which a server sends events as `field: value` lines ended by a blank line.
- **time to first token (TTFT)**: the delay between sending a request and receiving the first generated piece.
- **chunk**: in Chat Completions, one `chat.completion.chunk` object carrying a `delta` of the answer.
- **delta**: the new piece of text (or of a tool call's arguments) in a chunk or event.
- **terminal event**: the event that says a stream is complete, such as `response.completed` or a `finish_reason` followed by `[DONE]`.
- **[DONE]**: the literal data line that ends a Chat Completions stream, not JSON.
- **proxy buffering**: holding upstream bytes in memory before forwarding them, which is on by default in nginx and delays a stream.
- **incremental decoder**: a decoder that keeps the unfinished bytes of a multi-byte character until the rest arrives.
- **interrupted stream**: a stream that ended without a terminal event, whose text must be treated as partial.
- **obfuscation**: a padding field in streamed chunks, meant to hide chunk sizes, which can be switched off.

---

## Further Reading & Sources

Opened on 2026-12-26 for this lesson unless noted.

- [OpenAI guide: streaming API responses](https://developers.openai.com/api/docs/guides/streaming-responses) - enabling streaming, the event types, provisional text until `response.completed`, iterators that end without an exception, background resume, moderation trade-offs.
- [HTML Standard: server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) - the event stream format: UTF-8, line terminators, dispatch on a blank line, comments, `event`, `data`, `id` and `retry` fields, `Last-Event-ID`.
- [nginx: ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) - `proxy_buffering` (default on), `X-Accel-Buffering`, buffer size defaults, `proxy_read_timeout` (default 60 s).
- The `openai` 3.76.1 Python package: `types/chat/chat_completion_chunk.py` (chunk fields, `usage`, `obfuscation`), `types/responses/response_text_delta_event.py` and the event types listed under `types/responses/`, `_streaming.py` (the `[DONE]` check, the line-based SSE decoder, the error handling of streamed data), read from the installed package.
- [OpenAI API reference: overview](https://developers.openai.com/api/reference/overview) and [error codes](https://developers.openai.com/api/docs/guides/error-codes) - opened for Lesson 00.

---

## Next

Continue to **[04-model-families-and-generations](../04-model-families-and-generations/README.md)** to see how the provider's model names, snapshots and families are organised, and how to choose among them without trusting a name that will go stale.
