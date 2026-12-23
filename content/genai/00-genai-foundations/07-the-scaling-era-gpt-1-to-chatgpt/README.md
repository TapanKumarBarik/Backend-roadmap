# The Scaling Era: GPT-1 to ChatGPT

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Scaling Era:**
> **A pre-trained model continues text; a post-trained model follows instructions.** A model trained only to predict the next token has no reason to treat your question as a request: it is trained to continue documents. Making it behave as an assistant took extra stages, **supervised fine-tuning (SFT)** on demonstrations and **reinforcement learning from human feedback (RLHF)**. The InstructGPT paper puts a number on how much those stages matter: labelers preferred the outputs of a 1.3B-parameter InstructGPT model to those of the 175B-parameter GPT-3, "despite having 100x fewer parameters" ([Ouyang et al., 2022](https://arxiv.org/abs/2203.02155)).

---

## 1. Visual Mental Models: The 3-Stage Foundation Model Pipeline

Modern chat models are not built in one training step. The pattern described in the InstructGPT paper, and followed in some form since, is three stages:

**Step 1: Pre-Training (the most compute by far)**

```mermaid
flowchart TD
    RawData["Web Pages, Books & Code<br/>(Llama 3: a corpus of about 15T tokens)"] --> BaseCluster["Thousands of GPUs, Next-Token Prediction<br/>(Llama 3 405B: up to 16K H100 GPUs)"]
    BaseCluster --> BaseModel["Pre-trained (base) model<br/>Master of Document Autocomplete"]
```

**Step 2: Supervised Fine-Tuning (SFT)**

```mermaid
flowchart TD
    BaseModel["Pre-trained model"] --> SFTTrain["Fine-tune on demonstrations"]
    InstructData["Prompt + human-written response pairs<br/>(InstructGPT: about 13k training prompts)"] --> SFTTrain
    SFTTrain --> InstructModel["SFT model<br/>Answers like an assistant"]
```

**Step 3: Preference Optimization (RLHF with PPO, or DPO)**

```mermaid
flowchart TD
    InstructModel["SFT model"] --> Opt["Reward model + PPO, or DPO"]
    HumanFeedback["Human rankings of model outputs<br/>(InstructGPT: reward model on about 33k prompts, PPO on about 31k)"] --> Opt
    Opt --> AlignedModel["Aligned model<br/>Preferred by human raters"]
```

How much compute each stage takes is not a fixed share: pre-training dominates, and the lessons here do not quote a percentage because none of the papers read for it gives one. The Llama 3 paper's post-training uses supervised fine-tuning, rejection sampling and DPO rather than PPO, so "RLHF" names a family of methods and not one recipe.

---

## 2. Scaling Laws: Parameters vs. Tokens

Two papers set the terms. Kaplan et al. (OpenAI, January 2020, [arXiv:2001.08361](https://arxiv.org/abs/2001.08361)) found that test loss falls as a **power law** in model size, dataset size and compute, "with some trends spanning more than seven orders of magnitude", and concluded that compute-efficient training means "very large models on a relatively modest amount of data". Hoffmann et al. (DeepMind, March 2022, [arXiv:2203.15556](https://arxiv.org/abs/2203.15556)) disagreed on the split. They trained over 400 models, from 70 million to over 16 billion parameters on 5 to 500 billion tokens, and found that "for every doubling of model size the number of training tokens should also be doubled". By their account Kaplan's rule would raise the model size 5.5x for a 10x compute increase while raising tokens only 1.8x.

Training compute is commonly approximated (Kaplan et al.; Hoffmann et al. check it in their Table A4) as

$$\text{FLOPs} \approx 6 \times N \times D$$

where $N$ is the number of parameters and $D$ the number of training tokens: 2 for the forward pass and 4 for the backward pass, per parameter per token.

To test their conclusion Hoffmann et al. trained **Chinchilla**: 70B parameters on 1.4 trillion tokens, using "the same compute budget as Gopher" (280B parameters, 300B tokens). Chinchilla "uniformly and significantly outperforms" Gopher, GPT-3 and others on a large range of downstream tasks, reaching 67.5% average accuracy on MMLU. In their Table 3 the compute-optimal number of tokens works out at 20 to 22 per parameter for every size they list (for example 10B parameters with 205B tokens), which is where the "20 tokens per parameter" rule of thumb comes from. The program in Section 5 computes it for the models below.

```
Models in this lesson (parameters and tokens from the papers; tokens per parameter computed):

+------------------+---------------+------------------+---------------+
| Model            | Parameters    | Training tokens  | Tokens/param  |
+------------------+---------------+------------------+---------------+
| GPT-3 (2020)     | 175 billion   | 300 billion      | 1.7           |
| Gopher (2021)    | 280 billion   | 300 billion      | 1.1           |
| Chinchilla (2022)| 70 billion    | 1.4 trillion     | 20.0          |
| Llama 3 405B     | 405 billion   | 15.6 trillion    | 38.5          |
+------------------+---------------+------------------+---------------+
```

### Why Train a Small Model for So Long?

Chinchilla optimality minimizes the loss reachable for a **training** budget. A model that will be served to many users has a different cost: every generated token costs time and memory in proportion to the parameter count. The Llama 3 paper says it directly: "while our scaling laws suggest our flagship model is an approximately compute-optimal size for our training budget, we also train our smaller models for much longer than is compute-optimal. The resulting models perform better than compute-optimal models at the same inference budget." (The paper gives a corpus of "about 15T multilingual tokens"; the lab treats the 8B model as having seen all of it once, which is an assumption, and gets about 1,875 tokens per parameter.)

---

## 3. The Emergence Timeline: From GPT-1 to ChatGPT

```mermaid
flowchart TD
    Y18["2018: GPT-1 (12-layer decoder, about 117M parameters) -> 2019: GPT-2 (1.5B, zero-shot tasks)"] --> Y20["2020: GPT-3 (175B, few-shot prompting) -> Mar 2022: InstructGPT"]
    Y20 --> Y22b["Nov 30 2022: ChatGPT (research preview) -> Mar 2023: GPT-4 (images in, text out)"]
```

What the sources say about each step:

- **GPT-1 (June 2018).** A 12-layer decoder-only Transformer with 768-dimensional states and 12 heads, pre-trained as a language model and then fine-tuned for each task ([Radford et al., 2018](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf)). The paper does not state a parameter count; the GPT-2 paper says its smallest model "is equivalent to the original GPT" and lists it as 117M.
- **GPT-2 (2019).** Sizes of 117M, 345M, 762M and 1542M parameters, trained on WebText, "slightly over 8 million documents for a total of 40 GB of text". The largest "achieves state of the art results on 7 out of 8 tested language modeling datasets in a zero-shot setting" ([Radford et al., 2019](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf)).
- **GPT-3 (May 2020).** "An autoregressive language model with 175 billion parameters", trained on 300 billion tokens, with a context window of 2,048 tokens. It is applied "without any gradient updates or fine-tuning, with tasks and few-shot demonstrations specified purely via text interaction with the model" ([Brown et al., 2020](https://arxiv.org/abs/2005.14165)).
- **InstructGPT (March 2022).** GPT-3 fine-tuned with human demonstrations and then human rankings, as in Section 1.
- **ChatGPT (30 November 2022).** OpenAI's announcement says it was trained with RLHF "using the same methods as InstructGPT" (with some differences in data collection), fine-tuned from a model in the GPT-3.5 series, and was a free research preview ([OpenAI](https://openai.com/index/chatgpt/)). Figures for its user count come from analyst reports, which this lesson did not read, so it quotes none.
- **GPT-4 (March 2023).** "A large-scale, multimodal model which can accept image and text inputs and produce text outputs." The technical report states that it "contains no further details about the architecture (including model size), hardware, training compute, dataset construction, training method, or similar", so claims about GPT-4's internals, such as its parameter count or whether it uses a mixture of experts, do not come from OpenAI ([OpenAI, 2023](https://arxiv.org/abs/2303.08774)).

---

## 4. Worked Example: A Base Model Deployed Where an Instruct Model Was Expected

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company, team or date, and no customer or cost figure is claimed. It does not show the output of any real model.

**Setup (assumptions).** A team builds a support assistant. Its configuration names a model such as `Llama-3-8B` and its prompt template is `User: <question>` followed by `Assistant:`. Model hubs publish a pre-trained checkpoint and an instruction-tuned one under similar names (Meta's Llama 3 release uses a `-Instruct` suffix for the tuned one), and the configuration points at the pre-trained one.

**Why it still "works".** A pre-trained model can continue the template text, and for many prompts a continuation that looks like an answer is likely, because chat transcripts exist in its training data. Nothing fails loudly. What differs is the *distribution* of continuations: a pre-trained model is not trained to stop after one answer, to refuse, or to avoid continuing the "User:" turn itself.

### What Goes Wrong, and the Fix

- **The flaw**: the artifact name is the only thing separating a model that completes documents from one that follows instructions, and nothing in the deployment checked it.
- **A check that does NOT catch it**: "the model returns text". Both kinds do.
- **Checks that do**:
  1. Record the model identifier and its revision in the deployment configuration and test that the identifier is the intended one.
  2. Keep a small behavioural smoke test: a handful of prompts where the right behaviour is clear (answer a question and stop; decline a request that should be declined) and require the pass rate to stay above a threshold on every release.
  3. Use the model's own chat template (Lesson 10 of Track 01) and stop tokens, so a turn ends where the model was trained to end it.

---

## 5. Runnable Python Example: Training Compute and Tokens per Parameter

The program below uses only the standard library, so the Run button on it runs it in your browser. It takes the parameter and token counts from the sources in Section 2, and prints tokens per parameter, the $6ND$ compute estimate and how far each model is from 20 tokens per parameter. The output shown was produced by running it.

### Python (`scaling_calculator.py`)

```python
from dataclasses import dataclass

TOKENS_PER_PARAM = 20      # rule of thumb read off Chinchilla (70B parameters, 1.4T tokens)


@dataclass
class Model:
    name: str
    params_b: float        # parameters, in billions
    tokens_b: float        # training tokens, in billions
    source: str


MODELS = [
    Model("GPT-3", 175, 300, "Brown et al. 2020, Table 2.1"),
    Model("Gopher", 280, 300, "Hoffmann et al. 2022"),
    Model("Chinchilla", 70, 1400, "Hoffmann et al. 2022"),
    Model("Llama 3 405B", 405, 15_600, "Llama 3 paper, introduction"),
    Model("Llama 3 8B", 8, 15_000, "corpus size 'about 15T', assumed seen once"),
]

print(f"{'model':<14} {'params':>8} {'tokens':>10} {'tokens/param':>13} {'6*N*D FLOPs':>12} {'vs 20:1':>8}")
for m in MODELS:
    n, d = m.params_b * 1e9, m.tokens_b * 1e9
    flops = 6 * n * d                      # the common approximation: 6 FLOPs per parameter per token
    ratio = d / n
    print(f"{m.name:<14} {m.params_b:>7.0f}B {m.tokens_b / 1000:>9.1f}T {ratio:>13.1f} {flops:>12.2e} {ratio / TOKENS_PER_PARAM:>7.1f}x")
```

**Output:**

```text
model            params     tokens  tokens/param  6*N*D FLOPs  vs 20:1
GPT-3              175B       0.3T           1.7     3.15e+23     0.1x
Gopher             280B       0.3T           1.1     5.04e+23     0.1x
Chinchilla          70B       1.4T          20.0     5.88e+23     1.0x
Llama 3 405B       405B      15.6T          38.5     3.79e+25     1.9x
Llama 3 8B           8B      15.0T        1875.0     7.20e+23    93.8x
```

Chinchilla's $6ND$ (5.88e23) is close to Gopher's (5.04e23 here; the paper's own more careful count for Gopher is 5.76e23): the two were designed to cost about the same, and the program shows how differently that budget is split, 70B parameters with 20 tokens each against 280B with about one. The Llama 3 paper puts its own flagship at 3.8e25 FLOPs, the same order as the 3.79e25 printed for 405B. The 8B row depends on the assumption above and should be read as an upper bound on its tokens per parameter.

---

## 6. Practical CLI Workflows

Serving cost starts with memory: the weights must fit. This standard-library one-liner prices the weights of Llama 3 8B (8,030,261,248 parameters, counted in Lesson 06's lab) at three numeric precisions:

```bash
python -c "
p = 8_030_261_248
for name, bytes_each in [('bfloat16', 2), ('8-bit', 1), ('4-bit', 0.5)]:
    print(f'{name:>9}: {p * bytes_each / 1e9:6.2f} GB')
print(f'24 GB card minus the bfloat16 weights: {24 - p * 2 / 1e9:.2f} GB left')
"
```

**Output:**

```text
 bfloat16:  16.06 GB
    8-bit:   8.03 GB
    4-bit:   4.02 GB
24 GB card minus the bfloat16 weights: 7.94 GB left
```

The bfloat16 weights alone are 16.06 GB, so a 16 GB card cannot hold them and a 24 GB card can, with under 8 GB left for the key-value cache (1 GiB per 8,192-token sequence, from Lesson 06) and everything else. The 8-bit and 4-bit rows count weights only; real quantization formats add some overhead. A 70B model in bfloat16 is about 141 GB (70,553,706,496 parameters, counted from the configuration in Table 3 of the Llama 3 paper as in Lesson 06's stretch exercise), which does not fit on any single consumer card; that gap is much of the production argument for training the smaller model longer.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of the scaling era and post-training alignment.

<details>
<summary><b>Checkpoint 1: What was new about few-shot prompting in the GPT-3 paper?</b></summary>

**Analysis:**
Before GPT-3 the standard way to teach a pre-trained model a task was to fine-tune its weights on labeled data, which "still requires task-specific fine-tuning datasets of thousands or tens of thousands of examples". The GPT-3 paper tests the alternative: put $K$ demonstrations of the task in the prompt, with $K$ "typically 10 to 100" as many as fit in the 2,048-token context window, and let the model continue. No gradient update is made. The authors report strong results on many tasks, and also say plainly where it still struggles and that results of this method "have so far been much worse than state-of-the-art fine-tuned models". The idea that this works at all is the result; the lesson does not claim the authors were surprised, because that is not what the paper says.
</details>

<details>
<summary><b>Checkpoint 2: What is the difference between Supervised Fine-Tuning (SFT) and RLHF?</b></summary>

**Distinction (as in InstructGPT):**
- **SFT** trains the model with ordinary supervised learning on prompts paired with human-written demonstrations of the desired response (about 13k training prompts in that paper).
- **RLHF** first collects human *rankings* of several model outputs for a prompt (the reward-model data, about 33k prompts), trains a reward model to predict which output a labeler prefers, and then fine-tunes the SFT model with PPO to maximize that reward (about 31k prompts, with no human labels on the outputs).
- Whose preferences? The paper says the procedure aligns the model to "the stated preferences of a specific group of people (mostly our labelers and researchers), rather than any broader notion of human values".
</details>

<details>
<summary><b>Checkpoint 3: Why would a lab train an 8B model on far more tokens than Chinchilla recommends?</b></summary>

**Inference economics, as the Llama 3 paper states it:** a compute-optimal model is the best use of a *training* budget; a model that will serve many requests is judged on the *inference* budget too, and the paper reports that its smaller models, trained "much longer than is compute-optimal", "perform better than compute-optimal models at the same inference budget". The memory arithmetic of Section 6 shows why parameter count matters at serving time. What the paper does not say, and this lesson does not claim, is that the 8B model matches a 70B one.
</details>

---

## Further Reading & Sources

- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - power laws in model size, data and compute.
- [Training Compute-Optimal Large Language Models (Hoffmann et al., 2022)](https://arxiv.org/abs/2203.15556) - Chinchilla: model size and tokens should scale equally; Table 3 and Table A4.
- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - GPT-3, in-context learning, 300B training tokens.
- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - InstructGPT: SFT, reward model, PPO, dataset sizes.
- [Introducing ChatGPT (OpenAI, 30 November 2022)](https://openai.com/index/chatgpt/) - the announcement.
- [GPT-4 Technical Report (OpenAI, 2023)](https://arxiv.org/abs/2303.08774) - what was and was not disclosed.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - 15T-token corpus, 405B on 15.6T tokens, smaller models trained past compute-optimal.
- [Improving Language Understanding by Generative Pre-Training (GPT-1)](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf) and [Language Models are Unsupervised Multitask Learners (GPT-2)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf).

---

## Next

Continue to **[08-how-llms-actually-generate-text](../08-how-llms-actually-generate-text/README.md)** to master decoding strategies: greedy search, temperature, top-k, top-p (nucleus sampling), and frequency penalties.
