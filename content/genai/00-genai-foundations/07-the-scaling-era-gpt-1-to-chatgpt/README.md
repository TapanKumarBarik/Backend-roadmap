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

## Going deeper: the fitted loss and what "compute-optimal" means

Section 2 states the Chinchilla result in words. Underneath is a formula. Hoffmann et al. fit the loss of their models as a function of the number of parameters $N$ and training tokens $D$ (their equation 10, "Approach 3"):

$$\hat L(N, D) = E + \frac{A}{N^{\alpha}} + \frac{B}{D^{\beta}}, \qquad E = 1.69,\ A = 406.4,\ B = 410.7,\ \alpha = 0.34,\ \beta = 0.28$$

Read it as three terms. $E$ is the loss no model of any size reaches (the paper calls it the entropy of natural text). The $A / N^{\alpha}$ term is the penalty for a model that is too small, and falls as $N$ grows. The $B / D^{\beta}$ term is the penalty for too little data, and falls as $D$ grows. "Compute-optimal" means: with compute fixed at $C = 6ND$, pick the split that makes the sum smallest.

**A worked trace: Chinchilla itself.** With $N = 70 \times 10^9$ and $D = 1.4 \times 10^{12}$: $70 \times 10^9$ to the power 0.34 is about $4.86 \times 10^3$, so the size term is $406.4 / 4.86 \times 10^3 = 0.0835$; $1.4 \times 10^{12}$ to the power 0.28 is about $2.52 \times 10^3$, so the data term is $410.7 / 2.52 \times 10^3 = 0.1632$; the fitted loss is $1.69 + 0.0835 + 0.1632 = 1.9366$, which step 1 prints. The data term is twice the size term: the optimum balances the two terms' *slopes*, not their values.

**A harder case: how flat the optimum is.** At the Gopher budget of $5.76 \times 10^{23}$ FLOPs, the fit gives a loss of 1.9376 for the 70B / 1.37T split and 1.9307 for a 32B / 3.0T split, 0.007 apart. A 100B model on 0.96T tokens scores 1.9453 and a 10B model on 9.6T tokens 1.9470. So a factor of two or three in model size around the optimum costs little loss. This is one reason why a team that cares about inference can leave the optimum on the small-model side at a small price in loss. It also means that small errors in the fitted constants move the "optimal" point a long way, which is what the next paragraph is about.

**One honest limit.** These constants are the printed ones of one fitting method. Besiroglu et al. ([arXiv:2404.10102](https://arxiv.org/abs/2404.10102)) tried to replicate that third approach and report that the original estimates are inconsistent with the paper's other two approaches and that the reported confidence intervals are implausibly narrow. Step 2 shows a symptom: the printed constants do not reproduce the paper's own tables. Also, a loss is a number on one dataset with one tokenizer: Chinchilla's fitted losses and Kaplan's (step 3) are not comparable with each other, and neither is the same as a model's ability to do a task.

---

## Hands-on lab: use the published fits, and see where they stop agreeing

**Goal.** By the end you will have computed the fitted loss for five real models from published sizes and token counts, minimised the fit under the compute constraint and compared the result with the paper's tables, turned Kaplan's power law into a percentage per doubling, and priced "train the small model for much longer" in FLOPs.

**Setup.** All three steps are standard-library Python (Run button). The constants come from the papers you can open: Hoffmann et al. 2022 (equation 10, Table 3 and Table A3) and Kaplan et al. 2020 (equation 1.1). The two Llama 3 rows use the figures from Section 5, including the assumption that the 8B model saw the whole 15T corpus once.

### Step 1: The fitted loss for five models

```python
# Hoffmann et al. 2022 (Chinchilla), equation (10): the fitted loss  L(N, D) = E + A / N^alpha + B / D^beta
E, A, B, ALPHA, BETA = 1.69, 406.4, 410.7, 0.34, 0.28

MODELS = [("GPT-3", 175e9, 300e9), ("Gopher", 280e9, 300e9), ("Chinchilla", 70e9, 1.4e12),
          ("Llama 3 8B (assumed 15T)", 8e9, 15e12), ("Llama 3 405B", 405e9, 15.6e12)]


def loss(n, d):
    return E + A / n ** ALPHA + B / d ** BETA


print(f"{'model':<26} {'size term':>10} {'data term':>10} {'fitted loss':>12}")
for name, n, d in MODELS:
    print(f"{name:<26} {A / n ** ALPHA:>10.4f} {B / d ** BETA:>10.4f} {loss(n, d):>12.4f}")
print(f"{'irreducible term E':<26} {E:>10.2f}")

# what the fit says about spending the same compute differently: C = 6 N D = 5.76e23 (the Gopher budget)
C = 5.76e23
print()
print(f"same budget C = {C:.2e}, different splits (D = C / (6 N)):")
for n in (10e9, 32e9, 70e9, 100e9, 280e9):
    d = C / (6 * n)
    print(f"  N = {n / 1e9:>5.0f}B  D = {d / 1e12:5.2f}T  fitted loss {loss(n, d):.4f}")
```

**Output:**

```text
model                       size term  data term  fitted loss
GPT-3                          0.0611     0.2511       2.0023
Gopher                         0.0521     0.2511       1.9933
Chinchilla                     0.0835     0.1632       1.9366
Llama 3 8B (assumed 15T)       0.1745     0.0840       1.9485
Llama 3 405B                   0.0460     0.0831       1.8190
irreducible term E               1.69

same budget C = 5.76e+23, different splits (D = C / (6 N)):
  N =    10B  D =  9.60T  fitted loss 1.9470
  N =    32B  D =  3.00T  fitted loss 1.9307
  N =    70B  D =  1.37T  fitted loss 1.9376
  N =   100B  D =  0.96T  fitted loss 1.9453
  N =   280B  D =  0.34T  fitted loss 1.9840
```

The two over-sized, under-trained models, GPT-3 (2.0023) and Gopher (1.9933), have the largest data terms (0.2511), and Chinchilla beats both (1.9366) with the same compute as Gopher. Llama 3 8B has a data term (0.084) as small as the 405B model's (0.0831) and the largest size term of the five (0.1745): trained for far longer than the fit's optimum, its remaining penalty is mostly from being small. The last block spends one budget five ways; the best split in that list is the 32B model, not the 70B one.

### Step 2: The optimum of the fit, against the paper's tables

```python
E, A, B, ALPHA, BETA = 1.69, 406.4, 410.7, 0.34, 0.28

# Minimise L(N, D) subject to 6 N D = C.  Setting the derivative to zero gives
#   N_opt = G * (C / 6) ** a,   D_opt = (C / 6) / N_opt,   a = BETA / (ALPHA + BETA),   G = (ALPHA*A / (BETA*B)) ** (1 / (ALPHA + BETA))
a = BETA / (ALPHA + BETA)
G = (ALPHA * A / (BETA * B)) ** (1 / (ALPHA + BETA))


def optimum(c):
    n = G * (c / 6) ** a
    return n, (c / 6) / n


print(f"exponent a = {a:.4f}, constant G = {G:.4f}")
print()
print(f"{'compute C':>10} {'N_opt':>10} {'D_opt':>10} {'tokens/param':>13}   what the paper's tables say")
rows = [(2.46e22, "Table A3, Approach 3: 10B parameters, 410.1B tokens"),
        (5.76e23, "Table 3, Approach 1: 67B parameters, 1.5T tokens (Gopher budget)"),
        (3.8e25, "Llama 3 405B budget: the paper says its size is approximately compute-optimal")]
for c, note in rows:
    n, d = optimum(c)
    print(f"{c:>10.2e} {n / 1e9:>9.1f}B {d / 1e12:>9.2f}T {d / n:>13.1f}   {note}")

print()
print("ten times the compute:")
print(f"  Kaplan et al. as described by Hoffmann et al.: model x5.5, tokens x1.8, product {5.5 * 1.8:.1f}")
print(f"  Hoffmann et al. (equal scaling):               model x{10 ** 0.5:.2f}, tokens x{10 ** 0.5:.2f}, product {10 ** 0.5 * 10 ** 0.5:.1f}")
print(f"  this fit (a = {a:.3f}):                          model x{10 ** a:.2f}, tokens x{10 ** (1 - a):.2f}")
```

### Change one thing and predict

Before you run the program above, look at its last table: for the Gopher budget (5.76e23) the paper's Table 3 (Approach 1) says 67 billion parameters and 1.5 trillion tokens. **Predict** whether the optimum computed from the printed equation-10 constants is larger or smaller than 67B, and whether it wants more or fewer tokens.

<details>
<summary>Answer</summary>

**Output:**

```text
exponent a = 0.4516, constant G = 1.3447

 compute C      N_opt      D_opt  tokens/param   what the paper's tables say
  2.46e+22       7.7B      0.53T          68.3   Table A3, Approach 3: 10B parameters, 410.1B tokens
  5.76e+23      32.2B      2.98T          92.6   Table 3, Approach 1: 67B parameters, 1.5T tokens (Gopher budget)
  3.80e+25     213.5B     29.67T         139.0   Llama 3 405B budget: the paper says its size is approximately compute-optimal

ten times the compute:
  Kaplan et al. as described by Hoffmann et al.: model x5.5, tokens x1.8, product 9.9
  Hoffmann et al. (equal scaling):               model x3.16, tokens x3.16, product 10.0
  this fit (a = 0.452):                          model x2.83, tokens x3.53
```

Smaller and more tokens: the fit's optimum for that budget is 32.2B parameters and 2.98T tokens, about 93 tokens per parameter, against 67B and 1.5T (about 22) in Table 3. At the other two budgets it is the same direction: 7.7B against Table A3's 10B for $2.46 \times 10^{22}$, and 213B against Llama 3 405B at $3.8 \times 10^{25}$. So the fit with these printed constants recommends a smaller model on more data than the paper's headline Approach 1 and 2 results do, and the paper's own Approach 3 table does not follow from the rounded constants either. The comparison is the lesson: a published scaling law is an estimate with error bars, not a formula to plan a training run by. The "ten times the compute" lines show the same thing at a glance: Kaplan's recommendation (5.5x model, 1.8x tokens), Hoffmann's equal scaling (3.16x each) and this fit (2.83x model, 3.53x tokens) are three different answers.
</details>

### Step 3: A power law in percentages, and what over-training costs

```python
# Kaplan et al. 2020, equation (1.1): L(N) = (N_c / N) ** alpha_N, with alpha_N = 0.076 and
# N_c = 8.8e13, for N = NON-EMBEDDING parameters, on their own data (WebText2) and tokenizer.
ALPHA_N = 0.076

print("a power law means a constant percentage per doubling:")
for factor in (2, 10, 100):
    ratio = factor ** -ALPHA_N
    print(f"  {factor:>3}x more parameters -> loss x {ratio:.4f}  ({(1 - ratio) * 100:.1f}% lower)")

# An illustration of over-training, NOT a claim that the two models are equally good.
N_SMALL, N_LARGE = 8_030_261_248, 70_553_706_496          # parameters of Llama 3 8B and 70B (Lesson 06)
D_OPT = 20 * N_SMALL                                      # 20 tokens per parameter
D_LONG = 15e12                                            # the corpus size, assumed seen once
extra_training = 6 * N_SMALL * (D_LONG - D_OPT)           # extra training FLOPs for the longer run
saved_per_token = 2 * (N_LARGE - N_SMALL)                 # forward FLOPs a served token saves vs the 70B
print()
print(f"8B trained to 20 tokens/param needs {D_OPT / 1e9:,.0f}B tokens; trained on 15T it sees {D_LONG / D_OPT:.0f}x more")
print(f"extra training compute: 6 * N * (15T - {D_OPT / 1e9:,.0f}B) = {extra_training:.2e} FLOPs")
print(f"serving one token on the 8B instead of the 70B saves 2 * (70.55e9 - 8.03e9) = {saved_per_token:.2e} FLOPs")
print(f"the extra training equals that saving after {extra_training / saved_per_token / 1e12:.1f} trillion served tokens")
print("(only if the 8B were as good as the 70B, which nothing in this lesson claims)")
```

**Output:**

```text
a power law means a constant percentage per doubling:
    2x more parameters -> loss x 0.9487  (5.1% lower)
   10x more parameters -> loss x 0.8395  (16.1% lower)
  100x more parameters -> loss x 0.7047  (29.5% lower)

8B trained to 20 tokens/param needs 161B tokens; trained on 15T it sees 93x more
extra training compute: 6 * N * (15T - 161B) = 7.15e+23 FLOPs
serving one token on the 8B instead of the 70B saves 2 * (70.55e9 - 8.03e9) = 1.25e+11 FLOPs
the extra training equals that saving after 5.7 trillion served tokens
(only if the 8B were as good as the 70B, which nothing in this lesson claims)
```

Kaplan's exponent 0.076 means every doubling of the (non-embedding) parameters lowers the loss by about 5%, and a hundredfold increase by about 30%, with no sign of deviation within the range they tested (the paper itself says performance must flatten out eventually). The second half prices over-training: taking the 8B model from the 20-tokens-per-parameter point (161 billion tokens) to 15 trillion costs about $7.2 \times 10^{23}$ FLOPs more, which is of the same order as the whole Gopher budget (5.76e23). The printed break-even, 5.7 trillion served tokens, assumes the 8B model matches the 70B one. It does not, so treat the number as a scale: the question "will this model be served for trillions of tokens?" is a fair one, and a measure of how good the small model is has to come from an evaluation, not from this arithmetic.

### Stretch

Using step 2's closed form, find the compute budget at which the fit's optimal model has exactly 8 billion parameters, and the tokens it would train on. Then compare that token count with the 15 trillion the lab assumed for Llama 3 8B. No solution is given.

### What you should have noticed

The published scaling laws are short formulas that you can evaluate in a few lines, and evaluating them is how you find out what they claim: a loss of 1.9366 for Chinchilla, a flat optimum, and an "optimal" size that depends on which of three methods and which rounded constants you trust. The fits explain why training smaller models on more data became standard, and the Llama 3 paper's own statement is stronger evidence for over-training than any of the arithmetic here: they trained their smaller models "much longer than is compute-optimal" and found they "perform better than compute-optimal models at the same inference budget".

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

## Key takeaways

- **What does the Chinchilla fit say?** Loss is $E + A/N^{0.34} + B/D^{0.28}$; for Chinchilla (70B, 1.4T) the terms are 1.69, 0.0835 and 0.1632, a fitted loss of 1.9366.
- **How flat is the optimum?** At the Gopher budget the fit gives 1.9307 for 32B / 3.0T and 1.9376 for 70B / 1.37T, only 0.007 apart.
- **Does the fit reproduce the paper's tables?** No: its optimum for the Gopher budget is 32.2B parameters and 2.98T tokens, against 67B and 1.5T in Table 3, so a scaling law is an estimate with error bars.
- **What does Kaplan's power law mean in percentages?** Exponent 0.076 means each doubling of non-embedding parameters lowers the loss by about 5.1%.
- **Why did labs train small models far past 20 tokens per parameter?** For serving: the Llama 3 paper says such models "perform better than compute-optimal models at the same inference budget"; the 8B row is about 1,875 tokens per parameter under the lab's assumption.
- **What made base models into assistants?** SFT on demonstrations and then preference optimization; the InstructGPT paper's 1.3B model was preferred to the 175B GPT-3.

## Glossary: terms in one line

- **scaling law**: a fitted formula for how loss changes with parameters, data or compute, usually a power law.
- **compute-optimal**: the split of a fixed training budget between model size and tokens that gives the lowest fitted loss.
- **tokens per parameter**: training tokens divided by parameters; about 20 at Chinchilla's optimum, 1.7 for GPT-3.
- **over-training**: training a model on far more tokens than compute-optimal in order to get a smaller model for serving.
- **SFT**: supervised fine-tuning on prompt and response pairs written by people.
- **RLHF**: fine-tuning a model to maximize a reward model trained on human preference rankings.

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
