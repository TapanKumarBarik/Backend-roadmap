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

Language models generate tokens sequentially. Waiting for the entire 500-token response before sending HTTP bytes makes an AI app feel sluggish and risks gateway timeouts. Streaming each token as an SSE frame improves perceived responsiveness and lets users hit "Stop generating" mid-response—provided your server cancels the upstream model request when the client disconnects.

In this lesson, you will cover:
- Server-sent events
- Streaming tokens from a model to a client
- Cancelling a stream

## How it works

```mermaid
flowchart LR
    A["Client GET /v1/stream"] --> B["FastAPI StreamingResponse (text/event-stream)"]
    B --> C["Async Generator yields data: {...}\n\n"]
    C --> D{"Client Connected?"}
    D -->|Yes| C
    D -->|No / CancelledError| E["finally: Close Upstream Stream"]
    C -->|Last Token| F["yield data: [DONE]\n\n"]
```

### Worked example: SSE token frames and disconnect cleanup

Each SSE message is a UTF-8 text block ending in a blank line (`\n\n`):

```text
data: {"index": 0, "token": "FastAPI"}

data: {"index": 1, "token": "streams"}

data: [DONE]
```

In FastAPI, `StreamingResponse(generate_tokens(prompt, request), media_type="text/event-stream")` iterates over an `AsyncIterator[str]`. Inside `generate_tokens`:
- Before each token, we check `await request.is_disconnected()`.
- We wrap the loop in `try ... except asyncio.CancelledError ... finally:` so upstream resources are always closed whether the stream finishes normally or the ASGI server cancels the task on socket close.

## Build it step by step

Save this script as `demo_05.py` and run it (requires `fastapi` and `httpx`). It tests both a full SSE stream and an early client break, logging the `finally` cleanup.

```python
"""Lesson 05 demo: SSE token streaming and client disconnect cleanup."""
import asyncio
import json
from collections.abc import AsyncIterator
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
import httpx

app = FastAPI()
cleanup_events: list[str] = []


async def generate_tokens(prompt: str, request: Request) -> AsyncIterator[str]:
    tokens = ["FastAPI", "streams", "tokens", "over", "SSE."]
    sent = 0
    try:
        for idx, tok in enumerate(tokens):
            if await request.is_disconnected():
                break
            payload = json.dumps({"index": idx, "token": tok})
            yield f"data: {payload}\n\n"
            sent += 1
            await asyncio.sleep(0.01)
        yield "data: [DONE]\n\n"
    except asyncio.CancelledError:
        cleanup_events.append(f"cancelled_after_{sent}_tokens")
        raise
    finally:
        cleanup_events.append(f"closed_after_{sent}_tokens")


@app.get("/v1/stream")
async def stream(prompt: str, request: Request) -> StreamingResponse:
    return StreamingResponse(
        generate_tokens(prompt, request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache"},
    )


async def main() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        lines: list[str] = []
        async with client.stream("GET", "/v1/stream", params={"prompt": "hello"}) as resp:
            print("Status & Content-Type:", resp.status_code, resp.headers["content-type"])
            async for line in resp.aiter_lines():
                if line:
                    lines.append(line)
        print("Full stream lines:", lines)

        early: list[str] = []
        async with client.stream("GET", "/v1/stream", params={"prompt": "cancel"}) as resp:
            async for line in resp.aiter_lines():
                if line:
                    early.append(line)
                    if len(early) == 2:
                        break
        print("Early-stopped lines:", early)
        print("Cleanup log:", cleanup_events)


if __name__ == "__main__":
    asyncio.run(main())
```

Observed output:

```text
Status & Content-Type: 200 text/event-stream; charset=utf-8
Full stream lines: ['data: {"index": 0, "token": "FastAPI"}', 'data: {"index": 1, "token": "streams"}', 'data: {"index": 2, "token": "tokens"}', 'data: {"index": 3, "token": "over"}', 'data: {"index": 4, "token": "SSE."}', 'data: [DONE]']
Early-stopped lines: ['data: {"index": 0, "token": "FastAPI"}', 'data: {"index": 1, "token": "streams"}']
Cleanup log: ['closed_after_5_tokens', 'closed_after_5_tokens']
```

*(Note: in-memory `ASGITransport` buffers fast small responses before `break` closes the client iterator; over a real TCP socket with Uvicorn, closing the client connection cancels the generator mid-stream and fires `CancelledError` + `finally` immediately.)*

## Common mistakes and debugging

- **Forgetting `\n\n` at the end of each SSE frame:** Without the double newline, browsers and `EventSource` buffer forever waiting for the event boundary.
- **Returning `HTTPException` mid-stream:** Once `200 text/event-stream` headers are sent, you cannot change the HTTP status code to `500`. Emit a structured `event: error\ndata: {...}\n\n` frame instead.
- **Swallowing `asyncio.CancelledError` without re-raising:** Catching `CancelledError` and returning normally prevents Starlette/Uvicorn from knowing the task was cancelled. Always `raise` after cleanup.
- **Reverse-proxy buffering:** If tokens arrive all at once in production, check Nginx/CDN buffering (`X-Accel-Buffering: no`) and gzip compression on `text/event-stream`.

## Interview practice

1. **Question:** Why choose SSE (`text/event-stream`) over WebSockets for streaming LLM tokens?
   - **Answer:** Token streaming is unidirectional (server to client) per HTTP request. SSE works over plain HTTP/1.1 or HTTP/2, plays nicely with standard auth headers/proxies, and requires less connection state than WebSockets.
2. **Question:** How do you report an upstream model error that happens halfway through an SSE stream?
   - **Answer:** Since the `200 OK` headers are already sent, you cannot return a `502` status. Emit an SSE error event (`event: error\ndata: {"message": "..."}\n\n`) and close the stream cleanly.
3. **Question:** What happens if you omit `try ... finally` in a streaming generator and the user closes their browser tab?
   - **Answer:** The upstream `httpx` streaming response to the model provider may stay open until it finishes generating all remaining tokens, wasting compute and API credits.

> [!cheatsheet]
> - **Media type:** `media_type="text/event-stream"`, `headers={"Cache-Control": "no-cache"}`.
> - **Frame format:** `f"data: {json_str}\n\n"` and terminal `"data: [DONE]\n\n"`.
> - **Disconnect:** Check `await request.is_disconnected()` + `try ... except asyncio.CancelledError: ... raise ... finally:`.
> - **Client:** `async with client.stream(...) as resp: async for line in resp.aiter_lines(): ...`.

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

Server-Sent Events with FastAPI `StreamingResponse` deliver low time-to-first-token over standard HTTP, while `request.is_disconnected()` and `try ... finally` cleanup prevent wasted upstream model calls on cancellation.

---

Previous: [Serving a Model with FastAPI](../04-serving-a-model-with-fastapi/README.md) · Next: [Testing and Packaging an AI Service](../06-testing-and-packaging-an-ai-service/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
