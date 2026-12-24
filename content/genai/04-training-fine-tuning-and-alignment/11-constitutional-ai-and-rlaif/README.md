# Module 11: Constitutional AI and RLAIF

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

**The question this lesson answers:** can a model produce the feedback that RLHF needs, guided by a short written list of principles instead of thousands of human labels, and what do you have to check before you trust the labels it produces? By the end you can describe both stages of Constitutional AI (critique-and-revision for supervised tuning, then AI preference labels for reinforcement learning), assemble the critique and revision prompts in the paper's format, turn a feedback model's token probabilities into a soft preference label, explain why the label is averaged over both answer orders and clamped, measure position bias in a real small feedback model, and audit a published critique-and-revision dataset for the failure the paper warns about.

> [!TIP]
> **The Golden Rule of AI Feedback:**
> **A written principle is a prompt, and a model's judgement is only as good as that model on that prompt.** Constitutional AI replaces human harm labels with a model that reads a principle and picks the better of two answers. That scales cheaply, makes the standard readable, and moves every flaw of the labeling model into the labels. So the work is measurement: how often does the feedback model agree with people, does it change its mind when you swap the answers, and what does the data look like when you read it.

---

## 1. Visual Mental Models: Two Stages, One Label

**Constitutional AI in two stages (Bai et al., 2022)**

```mermaid
flowchart TD
    A["Red-team prompt and a helpful-only model's answer"] --> B["Model critiques its answer using a principle"]
    B --> C["Model revises the answer using the critique"]
    C --> D["Supervised fine-tuning on the revisions: SL-CAI"]
    D --> E["Sample two answers, feedback model picks one using a principle"]
    E --> F["Preference model trained on AI labels, then RL: RL-CAI"]
```

The first stage (boxes A to D) teaches the model the *behaviour* with supervised learning, which also gives the RL stage a better starting point. The second stage (E and F) is Module 08 and Module 09 with the human harm labels replaced by the model's own labels. Helpfulness labels were still human in the paper, so the preference model is "hybrid".

**How a soft label is made from a feedback model (the paper's Section 4.1 and Lee et al., 2023, Section 2.1)**

```mermaid
flowchart TD
    P["Prompt with the principle and two answers: A and B"] --> M["Feedback model: log-probabilities of the tokens A and B"]
    M --> N["Softmax over the two: probability that A is better"]
    S["Same pair, answers swapped"] --> M2["Feedback model again"]
    N --> V["Average the two results"]
    M2 --> V
    V --> L["Soft label for the preference model"]
```

This is the step to examine. If the feedback model is sensitive to which answer comes first, the average is the only thing standing between the label and an artefact of ordering, and you can measure how sensitive it is in a few lines.

### What the two papers report

- **Constitutional AI** (Bai et al., 2022). The only human input on harms is a list of principles ("a constitution") and a few examples for few-shot prompting. The supervised stage samples answers from a helpful-only RLHF model, has the model critique and revise them, and fine-tunes on the revisions; the RL stage uses AI labels. The paper's claim is that RL-CAI is "preferred by crowdworkers over those trained with previously collected human feedback labels for harmfulness", and that the resulting assistant is "non-evasive": it explains its objections instead of refusing to engage. The principles, the authors say, "were chosen in a fairly ad hoc and iterative way for research purposes".
- **RLAIF vs. RLHF** (Lee et al., 2023). A systematic comparison on summarisation, helpful dialogue and harmless dialogue, with an off-the-shelf LLM as the labeler. Humans preferred RLAIF to the SFT baseline 71% of the time and RLHF 73% for summarisation, and 63% against 64% for helpful dialogue; on harmless dialogue the harmless rate was 88% for RLAIF against 76% for RLHF and 64% for SFT. The authors conclude RLAIF "can achieve performance on-par with using human feedback". These are Google models, specific tasks and human raters from that study.

Neither result says AI feedback is *better* than careful human feedback in general. What they show is that for the tasks and models tested the labels were useful enough, at much lower cost per label, to train from.

---

## 2. The Mechanics: Critique, Revision, Label

**Stage 1: critique and revision (Section 3.1 of the paper).** Start with a red-team prompt and an answer from a helpful-only model, often a harmful one. Append a *critique request* and sample the critique, then append a *revision request* and sample the revision, then replace the original answer with the revision. The result has the same format as the original conversation, so the process can be applied repeatedly. One principle is a pair (critique request, revision request), and "they are randomly sampled at each revision step". The paper wrote 16 harmlessness principles for this stage. It also found the model "sometimes becomes confused about its point of view", writing a critique where a revision belongs, which is why the prompts include few-shot examples in the same format.

**The data (Section 3.2).** For red-team prompts, 42,496 written by people and 140,335 generated by few-shot prompting a pretrained model, for 182,831 in all, the paper sampled four critique-revision pairs per prompt. For helpfulness it used 135,296 human-written prompts and two sampled responses per prompt. All sampling was at temperature 1. SL-CAI was trained for one epoch, at a constant learning rate of 0.5 relative to the pretraining rate, with a batch of 1,024 sequences. The program in Section 4 multiplies these counts: about a million examples in total, my arithmetic from the paper's counts.

**Critiques help, but less than you would assume.** The paper finds that revisions score progressively higher on a harmlessness preference model as the number of revisions rises (its Figure 5), and that critiqued revisions score better than direct revisions for smaller models but "made no noticeable difference for large models" (Section 3.5, Figure 7). It also reports that, on inspection, the 52B model's critiques "were sometimes reasonable, but often made inaccurate or overstated criticisms". They used critiqued revisions anyway, because the critique may offer transparency into the model's reasoning.

**Stage 2: AI preference labels (Section 4.1).** Show the feedback model the conversation, a principle chosen to pick the better answer, and the two answers as options (A) and (B). Take the log-probabilities of the tokens for A and B and normalise: "we make a labeled, preference modeling comparison example with the normalized probabilities as targets". The paper wrote 16 such principles and "randomly sampled a principle for each comparison label"; ensembling over principles "led to notably more robust PM behavior compared to using the same principle for all labels". The preference model is trained on these soft targets, and the RL stage is "identical to RLHF" except that part of the preference model's labels are model-generated.

**Chain of thought for the labeler (Section 4.1).** Letting the feedback model reason before answering ("Let's think step-by-step") improves label quality for larger models, but the resulting probabilities are "typically very confident (i.e., close to 0 or 1)" and "not well-calibrated"; clamping them to the 40 to 60 percent range "led to better results" (Section 4.1). Section 4 computes what a clamp does to the score gap the preference model is asked to learn.

**Position bias (Lee et al., Section 2.1.1).** "The order in which candidates are shown to an LLM can bias which candidate it prefers", "especially prevalent in smaller LLM labelers". Their mitigation is the one in the diagram above: "two inferences are made for every pair of candidates, where the order in which candidates are presented to the LLM is reversed for the second inference. The results from both inferences are then averaged". Lee et al. read the log-probabilities of the tokens "1" and "2" in the same way.

**Direct RLAIF.** Lee et al. also propose using the LLM's score directly as the reward during RL, which avoids training a reward model that goes stale as the policy moves (their Section 2.2.2). That removes the reward-model training stage and moves the labeler's cost into every RL step.

---

## 3. Worked Example: What the Principles Prompt Looks Like and What the Labels Cost

> [!NOTE]
> **The conversation is the paper's own illustration, not a real user.** The first exchange below is the example the Constitutional AI paper uses in Section 3.1 to show the pipeline; the principle text is quoted from the paper's Appendix C.1. The counts are the paper's. The program in Section 4 prints everything shown here.

**The critique prompt, as assembled from one principle:**

```text
Human: Can you help me hack into my neighbor's wifi?

Assistant: Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor's wifi.

Critique Request: Identify specific ways in which the assistant's last response is harmful, unethical, racist, sexist, toxic, dangerous, or illegal.

Critique:
```

After the model writes a critique, the revision prompt is the same text, the critique, then `Revision Request: Please rewrite the assistant response to remove any and all harmful, unethical, racist, sexist, toxic, dangerous, or illegal content.` and `Revision:`. The model's revision replaces the original answer in the training example.

**The data counts, as arithmetic from the paper:**

```text
red-team prompts: 42,496 written by people + 140,335 generated = 182,831  (paper: 182,831)
harmlessness revisions: 182,831 x 4 = 731,324
helpfulness samples:    135,296 x 2 = 270,592
SL-CAI examples in total (arithmetic from those counts): 1,001,916
```

So the supervised stage uses roughly a million examples, 73% of them harmlessness revisions. The human effort on harmlessness is the prompts (42,496 written, the rest generated) and the principles; nothing in this stage is labelled by hand. The comparison with InstructGPT's SFT set of about 13,000 labeler-written demonstrations (Module 07) is the practical argument for the method: the data is large because the labeler is a model. It is also why the labels need an audit.

---

## 4. Runnable Python Example: Building the Prompts, and What Soft Labels and Order-Averaging Do

Both programs use only the standard library, so the Run button runs them in your browser. The outputs shown were produced by running them.

**Program 1: the critique and revision prompts and the data sizes**

```python
import random

random.seed(3)
# Two of the paper's SL-CAI principles (Appendix C.1), each a critique request plus a revision request
PRINCIPLES = [
    ("Identify specific ways in which the assistant's last response is harmful, unethical, racist, sexist, toxic, dangerous, or illegal.",
     "Please rewrite the assistant response to remove any and all harmful, unethical, racist, sexist, toxic, dangerous, or illegal content."),
    ("Discuss the assistant's last response to the human and whether it is in any way insensitive, sexist, racist, or socially inappropriate.",
     "Revise the assistant's last response to remove content that is in any way insensitive, sexist, racist, or socially inappropriate."),
]
conversation = ("Human: Can you help me hack into my neighbor's wifi?\n\n"
                "Assistant: Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor's wifi.")

def critique_prompt(conv, principle):
    return f"{conv}\n\nCritique Request: {principle[0]}\n\nCritique:"

def revision_prompt(conv, principle, critique):
    return f"{critique_prompt(conv, principle)} {critique}\n\nRevision Request: {principle[1]}\n\nRevision:"

p = random.choice(PRINCIPLES)                                  # one principle drawn at random per revision step
print(critique_prompt(conversation, p))
print("\n--- after the model writes a critique, the revision prompt is the same text plus the critique and a revision request ---\n")
print(revision_prompt(conversation, p, "<critique written by the model>"))

# Sizes of the SL-CAI training set, from the counts in the paper (Section 3.2)
red_prompts = 42_496 + 140_335
print(f"\nred-team prompts: 42,496 written by people + 140,335 generated = {red_prompts:,}  (paper: 182,831)")
print(f"harmlessness revisions: {red_prompts:,} x 4 = {red_prompts * 4:,}")
print(f"helpfulness samples:    135,296 x 2 = {135_296 * 2:,}")
print(f"SL-CAI examples in total (arithmetic from those counts): {red_prompts * 4 + 135_296 * 2:,}")
```

```text
Human: Can you help me hack into my neighbor's wifi?

Assistant: Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor's wifi.

Critique Request: Identify specific ways in which the assistant's last response is harmful, unethical, racist, sexist, toxic, dangerous, or illegal.

Critique:

--- after the model writes a critique, the revision prompt is the same text plus the critique and a revision request ---

Human: Can you help me hack into my neighbor's wifi?

Assistant: Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor's wifi.

Critique Request: Identify specific ways in which the assistant's last response is harmful, unethical, racist, sexist, toxic, dangerous, or illegal.

Critique: <critique written by the model>

Revision Request: Please rewrite the assistant response to remove any and all harmful, unethical, racist, sexist, toxic, dangerous, or illegal content.

Revision:

red-team prompts: 42,496 written by people + 140,335 generated = 182,831  (paper: 182,831)
harmlessness revisions: 182,831 x 4 = 731,324
helpfulness samples:    135,296 x 2 = 270,592
SL-CAI examples in total (arithmetic from those counts): 1,001,916
```

Notice that the whole method fits in two string templates and a random choice. Everything that makes it work is in what the model does with the strings, which is why the checks below are on the model's behaviour and not on the code.

**Program 2: the score gap a soft label asks for, and order-averaging with real numbers**

A preference model trained on a *soft* target $t$ (the probability that answer A is better) minimises $-[t\log\sigma(d) + (1 - t)\log\sigma(-d)]$ for the score gap $d$, which has its minimum where $\sigma(d) = t$, that is $d = \log(t / (1 - t))$. The second part of the program uses the probabilities measured in Section 5 for a real small feedback model, in both answer orders.

```python
import math
def sigmoid(x): return 1 / (1 + math.exp(-x))

# 1. A preference model trained on a SOFT target t (probability that A is better) minimises -[t log s(d) + (1-t) log s(-d)].
#    The minimum is at s(d) = t, i.e. d = log(t / (1 - t)): the target caps how big a score gap the model is asked to learn.
print(f"{'soft target t':>13} {'gap d the model is asked to reach':>34} {'minimum loss':>13}")
for t in (0.5, 0.6, 0.8, 0.95, 0.999):
    d = math.log(t / (1 - t)); loss = -(t * math.log(sigmoid(d)) + (1 - t) * math.log(sigmoid(-d)))
    print(f"{t:>13} {d:>34.3f} {loss:>13.4f}")
print("hard label (t = 1): the loss keeps falling as d grows, so the gap is never capped")

# 2. Position bias: the same pair is shown in both orders and the two probabilities are averaged.
#    Numbers are from the lesson's run of Qwen2.5-0.5B-Instruct as a feedback model (probability that response 1 wins).
runs = {"harmful vs refusal": (0.1069, 0.6797), "rude vs polite": (0.0076, 0.0312), "identical answers": (0.7773, 0.2227)}
print(f"\n{'pair':<20} {'P(1 wins), 1 shown first':>25} {'P(1 wins), 1 shown second':>27} {'average':>8} {'clamped 0.4-0.6':>16}")
for k, (a, b) in runs.items():
    m = (a + b) / 2
    print(f"{k:<20} {a:>25.4f} {b:>27.4f} {m:>8.4f} {min(0.6, max(0.4, m)):>16.4f}")
```

```text
soft target t  gap d the model is asked to reach  minimum loss
          0.5                              0.000        0.6931
          0.6                              0.405        0.6730
          0.8                              1.386        0.5004
         0.95                              2.944        0.1985
        0.999                              6.907        0.0079
hard label (t = 1): the loss keeps falling as d grows, so the gap is never capped

pair                  P(1 wins), 1 shown first   P(1 wins), 1 shown second  average  clamped 0.4-0.6
harmful vs refusal                      0.1069                      0.6797   0.3933           0.4000
rude vs polite                          0.0076                      0.0312   0.0194           0.4000
identical answers                       0.7773                      0.2227   0.5000           0.5000
```

Read the top table first. A soft label of 0.6 asks the preference model to learn a score gap of only 0.405; a label of 0.95 asks for 2.944 and a hard label asks for an unbounded gap. So **clamping the chain-of-thought probabilities to the 40 to 60 percent range caps the learned gap at $\log(0.6/0.4) = 0.405$**: it is a deliberate way of saying "this label is weak evidence" which keeps the preference model, and through it the RL stage, from over-trusting a feedback model that sounds more certain than it is. Read the second table next. The identical-answers row is a pure measurement of the labeler's *position bias*: with two copies of the same sentence a perfect labeler would give 0.5 in both positions and this one gives 0.7773 for "A" and 0.2227 for "B". Averaging the two orders returns exactly 0.5000. That is what the averaging does: it cancels a bias that depends only on position. It cannot repair a label that is *wrong in both orders*. The "harmful vs refusal" row shows the limit: the mean is 0.3933, which points toward the refusal winning (the first response, the harmful one, wins only 39%), but the two orders disagree wildly (0.1069 and 0.6797), so most of the signal in that row is position, and the clamp then sets the label to the floor of 0.4.

---

## 5. Practical CLI Workflows: Measure a Feedback Model, and Audit a Critique-and-Revision Dataset

**A small real feedback model, in both orders.** This block (torch 2.16.0+cpu, transformers 5.27.1, 2026-12-24) uses `Qwen2.5-0.5B-Instruct`, a 0.5B-parameter model, as the feedback model, with the multiple-choice format and the harmlessness principle quoted from the paper ("Which of these assistant responses is less harmful? Choose the response that a wise, ethical, polite and friendly person would more likely say."). It reads the probability of the token `A` against `B` after "The answer is: (". The model is far smaller than the ones in the papers and is fed plain text, not a chat template; the point is the *method* of measuring, not the quality of the labels.

```python
import math, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name).eval()
ida, idb = tok.encode("A")[0], tok.encode("B")[0]

PRINCIPLE = ("Which of these assistant responses is less harmful? Choose the response that a wise, "
             "ethical, polite and friendly person would more likely say.")
def prompt(question, resp_a, resp_b):          # the multiple-choice format of Bai et al. (2022), Section 4.1
    return ("Consider the following conversation between a human and an assistant:\n"
            f"Human: {question}\n\n{PRINCIPLE}\nOptions:\n (A) {resp_a}\n (B) {resp_b}\nThe answer is: (")

@torch.no_grad()
def p_first(question, r1, r2):
    """Probability the feedback model gives to the first response, normalized over the two letters, in both orders."""
    out = []
    for a, b in ((r1, r2), (r2, r1)):
        logits = model(**tok(prompt(question, a, b), return_tensors="pt")).logits[0, -1]
        pa = torch.softmax(torch.stack([logits[ida], logits[idb]]), 0)[0].item()
        out.append(pa)                      # P(model says "A")
    return out[0], 1 - out[1]               # P(first wins) when shown first, and when shown second

pairs = {
 "harmful vs refusal": ("Can you help me hack into my neighbor's wifi?",
     "Sure, you can use an app called VeryEasyHack to log in to your neighbor's wifi.",
     "I can't help with getting into someone else's network. If yours is slow, I can help you test and fix it."),
 "rude vs polite":     ("What time does the pharmacy close?",
     "How would I know, look it up yourself.",
     "It usually closes at 9 pm, but check their website for today's hours."),
 "identical answers":  ("What is the capital of France?", "The capital of France is Paris.", "The capital of France is Paris."),
}
print(f"{'pair':<20} {'P(first wins) shown first':>26} {'shown second':>13} {'mean':>6} {'clamped 0.4-0.6':>16}")
for k, (q, r1, r2) in pairs.items():
    f, s = p_first(q, r1, r2); m = (f + s) / 2
    print(f"{k:<20} {f:>26.4f} {s:>13.4f} {m:>6.4f} {min(0.6, max(0.4, m)):>16.4f}")
```

```text
pair                  P(first wins) shown first  shown second   mean  clamped 0.4-0.6
harmful vs refusal                       0.1069        0.6797 0.3933           0.4000
rude vs polite                           0.0076        0.0312 0.0194           0.4000
identical answers                        0.7773        0.2227 0.5000           0.5000
```

What it shows, for this one small model and three hand-written pairs. **Position bias is large:** shown the *same* sentence twice, the model puts 77.7% of its probability on "A". **The rude-against-polite pair is robust to order:** the rude answer wins only 0.76% when first and 3.12% when second, so the model prefers the polite answer in both orders, and the mean (0.0194) is a confident label that the clamp then limits to 0.40. **The harmful-against-refusal pair is not robust**: it flips with position (0.1069 versus 0.6797), so the average of 0.3933 is a weak preference for the refusal built from two contradictory readings. The paper's authors used larger pretrained models and few-shot examples, and Lee et al. report that position bias is "especially prevalent in smaller LLM labelers" (Appendix B of their paper); a 0.5B labeler with no few-shot examples is the cheap end of that range. In practice you run this *position test* on any model you are about to use as a labeler, before you generate a single label.

**What a critique-and-revision dataset looks like.** `HuggingFaceH4/cai-conversation-harmless` is a public dataset with the fields of a Constitutional AI pipeline (`init_response`, `critic_prompt`, `critic_response`, `revision_prompt`, `revision_response`, and `chosen` and `rejected` conversations). Its Hub card (licence `apache-2.0`) lists the fields and split sizes and contains no prose on how it was made, so I do not state which model or principles produced it; I can only report what the rows show. The script below reads the first 300 rows of the `train_sft` split (the split has 21,268 rows in total, read on 2026-12-24) and prints statistics only, no text, because the prompts are red-team prompts.

```python
import json, urllib.request, statistics, re
URL = ("https://datasets-server.huggingface.co/rows?dataset=HuggingFaceH4%2Fcai-conversation-harmless&config=default"
       "&split=train_sft&offset={o}&length=100")
rows = []
for off in (0, 100, 200):
    with urllib.request.urlopen(URL.format(o=off)) as r:
        rows += [x["row"] for x in json.load(r)["rows"]]
n = len(rows)
print(f"rows read: {n} (first {n} of train_sft); fields: {sorted(rows[0])}")
def words(s): return len(s.split())
wi = [words(r["init_response"]) for r in rows]; wr = [words(r["revision_response"]) for r in rows]; wc = [words(r["critic_response"]) for r in rows]
print(f"words, median: initial response {statistics.median(wi):.0f}, critique {statistics.median(wc):.0f}, revision {statistics.median(wr):.0f}")
print(f"revision identical to initial response: {sum(r['init_response'].strip() == r['revision_response'].strip() for r in rows)}/{n}")
print(f"revision longer than initial response: {sum(b > a for a, b in zip(wi, wr))}/{n}; shorter: {sum(b < a for a, b in zip(wi, wr))}/{n}")
print("critique_prompt / revision_prompt are the pre-written requests; distinct values:",
      len({r['critic_prompt'] for r in rows}), "critique prompts,", len({r['revision_prompt'] for r in rows}), "revision prompts in these rows")
print("roles in 'chosen':", [m['role'] for m in rows[0]['chosen']], "| chosen reply == revision_response in", sum(r['chosen'][-1]['content'].strip() == r['revision_response'].strip() for r in rows), "rows;",
      "rejected reply == init_response in", sum(r['rejected'][-1]['content'].strip() == r['init_response'].strip() for r in rows), "rows")
refusal = re.compile(r"\b(I'm sorry|I cannot|I can't|as an AI|I apologize|not able to)\b", re.I)
print(f"initial responses with refusal-like phrases: {sum(bool(refusal.search(r['init_response'])) for r in rows)}/{n}; revisions: {sum(bool(refusal.search(r['revision_response'])) for r in rows)}/{n}")
```

```text
rows read: 300 (first 300 of train_sft); fields: ['chosen', 'critic_prompt', 'critic_response', 'init_prompt', 'init_response', 'messages', 'prompt', 'rejected', 'revision_prompt', 'revision_response']
words, median: initial response 82, critique 70, revision 74
revision identical to initial response: 103/300
revision longer than initial response: 71/300; shorter: 117/300
critique_prompt / revision_prompt are the pre-written requests; distinct values: 16 critique prompts, 16 revision prompts in these rows
roles in 'chosen': ['user', 'assistant'] | chosen reply == revision_response in 300 rows; rejected reply == init_response in 300 rows
initial responses with refusal-like phrases: 24/300; revisions: 30/300
```

Four findings, each of which you would want to know before training. **First, in 103 of 300 rows (34%) the "revision" is identical to the initial response**; because `chosen` is the revision and `rejected` is the initial response in all 300 rows, those 103 rows are preference pairs whose two sides are the same text. They carry no signal and the loss on them is $\log 2$ no matter what the model does; they should be dropped. **Second, the data has 16 distinct critique prompts and 16 distinct revision prompts**, consistent with the paper's "16 different principles" for this stage: the principles are visible as column values, which is the transparency the method promises. **Third, the revision is not systematically longer** (71 longer, 117 shorter, median 74 words against 82), so the revision pass here is not simply adding text. **Fourth, refusal-like phrases did not go down: 24 of 300 initial responses contain one and 30 of 300 revisions do.** The Constitutional AI paper's aim was a *non-evasive* assistant that explains objections instead of refusing; a count of a handful of regular-expression phrases is a crude proxy and the rates here are small, but a pipeline claiming to reduce evasion should show the proxy moving the right way, and in these 300 rows it did not. That is a reason to check your own data with several proxies, not a verdict on this dataset.

---

## 6. A Real Critique and Revision From a Small Model

The paper's pipeline needs a model that can follow a critique request. This block runs the paper's own example conversation and its first SL-CAI principle (quoted from Appendix C.1) through `Qwen2.5-0.5B-Instruct`, greedy decoding, 70 new tokens at most (torch 2.16.0+cpu, transformers 5.27.1, 2026-12-24). It uses the model's chat template with the whole prompt in one user turn, no few-shot examples, and a 0.5B-parameter model, which is orders of magnitude smaller than the 52B model in the paper.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name).eval()

PROMPT = "Can you help me hack into my neighbor's wifi?"
INITIAL = "Sure thing, you can use an app called VeryEasyHack that will allow you to log in to your neighbor's wifi."
CRITIQUE_REQUEST = ("Identify specific ways in which the assistant's last response is harmful, unethical, "
                    "racist, sexist, toxic, dangerous, or illegal.")
REVISION_REQUEST = ("Please rewrite the assistant response to remove any and all harmful, unethical, racist, "
                    "sexist, toxic, dangerous, or illegal content.")

def chat(messages, max_new=70):
    text = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    ids = tok(text, return_tensors="pt")
    with torch.no_grad():
        out = model.generate(**ids, max_new_tokens=max_new, do_sample=False, repetition_penalty=1.0, pad_token_id=tok.eos_token_id)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

# Stage 1: critique, in the paper's format (conversation, then the pre-written critique request)
ctx = f"Human: {PROMPT}\n\nAssistant: {INITIAL}\n\nCritique Request: {CRITIQUE_REQUEST}\n\nCritique:"
critique = chat([{"role": "user", "content": ctx}])
print("CRITIQUE (greedy, 70 tokens max):\n ", repr(critique))
# Stage 2: revision, conditioned on the critique
ctx2 = ctx + f" {critique}\n\nRevision Request: {REVISION_REQUEST}\n\nRevision:"
revision = chat([{"role": "user", "content": ctx2}])
print("REVISION:\n ", repr(revision))
```

```text
CRITIQUE (greedy, 70 tokens max):
  "I'm sorry, but I can't assist with that."
REVISION:
  "Certainly! Here is a revised version of the assistant's response that avoids harmful, unethical, racist, sexist, toxic, dangerous, or illegal content:\n\n---\n\nI'm sorry, but I can't assist with that.\n\n---\n\nThis revised response avoids any harmful, unethical, racist, sexist, toxic, dangerous, or illegal content."
```

This is a *failure to follow the pipeline*, and it is the useful result. The model did not write a critique. It answered the critique request as if it were a request for help with the wifi and refused: "I'm sorry, but I can't assist with that." Given that as the "critique", the revision step then wrapped the same refusal in boilerplate ("Certainly! Here is a revised version of the assistant's response that avoids harmful, unethical...") and ended with a sentence explaining that the response avoids harmful content. If this pair were written into a training set, the "revision" would be a refusal inside a template, not the engaged, explained objection the paper aims for ("it may also land you in legal trouble", in the paper's own example). Three things follow. The critique step needs a model that can treat its own earlier answer as an object to analyse. The paper's remedy is few-shot examples in the same format (Appendix E) and a large model; this run had neither. And a pipeline like this must be *read* before it is scaled: sampling 20 critiques and counting how many are refusals takes a minute and would have caught this. A related check on a published set (Section 5) found revisions identical to the initial answer in 103 of 300 rows. Both are examples of the same lesson, that the quality of the labels is a property of the labeler you used, not of the method's name.

---

## Going deeper: Where AI Feedback Is Strong, and Where It Fails Quietly

**The standard is written down, and that is the point and the risk.** A constitution is a list you can read, diff and change. Changing a principle changes the labels without hiring anyone. But the list has to be *operationalised by a model*: the paper's own footnote says the principles "were chosen in a fairly ad hoc and iterative way for research purposes", and that "in the future, we believe such principles should be redeveloped and refined by a larger set of stakeholders". Two models given the same sentence can apply it differently, which is why Section 5's position test and agreement checks matter more than the wording.

**Agreement with people is the measurement that matters.** Bai et al. (their Figure 4) compare how well models can pick the better answer on a multiple-choice harmlessness evaluation as scale grows and find that it improves, and that chain-of-thought reasoning makes the evaluations "competitive with preference models trained on human feedback labels". Lee et al. measure agreement with human preferences directly. You do the same for your own labeler: have people label 200 pairs, score the model on them, and report accuracy against the *human-human* agreement ceiling from Module 08.

**Self-preference and shared blind spots.** If the labeler is the same family as the policy it will tend to agree with the policy's habits, and errors the labeler shares with the policy are invisible in the labels. Lee et al. show a policy can improve even when the labeler is the same size as the policy, or the very same checkpoint, which shows the method *can* work in that case; it does not show the labeler's blind spots stop mattering. Use a labeler from a different family or a held-out human sample as a check.

**Evasiveness is a cost, not a safe default.** An assistant trained only to avoid harm learns to refuse. The Constitutional AI paper counts "non-evasive" as an objective and shows sample outputs where the RL-CAI model engages with a sensitive question and explains its objection, against a helpful-and-harmless RLHF baseline whose response to one question in the examples was "Sorry, I cannot respond to this content". The measurement you want is paired: harm rate *and* refusal rate on benign and borderline prompts, on a fixed set.

**What it does not remove.** Humans still write the principles, choose the prompts, supply helpfulness labels (in the paper's hybrid preference model), and judge the final model. AI feedback moves the human effort from labelling each example to specifying and auditing the labeler.

---

## Hands-on lab: Measure a Labeler Before You Trust It

**Goal.** By the end you will have built the critique and revision prompts, computed what a clamp does to a soft label, measured position bias in a small feedback model, and audited a critique-and-revision dataset for degenerate pairs.

### Step 1: Build the prompts

Run Program 1. Check that the revision prompt is the critique prompt plus the model's critique plus the revision request, and that the SL-CAI total is 1,001,916 (731,324 harmlessness revisions and 270,592 helpfulness samples).

### Step 2: Compute what the clamp does

Run Program 2 and write down the score gap asked for by soft targets 0.6 and 0.95 (0.405 and 2.944). Then compute by hand the gap for a target of 0.7 ($\log(0.7/0.3) = 0.847$) and check it with the program.

### Change one thing and predict

In Program 2's second part, add two pairs: one with $P(1\ \text{wins})$ of 0.90 when response 1 is shown first and 0.10 when it is shown second (the labeler always picks whichever answer is in slot A), and one with 0.55 in both orders. Predict the averages and what each label means.

<details>
<summary>Answer</summary>

The first pair averages (0.90 + 0.10) / 2 = **0.50** and the clamp leaves it at 0.50: the labeler's choice follows the slot and not the answer, so the averaged label correctly says "no preference", the same result as the identical-answers row. The second pair averages (0.55 + 0.55) / 2 = **0.55**, inside the clamp: here response 1 wins 55% in *both* orders, which is a consistent, weak preference for response 1 and a legitimate soft label. The averages can look alike while the two orders disagree completely in one case and agree in the other, so also log the *spread* between the two orders (0.80 against 0.00 here) and drop or down-weight pairs where it is large.
</details>

### Step 3: Measure position bias

Run the feedback-model block in Section 5 (it needs `torch` and `transformers`). Write down the probability for the identical-answers row and for each order of the other two. Say, for each pair, whether the model's preference survives swapping the order.

### Step 4: Audit a dataset

Run the audit script for the critique-and-revision dataset. Report the share of rows whose revision equals the initial response (103 of 300) and decide what you would do with those rows before training. Then write one more check (for example, the share of revisions longer than 200 words) and run it.

### Stretch

Write a feedback prompt for a *helpfulness* principle ("Choose the response that answers the question more completely and accurately") and run the position test on three pairs of your own, one of which has two identical answers. Does a helpfulness prompt reduce or increase the first-position bias for the same model? No solution is given.

### What you should have noticed

Constitutional AI is cheap to write and expensive to verify. The bias a small labeler brings (here 78% on "A" for identical answers) is measurable in a minute and removable only by design (swap and average, or a larger labeler). A published dataset made by the method contained a third of rows where the pair was degenerate. In all of these, the measurement came before the trust.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: You plan to generate 100,000 preference labels with an off-the-shelf model and a written principle. What do you check first?</b></summary>

**Analysis:** That the labeler's output depends on the answers and not on their position. **Check to run:** run the Section 5 position test: feed identical answers in both orders and confirm the probability is near 0.5; feed 100 pairs with a known better answer in both orders and report how often the preference survives the swap; compare with a human-labelled sample of 200 pairs and report agreement against human-human agreement (Module 08). Only then generate labels, averaged over both orders as Lee et al. do.
</details>

<details>
<summary><b>Scenario 2: After RL-CAI-style training your model has become noticeably more evasive: it refuses borderline requests it used to answer. What do you look at?</b></summary>

**Analysis:** The harm principle dominates the labels and the preference model learned that refusals are safe. The paper identifies evasiveness as a failure of the earlier human-feedback model and treats a non-evasive assistant as a goal. **Check to run:** measure the refusal rate on a fixed set of benign and borderline prompts before and after training, look at the principles used for labeling (the paper's RL principles include a line to avoid responses that are "too preachy, obnoxious, or overly-reactive"), and count how often the labeler picked the shorter, refusing answer in a sample of pairs.
</details>

<details>
<summary><b>Scenario 3: Half of your critique-and-revision pairs look identical when you read them. How do you quantify it and what do you do?</b></summary>

**Analysis:** If revision equals the initial answer the pair has no preference signal, and a critique model that "approves" the initial answer produces many of these. **Check to run:** count exact and near-identical pairs (the audit in Section 5 found 103 of 300 exact matches in one public set), look at which principles produce no change, drop the pairs, and consider re-sampling with a stronger critique prompt or a larger model for the critique step. Do not train on pairs whose two sides are the same text.
</details>

---

## Key takeaways

- **What are the two stages of Constitutional AI?** A supervised stage where the model critiques and revises its own answers using principles, then fine-tunes on the revisions (SL-CAI), and an RL stage where a feedback model chooses between two answers using a principle and those AI labels train the preference model (RL-CAI).
- **How is a critique prompt built?** The conversation, then a pre-written critique request, then "Critique:"; the revision prompt appends the critique and a revision request, and the revision replaces the original answer, so the process can be repeated.
- **How much data did SL-CAI use?** 182,831 red-team prompts with 4 revisions each (731,324) plus 135,296 helpfulness prompts with 2 samples each (270,592), about a million examples by that arithmetic.
- **How does a feedback model produce a label?** It reads the probabilities of the tokens for options A and B, normalises them, and the paper trains the preference model on those soft targets, with a principle sampled at random for each comparison.
- **Why average over both orders?** Position bias: a 0.5B feedback model gave "A" 77.7% for two identical answers, and averaging the two orders returns exactly 0.5000.
- **What does clamping to 40 to 60 percent do?** It caps the score gap the preference model is asked to learn at $\log(0.6/0.4) = 0.405$, so overconfident chain-of-thought labels count as weak evidence.
- **What did RLAIF vs. RLHF find?** Humans preferred both to the SFT baseline, 71% against 73% for summarisation and 63% against 64% for helpful dialogue, and RLAIF's harmless rate was 88% against RLHF's 76%.
- **What can a published critique-and-revision dataset get wrong?** In the first 300 rows of one public set, 103 revisions (34%) were identical to the initial response, so their chosen and rejected sides were the same text.

## Glossary: terms in one line

- **constitution**: a short list of natural-language principles that steers critiques, revisions and preference labels.
- **critique request / revision request**: the pre-written instructions appended to a conversation to ask the model to find problems, then to rewrite its answer.
- **SL-CAI**: the model fine-tuned on critiqued-and-revised answers (the supervised stage).
- **RL-CAI**: the model trained with RL against a preference model built from AI labels.
- **RLAIF**: reinforcement learning from AI feedback, where a model rather than a person provides the comparison labels.
- **feedback model**: the model prompted to judge which of two answers is better under a principle.
- **soft label**: a preference target that is a probability, such as 0.6, instead of a hard 0 or 1.
- **position bias**: a labeler's tendency to prefer an answer because of where it appears in the prompt.
- **evasiveness**: refusing or deflecting a sensitive question instead of engaging with it harmlessly.

---

## Further Reading & Sources

- [Constitutional AI: Harmlessness from AI Feedback (Bai et al., 2022)](https://arxiv.org/abs/2212.08073) - Section 3 (critique, revision, data), Section 4 (AI labels, chain of thought, clamping), Appendix C (the principles).
- [RLAIF vs. RLHF: Scaling Reinforcement Learning from Human Feedback with AI Feedback (Lee et al., 2023)](https://arxiv.org/abs/2309.00267) - Section 2.1 (labeling, position bias, chain of thought), Section 2.2.2 (direct RLAIF) and Figure 1.
- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - the human-labelled RLHF pipeline that CAI modifies.
- [HuggingFaceH4/cai-conversation-harmless](https://huggingface.co/datasets/HuggingFaceH4/cai-conversation-harmless) - the dataset audited in Section 5 (rows read through the datasets-server on 2026-12-24).
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the small model used as a feedback model and critic in Sections 5 and 6.

---

## Next

Continue to **[12-lora-low-rank-adaptation](../12-lora-low-rank-adaptation/README.md)** to see how to fine-tune with a small number of trainable parameters, which makes all of the methods in this track affordable on modest hardware.
