# Module 09: Vision and Audio Inputs

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Multimodal Input:**
> **A multimodal message is a list of typed parts, not a string, and every image or recording you add is billed and limited by its own rules: an image becomes tokens by a published formula that depends on the model family and the `detail` setting, and audio is bounded by file size, duration and decoded size.** Work out the cost and the limits before you send, shrink what you can on your side, and choose the endpoint that matches the job: a transcript is one thing, a model that understands the recording is another.

---

After this lesson you can build a multimodal request in both the Chat Completions and the Responses shapes (text part, image part, audio part), turn an image's width and height into a token estimate with the two documented methods, show that the same photo costs 765 tokens under one model family's rule and 2,942 under another's, plan audio uploads against the documented size, duration and decoded limits, run the SDK against a local stand-in and read the exact bytes it sent (including a multipart upload), and transcribe real speech on this machine with an open model while seeing what a bad split does to a sentence. No key and no paid call is used: request shapes and formulas come from OpenAI's documentation (opened on 2026-12-26), the API demos use a local stand-in, and the speech demo runs an open-source model.

## 1. The question this lesson answers

A user uploads a 12-megapixel photo of a damaged parcel and a 40-second voice note, and you want a model to read both. What does the request look like? How many tokens does the photo cost, and what do you control? What limits can the recording break, and when should you transcribe it instead of sending it to a model that listens? And how do you test all this when you have no key?

---

## 2. Visual Mental Models

### The message is a list of parts

```mermaid
flowchart TD
    A["One user message"] --> B["text part"]
    A --> C["image part: URL, data URL or file id"]
    A --> D["audio part: base64 data or file id"]
    B --> E["Model input: all parts become tokens"]
    C --> E
    D --> E
```

The same idea appears in both APIs with different names. In Chat Completions the content of a user message is an array of parts such as `{"type": "text"}`, `{"type": "image_url", "image_url": {"url", "detail"}}` and `{"type": "input_audio", "input_audio": {"data", "format"}}`. In the Responses API the parts are `input_text`, `input_image` (with `image_url` as a plain string, or a `file_id`, and an optional `detail`) and `input_audio` (with an `audio_url` data URL or a `file_id`). Section 5 prints both from a real SDK.

### From pixels to tokens, two ways

```mermaid
flowchart TD
    A["Image: width x height"] --> B{"Which model family"}
    B -- "tile-based" --> C["Fit 2048 square, shortest side 768"]
    C --> D["Count 512 px tiles"]
    D --> E["base + tiles x per-tile tokens"]
    B -- "patch-based" --> F["Count 32 px patches"]
    F --> G["Shrink to a patch budget if over"]
    G --> H["Patches x multiplier, rounded up"]
```

The image guide describes both methods, and says which models use which (the tile table lists `gpt-4o` and `gpt-4.1` at 85 base and 170 per tile, `gpt-5.1` at 70 and 140, and `gpt-4o-mini` at 2,833 and 5,667; the patch-based family uses multipliers such as 1.2). Model names and numbers change; the lesson takes its figures from the page as read on 2026-12-26 and teaches the method, so check the page for the model you actually use.

### Where audio goes

| Job | Endpoint and part | What you get | Limits read for this lesson |
|---|---|---|---|
| A transcript of a recording | `/v1/audio/transcriptions` with a file | Text, plus segments or timestamps on some models | Files up to 25 MB; formats `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`, `webm` |
| A model that answers questions about a recording (text out) | Responses API, `input_audio` part with `audio_url` or `file_id` | Text in `output_text` | Up to 20 minutes per recording; 100 MiB uploaded or 50 MiB as an inline data URL; 64 MiB decoded per request |
| A chat with audio in and out | Chat Completions, `input_audio` part with `data` and `format`, `modalities` and `audio` parameters | `message.audio` with `data` and `transcript` | Limits not stated on the page read |

The first row is from the speech-to-text guide, the second from the audio understanding guide and the third from the audio-in-Chat-Completions guide. Which models support which row changes quickly (each page names different ones, and the speech-to-text page lists several models as deprecated with a shutdown date), so the lesson does not name a model as the best choice.

---

## 3. Worked Example: One Photo, Two Price Tags

> [!NOTE]
> **A constructed scenario, not a real incident.** The photo is a made-up 4032 by 3024 pixel image (a common 12-megapixel phone size). The token counts come from the programs in Section 4, which implement the guide's published steps.

**Setup.** A parcel-damage app sends one 4032 x 3024 photo with `detail: "high"`.

**Under a tile-based rule (85 base, 170 per tile).** Step 1 scales the image to fit inside 2048 x 2048: 2048 x 1536. Step 2: the shortest side, 1536, is over 768, so scale it to 768 and round the other side down: 1024 x 768. Step 3: count the 512 px squares needed to cover it: 2 across and 2 down, 4 tiles. Step 4: 85 + 4 x 170 = **765 tokens**. A far larger photo, 8064 x 6048 (48 megapixels), lands on the same 1024 x 768 canvas and costs the same 765 tokens, so the first lever is not "send a smaller file to save tokens" but "know the rule": under this method, resolution above the cap buys nothing.

**Under a patch-based rule (32 px patches, 2,500-patch budget, multiplier 1.2).** The photo needs ceil(4032/32) x ceil(3024/32) = 126 x 95 = 11,970 patches, which is over the budget, so it is shrunk proportionally (the guide's formula gives 1824 x 1368 pixels), which is 57 x 43 = 2,451 patches, and ceil(2,451 x 1.2) = **2,942 tokens**. The same photo costs about 3.8 times as many tokens under this rule as under the first, and `detail: "low"` under the tile rule is 85 tokens flat (the guide says low "uses a fixed token count" for some models and a coarser sizing for others).

**What goes wrong, and the fix.** A page that explains costs from one rule and tells you to "always use detail low" will mislead you on the other model family; and a pipeline that resizes every photo to a fixed size without checking the rule may be paying for pixels the model discards, or discarding detail the task needs (small print on a label is exactly what the guide lists as a weak spot). The fix is to compute the estimate for the model you call before you design the pipeline (Program 1), and to test the task at the cheaper setting on real examples. The old version of this lesson used a 2048 x 1024 image as an example of 4 tiles and 765 tokens; by the guide's steps it is 6 tiles and 1,105 tokens (Program 1 prints both lines).

---

## 4. Runnable Python Example: Token Estimates, Parts, Audio Limits

All three programs use only the standard library, so the Run button works. Save the second one's helper (`media.py`) next to the SDK program of Section 5.

### Program 1: image token estimates by the published steps

```python
import math

def tile_tokens(w, h, base, per_tile, detail="high"):
    """Tile-based estimate, following the steps of the image guide (low = base tokens only)."""
    if detail == "low": return base, 0
    if max(w, h) > 2048: s = 2048 / max(w, h); w, h = int(w * s), int(h * s)       # 1. fit inside 2048 x 2048, never enlarge
    if min(w, h) > 768:  s = 768 / min(w, h);  w, h = int(w * s), int(h * s)       # 2. shortest side down to 768, round the other down
    tiles = math.ceil(w / 512) * math.ceil(h / 512)                                 # 3. count the 512 px squares
    return base + tiles * per_tile, tiles                                            # 4. base + tiles x tile tokens

def patch_tokens(w, h, budget=2500, multiplier=1.2):
    """Patch-based estimate: 32 x 32 patches, a patch budget, a multiplier (the guide's example setting: 2,500 patches, 1.2)."""
    patches = math.ceil(w / 32) * math.ceil(h / 32)
    if patches > budget:
        shrink = math.sqrt(32 ** 2 * budget / (w * h))
        adj = shrink * min(math.floor(w * shrink / 32) / (w * shrink / 32), math.floor(h * shrink / 32) / (h * shrink / 32))
        w, h = math.floor(w * adj), math.floor(h * adj)                              # round the final size down to whole pixels
        patches = math.ceil(w / 32) * math.ceil(h / 32)
    return math.ceil(patches * multiplier), patches, (w, h)

print("the guide's three worked examples (patch-based, high detail, budget 2,500, multiplier 1.2):")
for w, h in ((1024, 1024), (2048, 2048), (4096, 512)):
    t, p, size = patch_tokens(w, h); print(f"  {w}x{h:<5} -> {p:>5} patches at {size[0]}x{size[1]} -> {t:,} tokens")

sizes = [(512, 512), (1024, 1024), (2048, 1024), (4032, 3024), (8064, 6048)]
print(f"\n{'size':<11}{'tile 85/170':>13}{'tile low':>10}{'tile 70/140':>13}{'patch 1.2':>11}")
for w, h in sizes:
    a, ta = tile_tokens(w, h, 85, 170); lo, _ = tile_tokens(w, h, 85, 170, "low"); b, _ = tile_tokens(w, h, 70, 140); c, _, _ = patch_tokens(w, h)
    print(f"{w}x{h:<7}{a:>8,} ({ta:>2}){lo:>10}{b:>13,}{c:>11,}")
print("\n2048x1024 by hand, tile-based 85/170: shortest side 1024 > 768 -> 1536 x 768 -> 3 x 2 = 6 tiles -> 85 + 6 x 170 =", 85 + 6 * 170)
```

**Output:**

```text
the guide's three worked examples (patch-based, high detail, budget 2,500, multiplier 1.2):
  1024x1024  ->  1024 patches at 1024x1024 -> 1,229 tokens
  2048x2048  ->  2500 patches at 1600x1600 -> 3,000 tokens
  4096x512   ->  2048 patches at 4096x512 -> 2,458 tokens

size         tile 85/170  tile low  tile 70/140  patch 1.2
512x512         255 ( 1)        85          210        308
1024x1024        765 ( 4)        85          630      1,229
2048x1024      1,105 ( 6)        85          910      2,458
4032x3024        765 ( 4)        85          630      2,942
8064x6048        765 ( 4)        85          630      2,942

2048x1024 by hand, tile-based 85/170: shortest side 1024 > 768 -> 1536 x 768 -> 3 x 2 = 6 tiles -> 85 + 6 x 170 = 1105
```

The first block is a self-test: the patch-based function reproduces the guide's three worked examples exactly (1,229, 3,000 and 2,458 tokens), including the shrink of a 2048 x 2048 image to 1600 x 1600. The table then applies the tile rule at 85/170 (with the tile count in brackets), at `low`, at 70/140, and the patch rule to five sizes. Read across a row: 4032 x 3024 costs 765 under one rule and 2,942 under another, and at the 48-megapixel size the numbers do not change at all, because both rules cap the working size. The last line works the 2048 x 1024 case by hand: 1,105 tokens, not the 765 the old lesson claimed.

### Program 2: a test image, a test recording, and their base64 sizes

The helper builds a PNG and a WAV file from nothing (no Pillow, no recorder), so the lesson's requests can be reproduced anywhere.

```python
import base64, io, math, struct, wave, zlib

def make_png(w, h):
    """A w x h RGB test picture (colour gradients over a checkerboard), written with the standard library only."""
    raw = bytearray()
    for y in range(h):
        raw.append(0)                                              # PNG filter type 0 at the start of each row
        for x in range(w):
            raw += bytes((x * 255 // max(w - 1, 1), y * 255 // max(h - 1, 1), 128 if (x // 16 + y // 16) % 2 else 40))
    def chunk(kind, data): return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b""))

def make_wav(seconds, rate=16000):
    """A mono 16-bit WAV file holding a 440 Hz tone."""
    frames = b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / rate))) for i in range(int(seconds * rate)))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(frames)
    return buf.getvalue()

def data_url(mime, payload): return f"data:{mime};base64," + base64.b64encode(payload).decode()
```

```python
import json
from media import make_png, make_wav, data_url           # media.py is the helper file shown just before this program

print(f"{'picture':<12}{'file bytes':>11}{'base64 chars':>14}{'ratio':>7}")
for w, h in ((64, 64), (512, 512), (1024, 768)):
    png = make_png(w, h); b64 = len(data_url("image/png", png).split(",", 1)[1])
    print(f"{w}x{h:<8}{len(png):>11,}{b64:>14,}{b64 / len(png):>7.3f}")

png = make_png(64, 64)
chat_message = {"role": "user", "content": [
    {"type": "text", "text": "What is in this picture?"},
    {"type": "image_url", "image_url": {"url": data_url("image/png", png), "detail": "low"}}]}
responses_item = {"role": "user", "content": [
    {"type": "input_text", "text": "What is in this picture?"},
    {"type": "input_image", "image_url": data_url("image/png", png), "detail": "low"}]}
show = lambda o: json.dumps(o)[:230] + " ..."
print("\nChat Completions part :", show(chat_message["content"][1]))
print("Responses part        :", show(responses_item["content"][1]))

print(f"\n{'audio (16 kHz mono, 16 bit)':<28}{'WAV bytes':>10}{'base64 chars':>14}")
for sec in (1, 10, 60):
    wav = make_wav(sec); print(f"{str(sec) + ' s':<28}{len(wav):>10,}{len(data_url('audio/wav', wav).split(',', 1)[1]):>14,}")
```

**Output:**

```text
picture      file bytes  base64 chars  ratio
64x64            8,333        11,112  1.333
512x512         119,288       159,052  1.333
1024x768         160,066       213,424  1.333

Chat Completions part : {"type": "image_url", "image_url": {"url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAgVElEQVR42hXZkfvyUBjG8SAIgiAIgiD4QhAEQTAIBsEkCAZBEASDQbDrugdBEARBEARJEARBEAyCYBAEg8EgCILBINn7e89fcD7nes5zrnM/hUKBYoFS ...
Responses part        : {"type": "input_image", "image_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAgVElEQVR42hXZkfvyUBjG8SAIgiAIgiD4QhAEQTAIBsEkCAZBEASDQbDrugdBEARBEARJEARBEAyCYBAEg8EgCILBINn7e89fcD7nes5zrnM/hUKBYoFSgXKBSo ...

audio (16 kHz mono, 16 bit)  WAV bytes  base64 chars
1 s                             32,044        42,728
10 s                           320,044       426,728
60 s                         1,920,044     2,560,060
```

The ratio column is exactly 1.333: base64 writes 4 characters for every 3 bytes, so an inline image or recording is a third larger on the wire than the file (the `data:` URL scheme of RFC 2397 adds only the short prefix). The second block prints the two part shapes side by side. Look at the nesting: Chat Completions wraps the URL in an `image_url` object with `url` and `detail` inside; the Responses part is flat, with `image_url` as a plain string beside `detail`. The audio rows show why long recordings become a problem quickly: a minute of uncompressed 16 kHz mono sound is 1,920,044 bytes, 2,560,060 characters inline.

### Program 3: what fits in the documented audio limits

```python
MiB, MB = 1024 ** 2, 10 ** 6
formats = {"WAV 16 kHz mono 16-bit": 16000 * 2, "WAV 44.1 kHz stereo 16-bit": 44100 * 2 * 2, "MP3 128 kbit/s (constant)": 128_000 // 8}   # bytes per second of the FILE

print("1. seconds of audio that fit one upload (speech-to-text: 'files can be up to 25 MB'; the guide does not say whether MB is 10^6 or 2^20 bytes):")
print(f"{'format':<30}{'bytes/s':>9}{'25 x 10^6':>12}{'25 x 2^20':>12}")
for name, bps in formats.items():
    print(f"{name:<30}{bps:>9,}{25 * MB / bps:>10,.0f} s{25 * MiB / bps:>10,.0f} s")

print("\n2. one 20-minute recording (the documented maximum for audio understanding) against the 64 MiB decoded limit per request:")
pcm = {"16 kHz mono 16-bit": 16000 * 2, "44.1 kHz stereo 16-bit": 44100 * 2 * 2}      # bytes per second once decoded to plain samples
for name, bps in pcm.items():
    size = bps * 1200
    print(f"  decoded as {name:<24}{size / MiB:>7.1f} MiB -> {'fits' if size <= 64 * MiB else 'EXCEEDS'}")
mp3 = 16_000 * 1200
print(f"  the same 20 minutes as MP3 128 kbit/s: {mp3 / MiB:.1f} MiB as a file (fits the 100 MiB upload limit), but if it decodes to 44.1 kHz stereo samples it is 201.9 MiB (my assumption: the guide does not say what it decodes to)")
print(f"  context tokens: 20 min x 600/min = {20 * 600:,}; for pricing, 20 min x 1,200/min = {20 * 1200:,} input tokens")
```

**Output:**

```text
1. seconds of audio that fit one upload (speech-to-text: 'files can be up to 25 MB'; the guide does not say whether MB is 10^6 or 2^20 bytes):
format                          bytes/s   25 x 10^6   25 x 2^20
WAV 16 kHz mono 16-bit           32,000       781 s       819 s
WAV 44.1 kHz stereo 16-bit      176,400       142 s       149 s
MP3 128 kbit/s (constant)        16,000     1,562 s     1,638 s

2. one 20-minute recording (the documented maximum for audio understanding) against the 64 MiB decoded limit per request:
  decoded as 16 kHz mono 16-bit         36.6 MiB -> fits
  decoded as 44.1 kHz stereo 16-bit    201.9 MiB -> EXCEEDS
  the same 20 minutes as MP3 128 kbit/s: 18.3 MiB as a file (fits the 100 MiB upload limit), but if it decodes to 44.1 kHz stereo samples it is 201.9 MiB (my assumption: the guide does not say what it decodes to)
  context tokens: 20 min x 600/min = 12,000; for pricing, 20 min x 1,200/min = 24,000 input tokens
```

The speech-to-text guide limits a file to 25 MB, and does not say whether MB means 10^6 or 2^20 bytes, so the table shows both. At 16 kHz mono (a fine format for speech) that is 13 minutes; at CD-quality stereo only about 2.4. The second block is the trap from the audio understanding guide, which says a compressed file can fit the upload limit and still exceed the decoded limit: a 20-minute MP3 is 18.3 MiB as a file, but 20 minutes of 44.1 kHz stereo samples is 201.9 MiB, over the 64 MiB limit per request. Which format the service decodes to is not stated, so the last line labels it an assumption. The token line uses the page's two figures: about 600 context tokens per minute, and 1,200 input tokens per minute for pricing.

---

## 5. Practical CLI Workflows: The SDK, a Stand-In, and Real Speech

> [!IMPORTANT]
> **Steps 1 and 2 come from a local stand-in that follows the documented shape, not from the provider.** It decodes the image and the recording it receives and reports what it found; it does not look at pictures or listen, and its "answers" prove nothing about what a real model says. No key is used. Steps 3 and 4 are real: Step 3 synthesises speech with Windows' own speech engine, and Step 4 transcribes it with an open-source model (Whisper, run locally through `faster-whisper`), not with an OpenAI model. Everything ran on 2026-12-26 with Python 3.13.14 on Windows 11, `openai` 3.76.1 and `faster-whisper` 1.2.1; its CPU, one run, and the printed seconds depend on what else the machine was doing.

### Step 1: the stand-in

It accepts the Chat Completions and Responses requests of this lesson, reads the PNG header for the image's size and the WAV header for the recording's length, and parses a multipart upload for the transcription endpoint. The shape of the `message.audio` object in its reply follows the audio-in-Chat-Completions guide (`data` and `transcript`); the content is made up.

```python
import base64, io, json, re, struct, threading, wave
from http.server import BaseHTTPRequestHandler, HTTPServer

LOG = []                                                   # every request the server received (body or a summary of it)

def describe_image(url):
    if not url.startswith("data:"): return "image by URL (not fetched by the stand-in)"
    head, b64 = url.split(",", 1); raw = base64.b64decode(b64)
    w, h = struct.unpack(">II", raw[16:24])                # the PNG header holds the width and height
    return f"{head.split(';')[0][5:]} {w}x{h}, {len(raw):,} bytes"

def describe_audio(b64):
    raw = base64.b64decode(b64); w = wave.open(io.BytesIO(raw))
    return f"wav {w.getframerate()} Hz, {w.getnchannels()} channel, {w.getnframes() / w.getframerate():.1f} s, {len(raw):,} bytes"

def seen(parts):
    out = []
    for p in parts:
        t = p["type"]
        if t == "image_url": out.append(f"image ({describe_image(p['image_url']['url'])}, detail {p['image_url'].get('detail', 'auto')})")
        elif t == "input_image": out.append(f"image ({describe_image(p['image_url'])}, detail {p.get('detail', 'auto')})")
        elif t == "input_audio" and "input_audio" in p: out.append(f"audio ({describe_audio(p['input_audio']['data'])}, format {p['input_audio']['format']})")
        elif t in ("text", "input_text"): out.append(f"text {p['text']!r}")
    return "; ".join(out)

def reply_chat(body):
    parts = body["messages"][-1]["content"]
    msg = {"role": "assistant", "content": "stand-in saw: " + seen(parts)}
    if "audio" in body.get("modalities", []):              # audio output: the documented message.audio object, with made-up content
        msg["audio"] = {"data": base64.b64encode(b"RIFF").decode(), "transcript": "stand-in transcript"}
    return 200, {"id": "chatcmpl-standin", "object": "chat.completion", "created": 0, "model": body["model"],
                 "choices": [{"index": 0, "message": msg, "finish_reason": "stop"}], "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}}

def reply_responses(body):
    text = "stand-in saw: " + seen(body["input"][-1]["content"])
    return 200, {"id": "resp_standin", "object": "response", "created_at": 0, "model": body["model"], "status": "completed", "error": None,
                 "output": [{"id": "msg_1", "type": "message", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": text, "annotations": []}]}],
                 "parallel_tool_calls": True, "tool_choice": "auto", "tools": []}

def reply_transcription(headers, raw):
    boundary = re.search(r"boundary=(.+)", headers["Content-Type"]).group(1).encode()
    fields = {}
    for part in raw.split(b"--" + boundary)[1:-1]:
        head, _, content = part.partition(b"\r\n\r\n")
        name = re.search(rb'name="([^"]+)"', head).group(1).decode(); fn = re.search(rb'filename="([^"]+)"', head)
        fields[name] = f"file {fn.group(1).decode()} ({len(content) - 2:,} bytes)" if fn else content[:-2].decode()
    LOG.append({"path": "/v1/audio/transcriptions", "content_type": headers["Content-Type"].split(";")[0], "fields": fields})
    return 200, {"text": "stand-in transcript"}

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/v1/audio/transcriptions": code, out = reply_transcription(self.headers, raw)
        else:
            body = json.loads(raw); LOG.append({"path": self.path, "body": body})
            code, out = {"/v1/chat/completions": reply_chat, "/v1/responses": reply_responses}[self.path](body)
        data = json.dumps(out).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

def start():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_port}/v1"
```

### Step 2: the SDK sends images and audio

```python
import json, openai
from media import make_png, make_wav, data_url
from standin import start, LOG

srv, base = start()
client = openai.OpenAI(base_url=base, api_key="not-used")
print("openai", openai.__version__)
png, wav = make_png(640, 480), make_wav(2)

r = client.chat.completions.create(model="any-model", messages=[{"role": "user", "content": [
    {"type": "text", "text": "Describe this."},
    {"type": "image_url", "image_url": {"url": data_url("image/png", png), "detail": "high"}}]}])
print("chat, image    ->", r.choices[0].message.content)

r = client.responses.create(model="any-model", input=[{"role": "user", "content": [
    {"type": "input_text", "text": "Describe this."},
    {"type": "input_image", "image_url": data_url("image/png", png), "detail": "low"}]}])
print("responses      ->", r.output[0].content[0].text)

r = client.chat.completions.create(model="any-model", modalities=["text", "audio"], audio={"voice": "alloy", "format": "wav"},
    messages=[{"role": "user", "content": [{"type": "input_audio", "input_audio": {"data": __import__("base64").b64encode(wav).decode(), "format": "wav"}}]}])
m = r.choices[0].message
print("chat, audio in ->", m.content)
print("   request keys:", sorted(k for k in LOG[-1]["body"] if k != "messages"), "| the reply's message.audio holds:", sorted(m.audio.model_dump(exclude_none=True)))

t = client.audio.transcriptions.create(model="any-model", file=("speech.wav", wav, "audio/wav"))
print("\ntranscription  ->", t.text)
print("   the SDK sent", LOG[-1]["content_type"], "with fields", LOG[-1]["fields"])
srv.shutdown()
```

**Output** (from the stand-in, not from the provider):

```text
openai 3.76.1
chat, image    -> stand-in saw: text 'Describe this.'; image (image/png 640x480, 130,608 bytes, detail high)
responses      -> stand-in saw: text 'Describe this.'; image (image/png 640x480, 130,608 bytes, detail low)
chat, audio in -> stand-in saw: audio (wav 16000 Hz, 1 channel, 2.0 s, 64,044 bytes, format wav)
   request keys: ['audio', 'modalities', 'model'] | the reply's message.audio holds: ['data', 'transcript']

transcription  -> stand-in transcript
   the SDK sent multipart/form-data with fields {'model': 'any-model', 'file': 'file speech.wav (64,044 bytes)'}
```

The stand-in found a 640 x 480 PNG of 130,608 bytes in both APIs, with the `detail` the program set. For audio in Chat Completions the request carried `modalities` and `audio` besides the messages (the keys printed are the request's top-level ones), and the reply object holds `data` and `transcript`, as the guide's examples read them. The last two lines are the interesting ones for a backend: the transcription endpoint is not JSON. The SDK sent `multipart/form-data` with a `model` field and a `file` field of 64,044 bytes, which means your gateway or proxy must pass multipart bodies and its body-size limit applies to the raw file, not to a base64 string.

### Step 3: make a real recording

A real speech recording needs a real voice. Windows includes a text-to-speech engine, and PowerShell can drive it. This writes a file on this machine; nothing is sent anywhere.

```powershell
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | ForEach-Object { "voice: " + $_.VoiceInfo.Name + " (" + $_.VoiceInfo.Culture + ")" }
$s.SetOutputToWaveFile("$PWD\speech.wav")
$s.Speak("Order eight eight two one shipped on Monday. Please call us if it has not arrived by Friday.")
$s.Dispose()
"speech.wav: " + (Get-Item speech.wav).Length + " bytes"
```

**Output:**

```text
voice: Microsoft David Desktop (en-US)
voice: Microsoft Zira Desktop (en-US)
speech.wav: 281568 bytes
```

The file is 281,568 bytes. The format is the engine's default: 22,050 Hz, mono, 16-bit, which is 44,100 bytes per second, so 6.38 seconds.

### Step 4: transcribe it, and split it badly

Whisper-family models expect 16 kHz mono samples, so the program resamples first. It then transcribes the whole file with two model sizes, and also cuts the audio in two at a fixed time, as a naive chunker would, and transcribes the halves separately. The guide advises against this: "Avoid splitting in the middle of a sentence, which can remove context and reduce accuracy." (Its limits are for OpenAI's service; this model is an open one running here, so the demonstration is of the principle, not of the service.)

```python
import time, wave, numpy as np, faster_whisper
from scipy.signal import resample_poly
from faster_whisper import WhisperModel

w = wave.open("speech.wav")
pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype("float32") / 32768
audio = resample_poly(pcm, 16000, w.getframerate()).astype("float32")          # these models expect 16 kHz mono floats
print("faster-whisper", faster_whisper.__version__, "| file:", w.getframerate(), "Hz,", w.getnchannels(), "channel,", w.getsampwidth() * 8, "bit,", f"{len(pcm) / w.getframerate():.2f} s,", f"{w.getnframes() * 2:,} bytes of samples")

def transcribe(model, x): return " ".join(s.text.strip() for s in model.transcribe(x, language="en", beam_size=1)[0])
for size in ("tiny", "base"):
    m = WhisperModel(size, device="cpu", compute_type="int8"); t0 = time.time(); text = transcribe(m, audio); dt = time.time() - t0
    print(f"\n{size}: {dt:.1f} s for {len(audio) / 16000:.2f} s of audio (about {len(audio) / 16000 / dt:.1f}x real time)\n  whole file: {text}")
    for cut_s in (2.0, 3.4):                                                   # split into two files at a fixed time, as a naive chunker would
        k = int(cut_s * 16000); print(f"  cut at {cut_s} s: {transcribe(m, audio[:k])!r} + {transcribe(m, audio[k:])!r}")
```

**Output** (real run, open `tiny` and `base` Whisper models, int8 on this CPU):

```text
faster-whisper 1.2.1 | file: 22050 Hz, 1 channel, 16 bit, 6.38 s, 281,522 bytes of samples

tiny: 1.6 s for 6.38 s of audio (about 4.1x real time)
  whole file: Order 8-8-2-1 shipped on Monday. Please call us if it has not arrived by Friday.
  cut at 2.0 s: 'Order 880 to one ship on Monday.' + 'Please call us if it has not arrived by Friday.'
  cut at 3.4 s: 'Order 882 One Shipped On Monday. Please.' + 'call us if it has not arrived by Friday.'

base: 3.0 s for 6.38 s of audio (about 2.1x real time)
  whole file: Order 8-821 shipped on Monday. Please call us if it has not arrived by Friday.
  cut at 2.0 s: 'Order 8821 shipped on Monday.' + 'Please call us if it has not arrived by Friday.'
  cut at 3.4 s: 'Order 8821 shipped on Monday. Please' + 'call us if it has not arrived by Friday.'
```

Three readings. **Whole file:** both models get the sentence essentially right, but not identically: the digits come out as `8-8-2-1` (tiny) and `8-821` (base), the same spoken number written two ways, which is why a transcript that must feed a lookup needs normalising. **Cut at 2.0 seconds**, which falls before "Please", the first half holds the first sentence: the tiny model wrote `880 to one ship` for the order number it had written as `8-8-2-1` on the whole file, and the base model wrote `8821`. The same sound, given as a shorter clip, was transcribed differently; I did not investigate why. **Cut at 3.4 seconds**, in the middle of "Please call us", both models split the sentence: the first half ends with `Please` and the second begins with `call us`, a break that a downstream step reading either half alone would misunderstand, and the tiny model also turned the digits into `882`. The lesson of the cut is small but concrete: choose cut points at pauses, overlap the chunks slightly, and join the text, instead of cutting at a fixed second.

---

## 6. Going Deeper

**Images in detail.** The image guide (read 2026-12-26) lists the accepted formats as PNG, JPEG, WEBP and non-animated GIF, and the limits as up to 512 MB total payload per request, up to 1,500 images per request and up to 30,000 patches per image after resizing, with a larger image rejected rather than resized. The `detail` setting has four documented values: `low` (coarse understanding, a fixed token count for some models), `high` (standard high fidelity), `original` (for large, dense or spatially sensitive images such as OCR, small-object detection or computer use, supported only by some models) and `auto` (the model's default, which is also the default setting in both APIs). The guide's limitations list is worth reading before you promise a feature: it names small text, rotated or upside-down text, poor results on non-Latin text such as Japanese or Korean, graphs where line styles or colours matter, precise spatial localisation (chess positions are its example), panoramic and fisheye images, approximate object counts, and unsuitability for specialised medical images. The guide also says the model does not process original file names or metadata and may resize images before analysis.

**How an image reaches the model.** There are three transports in the guide: a fully qualified URL, a base64 data URL, and a `file_id` from the Files API with `purpose` set to `vision` (Responses). A URL keeps the request small but makes the provider fetch it, so an address on your private network cannot work; a data URL is self-contained and a third bigger; a file id is uploaded once and reused. The page does not say whether token cost or limits differ between URL and base64 input, so do not assume they do.

**Audio understanding versus a transcript.** A transcript throws away everything that is not words (tone, pauses, who spoke when) but gives you text you can store, search and diff. A model that listens can answer a question about the recording, at the price of tokens: the guide's figures are about 600 context tokens per minute and 1,200 input tokens per minute for pricing (the page says so for its one supported model; other models may differ). For a 20-minute recording that is 12,000 context tokens, a quantity you can compare with the same recording as a transcript of about 3,000 words if the speaker talks at 150 words a minute (an assumed pace). The speech-to-text guide documents `response_format` values such as `diarized_json` (segments with `speaker`, `start`, `end`, for one named model) and `verbose_json` with word timestamps for the older `whisper-1`, which the page lists as deprecated with a shutdown date of February 26, 2027. Because these model names and dates are exactly what changes, open the page before you build on one.

**Audio in a chat.** The Chat Completions route is for a voice conversation: you put `audio` in `modalities`, send an `input_audio` part with base64 `data` and a `format`, and ask for an `audio` output with a `voice` and `format`. The reply's `message.audio` holds the base64 `data` and a `transcript`. The page I read names one audio model and gives only `alloy` and `wav` as example values; it states no limits and no token rates, and says to use the Responses API's audio understanding for text answers about a recording.

**Privacy and cost hygiene.** Images and audio often contain more than you intend (faces, addresses, background speech, location metadata in a photo). The image guide says metadata is not processed by the model, but your own storage and logs still keep it; strip what you do not need before storing, log the part types and sizes rather than the bytes, and remember that a base64 payload in a request log is also a copy of the file.

**Other providers.** Anthropic and Google accept images and, for Google, audio and video as typed parts too, with their own part names and limits; Modules 10 and 11 read them from their documentation. Do not copy a part shape between providers.

---

## 7. Hands-On Lab: Estimate, Build, Split

**Goal.** By the end you will have estimated image costs by two rules, built the parts of a multimodal request, planned an audio upload against the limits, and heard (read) what a bad split does to a sentence.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `openai` in a virtual environment and the stand-in of Section 5. Step 5 needs `faster-whisper`, `scipy` and `numpy`, a model download of up to a few hundred MB, and a Windows machine for the synthetic voice (or any short speech recording of your own).

### Step 1: estimate a screenshot

Run Program 1 and add your own screen size (for example 1920 x 1080). Which rule makes it cheaper, and what is `detail: "low"` for the tile rule? (For 1920 x 1080 the tile rule gives 1,105 tokens and the 1.2-multiplier patch rule 2,448.)

### Step 2: estimate by hand, then check

Before running, work out the tile-based cost (85 base, 170 per tile) of a 1500 x 1000 image by the four steps of the guide. Then run it.

<details>
<summary>Answer</summary>

Step 1: it already fits 2048 x 2048. Step 2: the shortest side, 1000, is over 768, so scale it to 768 and round the other side down: 1500 x (768/1000) = 1152 x 768. Step 3: ceil(1152/512) = 3 columns, ceil(768/512) = 2 rows, so 6 tiles. Step 4: 85 + 6 x 170 = 1,105 tokens. Under `low` the cost would be the 85 base tokens only.
</details>

### Step 3: plan an upload

Run Program 3 with your own format, for example Opus at 32 kbit/s (4,000 bytes per second). How long a recording fits in 25 MB?

### Step 4: read the multipart upload

Run the SDK program. Change the file name in the transcription call to `"call.mp3"` while leaving the bytes as WAV. What does the stand-in report, and what would a strict server do?

### Step 5: cut a recording

Run the speech program with a cut at a time of your choice, and find a cut that does not break a word. Then cut at a pause, found by looking for the quietest 200 milliseconds in `audio`.

### Change one thing and predict

In Program 1, change the patch budget in `patch_tokens` from 2,500 to 1,000 and predict the token count of a 1024 x 1024 image.

<details>
<summary>Answer</summary>

A 1024 x 1024 image needs 32 x 32 = 1,024 patches, which is over a budget of 1,000, so it is shrunk: the shrink factor is sqrt(1024 x 1000 / 1,048,576), about 0.988, then adjusted so that the integer pixel dimensions stay within the budget; the result is 992 x 992, which is 31 x 31 = 961 patches, so ceil(961 x 1.2) = 1,154 tokens, against 1,229 at the old budget. A tighter patch budget buys a cheaper image with slightly less detail, which is the trade the budget exists to make.
</details>

### Stretch

Build a function that decides, for a given image size and model family, whether a downscale before upload changes the token cost at all, and use it to avoid resizing images that are already under the cap. No solution is given.

### What you should have noticed

The expensive mistakes here are arithmetic mistakes: assuming one pricing rule for every model family, or forgetting that a compressed file expands when decoded. All of it is computable before the first request, and the request builders, the size planners and the splitting rule can be tested without a key.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The image bill is higher than expected.</b></summary>

**Situation.** A feature that sends one photo per request costs far more per call than the team estimated from a blog post.

**Question.** What do you check?

**Answer.** Which model family you call and which rule applies to it: the same 4032 x 3024 photo is 765 tokens under one rule and 2,942 under another (Program 1). Check `detail` (the default is `auto`), count images per request, and read the `usage` block of a real response against Program 1's estimate for the same size. A pass is an estimate within a few percent of the billed input tokens minus your text tokens; a fail means you are applying the wrong rule or sending more images than you think.
</details>

<details>
<summary><b>Checkpoint 2: Uploads of recordings fail only for some users.</b></summary>

**Situation.** Voice notes upload fine in testing, but a few users' longer recordings are rejected.

**Question.** What do you check?

**Answer.** The size and duration limits against the user's format, not just the length: 25 MB for a transcription file, and for audio understanding 20 minutes, 100 MiB uploaded or 50 MiB inline, and 64 MiB decoded per request (the guide names an `audio_too_large` error for the decoded limit). An uncompressed CD-quality stereo file reaches 25 MB in under 3 minutes (Program 3). The fix is on your side: downmix to mono, resample to 16 kHz, compress, or chunk at pauses. A pass is a pre-flight check that predicts the rejection before the upload.
</details>

<details>
<summary><b>Checkpoint 3: A chunked transcript has broken sentences.</b></summary>

**Situation.** A long recording is split into fixed 10-minute pieces, and the joined transcript has odd breaks and wrong numbers near the joins.

**Question.** What do you check and change?

**Answer.** Look at the text around every join: Step 4 showed `Please` and `call us` on different sides of a 3.4 second cut, and a number mangled when only the start of a sentence was heard. Cut at silences instead of fixed times, overlap the pieces by a few seconds and drop the duplicated words when joining, and keep the speaker context. A pass is a test with a recording whose known transcript you compare word by word, not by eye.
</details>

---

## Key takeaways

- **How is a multimodal message built?** As an array of typed parts: text, image and audio parts, with `image_url` nested in Chat Completions and flat in Responses.
- **How are image tokens computed?** By a model-family rule: tile-based (fit 2048, shortest side 768, count 512 px tiles, base plus tiles times per-tile tokens) or patch-based (32 px patches, a patch budget, a multiplier); the same 4032 x 3024 photo is 765 or 2,942 tokens.
- **Does a bigger photo cost more?** Not beyond the cap: a 48-megapixel photo costs the same 765 tokens as the 12-megapixel one under the tile rule, and 2,942 under the patch rule.
- **What is `detail`?** `low`, `high`, `original` or `auto` (the default); under the tile rule `low` costs the base tokens only (85).
- **What limits apply to a transcription upload?** Files up to 25 MB in listed formats, which is about 13 minutes of 16 kHz mono WAV but under 3 minutes of CD-quality stereo.
- **Why can a short-looking file still be rejected?** A compressed file can fit the upload limit and exceed the 64 MiB decoded limit; 20 minutes of 44.1 kHz stereo samples is 201.9 MiB.
- **How much is audio in tokens?** About 600 context tokens per minute and 1,200 input tokens per minute for pricing, on the one model that page names.
- **Where should you cut a recording?** At a pause, never at a fixed second: a 3.4 second cut put `Please` and `call us` in different files.

## Glossary: terms in one line

- **content part**: one typed piece of a message, such as text, an image or audio.
- **data URL**: a `data:` address that carries the file itself as base64 text (RFC 2397).
- **detail**: the setting that controls how much resolution a model uses for an image.
- **tile**: a 512 px square of the resized image in tile-based token counting.
- **patch**: a 32 px square of the image in patch-based token counting.
- **patch budget**: the maximum number of patches before an image is shrunk.
- **multipart/form-data**: the HTTP body format used to upload a file together with form fields.
- **transcription**: converting speech to text with a speech-to-text model.
- **decoded size**: the size of audio after it is expanded to raw samples, which can far exceed the file size.
- **stand-in**: a local program that answers in a provider's documented shape, used to run client code without a key.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision) - parts, formats, limits, `detail`, tile and patch token rules, limitations.
- [OpenAI audio understanding guide](https://developers.openai.com/api/docs/guides/audio-understanding) - the Responses `input_audio` part, formats, 20-minute, 100 MiB, 50 MiB and 64 MiB limits, token figures.
- [OpenAI audio in Chat Completions guide](https://developers.openai.com/api/docs/guides/audio-chat-completions) - `input_audio`, `modalities`, `audio` output, `message.audio`.
- [OpenAI speech-to-text guide](https://developers.openai.com/api/docs/guides/speech-to-text) - `/v1/audio/transcriptions`, formats, the 25 MB limit, chunking advice, model status.
- [RFC 2397: The "data" URL scheme](https://www.rfc-editor.org/rfc/rfc2397) - the syntax of data URLs.
- Software: `openai` 3.76.1, `faster-whisper` 1.2.1 (Whisper `tiny` and `base` models, int8), `scipy`, `numpy`; speech made with Windows' System.Speech engine.

---

## Next

Continue to **[Module 10: The Anthropic Claude API](../10-the-anthropic-claude-api/README.md)**, the first of two modules on other providers' APIs.
