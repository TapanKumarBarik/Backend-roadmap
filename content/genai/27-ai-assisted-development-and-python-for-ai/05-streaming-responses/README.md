# Streaming Responses

**Track 27: AI-Assisted Development and Python for AI · Lesson 6 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Streaming cuts Time-to-First-Token (TTFT).** Users see the first words in hundreds of milliseconds instead of staring at a spinner for 10 seconds.
> 2. **Use Server-Sent Events (SSE) for unidirectional token streams.** SSE runs over standard HTTP with `Content-Type: text/event-stream` and `data: <payload>\n\n` framing.
> 3. **Always flush and disable proxy buffering.** Set `Cache-Control: no-cache` (and `X-Accel-Buffering: no` behind Nginx) so chunks reach the browser immediately.
> 4. **Handle client disconnects cleanly.** Check `await request.is_disconnected()` and wrap the generator in `try ... except asyncio.CancelledError ... finally:` to release upstream streams.
> 5. **Send an explicit terminal event.** End the stream with `data: [DONE]\n\n` or a typed `event: done` frame so clients distinguish completion from a dropped socket.

> [!key]
> Streaming tokens with FastAPI `StreamingResponse` and SSE transforms perceived latency, but only if your async generator frames events properly and cleans up upstream model streams when the client cancels.

<!-- play: genai-api-stream -->

## Why this matters

Language models generate tokens sequentially—often 30–80 tokens per second. Waiting for an entire 500-token response before sending HTTP bytes forces users to stare at a blank screen for 8–15 seconds and risks hitting 30-second gateway timeouts. Streaming each token as a Server-Sent Events (SSE) frame drops **Time-to-First-Token (TTFT)** to under a second and lets users hit "Stop generating" mid-response.

However, streaming introduces three backend hazards that buffered JSON endpoints never face: (1) reverse proxies buffering chunks until the stream finishes, (2) mid-stream upstream errors occurring *after* `200 OK` headers are already sent, and (3) orphaned upstream LLM streams burning tokens after the user closes their browser tab.

In this lesson, you will cover:
- Server-sent events (`text/event-stream`, framing, and proxy headers)
- Streaming tokens from a model to a client (SSE vs WebSockets vs polling)
- Cancelling a stream and handling mid-stream errors cleanly

## How it works

### SSE Streaming and Disconnect Lifecycle

FastAPI's `StreamingResponse` pulls chunks from an `AsyncIterator[str]` and flushes them over the socket. Your generator must handle three exits: normal completion (`[DONE]`), mid-stream upstream failure (`event: error`), and client disconnect (`is_disconnected()` or `CancelledError`), all converging on `finally: await upstream.aclose()`:

```mermaid
flowchart LR
    A["Client GET /v1/stream"] --> B["FastAPI StreamingResponse (text/event-stream)"]
    B --> C["Async Generator yields data: {...}\n\n"]
    C --> D{"Client Connected?"}
    D -->|Yes| C
    D -->|No / CancelledError| E["finally: Close Upstream Stream"]
    C -->|Upstream Error| G["yield event: error\ndata: {...}\n\n"]
    G --> E
    C -->|Last Token| F["yield data: [DONE]\n\n"]
    F --> E
```

### Proxy Buffering vs. Unbuffered Token Delivery

Even when your Python generator `yield`s tokens one by one, a misconfigured Nginx or CDN proxy will buffer 4–16 KiB before forwarding bytes to the browser—destroying TTFT:

```mermaid
sequenceDiagram
    participant Gen as "Python Async Generator"
    participant Proxy as "Reverse Proxy (Nginx / CDN)"
    participant Browser as "Client Browser"
    Gen->>Proxy: "data: {\"token\": \"Hi\"}\n\n (t=50ms)"
    Note over Proxy: "With X-Accel-Buffering: no & Cache-Control: no-cache"
    Proxy->>Browser: "Flushed immediately (t=52ms)"
```

### Structured Comparison: SSE vs. WebSockets vs. Short Polling

| Transport | Direction | Protocol & Proxy Compatibility | Reconnect & Auth | Best Used For |
| :--- | :--- | :--- | :--- | :--- |
| **Server-Sent Events (SSE)** | Unidirectional (Server -> Client) | Plain HTTP/1.1 or HTTP/2 (`text/event-stream`); works through standard proxies | Native browser `EventSource` or `fetch` stream; standard `Authorization` headers | **LLM token streaming**, progress logs, single-turn chat responses |
| **WebSockets** | Bidirectional (Full-duplex) | Requires `Upgrade: websocket` handshake; stateful sticky sessions behind LBs | Custom heartbeat & reconnect logic required | Real-time voice/audio streaming, collaborative multi-user editors |
| **Short / Long Polling** | Client-initiated (`GET` loop) | Plain HTTP; trivial caching and stateless load balancing | Trivial retry; extra latency per poll interval | Background batch jobs (e.g., 2-minute PDF indexing or fine-tuning) |

### Production FastAPI `StreamingResponse` Pattern

In FastAPI, pair `StreamingResponse` with `Cache-Control: no-cache` and `X-Accel-Buffering: no`:

```python
return StreamingResponse(
    stream_tokens(request, upstream),
    media_type="text/event-stream",
    headers={
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
    },
)
```

### Constructed Engineering Scenario: The Orphaned Stream Token Drain

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A coding-assistant web app streams 1,500-token explanations via FastAPI `StreamingResponse` backed by an upstream `httpx.AsyncClient.stream("POST", ...)` call. Users frequently click "Stop generating" after reading the first 3 lines (~50 tokens). At the end of the month, the LLM provider bill is **3x higher** than expected, and the service hits upstream concurrency limits during peak hours.
>
> **What went wrong:** The streaming generator caught `asyncio.CancelledError` with `except asyncio.CancelledError: pass` (swallowing it) and did not wrap the upstream `httpx` stream in `try ... finally: await upstream.aclose()`. When a user clicked "Stop" and closed the browser connection, the ASGI server cancelled the response task, but the upstream HTTP stream was never closed—or worse, kept reading all 1,500 tokens in a detached background task.
>
> **Root cause:** Missing `finally: await upstream.aclose()` cleanup and failure to re-raise `asyncio.CancelledError`.
>
> **Fix:** Check `await request.is_disconnected()` before yielding each chunk, wrap the upstream stream in `try ... except asyncio.CancelledError: raise ... finally: await upstream.aclose()`, and emit `event: error` frames if the upstream fails mid-stream.

### Worked example: SSE token frames and disconnect cleanup

Each SSE message is a UTF-8 text block ending in a blank line (`\n\n`):

```text
data: {"index": 0, "token": "FastAPI"}

data: {"index": 1, "token": "streams"}

data: [DONE]
```

If an upstream error occurs *after* token 1 has already been sent, the HTTP `200 OK` status line is already on the wire—you cannot change it to `502`. Instead, yield a named error event:

```text
event: error
data: {"error": "upstream connection reset"}

```

And always close the upstream stream in `finally:`.

### Heartbeats, Backpressure, and `fetch` vs. `EventSource`

Three practical details separate toy SSE demos from production streaming:
1. **Keep-alive comments for slow reasoning models:** If a model thinks for 15–30 seconds before emitting its first token, an idle load balancer (often 30–60s idle timeout) may drop the TCP connection. Yield an SSE comment line (`": ping\n\n"`) every 10 seconds while waiting; SSE parsers ignore lines starting with `:`, while the bytes reset the proxy idle timer.
2. **Client choice (`fetch` + `ReadableStream` vs `EventSource`):** Browser `EventSource` only supports `GET` requests and cannot send custom `Authorization: Bearer ...` headers. Most production AI UIs use `POST` with `fetch()` and read `response.body.getReader()` line by line.
3. **Slow-consumer backpressure:** Because `async for tok in upstream.iter_tokens()` awaits the ASGI `send()` on each `yield`, a slow mobile client naturally applies backpressure to your generator—make sure your upstream `httpx` read timeout accounts for slow-draining clients, or bound per-stream total duration.

## Build it step by step

Save this script as `demo_05.py` and run it with Python 3.10+ (stdlib only). It implements:
1. `format_sse(data, event)`: enforces valid SSE `event:` / `data:` framing ending in `\n\n`.
2. `UpstreamTokenStream`: simulates an async LLM token stream with `aclose()` tracking and configurable mid-stream failure.
3. `stream_tokens(request, upstream, cleanup_log)`: handles normal completion (`data: [DONE]\n\n`), early client disconnect (`is_disconnected()`), `CancelledError` re-raising, mid-stream `event: error`, and guaranteed `finally: await upstream.aclose()`.

```python
"""Lesson 05 demo: stdlib SSE token streaming, mid-stream errors, and disconnect cleanup."""
import asyncio
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
import json


@dataclass
class FakeRequest:
    disconnected: bool = False

    async def is_disconnected(self) -> bool:
        return self.disconnected


@dataclass
class UpstreamTokenStream:
    tokens: list[str]
    fail_at_index: int | None = None
    generated: int = 0
    closed: bool = False

    async def iter_tokens(self) -> AsyncIterator[str]:
        for idx, tok in enumerate(self.tokens):
            await asyncio.sleep(0.01)
            if self.fail_at_index is not None and idx == self.fail_at_index:
                raise RuntimeError("upstream connection reset")
            self.generated += 1
            yield tok

    async def aclose(self) -> None:
        self.closed = True


def format_sse(data: str, event: str | None = None) -> str:
    lines: list[str] = []
    if event:
        lines.append(f"event: {event}")
    lines.append(f"data: {data}")
    return "\n".join(lines) + "\n\n"


async def stream_tokens(
    request: FakeRequest,
    upstream: UpstreamTokenStream,
    cleanup_log: list[str],
) -> AsyncIterator[str]:
    sent = 0
    try:
        async for tok in upstream.iter_tokens():
            if await request.is_disconnected():
                cleanup_log.append(f"disconnected_after_{sent}")
                break
            payload = json.dumps({"index": sent, "token": tok})
            yield format_sse(payload)
            sent += 1
        else:
            if not await request.is_disconnected():
                yield format_sse("[DONE]")
    except asyncio.CancelledError:
        cleanup_log.append(f"cancelled_after_{sent}")
        raise
    except RuntimeError as exc:
        cleanup_log.append(f"error_after_{sent}")
        yield format_sse(json.dumps({"error": str(exc)}), event="error")
    finally:
        await upstream.aclose()
        cleanup_log.append(f"closed_after_{sent}")


async def run_tests() -> None:
    # 1. Full stream completes with [DONE] and closes upstream
    log1: list[str] = []
    up1 = UpstreamTokenStream(["FastAPI", "streams", "tokens", "over", "SSE."])
    frames1 = [frame async for frame in stream_tokens(FakeRequest(), up1, log1)]
    assert len(frames1) == 6
    assert frames1[-1] == "data: [DONE]\n\n"
    assert all(f.endswith("\n\n") for f in frames1)
    assert up1.closed is True

    # 2. Client disconnects after 2 tokens -> upstream stops early and closes
    log2: list[str] = []
    req2 = FakeRequest()
    up2 = UpstreamTokenStream(["t0", "t1", "t2", "t3", "t4"])
    frames2: list[str] = []
    async for frame in stream_tokens(req2, up2, log2):
        frames2.append(frame)
        if len(frames2) == 2:
            req2.disconnected = True
    assert len(frames2) == 2
    assert up2.closed is True
    assert up2.generated < 5
    assert "disconnected_after_2" in log2

    # 3. Mid-stream upstream error emits `event: error` instead of crashing
    log3: list[str] = []
    up3 = UpstreamTokenStream(["ok0", "ok1", "boom"], fail_at_index=2)
    frames3 = [frame async for frame in stream_tokens(FakeRequest(), up3, log3)]
    assert len(frames3) == 3
    assert frames3[-1].startswith("event: error\ndata: ")
    assert up3.closed is True

    print("Full stream frame count:", len(frames1), "terminal:", repr(frames1[-1]))
    print("Early disconnect frames:", len(frames2), "upstream generated:", up2.generated, "log:", log2)
    print("Mid-stream error frame:", repr(frames3[-1]))
    print("All Lesson 05 assertions passed.")


if __name__ == "__main__":
    asyncio.run(run_tests())
```

Observed output:

```text
Full stream frame count: 6 terminal: 'data: [DONE]\n\n'
Early disconnect frames: 2 upstream generated: 3 log: ['disconnected_after_2', 'closed_after_2']
Mid-stream error frame: 'event: error\ndata: {"error": "upstream connection reset"}\n\n'
All Lesson 05 assertions passed.
```

## Common mistakes and debugging

- **Forgetting `\n\n` at the end of each SSE frame:** Without the double newline, browsers and `EventSource` buffer forever waiting for the event boundary.
- **Returning `HTTPException` mid-stream:** Once `200 text/event-stream` headers are sent, you cannot change the HTTP status code to `500`. Emit a structured `event: error\ndata: {...}\n\n` frame instead.
- **Swallowing `asyncio.CancelledError` without re-raising:** Catching `CancelledError` and returning normally prevents Starlette/Uvicorn from knowing the task was cancelled. Always `raise` after cleanup.
- **Reverse-proxy buffering or gzip compression:** If tokens arrive all at once in production, check Nginx/CDN buffering (`X-Accel-Buffering: no`, `Cache-Control: no-cache`) and disable gzip compression on `text/event-stream`.
- **Splitting multi-line JSON without `data:` prefixes:** In SSE, a raw newline inside a payload terminates or breaks the `data:` field. Serialize payloads with `json.dumps(...)` (which escapes embedded newlines as `\n`).

## Interview practice

1. **Question:** Why choose SSE (`text/event-stream`) over WebSockets for streaming LLM tokens?
   - **Answer:** Token streaming is unidirectional (server to client) per HTTP request. SSE works over plain HTTP/1.1 or HTTP/2, plays nicely with standard auth headers/proxies, and requires less connection state than WebSockets.
2. **Question:** How do you report an upstream model error that happens halfway through an SSE stream?
   - **Answer:** Since the `200 OK` headers are already sent, you cannot return a `502` status. Emit an SSE error event (`event: error\ndata: {"message": "..."}\n\n`) and close the stream cleanly.
3. **Question:** What happens if you omit `try ... finally` in a streaming generator and the user closes their browser tab?
   - **Answer:** The upstream `httpx` streaming response to the model provider may stay open until it finishes generating all remaining tokens, wasting compute and API credits.
4. **Question:** Why do SSE streams sometimes work locally on `localhost` but arrive all at once in staging/production?
   - **Answer:** A reverse proxy (Nginx, ALB, Cloudflare) or gzip middleware is buffering the response until a buffer threshold or EOF is reached. Setting `Cache-Control: no-cache` and `X-Accel-Buffering: no` disables proxy buffering.
5. **Question:** Why is `json.dumps(...)` safer than f-string interpolation for SSE `data:` frames?
   - **Answer:** `json.dumps` escapes literal newlines (`\n`) inside model tokens so they don't prematurely terminate the SSE frame or corrupt `data:` parsing on the client.
6. **Question:** What is the difference between `request.is_disconnected()` and catching `asyncio.CancelledError` in Starlette/FastAPI?
   - **Answer:** `is_disconnected()` is a cooperative poll you check between chunks, whereas `CancelledError` is injected asynchronously by the ASGI server when the client socket drops during an `await`. Production generators use both, with `finally:` for guaranteed cleanup.

> [!cheatsheet]
> - **Media type:** `media_type="text/event-stream"`, `headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}`.
> - **Frame format:** `f"data: {json.dumps(obj)}\n\n"` and terminal `"data: [DONE]\n\n"`.
> - **Mid-stream error:** `event: error\ndata: {"error": "..."}\n\n`.
> - **Disconnect:** Check `await request.is_disconnected()` + `try ... except asyncio.CancelledError: ... raise ... finally:`.

## Quiz

<details>
<summary>1. What `Content-Type` header is required for Server-Sent Events (SSE)?</summary>

`text/event-stream`.
</details>

<details>
<summary>2. Why must each SSE data frame end with `\n\n`?</summary>

The blank line (`\n\n`) is the SSE protocol delimiter that tells the client an event is complete and ready to dispatch.
</details>

<details>
<summary>3. Why can't you raise `HTTPException(status_code=502)` after yielding the first token?</summary>

HTTP status code `200` and response headers are already sent when the first chunk is yielded; mid-stream errors must be sent as an SSE error event.
</details>

<details>
<summary>4. What should you do if you catch `asyncio.CancelledError` inside a streaming generator?</summary>

Perform cleanup (such as closing the upstream model stream) and re-raise `CancelledError` so the ASGI server completes cancellation properly.
</details>

<details>
<summary>5. Why send `data: [DONE]\n\n` at the end of a stream?</summary>

It gives the client an explicit signal that generation finished normally rather than terminating due to a network drop.
</details>

<details>
<summary>6. True or False: Proxy buffering can cause an SSE stream to appear all at once instead of token by token.</summary>

True. Reverse proxies like Nginx may buffer responses unless `Cache-Control: no-cache` and `X-Accel-Buffering: no` are configured.
</details>

Practice the full 16-question set: [Quiz: Streaming Responses](/practice/quiz/genai-27-05-streaming-responses/)

## References

- [FastAPI — StreamingResponse documentation](https://fastapi.tiangolo.com/advanced/custom-response/#streamingresponse)
- [MDN — Using Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- [HTTPX — Streaming Responses](https://www.python-httpx.org/async/#streaming-responses)

## Summary

Server-Sent Events with FastAPI `StreamingResponse` deliver low time-to-first-token over standard HTTP, while `X-Accel-Buffering: no`, `event: error` frames, and `try ... finally` cleanup prevent buffered UX and wasted upstream model calls.

---

Previous: [Serving a Model with FastAPI](../04-serving-a-model-with-fastapi/README.md) · Next: [Testing and Packaging an AI Service](../06-testing-and-packaging-an-ai-service/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
