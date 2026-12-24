# Module 16: When to Fine-Tune vs. Prompt vs. RAG

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Adaptation:**
> **Ask what is missing, not what is fashionable.** If the model could do the task but does not know how you want it done, show it (a prompt with examples). If it does not know a fact, give it the fact at question time (retrieval). If it knows enough but you need a behaviour or a format to be cheap, fast and consistent over millions of requests, change the weights (fine-tuning). The order to try them in is the order of cost: prompt, then retrieval, then fine-tuning. Decide with a test set and numbers, because on a task you have measured, the answer is often a surprise.

**The question this lesson answers:** you have a task and a model that does it badly. Should you rewrite the prompt, retrieve documents into the prompt, or fine-tune? You should leave able to say what each tool changes, to run the same comparison yourself on a small task and on a small set of facts, to count what each option costs in tokens and FLOPs, and to name the cases where each one is the wrong choice.

---

## 1. Visual Mental Models: Where the Information Lives

**Step 1: three places to put what the model needs**

```mermaid
flowchart TD
    Q["Request"] --> M["Model weights<br/>fine-tuning changes these"]
    Q --> P["Prompt<br/>instructions and examples"]
    Q --> R["Retrieved text<br/>facts looked up per request"]
    M --> A["Answer"]
    P --> A
    R --> A
```

**Step 2: the decision, in the order of cost**

```mermaid
flowchart TD
    S["Write a test set<br/>and a score"] --> T{"Does a prompt with<br/>1 to 4 examples pass?"}
    T -- yes --> U["Ship the prompt<br/>re-check cost at volume"]
    T -- no --> V{"Is the gap<br/>missing facts?"}
    V -- yes --> W["Retrieve the facts<br/>into the prompt"]
    V -- no --> X["Fine-tune for the<br/>behaviour or format"]
```

**Step 3: what changes when the world changes**

```mermaid
flowchart TD
    C["A fact changes"] --> R1["Retrieval: edit one document<br/>takes effect now"]
    C --> P1["Prompt: edit the text<br/>takes effect now"]
    C --> F1["Fine-tuned weights<br/>retrain, evaluate, redeploy"]
```

Each tool puts information in a different place and so has a different update path. A prompt is rewritten in seconds and costs tokens on every request. A retrieved passage costs a lookup and tokens on every request and can be edited like any document. Fine-tuned weights cost a training run once, add nothing to the request, and can only be changed by training again. Lewis et al. (2020), who introduced retrieval-augmented generation, put the problem this way: pretrained models store facts in their parameters but their "ability to access and precisely manipulate" them is limited, and "providing provenance and updating world knowledge remain open research problems"; their answer was to pair the parametric model with a non-parametric store that can be inspected and replaced.

The sections below test these claims on a small model with two constructed tasks: a format-extraction task, where the prompt turns out to be enough, and a set of facts, where it does not.

---

## 2. Reference: The Three Tools Side by Side

| | Prompt (with examples) | Retrieval (RAG) | Fine-tuning (LoRA) |
| :--- | :--- | :--- | :--- |
| **What it changes** | the request | the request, with looked-up text | the weights |
| **Good at** | format, tone, short instructions, quick iteration | facts that are not in the model, facts that change | consistent behaviour or format at low per-request cost, style |
| **Weak at** | very long or many examples (tokens on every call) | questions with no identifying words, reasoning over many passages | adding new facts, fast updates |
| **Cost per request** | prompt tokens (grows with examples) | retrieval plus passage tokens | none beyond the model |
| **Cost to change** | edit text | edit the store | train, evaluate, deploy again |
| **Failure you can see** | prompt too long, drift between versions | wrong passage retrieved | stale answers, no provenance |
| **Measured in this lesson** | 1 example solves the task | 60/60 facts with the right passage | 55% on a new question form |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Prompt tokens per request, no examples | 18.4 | measured with the tokenizer, 100 test prompts |
| Prompt tokens per request, 1, 2, 8, 16 examples | 73.4, 111.4, 342.4, 642.4 | same |
| Held-out exact match, 1 example in the prompt | 1.00 and 0.90 | measured, two test sets of 100 |
| Held-out exact match after Module 14 fine-tuning | 1.00 and 1.00 | Module 14 |
| Facts known to the base model with no help | 0 of 60 (all three question forms) | measured |
| Fine-tuned on the statements, other question forms | 0.55 and 0.55 | measured, 60 questions each |
| Fine-tuned on three phrasings, never-seen phrasings | 0.88 and 0.92 | measured |

---

## 3. Worked Example: One Team, Two Problems

> [!NOTE]
> **A constructed scenario, not a real incident.** The team, the product and the "projects" are invented, and the facts are fictional. The numbers are real: they come from the programs below, run on `Qwen/Qwen2.5-0.5B` on one laptop GPU.

**Setup (assumptions).** A team has two requests to serve with a small model. Problem A is extraction: read a sentence about a person and return `{"name":..,"age":..,"city":..,"role":..}` as compact JSON. Problem B is lookup: answer "in which city will project X launch?" from an internal list of 60 projects that changes every week. They are choosing between prompting, retrieval and fine-tuning for each.

**Problem A.** With no examples the base model returns valid JSON for 63% of the requests on one test set and 35% on the other, and never gets all four fields right (exact match 0.00 and 0.00). With **one** worked example in the prompt, exact match is 1.00 and 0.90. With two it is 1.00 and 0.98, and with four, 0.99 and 1.00. The Module 14 fine-tune reaches 1.00 and 1.00. So the accuracy gap between prompting and fine-tuning is at most about 10 points at one example and 0 to 2 points at two or more; it is not the reason to fine-tune. The reason is cost. A prompt with two examples is 111.4 tokens per request against 18.4 for the fine-tuned model, 93 extra tokens on every call. In FLOPs, with the rule of thumb of 2N per forward token and 6N for training, the fine-tuning run (250 steps, 79,700 tokens) costs 2.36e14 FLOPs and each two-example prompt costs 9.19e10 extra: **the run pays back after about 2,600 requests**, or about 100 if training is stopped when accuracy first hits 0.98, at step 10. This counts compute only: it leaves out the time to write and check the training data, the evaluation, hosting two models and the cost of retraining when the format changes.

**Problem B.** With no help the base model gets 0 of 60 project cities right in all three question forms: the facts are not in it, as they should not be, since the projects are invented. With the right statement retrieved into the prompt it gets 59, 60 and 60 of 60. After LoRA fine-tuning on the 60 statements it answers 60 of 60 when the question is written as the training sentence's opening, but only 33 of 60 (0.55) when the question is worded as a question or paraphrased. Then 20 projects move to new cities: the retrieval system, after one edit to the store, answers all 20 correctly and none with the old city; the fine-tuned model, which nobody retrained, answers the new city for 0 of 20 and the old one for 10 of 20.

**What the team should take away.** Problem A is a format problem: prompt first, and fine-tune only if the volume makes the extra tokens expensive. Problem B is a knowledge problem: retrieval, because the facts change and because fine-tuning on one phrasing taught the sentence, not the fact. Neither answer comes from a general rule: both come from a score on a test set, which is what the programs below compute.

---

## 4. Runnable Python Example: The Cost Arithmetic and the Retrieval Half

Two standard-library programs (Run button). The first counts the break-even between training and long prompts from the measured token counts. The second measures the retrieval half of a RAG system on its own, which is where it fails most often.

### Python (`break_even.py`)

```python
# break_even.py - when does fine-tuning pay back its training compute, counted in FLOPs (no prices, no invented numbers)?
N = 494_032_768                      # Qwen2.5-0.5B parameters
FWD, TRAIN = 2 * N, 6 * N            # rule of thumb: ~2N FLOPs per token forward, ~6N for forward + backward

steps, batch, tokens_per_example = 250, 8, 39.85    # the Module 14 run; mean tokens per training example (measured with the tokenizer)
train_tokens = steps * batch * tokens_per_example
train_flops = TRAIN * train_tokens
print(f"training run: {steps} steps x {batch} examples x {tokens_per_example} tokens = {train_tokens:,.0f} tokens -> {train_flops:.2e} FLOPs")

base_prompt = 18.4                   # mean prompt tokens per request with no examples (measured)
shots = {1: 73.4, 2: 111.4, 4: 187.4, 8: 342.4, 16: 642.4}   # mean prompt tokens per request with k examples (measured)
print(f"\n{'prompt examples k':>18}{'extra tokens/request':>22}{'extra FLOPs/request':>21}{'break-even requests':>21}")
for k, toks in shots.items():
    extra = toks - base_prompt
    print(f"{k:>18}{extra:>22.1f}{FWD * extra:>21.2e}{train_flops / (FWD * extra):>21,.0f}")

# the same training run, but stopped when held-out accuracy first reached 0.98 (step 10 in the lesson's run)
short = TRAIN * 10 * batch * tokens_per_example
print(f"\nsame comparison if training had stopped at step 10: {short:.2e} FLOPs -> break-even vs k=2 prompt: {short / (FWD * (shots[2] - base_prompt)):,.0f} requests")
```

**Output:**

```text
training run: 250 steps x 8 examples x 39.85 tokens = 79,700 tokens -> 2.36e+14 FLOPs

 prompt examples k  extra tokens/request  extra FLOPs/request  break-even requests
                 1                  55.0             5.43e+10                4,347
                 2                  93.0             9.19e+10                2,571
                 4                 169.0             1.67e+11                1,415
                 8                 324.0             3.20e+11                  738
                16                 624.0             6.17e+11                  383

same comparison if training had stopped at step 10: 9.45e+12 FLOPs -> break-even vs k=2 prompt: 103 requests
```

Reading it. The break-even moves with the number of examples you would otherwise carry: 4,347 requests against a one-example prompt, 383 against a sixteen-example one. It also depends strongly on how long you train: stopping at step 10 instead of 250 cuts the training cost 25 times, which is why the training curve (Module 14) is part of the cost model. Three things are left out on purpose and usually dominate: preparing the training set, evaluating the result and serving a second model. A prompt prefix can also be cached by some servers, which would shrink the extra tokens; I did not measure that, so the table is the worst case for the prompt.

### Python (`retrieval_check.py`)

```python
# retrieval_check.py - the retrieval half of a RAG system, measured on its own: does the right statement come back?
import random, re

CITIES = ["Pune", "Oslo", "Lima", "Kyoto", "Accra", "Perth", "Quito", "Cork", "Tunis", "Hanoi", "Porto", "Delhi",
          "Cairo", "Bern", "Lagos", "Seoul", "Riga", "Malmo", "Dubai", "Turin", "Split", "Basel", "Hue", "Nuuk"]
CODES = ["Aldor","Brisk","Cedar","Dunmore","Ember","Falken","Garnet","Halcyon","Ivory","Jasper","Kestrel","Lumen","Marlow","Nimbus","Onyx","Pelham","Quarry","Rowan","Sable","Tamsin",
         "Umber","Vesper","Wren","Xenia","Yarrow","Zephyr","Alder","Birch","Cobalt","Dapple","Elm","Fable","Gable","Harbor","Indigo","Juniper","Kelp","Lark","Mica","Nettle",
         "Orchid","Pine","Quill","Reed","Slate","Thistle","Umbra","Vale","Willow","Yew","Amber","Basil","Clover","Dune","Echo","Fern","Glade","Heron","Iris","Jade"]
random.seed(0)
facts = {c: random.choice(CITIES) for c in CODES}                      # constructed: project codename -> launch city
store = [f"The launch city of project {c} is {city}." for c, city in facts.items()]
words = lambda s: set(re.findall(r"[a-z]+", s.lower()))

def retrieve(q):                                                        # top-1 by number of shared words
    return max(store, key=lambda s: len(words(q) & words(s)))

ASK = {"statement prefix": lambda c: f"The launch city of project {c} is",
       "question":         lambda c: f"Q: In which city will project {c} launch?\nA:",
       "paraphrase":       lambda c: f"Project {c} will be launched in the city of",
       "no code word":     lambda c: "Which city hosts the launch?"}
for name, f in ASK.items():
    hits = sum(retrieve(f(c)) == store[i] for i, c in enumerate(CODES))
    print(f"{name:<18} top-1 retrieval {hits}/{len(CODES)}")

# the failure mode: a misspelt codename still matches nothing by word overlap, and ties go to the first statement
print("misspelt 'Halcyon' as 'Halcion' ->", retrieve("Which city will project Halcion launch in?"))
print("ties between statements for the no-code-word question:", sum(len(words(ASK['no code word'](None)) & words(s)) == max(len(words(ASK['no code word'](None)) & words(t)) for t in store) for s in store), "of", len(store))
```

**Output:**

```text
statement prefix   top-1 retrieval 60/60
question           top-1 retrieval 60/60
paraphrase         top-1 retrieval 60/60
no code word       top-1 retrieval 1/60
misspelt 'Halcyon' as 'Halcion' -> The launch city of project Aldor is Cairo.
ties between statements for the no-code-word question: 60 of 60
```

Reading it. A word-overlap retriever finds the right statement every time when the question carries the project's code name, whatever the phrasing, because the code name is the only word that distinguishes the statements (the right statement wins by one shared word). It fails completely when the question has no such word (1 of 60 is the first statement winning every tie) and, worse, it fails silently: the misspelt name returns another project's fact, with a confident-looking sentence for the model to read. A real system uses embeddings and a similarity threshold instead of word overlap, but the lesson carries over: measure retrieval separately from generation, include questions with misspellings and with no identifying word, and decide what the system does when nothing matches.

---

## 5. Practical CLI Workflows: Running the Comparison Yourself

Library blocks need `torch`, `transformers` and (for the fine-tuning part) `peft`. Versions: torch 2.11.0+cu128, transformers 5.27.1, peft 0.22.0, on the RTX PRO 500 laptop GPU shared with other jobs, base model `Qwen/Qwen2.5-0.5B`, greedy decoding, 2026-12-24.

**Build the prompt with k examples and score it with the same scorer as Module 14.**

```python
shots_pool = task.train_set(400)
HEADER = "Extract name, age, city and role from the text as compact JSON.\n\n"

def build(k, row):
    shots = "".join(f"{s['prompt']}{s['target']}\n\n" for s in shots_pool[:k])
    return (HEADER if k else "") + shots + row["prompt"]

# for each k: generate greedily, cut at the first newline, parse as JSON, compare with the true record
ptoks = lambda k: sum(len(tok(build(k, r)).input_ids) for r in tests["new name+city pairs"]) / 100
```

```text
 shots   prompt tokens/request   held-out exact match (valid JSON)
     0                    18.4   new name+city pairs: 0.00 (0.63) | new sentence template: 0.00 (0.35)
     1                    73.4   new name+city pairs: 1.00 (1.00) | new sentence template: 0.90 (1.00)
     2                   111.4   new name+city pairs: 1.00 (1.00) | new sentence template: 0.98 (1.00)
     4                   187.4   new name+city pairs: 0.99 (1.00) | new sentence template: 1.00 (1.00)
     8                   342.4   new name+city pairs: 0.98 (1.00) | new sentence template: 1.00 (1.00)
    16                   642.4   new name+city pairs: 0.96 (1.00) | new sentence template: 1.00 (1.00)
```

Two readings. First, one example is enough for this task: the format is a pattern the model can copy. Second, more examples did not help on the first test set (1.00, 1.00, 0.99, 0.98, 0.96). Each score is out of 100, so 0.98 has a 95% Wilson interval of about 0.93 to 0.99 and 0.96 of 0.90 to 0.98; the downward drift is within what one test set can resolve, but it shows there is no reason to assume more examples are better. The fine-tuned model's held-out score (1.00 and 1.00) is not distinguishable from the prompted one at two or more examples; at one example the second test set (0.90, interval 0.83 to 0.95) is below it.

**Inject facts: closed book, with retrieval, and with LoRA.** The facts are 60 constructed projects, each with a launch city drawn from 24; chance is 0.042.

```python
STATE = lambda c, city: f"The launch city of project {c} is {city}."
ASK = {"statement prefix": lambda c: f"The launch city of project {c} is",
       "question":         lambda c: f"Q: In which city will project {c} launch?\nA:",
       "paraphrase":       lambda c: f"Project {c} will be launched in the city of"}
# A: ask the base model.  B: put the top-1 retrieved statement before the question.
# C: LoRA (r=16, all linear), 120 steps of batch 8 on the 60 statements, loss on every token, then ask closed-book.
# D: 20 projects change city: update the store (B) or change nothing (C) and ask again.
```

```text
60 constructed facts, 24 possible cities (chance = 0.042)
A. closed book, base model:         {'statement prefix': 0.0, 'question': 0.0, 'paraphrase': 0.0}
B. retrieval (top-1 statement) in the prompt: {'statement prefix': 0.983, 'question': 1.0, 'paraphrase': 1.0}
   step  30 loss 0.960
   step  60 loss 0.570
   step  90 loss 0.441
   step 120 loss 0.423
   trained 120 steps in 36s
C. LoRA fine-tuned on the statements, closed book: {'statement prefix': 1.0, 'question': 0.55, 'paraphrase': 0.55}
D. 20 changed facts, question form, (answers new city, answers OLD city):
   fine-tuned model, nothing updated: (0.0, 0.5)
   base model + updated store (retrieval): (1.0, 0.0)
```

Reading it. A: the base model has no way to know invented facts, and it scores 0 of 60, below chance, because it also does not output one of the 24 cities. B: with the right statement in the prompt it reads the answer: 59 of 60 in one form and 60 of 60 in the others (retrieval itself was 60 of 60, so the one miss is the reader). C: the fine-tuned model reproduces the training sentence's own opening perfectly (1.00) but answers only 33 of 60 when the same fact is asked as a question or as a paraphrase: 0.55 with a 95% interval of 0.43 to 0.67. The training loss ended at 0.42, not near zero, because every token of the sentence is in the loss, not just the city. D: after the world changes, the model that was not retrained gives the new city for none of the 20 and the old city for 10 of them; with retrieval, one edit to the store gave 20 of 20 and no stale answer.

**Does varied phrasing help?** Same facts, but each is trained as three different sentences (a statement, a Q and A pair, a paraphrase: 180 sentences, 120 steps), then tested on two phrasings that never appear in training:

```text
180 training sentences = 60 facts x 3 phrasings
E1. phrasings seen in training : {'statement prefix': 0.933, 'question': 0.917, 'paraphrase': 0.967}
E2. phrasings never seen       : {'unseen phrasing 1': 0.883, 'unseen phrasing 2': 0.917}
```

Training on three phrasings lifted the unseen-phrasing accuracy to 0.88 and 0.92 (53 and 55 of 60; intervals 0.78 to 0.94 and 0.82 to 0.96), against 0.55 when there was a single phrasing. That is the direction Ovadia et al. report ("training on many varied phrasings of the same fact may help"), and it also cost three times the training data for 60 short facts. It does not make fine-tuning a good way to keep a changing list of facts: part D's problem is untouched.

---

## Going deeper: what the evidence says and what these tests cannot say

**Prompting versus fine-tuning for format.** The extraction task is easy for a pretrained model once it sees a pattern: the model already knows how to read a sentence and copy a structure. A fine-tune of 10 steps moved held-out exact match from 0.00 to 0.98 and 1.00, but so did one example in the prompt. This is the typical shape of the format case: a prompt can carry the whole specification. The case for fine-tuning is volume (fewer tokens per request), consistency at the margin, and the possibility to use a smaller model; it is not that prompting cannot work. The case against it is that a fine-tuned model is a second artifact to evaluate, version and host.

**Knowledge injection.** Ovadia et al. (2023) compared unsupervised fine-tuning with RAG for injecting knowledge and report that RAG did better "for both knowledge seen during training and entirely new knowledge", that fine-tuning gave modest gains, and that models "struggle to learn new facts through unsupervised fine-tuning". Gekhman et al. (2024) studied closed-book question answering and found that "examples that introduce new knowledge are learned much more slowly than examples consistent with what the model already knows", and that once learned they increase the tendency to hallucinate; their conclusion is that facts come mainly from pretraining and fine-tuning mostly teaches the model to use what it knows. My experiment is much smaller than either (one 0.5B model, 60 invented facts, 120 steps, one seed) but points the same way: single-phrasing fine-tuning learned the sentence, not the fact (1.00 against 0.55), and varied phrasings narrowed the gap (0.88 to 0.92). I did not measure the hallucination effect, and I did not test what happens to the model's other abilities after fine-tuning on invented facts.

**What the retrieval numbers hide.** Retrieval here was easy: statements are short, each has a unique code name, and the store has 60 entries. Real stores have long passages, near-duplicates and questions that need several of them, and the reading step then matters. The one miss in B shows that the reader can fail even with the right text in front of it. The failure of the word-overlap retriever on a question with no identifying word, and its silent return of a wrong fact for a misspelt name, are the cases to test before shipping.

**Combining the tools.** A common design uses all three: fine-tune for the output format and tone, retrieve for facts, and keep a short prompt for instructions. I did not build or measure a combined system here; the sections above measure each tool alone on the problem it is supposed to solve. A combined system adds a new evaluation question: whether the fine-tuned model still reads retrieved context as well as the base model does. Test that explicitly, on questions where the retrieved passage contradicts what the model would otherwise say.

**What the cost model leaves out.** The break-even counts only the FLOPs of training and of extra prompt tokens. A fine-tune also needs labelled data, a held-out set, evaluation runs, a place to store and serve the adapter or merged model, and a plan for retraining; a prompt needs a regression test every time it is edited; retrieval needs an index, a refresh job and a retrieval test. These costs are real and I have not put numbers on them because I have none that I measured.

**Test sets and uncertainty.** Every score above comes from 60 or 100 examples. A difference of two points between two settings on 100 examples is within noise (0.98 and 0.96 have overlapping intervals); a difference of 33 points (0.55 against 0.88) is not. Decide how big a difference matters to you before you run the comparison, and size the test set to resolve it.

---

## Hands-on lab: prompt, retrieve, fine-tune, then change the world

**Goal.** By the end you will have scored a prompt-only baseline against the Module 14 fine-tune on the same held-out sets, computed the break-even in FLOPs, measured retrieval on its own, and watched what happens to a fine-tuned model and a retrieval system when 20 facts change.

**Setup.** Steps 1 and 2 are the standard-library programs of Section 4 (Run button). Steps 3 and 4 need `pip install torch transformers peft` and the base model; they run in minutes on a GPU with 3 GB free. The task generator and scorer are those of Module 14 (`task.py`); the 60 facts and three question forms are in Section 5.

### Step 1: The cost arithmetic

Run `break_even.py`. Find the break-even in requests against a two-example prompt, and against a sixteen-example prompt.

Expected: 2,571 and 383; and 103 when training stops at step 10.

### Step 2: The retrieval half

Run `retrieval_check.py`. Note which question forms retrieve correctly, which do not, and what the misspelt name returns.

### Change one thing and predict

In `retrieval_check.py`, change `retrieve` so that it returns `None` when the best statement ties with the runner-up on the number of shared words (a tie means no word singles out one statement):

```python
def retrieve(q):
    scores = sorted(((len(words(q) & words(s)), i) for i, s in enumerate(store)), reverse=True)
    if scores[0][0] == scores[1][0]: return None
    return store[scores[0][1]]
```

**Before you run it**, predict what happens to (a) the three question forms that contain the code name, (b) the question with no code word, and (c) the misspelt name.

<details>
<summary>Answer</summary>

I ran it. The three forms with a code name keep 60/60 correct and 0 declined: the right statement beats every other by one shared word (for example 7 against 6, 4 against 3, 5 against 4 for the three forms with one project), so there is no tie. The no-code-word question now returns nothing for all 60 (correct 0/60, declined 60) instead of returning the first statement 60 times, and the misspelt name returns `None` instead of another project's fact. A margin test turns two silent wrong answers into explicit "nothing found" results, which the calling code can answer honestly. It does not make retrieval better at questions it cannot answer: it makes it say so.
</details>

### Step 3: Prompting against fine-tuning

Run the prompt-only evaluation of Section 5 for `k` in 0, 1, 2, 4, 8, 16 and compare with the fine-tuned model's held-out scores from Module 14. Write down at what `k` the two become indistinguishable on 100 examples.

### Step 4: Change the world

Run the fact experiment of Section 5 (parts A to D). Then change the number of training steps from 120 to 30 and report what happens to the "question" accuracy. Finally, train on the three-phrasing set and test on a phrasing of your own.

### Stretch

Design a combined system for a customer-support assistant that must answer from a changing policy document and always reply in a fixed JSON format. State what you would prompt, what you would retrieve and what you would fine-tune, which test would tell you each part works, and what you would do if the retrieved passage and the model's own answer disagree. No solution is given.

### What you should have noticed

For the format task, one example in the prompt did what a training run did. For the facts, the fine-tuned model knew the sentence but not the fact, retrieval followed the world as soon as the store changed, and the fine-tuned model did not. The retriever's weak spot was a question without an identifying word, not the language model.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A fine-tuned support bot repeats last quarter's prices after the price list changed. What went wrong and what do you do?</b></summary>

The prices were put in the weights, and the weights cannot be edited. In the fact experiment the fine-tuned model answered the old city for 10 of 20 changed projects and the new one for none, while the retrieval system answered all 20 correctly after one edit to the store. Move volatile facts to a retrieved store with a refresh job; keep the fine-tune for behaviour and format. Add a test that changes a fact and checks the answer, so a stale fact is found by a test before a user finds it.
</details>

<details>
<summary><b>Checkpoint 2: The retrieval system answers confidently and wrongly for some questions. How do you find the cause?</b></summary>

Separate the retriever from the reader, as in Section 4. Log the retrieved passage for each failing question: if it is the wrong passage, the retrieval is at fault (in the lesson's check, a question with no identifying word returned the first statement and a misspelt name returned another project's fact); if it is the right passage, the reader is at fault (one of 60 in the lesson's run). Fix retrieval with better matching and a "nothing found" path; fix the reader with a clearer prompt or a better model. Measure each stage on its own test set.
</details>

<details>
<summary><b>Checkpoint 3: A colleague proposes fine-tuning because the prompt "keeps getting long". What do you compute before agreeing?</b></summary>

The extra tokens per request, the number of requests, and the break-even in the way of `break_even.py`: with two examples the lesson's run paid back after about 2,600 requests, with sixteen after about 380. Then check that a shorter prompt (one example, since one sufficed on this task) does not already solve the problem, that prefix caching is not available, and that the fine-tuned model passes the same test set. If the volume is below the break-even, shortening the prompt is cheaper than a second model to maintain.
</details>

---

## Key takeaways

- **What does each tool change?** A prompt changes the request, retrieval adds looked-up text to the request, and fine-tuning changes the weights; so they differ in update speed, per-request cost and what they can teach.
- **When is a prompt enough?** When the model can do the task and needs only a pattern: on the JSON extraction task one example gave exact match 1.00 and 0.90 on the two held-out sets, against 0.00 with none.
- **When does fine-tuning pay off for a format?** When volume makes the extra prompt tokens costly: a two-example prompt adds 93 tokens per request (111.4 against 18.4), and the 250-step run of Module 14 breaks even after about 2,600 requests in FLOPs (about 100 if stopped at step 10).
- **Can you fine-tune a model to know facts?** Poorly: fine-tuned on one sentence per fact, the model scored 1.00 on that sentence's opening but 0.55 on the same fact asked as a question or a paraphrase, against 0.88 to 0.92 when three phrasings were used in training.
- **What happens when facts change?** After 20 of 60 facts changed, the fine-tuned model gave the new answer for 0 of 20 and the old one for 10, while retrieval answered 20 of 20 after one edit.
- **Where does retrieval fail?** In the retriever: a question without an identifying word retrieved the right statement 1 time in 60, and a misspelt name returned another project's fact with no warning; measure retrieval separately from generation.
- **How do you decide?** With a held-out test set, a stated minimum difference that matters and an interval on every score: 0.55 against 0.88 on 60 questions is a real difference and 0.98 against 0.96 on 100 is not.

## Glossary: terms in one line

- **in-context learning (few-shot prompting)**: giving worked examples in the prompt so the model copies the pattern with no weight change.
- **RAG (retrieval-augmented generation)**: retrieving text from a store and placing it in the prompt before the model answers.
- **parametric knowledge**: what the model has stored in its weights.
- **non-parametric memory**: an external store, such as a document index, that can be edited without training.
- **fine-tuning**: continuing to train a pretrained model, here with LoRA, so that its weights change.
- **break-even**: the number of requests after which a one-off training cost is paid back by cheaper requests.
- **held-out set**: examples the model never saw in training or in the prompt, used to score a method.
- **exact match**: a score that counts an answer only if it equals the reference completely.
- **Wilson interval**: a 95% confidence interval for a proportion measured on a small test set.

---

## Further Reading & Sources

- [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (Lewis et al., 2020)](https://arxiv.org/abs/2005.11401) - parametric and non-parametric memory, and the open problems of provenance and updating knowledge.
- [Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs (Ovadia et al., 2023)](https://arxiv.org/abs/2312.05934) - RAG against unsupervised fine-tuning for new and for seen knowledge.
- [Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations? (Gekhman et al., 2024)](https://arxiv.org/abs/2405.05904) - new facts are learned slowly during fine-tuning and then raise hallucination.
- [LoRA (Hu et al., 2021)](https://arxiv.org/abs/2106.09685) and [QLoRA (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - the fine-tuning used here, Modules 12 and 13.
- [Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B) - the base model in every measurement above.

---

## Next

[Module 17: Capstone Project](../17-capstone-project/README.md)
