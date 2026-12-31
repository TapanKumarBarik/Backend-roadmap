# Design a Voice Agent

**Track 28: AI System Design Case Studies · Lesson 5 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Human conversation tolerates ~500–800 ms of turn latency, not 3 seconds.** A voice agent must stream every stage—Voice Activity Detection (VAD), Automatic Speech Recognition (ASR), LLM token generation, and Text-to-Speech (TTS)—rather than waiting for full-sentence completion.
> 2. **Every millisecond in the speech-to-speech budget is accounted for.** `VAD endpointing (~180 ms) + streaming ASR (~140 ms) + LLM TTFT (~220 ms) + TTS first audio (~130 ms) + network (~70 ms) = ~740 ms`—leave zero room for blocking tool calls on the hot path.
> 3. **Barge-in (interruption) is mandatory for natural turn-taking.** When the user starts speaking mid-sentence, the controller must immediately cancel active TTS synthesis, flush the client audio buffer, and transition back to listening.
> 4. **Design for noisy audio and unrecoverable turns.** Use confidence-based reprompts on the first ASR miss, then deterministically hand off to a human agent (with full transcript) after 2 consecutive low-confidence turns or a tool failure.
> 5. **Keep voice responses concise and speakable.** Strip Markdown, URLs, and tables; chunk LLM output by sentence/clause boundaries so TTS starts speaking on the first clause.

> [!key]
> A voice agent is a real-time streaming state machine with an 800 ms latency budget—if any stage blocks on full completion, the conversation feels broken.

<!-- play: genai-api-stream -->

---

## Why this matters

Text chatbots can get away with a 2.5-second pause before replying. In a phone or voice interface, a 2.5-second silence makes the caller think the line dropped—so they say *"Hello?"* right as the bot finally starts talking, causing an awkward collision.

Building a production voice agent requires mastering three real-time systems challenges:
- **Latency budget from speech to speech:** Pipelining VAD, streaming ASR, LLM TTFT, and streaming TTS under ~800 ms.
- **Turn-taking and interruptions (barge-in):** Detecting end-of-turn without cutting off natural pauses, and cancelling in-flight audio immediately when the user interrupts.
- **Fallbacks and handoff to a person:** Recovering gracefully from background noise, ASR misrecognition, or SLA breaches via SIP/PSTN warm transfer.

---

## How it works

### 1. Streaming Speech-to-Speech Pipeline

Instead of waiting for the whole utterance at each hop, audio frames and text tokens flow continuously over WebRTC/WebSockets:

```mermaid
flowchart LR
    MIC["User Audio (WebRTC / SIP)"] --> VAD["VAD & Endpointing (~180 ms)"]
    VAD -->|"Speech frames"| ASR["Streaming ASR (~140 ms)"]
    VAD -->|"Barge-in detected"| CANCEL["Cancel TTS & Flush Buffer"]
    ASR -->|"Transcript"| LLM["Streaming LLM (TTFT ~220 ms)"]
    LLM -->|"Clause chunks"| TTS["Streaming TTS (~130 ms)"]
    TTS -->|"Audio frames"| SPK["Caller Speaker"]
```

### 2. Turn-Taking, Barge-In & Handoff State Machine

```mermaid
stateDiagram-v2
    [*] --> Listening
    Listening --> Processing : "VAD end-of-turn + ASR final"
    Processing --> Speaking : "First TTS audio chunk"
    Speaking --> Listening : "Playback complete"
    Speaking --> Listening : "Barge-in -> cancel TTS & flush"
    Processing --> HumanHandoff : "2 consecutive low-conf ASR turns"
    Speaking --> HumanHandoff : "User asks for human / tool fail"
```

### 3. Voice Architecture Trade-Off Matrix

| Architecture Option | End-to-End Latency | Control & Observability | Cost / Minute | Best Use Case |
|---|---|---|---|---|
| **Cascaded Streaming (VAD + ASR + LLM + TTS)** | **~650–850 ms** | **High** (swap ASR/LLM/TTS independently, inspect transcripts, enforce tool gates) | **~\$0.04–\$0.08/min** | Production support, booking, and regulated workflows |
| **Native Speech-to-Speech Model** | **~350–550 ms** | **Lower** (harder to run deterministic text guardrails before audio plays) | **~\$0.15–\$0.30/min** | Low-latency conversational companions, prosody-heavy tasks |
| **Non-Streaming Batch Pipeline** | **2,500–4,500 ms** | High | ~\$0.03/min | Unusable for live calls; only suitable for async voice notes |

### 4. Back-of-the-Envelope Latency & Cost Math

Assume a **cascaded streaming voice agent** handling `10,000` calls/day, averaging `4` minutes per call (`40,000` call-minutes/day = `1.2M` minutes/month):

- **Speech-to-speech latency budget (target <= 800 ms):**
  - Network round-trip (WebRTC edge): `70 ms`
  - VAD endpointing silence threshold: `180 ms`
  - Streaming ASR finalization: `140 ms`
  - LLM Time-to-First-Token (TTFT): `220 ms`
  - Streaming TTS first-audio-byte: `130 ms`
  - **Total:** $70 + 180 + 140 + 220 + 130 = \mathbf{740\text{ ms}}$ (60 ms headroom under 800 ms SLA).
- **Concurrency sizing:**
  - `40,000` min/day = `667` call-hours/day. Over 10 peak business hours, average concurrent calls $\approx 67$; with 2.5x peak burst, provision for **~170 concurrent WebSocket/WebRTC sessions**.
- **Monthly unit cost (per minute of cascaded voice):**
  - Streaming ASR: ~\$0.006/min
  - Fast LLM (~1,500 input + 200 output tokens/min): ~\$0.004/min
  - Streaming TTS (~750 chars/min): ~\$0.035/min
  - Telephony/WebRTC transport: ~\$0.010/min
  - **Total:** **~\$0.055/min** (~66,000/month for 1.2M minutes, vs ~\$0.80–\$1.20/min for live call-center staffing).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Politeness Deadlock**
>
> **Assumptions:** A clinic deploys a voice appointment-scheduling bot using a 700 ms VAD silence threshold and non-streaming TTS (waiting for the full LLM response before synthesizing audio).
>
> **Failure:** Callers pause briefly mid-address (*"124 Main Street..."*), triggering premature endpointing, then wait 2.8 seconds for the bot to reply. When the bot finally speaks a long paragraph, callers try to interrupt (*"Wait, I said Tuesday"*), but TTS has no barge-in cancellation—so the bot talks over the caller for 8 seconds.
>
> **Root Cause:** Blocking TTS synthesis inflated latency to ~3 s, and missing barge-in cancellation prevented natural turn-taking.
>
> **Remediation:** Switch to clause-level streaming TTS (first audio at 130 ms), tune semantic/VAD endpointing (~180 ms + turn-completion check), and wire VAD speech-start events to immediately cancel in-flight TTS streams.

---

## Build it step by step

Let's implement a pure-Python **Streaming Voice Agent Latency, Barge-In, and Handoff Controller** (`lesson04_voice_pipeline.py`). It tracks end-to-end turn latency against an 800 ms SLA, cancels active TTS on barge-in, and escalates to a human agent after two consecutive low-confidence ASR turns.

```python
"""Lesson 04: Streaming Voice Agent Latency Budget, Barge-In, and Handoff Simulator."""
from dataclasses import dataclass


@dataclass(frozen=True)
class VoiceTurn:
    turn_id: int
    vad_ms: int
    asr_ms: int
    llm_ttft_ms: int
    tts_first_audio_ms: int
    network_ms: int
    asr_confidence: float
    user_barged_in: bool


@dataclass(frozen=True)
class TurnResult:
    turn_id: int
    total_latency_ms: int
    within_sla: bool
    tts_cancelled: bool
    action: str  # "SPEAK", "CANCEL_AND_LISTEN", "HANDOFF_HUMAN"


class VoiceAgentController:
    def __init__(self, sla_ms: int = 800, min_asr_confidence: float = 0.70, max_consecutive_failures: int = 2) -> None:
        self.sla_ms = sla_ms
        self.min_asr_confidence = min_asr_confidence
        self.max_consecutive_failures = max_consecutive_failures
        self.consecutive_asr_failures = 0

    def process_turn(self, turn: VoiceTurn) -> TurnResult:
        total_ms = turn.vad_ms + turn.asr_ms + turn.llm_ttft_ms + turn.tts_first_audio_ms + turn.network_ms
        within_sla = total_ms <= self.sla_ms

        if turn.asr_confidence < self.min_asr_confidence:
            self.consecutive_asr_failures += 1
        else:
            self.consecutive_asr_failures = 0

        if self.consecutive_asr_failures >= self.max_consecutive_failures:
            return TurnResult(turn.turn_id, total_ms, within_sla, True, "HANDOFF_HUMAN")

        if turn.user_barged_in:
            return TurnResult(turn.turn_id, total_ms, within_sla, True, "CANCEL_AND_LISTEN")

        return TurnResult(turn.turn_id, total_ms, within_sla, False, "SPEAK")


def run_tests() -> None:
    ctrl = VoiceAgentController(sla_ms=800)
    r1 = ctrl.process_turn(VoiceTurn(1, 180, 140, 220, 130, 70, 0.94, False))
    assert r1.total_latency_ms == 740 and r1.within_sla and r1.action == "SPEAK"

    r2 = ctrl.process_turn(VoiceTurn(2, 180, 140, 240, 130, 70, 0.91, True))
    assert r2.tts_cancelled is True and r2.action == "CANCEL_AND_LISTEN"

    r3 = ctrl.process_turn(VoiceTurn(3, 200, 180, 250, 140, 80, 0.55, False))
    assert r3.action == "SPEAK" and r3.within_sla is False  # first low-conf turn asks/retries
    r4 = ctrl.process_turn(VoiceTurn(4, 200, 180, 250, 140, 80, 0.52, False))
    assert r4.action == "HANDOFF_HUMAN"  # second consecutive low-conf turn triggers handoff


if __name__ == "__main__":
    run_tests()
    ctrl = VoiceAgentController(sla_ms=800)
    turns = [
        VoiceTurn(1, 180, 140, 220, 130, 70, 0.94, False),
        VoiceTurn(2, 180, 140, 240, 130, 70, 0.91, True),
        VoiceTurn(3, 200, 180, 250, 140, 80, 0.55, False),
        VoiceTurn(4, 200, 180, 250, 140, 80, 0.52, False),
    ]
    for t in turns:
        res = ctrl.process_turn(t)
        print(
            f"Turn {res.turn_id} | latency={res.total_latency_ms}ms (sla_ok={res.within_sla}) "
            f"| tts_cancelled={res.tts_cancelled} | action={res.action}"
        )
    print("All unit tests passed.")
```

Observed output:

```text
Turn 1 | latency=740ms (sla_ok=True) | tts_cancelled=False | action=SPEAK
Turn 2 | latency=760ms (sla_ok=True) | tts_cancelled=True | action=CANCEL_AND_LISTEN
Turn 3 | latency=850ms (sla_ok=False) | tts_cancelled=False | action=SPEAK
Turn 4 | latency=850ms (sla_ok=False) | tts_cancelled=True | action=HANDOFF_HUMAN
All unit tests passed.
```

---

## Common mistakes and debugging

- **Waiting for full LLM generation before calling TTS:** Adds 1.5–3.0 s of dead air. *Fix:* Stream LLM tokens and flush to TTS on clause/sentence punctuation boundaries.
- **No barge-in cancellation:** If the user interrupts and the bot keeps playing buffered audio, conversation breaks down. *Fix:* Hook VAD speech-start to an immediate `cancel_tts` + client audio-buffer flush signal.
- **Ignoring TTS cost dominance:** In cascaded voice agents, TTS often costs 5x–10x more per minute than the LLM. *Fix:* Keep responses concise (1–2 spoken sentences) and cache static greetings/acknowledgments.
- **Infinite "Sorry, I didn't catch that" loops:** Repeating reprompts in noisy environments frustrates callers. *Fix:* Cap consecutive low-confidence ASR turns at 2 and trigger a warm SIP/PSTN transfer to a human with the transcript.
- **Using Markdown or URLs in voice output:** TTS will literally read *"asterisk asterisk https colon slash slash..."* aloud. *Fix:* Add a spoken-text normalizer that strips Markdown and formats numbers/dates for speech.

---

## Interview practice

<details>
<summary><strong>1. Break down the ~800 ms speech-to-speech latency budget in a cascaded voice agent.</strong></summary>

Typical allocation: network edge (~70 ms) + VAD endpointing (~180 ms) + streaming ASR finalization (~140 ms) + LLM TTFT (~220 ms) + streaming TTS first-audio-byte (~130 ms) = **~740 ms**. Exceeding 1,000 ms causes noticeable conversational awkwardness.
</details>

<details>
<summary><strong>2. How does barge-in work end-to-end?</strong></summary>

While the agent is in the `Speaking` state, the client/edge continues running VAD on the user's microphone. As soon as sustained user speech is detected (ignoring brief echo/clicks via acoustic echo cancellation), the controller cancels the active TTS stream, clears the playback jitter buffer, truncates the assistant's unspoken transcript in conversation history, and switches to `Listening`.
</details>

<details>
<summary><strong>3. When would you choose a cascaded pipeline (ASR -> LLM -> TTS) over a native speech-to-speech model?</strong></summary>

Choose cascaded when you need strict deterministic guardrails on text before speaking, custom domain vocabulary in ASR, lower per-minute cost, or easy swapping of models. Choose native speech-to-speech when ultra-low latency (<500 ms) and emotional prosody matter most.
</details>

<details>
<summary><strong>4. How do you handle slow backend tool calls (e.g., a 2-second CRM lookup) during a live voice call?</strong></summary>

Never leave 2 seconds of dead silence. Immediately play a cached low-latency filler phrase (*"Let me check that order for you..."*) while the tool executes asynchronously, or stream partial acknowledgment.
</details>

<details>
<summary><strong>5. What happens if a caller speaks in a noisy environment and ASR confidence stays low?</strong></summary>

On the first low-confidence turn, ask a targeted clarifying question (*"Sorry, could you repeat your 5-digit zip code?"*). On the second consecutive failure, trigger a warm handoff to a human agent with the partial transcript and caller metadata so they don't start from zero.
</details>

<details>
<summary><strong>6. Why is WebRTC generally preferred over plain HTTP polling or unbuffered TCP for voice transport?</strong></summary>

WebRTC runs over UDP with built-in acoustic echo cancellation (AEC), jitter buffers, and adaptive bitrate, avoiding head-of-line blocking that causes multi-second audio stalls on lossy mobile networks.
</details>

---

> [!cheatsheet] Voice Agent — Quick Reference
> ### 1. Latency Budget (< 800 ms Target)
> `VAD (~180ms) + ASR (~140ms) + LLM TTFT (~220ms) + TTS 1st byte (~130ms) + Net (~70ms) = ~740ms`
>
> ### 2. Real-Time State Rules
> - **Barge-in:** Cancel TTS + flush audio buffer + truncate unspoken history.
> - **Tool latency:** Play cached filler audio if tool > 400 ms.
> - **Fallback:** 2 consecutive low-confidence ASR turns -> warm human handoff.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Voice Agent Quiz](/practice/quiz/genai-28-04-design-a-voice-agent/).

<details>
<summary><strong>1. Why must LLM output be streamed at clause/sentence boundaries into TTS?</strong></summary>

Waiting for the full LLM response before starting TTS adds seconds of silence; clause-level streaming lets TTS produce first audio in ~130 ms after TTFT.
</details>

<details>
<summary><strong>2. What should happen immediately when VAD detects the user speaking while the agent is talking?</strong></summary>

Cancel the active TTS generation, flush the client audio playback buffer, and transition the state machine back to listening (barge-in).
</details>

<details>
<summary><strong>3. True or False: In a cascaded voice agent, the LLM is usually the most expensive component per minute.</strong></summary>

False. Streaming TTS typically accounts for the largest share of per-minute cost (~60%+), making concise spoken responses critical for unit economics.
</details>

<details>
<summary><strong>4. Why is WebRTC preferred over standard HTTP request/response for live voice?</strong></summary>

WebRTC provides low-latency bidirectional UDP media streaming, built-in echo cancellation, and avoids TCP head-of-line blocking.
</details>

<details>
<summary><strong>5. How should a voice agent handle a 2-second database lookup?</strong></summary>

Emit a short cached filler acknowledgment (*"One moment while I check that..."*) so the caller hears immediate feedback while the async tool call completes.
</details>

<details>
<summary><strong>6. What is the purpose of capping consecutive low-confidence ASR turns (e.g., at 2)?</strong></summary>

It prevents frustrating infinite reprompt loops by deterministically escalating the call to a human agent with the conversation context.
</details>

---

## References

- [WebRTC Architecture Overview](https://webrtc.org/getting-started/overview) — low-latency real-time audio transport and echo cancellation.
- [Deepgram: Streaming Speech-to-Text Latency](https://developers.deepgram.com/docs/streaming) — endpointing, interim results, and real-time ASR pipelines.
- [OpenAI Realtime & Voice Agents Guide](https://platform.openai.com/docs/guides/realtime) — turn detection, barge-in, and speech-to-speech trade-offs.

---

## Summary

Designing a voice agent is an exercise in strict real-time latency budgeting and state-machine engineering. By streaming every hop (VAD, ASR, LLM, TTS) under ~800 ms, supporting instant barge-in cancellation, keeping spoken output concise, and falling back deterministically to human agents on repeated ASR failures, you deliver natural, reliable voice conversations.

---

Previous: [Design a Code-Review Assistant](../03-design-a-code-review-assistant/README.md) · Next: [Capstone: Write a Design Document for an AI Feature](../05-capstone-write-a-design-document-for-an-ai-feature/README.md) · Track overview: [Track: AI System Design Case Studies and the Design Document](../README.md)
