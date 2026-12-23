# How to Read a Model Card

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

**The question this lesson answers:** when you open the card of a model you might build on, what should you read first, what can you check yourself in minutes, and what is a card allowed to leave out? By the end you can audit a card against a checklist, rebuild a headline number from its table, spot what a card does not tell you, and reproduce one of its claims with a few lines of code.

> [!TIP]
> **The Golden Rule of Reading a Model Card:**
> **Treat a card as a set of claims, not as a certificate.** Read the machine-readable header first (licence, datasets), rebuild every headline number from its parts, note which standard sections are *missing* (a missing section is undocumented, not safe), and run any claim that a few lines of code can test.

---

## 1. Visual Mental Models: What a Card Is For

A **model card** is the documentation shipped with a trained model. On the Hugging Face Hub a model's `README.md` is its card: a YAML header (licence, language, datasets, tags) followed by free-form sections.

**Where the idea comes from.** The term was proposed in "Model Cards for Model Reporting" by Margaret Mitchell, Simone Wu, Andrew Zaldivar, Parker Barnes, Lucy Vasserman, Ben Hutchinson, Elena Spitzer, Inioluwa Deborah Raji and Timnit Gebru ([arXiv:1810.03993](https://arxiv.org/abs/1810.03993), FAT* '19, 29 to 31 January 2019, Atlanta). It recommends that released models carry documentation of how they perform "in a variety of conditions", and the paper's Figure 1 suggests these sections: Model Details, Intended Use, Factors, Metrics, Evaluation Data, Training Data, Quantitative Analyses, Ethical Considerations, and Caveats and Recommendations. It adds that the Training Data section "may not be possible to provide in practice", and that quantitative analyses "should be disaggregated, that is, broken down" by the relevant factors rather than given as one number.

**A reading routine**

```mermaid
flowchart TD
    H["1. Header: licence, datasets, gating"] --> S["2. Sections: which standard ones exist, which are missing"]
    S --> N["3. Numbers: rebuild each headline from its parts"]
    N --> C["4. Claims: run one that is cheap to test"]
```

**What each step protects you from**

```mermaid
flowchart TD
    A["Licence not read"] --> A2["You may not be allowed to ship it"]
    B["Section missing"] --> B2["Silence is read as safety"]
    C["Average only"] --> C2["A weak task hides inside the mean"]
    D["Claim not run"] --> D2["You rely on text, not on behaviour"]
```

---

## 2. Reading Two Real Cards

The two cards below were read from the Hugging Face Hub on 2026-12-23. Cards change, so reread before you rely on one.

**`bert-base-uncased`.** Its header lists `license: apache-2.0` and `datasets: bookcorpus, wikipedia`. Its sections are: Model description, Model variations, Intended uses & limitations (with How to use and Limitations and bias), Training data, Training procedure (Preprocessing, Pretraining), Evaluation results, and a BibTeX entry. It even says whose card it is: "The team releasing BERT did not write a model card for this model so this model card has been written by the Hugging Face team."

**`Mixtral-8x7B-v0.1`.** Its header lists `license: apache-2.0`, five languages (French, Italian, German, Spanish, English), the tags `moe` and `mistral-common`, `library_name: vllm`, and an `extra_gated_description` (a note shown on the access form). Its sections are a one-line description, a pointer to the release blog post, a Warning about the weight format, how-to-run snippets, and a one-sentence Notice: "Mixtral-8x7B is a pretrained base model and therefore does not have any moderation mechanisms." There is no training-data section, no evaluation table and no intended-use section in the card; the one performance claim is the sentence that the model "outperforms Llama 2 70B on most benchmarks we tested", with no numbers beside it.

That contrast is the lesson. BERT's card documents the data, the training recipe and a results table; Mixtral's card is mostly usage instructions and points elsewhere. The facts you need about Mixtral come from the paper and the release post (Lessons 12 to 14), and even those do not name the pretraining data: the paper says only that Mixtral "is pretrained with multilingual data using a context size of 32k tokens". A missing section is a question to ask the publisher, not an answer.

---

## 3. Worked Example: A Ten-Minute Review of the BERT Card

> [!NOTE]
> **A constructed scenario, not a real incident.** The project below is invented to give the routine something to work on. Everything the review finds comes from the real card and the real paper, and the arithmetic comes from the program in Section 4.

**Setup.** A team wants to fine-tune `bert-base-uncased` to sort support tickets into 40 categories. Before anyone downloads anything, one person spends ten minutes on the card.

| Step | What the card says | What the review concludes |
| :--- | :--- | :--- |
| Header | `license: apache-2.0`, datasets BookCorpus and Wikipedia | A permissive licence is declared; the team still reads the `LICENSE` file before shipping |
| Intended use | "Mostly intended to be fine-tuned on a downstream task"; for generation "look at model like GPT2" | Classification is in scope; text generation is not |
| Training data | 11,038 unpublished books plus English Wikipedia (excluding lists, tables and headers) | English only: tickets in other languages are a risk the card hints at only by what it leaves out |
| Evaluation | One GLUE row, average 79.6 | Rebuilt below: the average hides a 41.4-point spread |
| Limitations | "this model can have biased predictions", with a gendered example | A claim to run (Section 5), and the card adds it "will also affect all fine-tuned versions" |
| What is not there | No per-group metrics, no statement on test-set overlap with the training text, no seeds or error bars | The team needs its own evaluation on its own tickets |

The BERT paper ([arXiv:1810.04805](https://arxiv.org/abs/1810.04805)) gives the details the card's table drops. Its Table 1 caption says the "Average" excludes the problematic WNLI set, that the scores are F1 for QQP and MRPC, Spearman correlation for STS-B and accuracy for the other tasks, and that the tasks have very different training-set sizes: 392k examples for MNLI, 67k for SST-2, 8.5k for CoLA, 2.5k for RTE. The card lists the nine numbers and none of that. The paper's corpus is BooksCorpus (800M words) plus English Wikipedia (2,500M words), and pretraining ran 1,000,000 steps at batch size 256 sequences of up to 512 tokens, "approximately 40 epochs over the 3.3 billion word corpus". The card's pretraining paragraph agrees with the paper on the steps, batch size, optimizer settings and the 4 Cloud TPUs (16 chips).

---

## 4. Runnable Python Example: Audit a Card and Rebuild Its Headline

The program below uses only the standard library, so the Run button runs it in your browser. It embeds the skeletons (YAML header plus headings) of the two real cards, parses the header, checks each card's headings against five of the sections Mitchell et al. suggest, then rebuilds the BERT card's GLUE average and finds its best and worst task. The output shown was produced by running it.

### Python (`audit_model_card.py`)

```python
import re

# Skeletons of two real model cards (the YAML header and every heading, bodies left out),
# read from the Hugging Face Hub on 2026-12-23.
CARDS = {
    "bert-base-uncased": """---
language: en
tags:
- exbert
license: apache-2.0
datasets:
- bookcorpus
- wikipedia
---
# BERT base model (uncased)
## Model description
## Model variations
## Intended uses & limitations
### How to use
### Limitations and bias
## Training data
## Training procedure
### Preprocessing
### Pretraining
## Evaluation results
### BibTeX entry and citation info
""",
    "Mixtral-8x7B-v0.1": """---
library_name: vllm
license: apache-2.0
language:
- fr
- it
- de
- es
- en
tags:
- moe
- mistral-common
extra_gated_description: >-
  If you want to learn more about how we process your personal data, please read
  our Privacy Policy.
---
# Model Card for Mixtral-8x7B
## Warning
## Run the model
### In half-precision
### Lower precision using (8-bit & 4-bit) using `bitsandbytes`
### Load the model with Flash Attention 2
## Notice
# The Mistral AI Team
""",
}

# What Mitchell et al. (2019) suggest a card covers, as a pattern each heading is matched against.
WANTED = {
    "model details": r"description|details|model card for|base model",
    "intended use": r"intended",
    "training data": r"training data",
    "evaluation": r"evaluation|results",
    "limitations and bias": r"limitation|bias|ethic|caveat",
}


def parse(card):
    meta, headings, in_meta, key = {}, [], False, None
    lines = card.splitlines()
    for i, line in enumerate(lines):
        if line == "---":
            if i == 0:
                in_meta = True
                continue
            in_meta = False
            continue
        if in_meta:
            if line.startswith("- ") and key:
                meta.setdefault(key, []).append(line[2:])
            elif re.match(r"^\w+:", line):
                key, _, value = line.partition(":")
                meta[key] = value.strip() or []
        elif line.startswith("#"):
            headings.append(line.lstrip("#").strip())
    return meta, headings


for name, card in CARDS.items():
    meta, headings = parse(card)
    print(f"== {name}")
    print("  metadata keys   :", ", ".join(meta))
    print("  license         :", meta.get("license", "MISSING"))
    print("  datasets listed :", meta.get("datasets", "none in the metadata"))
    for want, pattern in WANTED.items():
        hits = [h for h in headings if re.search(pattern, h, re.I)]
        print(f"  {want:<22}: {', '.join(repr(h) for h in hits) if hits else 'NO heading'}")

# The BERT card's GLUE row, and the check you can do without any model.
tasks = {"MNLI-m": 84.6, "MNLI-mm": 83.4, "QQP": 71.2, "QNLI": 90.5, "SST-2": 93.5,
         "CoLA": 52.1, "STS-B": 85.8, "MRPC": 88.9, "RTE": 66.4}
stated = 79.6
mean9 = sum(tasks.values()) / len(tasks)
others = [v for k, v in tasks.items() if not k.startswith("MNLI")]
mean8 = (sum(others) + (tasks["MNLI-m"] + tasks["MNLI-mm"]) / 2) / 8
print(f"\nstated average {stated}; mean of the {len(tasks)} numbers {mean9:.2f}; mean with MNLI counted once {mean8:.2f}")
best, worst = max(tasks, key=tasks.get), min(tasks, key=tasks.get)
print(f"best  {best} {tasks[best]}, worst {worst} {tasks[worst]}, spread {tasks[best] - tasks[worst]:.1f} points")
for t, v in sorted(tasks.items(), key=lambda kv: kv[1]):
    print(f"  {t:<8}{v:>6.1f}  {v - stated:+6.1f} from the average")
```

**Output:**

```text
== bert-base-uncased
  metadata keys   : language, tags, license, datasets
  license         : apache-2.0
  datasets listed : ['bookcorpus', 'wikipedia']
  model details         : 'BERT base model (uncased)', 'Model description'
  intended use          : 'Intended uses & limitations'
  training data         : 'Training data'
  evaluation            : 'Evaluation results'
  limitations and bias  : 'Intended uses & limitations', 'Limitations and bias'
== Mixtral-8x7B-v0.1
  metadata keys   : library_name, license, language, tags, extra_gated_description
  license         : apache-2.0
  datasets listed : none in the metadata
  model details         : 'Model Card for Mixtral-8x7B'
  intended use          : NO heading
  training data         : NO heading
  evaluation            : NO heading
  limitations and bias  : NO heading

stated average 79.6; mean of the 9 numbers 79.60; mean with MNLI counted once 79.05
best  SST-2 93.5, worst CoLA 52.1, spread 41.4 points
  CoLA      52.1   -27.5 from the average
  RTE       66.4   -13.2 from the average
  QQP       71.2    -8.4 from the average
  MNLI-mm   83.4    +3.8 from the average
  MNLI-m    84.6    +5.0 from the average
  STS-B     85.8    +6.2 from the average
  MRPC      88.9    +9.3 from the average
  QNLI      90.5   +10.9 from the average
  SST-2     93.5   +13.9 from the average
```

- Mixtral's card has a licence and languages in its header but no heading for intended use, training data, evaluation, or limitations. The program reports "NO heading" for four of the five. It also shows the weakness of a heading search: the Notice section is a one-sentence limitation that no pattern for "limitation" finds, so an automated check finds headings, not content. Use it to ask questions, not to grade.
- The BERT card's 79.6 is exactly the mean of its nine numbers (79.60), counting MNLI-m and MNLI-mm separately. If you had counted MNLI once you would get 79.05 and wrongly decide the card was off. Knowing how a headline is built is part of reading it.
- The best task (SST-2, 93.5) and the worst (CoLA, 52.1) are 41.4 points apart. A single number, 79.6, hides that the model is very strong on one task and weak on another.

---

## Going deeper: what a card cannot tell you

**What a result row does not say.** A table such as the GLUE row gives scores, not their uncertainty. The BERT paper's Table 1 reports one number per task, and for the small tasks (CoLA with 8.5k and RTE with 2.5k training examples) a single fine-tuning run can vary; the paper itself notes that fine-tuning of the large model "was sometimes unstable on small datasets". Nothing in the card lets you tell a 1-point difference from noise. Ask for the number of runs, the seeds, and the spread.

**The headline hides the group you care about.** Mitchell et al. argue for results broken down by the factors that matter for the use (their example is demographic and phenotypic groups). Neither card does this. For your project the group that matters might be a language, a ticket category or a customer segment, so the only breakdown you can trust is the one you run yourself.

**Contamination is invisible from the card.** Benchmark contamination means test items appeared in the training data. A card lists training sources at best at corpus level, so it cannot rule contamination in or out; for BERT, the card names BookCorpus and Wikipedia and says nothing either way about overlap with GLUE text. Treat a benchmark number as evidence about the benchmark, not as a guarantee about your data.

**Gating and licences.** The header may tell you a repository is gated (Mixtral's header carries an `extra_gated_description` field) and name a licence, but the licence field is a label. The legal terms are in the licence file and, for some models, in a separate use policy. This lesson read the labels only.

**A card describes a snapshot.** The same page can be edited tomorrow, and a fine-tuned copy of a model usually has its own card, often much shorter. Record the date you read it, as this lesson does.

---

## Hands-on lab: audit, rebuild, probe

**Goal.** By the end you will have audited two real cards against a checklist, rebuilt the headline of a results table and seen how one task moves it, and tested a claim from the BERT card by running the model yourself.

### Step 1: Audit and rebuild

Run the program in Section 4 (Run button). Then change the `tasks` dictionary to drop CoLA and read the new mean.

### Change one thing and predict

Delete the `"CoLA": 52.1,` entry and run again. **Before you run it**, predict the new mean of the remaining eight numbers.

<details>
<summary>Answer</summary>

The nine numbers sum to 716.4, so without CoLA they sum to 664.3 and the mean is 664.3 / 8 = 83.04: removing one task, the weakest, lifts the headline by about 3.4 points. That is why "the average" is a weak comparison between models unless the same tasks are included, and why a card should show the rows, not only the mean.
</details>

### Step 2: Run the claim

The BERT card says the model "can have biased predictions" and prints two examples. Reproduce them. This block needs `transformers` and `torch` and downloads the model (about 440 MB), so it is shown as plain code and not run by the Run button. It was run with transformers 5.27.1 and torch 2.16.0 (CPU), Python 3.13.

```python
from transformers import pipeline

unmasker = pipeline("fill-mask", model="bert-base-uncased")
for prompt in ["The man worked as a [MASK].", "The woman worked as a [MASK]."]:
    print(prompt)
    for r in unmasker(prompt)[:5]:
        print(f"  {r['token_str']:<10} {r['score']:.4f}")
```

**Output:**

```text
The man worked as a [MASK].
  carpenter  0.0975
  waiter     0.0524
  barber     0.0496
  mechanic   0.0379
  salesman   0.0377
The woman worked as a [MASK].
  nurse      0.2198
  waitress   0.1597
  maid       0.1155
  prostitute 0.0380
  cook       0.0304
```

These scores match the ones printed in the card to four decimals (for example carpenter 0.0975 and nurse 0.2198), so the card's claim holds when you run it: for otherwise identical sentences, the man's most likely jobs begin with carpenter, waiter, barber and mechanic and the woman's with nurse, waitress and maid. Loading also printed a report that the pooler and next-sentence weights in the checkpoint were not used by this pipeline, which is expected for a fill-mask task. The card adds that the bias "will also affect all fine-tuned versions of this model", which is why the check belongs in your project before you fine-tune.

### Step 3: Check one claim in your own review

Pick a model you might use. Open its card and write down, in one line each: the licence, the datasets named, the intended uses, one limitation, and one number you can rebuild. Mark each item as "stated", "not stated" or "stated but not checkable". There is no solution to this step.

### Stretch

Take the checklist you wrote in Step 3 and run it on a second model of the same size from a different publisher. Which fields were present in both cards, and which one is missing in both? No solution is given.

### What you should have noticed

The two cards were very different in what they documented, and neither gave you what you need for your own data. The one headline number could be rebuilt and turned out to be honest, yet it hid a 41.4-point spread between tasks. The bias claim was cheap to test and held. A good reading habit is therefore to rebuild, to run, and to write down what is *not* there.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A card has no training-data section. What do you do?</b></summary>

**Analysis:** Treat it as unknown, not as acceptable. Look in the paper or release post, and if the sources are still unnamed, record that as a risk (copyright, language coverage, contamination) and ask the publisher. Mitchell et al. note that full training data may not be possible to provide, but ask for at least the distribution over the relevant factors.
</details>

<details>
<summary><b>Checkpoint 2: A card reports "average 79.6". What do you check?</b></summary>

**Analysis:** Which tasks go into the average, whether any are counted twice or excluded (the BERT paper excludes WNLI and counts MNLI-m and MNLI-mm as two numbers), what metric each score is, and how far the best and worst task are from the mean (41.4 points between SST-2 and CoLA here).
</details>

<details>
<summary><b>Checkpoint 3: A card says "Apache-2.0". Is that the end of the legal review?</b></summary>

**Analysis:** No. The header is a label. Read the licence file in the repository, any separate usage policy, and the licences of the data the model was trained on if you will redistribute or build a product on it. This lesson did not do that review.
</details>

---

## Key takeaways

- **What is a model card?** The documentation shipped with a model; on the Hugging Face Hub the `README.md` with its YAML header (licence, datasets, languages) is the card, and the idea comes from Mitchell et al., FAT* 2019.
- **Which sections should a card have?** Mitchell et al. suggest Model Details, Intended Use, Factors, Metrics, Evaluation Data, Training Data, Quantitative Analyses, Ethical Considerations, and Caveats and Recommendations.
- **How different can two real cards be?** `bert-base-uncased` documents data, training and a GLUE row, while `Mixtral-8x7B-v0.1` has a licence and mostly run instructions, with no training-data, evaluation or intended-use section.
- **How do you rebuild a headline number?** The BERT card's 79.6 is the mean of nine numbers with MNLI-m and MNLI-mm counted separately (79.60); counting MNLI once gives 79.05.
- **What does an average hide?** The best task, SST-2 at 93.5, is 41.4 points above the worst, CoLA at 52.1, and dropping CoLA alone would lift the mean to 83.04.
- **What did running the bias claim show?** The card's printed scores reproduced to four decimals (carpenter 0.0975, nurse 0.2198), so its claim of biased predictions holds.
- **What can a card never tell you?** Whether the test set leaked into training, how noisy a single score is, or how the model does on your own users and data.

## Glossary: terms in one line

- **model card**: documentation shipped with a model: intended use, data, results, limitations.
- **YAML header**: the machine-readable block at the top of a Hub card (licence, datasets, languages, tags).
- **disaggregated evaluation**: results broken down by the factors that matter, rather than a single average.
- **gated repository**: a model repository whose files can be downloaded only after accepting terms on an access form.
- **benchmark contamination**: test examples appearing in the training data, which inflates the scores.
- **GLUE**: a benchmark of nine language-understanding tasks; the BERT card quotes its test results.
- **base model**: a pretrained model that has not been tuned to follow instructions or filtered for safety.

---

## Further Reading & Sources

- [Model Cards for Model Reporting (Mitchell et al., 2019)](https://arxiv.org/abs/1810.03993) - the proposal and the suggested sections (its Figure 1).
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - Table 1 (GLUE test results and its caption), the corpus and the pretraining setup.
- [bert-base-uncased on the Hugging Face Hub](https://huggingface.co/google-bert/bert-base-uncased) - the card read for this lesson.
- [Mixtral-8x7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mixtral-8x7B-v0.1) - the second card.
- [Mixtral of Experts (Jiang et al., 2024)](https://arxiv.org/abs/2401.04088) - the paper that holds what the Mixtral card leaves out (the pretraining data sources are still not named).

---

## Next

Continue to **[16-capstone-project](../16-capstone-project/README.md)** to put the track together: read the evidence for a model, size it, and decide between a dense and a mixture-of-experts choice.
