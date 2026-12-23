# What Is Generative AI (and What It Isn't)

> **Difficulty**: Beginner-Intermediate | **Estimated Time**: 30m | **Hands-On**: Core Mental Models

> [!TIP]
> **The Golden Rule of Generative AI:**
> **A language model is a machine that assigns a probability to every possible next token, and a generation is a chain of draws from those probabilities. It is not a database lookup and it is not a calculator.** The training objective rewards text that fits the training text; it does not check a claim against the world. A fluent sentence is therefore not evidence that the sentence is true: anchor what matters with retrieval, schema validators and deterministic tests.

---

## 1. Visual Mental Models: The Autoregressive Generation Engine

Classic software is deterministic: given an input $x$ and an algorithm $f$, the output $y = f(x)$ is the same every time.

Generative AI adds **probabilistic sequence synthesis**. Given a sequence of tokens, the model computes a probability distribution over its whole fixed vocabulary $\mathcal{V}$ (from about 32,000 entries for LLaMA 1 and 2 to about 200,000 for `o200k_base`; Lesson 07 of the tokens track measured them) and a token is drawn from it:

$$P(w_{t} \mid w_1, w_2, \dots, w_{t-1})$$

**Step 1: Input and transformer core**

```mermaid
flowchart TD
    Text["Input: 'The capital of France is'"] --> Embed["Token embeddings + positional information"]
    Embed --> Layers["Stacked transformer decoder blocks"]
    Layers --> Logits["Raw output scores (logits), one per vocabulary entry"]
```

**Step 2: Probabilistic token selection and the loop**

```mermaid
flowchart TD
    Logits["Logits, one per vocabulary entry"] --> Softmax["Softmax, then sampling (temperature, top-p) or greedy"]
    Softmax --> NextToken["One token, for example ' Paris' -> append and repeat"]
```

### The Autoregressive Loop: Token-by-Token Generation

The model does **not** produce a sentence in one step. Each sampled token is appended to the prompt and the longer prompt goes through the model again:

```mermaid
sequenceDiagram
    autonumber
    participant E as Engine
    participant M as Language model
    participant O as Output

    E->>M: ["The", " capital", " of", " France", " is"]
    M-->>E: distribution over the vocabulary, draw " Paris"
    E->>O: Emit " Paris"
    E->>M: [..., " is", " Paris"]
    M-->>E: distribution, draw "."
    E->>O: Emit "."
    E->>M: [..., " Paris", "."]
    M-->>E: distribution, draw the end-of-text token (stop)
```

The tokens and their order are what a real model might do; no probabilities are shown on purpose, because the diagram is a picture of the loop, not a measurement. Section 5 computes real ones for a small made-up set of scores.

---

## 2. Structural Taxonomy: Generative vs. Discriminative vs. Deterministic

| Dimension | Deterministic code | Discriminative ML | Generative AI (LLMs, diffusion) |
| :--- | :--- | :--- | :--- |
| **Core job** | Execute explicit rules ($y = f(x)$) | Score or classify ($P(y \mid x)$ over a fixed set of labels) | Produce new sequences ($P(x_{t} \mid x_{<t})$) |
| **Output space** | Fixed types (int, string, struct) | A label or a number | Open-ended: text, code, images, audio |
| **Typical problem** | Calculate tax on an invoice | Detect spam, predict churn | Draft a reply, write a test, summarise a record |
| **Failure mode** | An exception or a wrong branch | A wrong label (false positive, false negative) | A fluent wrong answer (hallucination) |
| **Cost per call** | Tiny and predictable | Usually small | Usually the largest of the three, and it grows with output length: measure it for your model |
| **Reproducibility** | Identical every run | Identical for fixed weights | Varies from run to run unless you fix the seed or use greedy decoding |

The next lesson compares the last two columns in detail, with a measured example.

---

## 3. Three Facts Every Backend Engineer Should Hold

1. **Fact 1: Pretraining optimises one thing, the probability of the next token.**
   A model is trained by gradient descent to put high probability on the token that actually came next in a very large body of text (Section 5 computes the probabilities). Truth is not part of that objective, so a claim that appears often and fluently is likely, whether or not it is correct.
2. **Fact 2: Fluent errors come from the same mechanism as fluent answers.**
   [Kalai, Nachum, Vempala and Zhang (2025)](https://arxiv.org/abs/2509.04664) argue that such errors "originate simply as errors in binary classification": if a model cannot tell a false statement from a true one, plausible falsehoods follow, and benchmarks that reward guessing over saying "I don't know" keep them alive. The same paper pushes back on the slogan that hallucination is inevitable: it says a model that never hallucinates could be built from a question-answer table and a calculator that otherwise outputs "I don't know" (my gloss: such a model would not be a useful general language model). So treat hallucination as an error rate to measure and design around, not as a law of nature and not as a feature.
3. **Fact 3: The model keeps no memory between requests; whatever continuity you see is added by the application.**
   OpenAI's documentation says "each text generation request is independent and stateless" and offers its own state features (`previous_response_id`, a Conversations API) for the application's convenience; Anthropic's Messages API reference calls itself usable for "stateless multi-turn conversations", where you send the prior turns with every request. Either way the model itself starts from the tokens it is given.

---

## 4. Worked Example: The Test That Cannot Fail

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented to show how a mechanism fails. It names no real company, provider, team, date or money amount, and `PaymentClient` is a stand-in class written for this lesson. Everything it prints was produced by running the code below.

**Setup.** A backend engineer asks an assistant for code that charges a card through a payment provider's SDK and also converts currency. The assistant writes a call that looks right: a plausible argument name, `auto_settle_currency`, that the SDK's `charge` function does not have. The engineer's test replaces the SDK client with a hand-made mock and passes.

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Engineer
    participant LLM as Assistant
    participant CI as Unit tests
    participant Prod as Real SDK in production

    Dev->>LLM: Charge a card and convert currency
    LLM-->>Dev: Code that passes an argument the SDK does not have
    Dev->>CI: Run tests against a hand-made mock
    CI-->>Dev: Passed (a bare mock accepts any call)
    Dev->>Prod: Deploy
    Prod-->>Dev: TypeError on every charge call
```

**The mechanism, run.** The program below calls the generated `checkout` three ways: with a bare `MagicMock`, with a mock built from the real class's signature (`create_autospec`), and with the real class. It uses only the standard library, so it has a Run button.

```python
from unittest import mock


class PaymentClient:
    """A stand-in for a payment provider's SDK client. Its real signature is the contract."""

    def charge(self, amount, currency, source):
        return {"status": "ok"}


def checkout(client):
    # The line an assistant might write: it looks right, but the last argument does not exist.
    return client.charge(amount=1999, currency="usd", source="tok_visa", auto_settle_currency="USD")


# 1. A hand-made mock accepts any call, so this test passes.
loose = mock.MagicMock()
checkout(loose)
print("MagicMock test: passed")
print("  recorded call arguments:", sorted(loose.charge.call_args.kwargs))

# 2. A mock that copies the real signature refuses the invented argument.
strict = mock.create_autospec(PaymentClient, instance=True)
try:
    checkout(strict)
except TypeError as e:
    print("autospec test : failed ->", e)

# 3. The real class refuses it too, with the same kind of error.
try:
    checkout(PaymentClient())
except TypeError as e:
    print("real class    : failed ->", e)
```

**Output:**

```text
MagicMock test: passed
  recorded call arguments: ['amount', 'auto_settle_currency', 'currency', 'source']
autospec test : failed -> got an unexpected keyword argument 'auto_settle_currency'
real class    : failed -> PaymentClient.charge() got an unexpected keyword argument 'auto_settle_currency'
```

**Why it happens.** Two separate things line up. First, the assistant produces the *likeliest-looking* argument for the job, not a checked one: nothing in next-token prediction looks the argument up in the SDK (Fact 1 and Fact 2). Second, a `MagicMock` has no signature, so it records any call (the output lists `auto_settle_currency` among the recorded keywords) and returns success; that test measured nothing about the real interface. The autospecced double and the real class refuse the call with a `TypeError`. Python's documentation says autospecced functions "will have their arguments checked to ensure that they are called with the correct signature".

**What would catch it.**

1. Build test doubles from the real signature (`create_autospec`), or generate the fake client from the provider's published specification, so the double cannot accept more than the real thing.
2. Run a contract or sandbox test against the provider's real test mode before release; a signature check only helps as far as the double mirrors the SDK.
3. Add static checks where the SDK ships type information (a type checker flags an unknown keyword argument).

---

## 5. Runnable Python Example: From Scores to Probabilities to Tokens

The model's last layer produces one raw score per vocabulary entry (a *logit*). **Softmax** turns scores into probabilities, and **temperature** divides the scores first: low temperature sharpens the distribution, high temperature flattens it. The six scores below are made up for this demo; a real model has tens of thousands. The program uses only the standard library, so it has a Run button.

### Python (`sampling.py`)

```python
import math
import random

VOCABULARY = [" Paris", " London", " Berlin", " Rome", " Madrid", " Tokyo"]
LOGITS = [8.5, 3.2, 2.1, 1.8, 1.2, 0.4]      # raw scores, made up for this demo


def softmax(logits, temperature=1.0):
    """Temperature scaling, then softmax. Subtracting the maximum avoids overflow."""
    scaled = [x / max(temperature, 1e-5) for x in logits]
    top = max(scaled)
    exps = [math.exp(x - top) for x in scaled]
    total = sum(exps)
    return [e / total for e in exps]


def sample(probs, rng):
    """Pick an index with the given probabilities (inverse-CDF sampling)."""
    r, cumulative = rng.random(), 0.0
    for i, p in enumerate(probs):
        cumulative += p
        if r <= cumulative:
            return i
    return len(probs) - 1


for temp in (0.2, 0.7, 1.0, 1.5):
    probs = softmax(LOGITS, temp)
    row = "  ".join(f"{v.strip()}={p * 100:5.2f}%" for v, p in zip(VOCABULARY, probs))
    print(f"T={temp:<4} {row}")

rng = random.Random(7)            # a seeded generator, so every run prints the same picks
print()
for temp in (0.7, 1.5):
    probs = softmax(LOGITS, temp)
    picks = [VOCABULARY[sample(probs, rng)].strip() for _ in range(10)]
    print(f"10 draws at T={temp}: {picks}")
```

**Output:**

```text
T=0.2  Paris=100.00%  London= 0.00%  Berlin= 0.00%  Rome= 0.00%  Madrid= 0.00%  Tokyo= 0.00%
T=0.7  Paris=99.93%  London= 0.05%  Berlin= 0.01%  Rome= 0.01%  Madrid= 0.00%  Tokyo= 0.00%
T=1.0  Paris=99.12%  London= 0.49%  Berlin= 0.16%  Rome= 0.12%  Madrid= 0.07%  Tokyo= 0.03%
T=1.5  Paris=93.73%  London= 2.74%  Berlin= 1.31%  Rome= 1.08%  Madrid= 0.72%  Tokyo= 0.42%

10 draws at T=0.7: ['Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris']
10 draws at T=1.5: ['Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'Paris', 'London', 'Paris', 'Paris']
```

Read the table row by row. At `T=1.0` Paris has 99.12% and London 0.49%; raising the temperature to 1.5 gives Paris 93.73% and London 2.74%. The wide gap comes from the *scores* (8.5 against 3.2), so even a high temperature leaves Paris far ahead. In the ten draws at `T=1.5` the 2.74% token `London` happened to appear once; a different seed would give a different sequence. With a fixed seed the draws repeat exactly; without one they differ on every run, which is the "varies from run to run" row of the table in Section 2.

---

## 6. Practical Workflows: Checking Numbers by Hand

Two checks worth doing before you believe a number in a model's output or in an API response.

```bash
python -c "
import math
for logprob in (-0.000341, -8.129412):
    print(f'logprob {logprob:>10} -> probability {math.exp(logprob):.6f}')
n = 491_829_381_921_837
print(len(str(n)), 'digits; digit sum', sum(map(int, str(n))), '; n % 3 =', n % 3, '; n // 3 =', n // 3)
"
```

**Output:**

```text
logprob  -0.000341 -> probability 0.999659
logprob  -8.129412 -> probability 0.000295
15 digits; digit sum 75 ; n % 3 = 0 ; n // 3 = 163943127307279
```

- A **log probability** is the natural log of a probability, so the probability is `math.exp(logprob)`. A log probability of $-0.000341$ is a probability of 0.99966, and $-8.129412$ is 0.000295. Some APIs can return the log probabilities of the tokens they chose; look for the option in your provider's reference, and do not assume every provider offers it.
- The number in Checkpoint 1 is divisible by 3 (its digits sum to 75), so a two-line check settles what a model could only guess at. That is the pattern for exact questions: let the model call the tool, and let the tool answer.


## 7. Operational Validation Checkpoints

Confirm your fundamental mental model of generative systems with these scenarios.

<details>
<summary><b>Checkpoint 1: Why can an LLM answer "Yes" when asked if the 15-digit number 491,829,381,921,837 is prime?</b></summary>

**Analysis:**
The number is not prime: its digits sum to 75, so it is divisible by 3 (Section 6 shows `n % 3 = 0` and `n // 3 = 163943127307279`). A language model has no step that runs a divisibility test; it produces the tokens that are likely after the question, and for a number it has never seen the likeliest-looking continuation can be wrong, whatever the reason in a particular case. The reliable design is to let the model write a tool call (a calculator or a Python function) and let deterministic code answer.
</details>

<details>
<summary><b>Checkpoint 2: What is the architectural difference between asking an LLM for a user's account balance and querying a SQL database?</b></summary>

**Comparison:**
- **SQL query:** deterministic retrieval of the stored row; it returns the ground truth or no row.
- **Asking the model directly:** it has no connection to your ledger. It can only produce a plausible-looking number.
- **The right architecture:** the model proposes a structured tool call such as `get_balance(user_id="alice")`, your code validates the arguments, runs the query and returns the result to the model.
</details>

<details>
<summary><b>Checkpoint 3: What happens to the probabilities when temperature approaches 0?</b></summary>

**Analysis:**
In $P(w_i) = \dfrac{e^{z_i / T}}{\sum_j e^{z_j / T}}$ the gaps between scores are divided by a shrinking $T$, so they grow without bound. If one score is strictly the largest, its probability approaches 1 and the others approach 0, which is greedy decoding. If the top two scores are equal, they share the probability (0.5 and 0.5 for equal top scores), so the limit is not always deterministic.
</details>

---


## Further Reading & Sources

- [Why Language Models Hallucinate (Kalai, Nachum, Vempala, Zhang, 2025)](https://arxiv.org/abs/2509.04664) - an argument that errors arise from statistical pressure in training and from benchmarks that reward guessing; the source for Fact 2 and the calibration remark.
- [Survey of Hallucination in Natural Language Generation (Ji et al., 2022)](https://arxiv.org/abs/2202.03629) - a survey of metrics, causes and mitigation across generation tasks, including large language models.
- [Conversation state (OpenAI)](https://developers.openai.com/api/docs/guides/conversation-state) - requests are stateless by default; the state features are the application's choice.
- [Messages API (Anthropic)](https://platform.claude.com/docs/en/api/messages) - describes itself as usable for stateless multi-turn conversations.
- [unittest.mock (Python documentation)](https://docs.python.org/3/library/unittest.mock.html) - `create_autospec` and signature checking, used in the worked example and lab.

---

## Next

Continue to **[01-discriminative-vs-generative-models](../01-discriminative-vs-generative-models/README.md)** to explore the mathematical and architectural distinctions between classifier models and generative foundation models.
