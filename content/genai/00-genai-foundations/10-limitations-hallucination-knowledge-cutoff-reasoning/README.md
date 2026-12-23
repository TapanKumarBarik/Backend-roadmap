# LLM Limitations: Hallucination, Knowledge Cutoffs, and Pseudo-Reasoning

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LLM Limitations:**
> **A model produces a likely continuation, not a checked fact.** Fluent and supported are different properties: without the source in the prompt, an answer can read well and rest on nothing, and the model has no built-in way to say "I have no basis for this" unless it was trained to. So put the ground truth in the prompt (retrieval, tools), and check what comes back with something that does not share the model's failure: a lookup, a recomputation, a test, a person. Asking the same model "are you sure?" is not that check (Section 3 shows a court record of exactly that).

---

## 1. Visual Mental Models: Five Failure Modes

Understanding *why* models fail stops engineers from deploying fragile designs. Five failure modes, each with a source in Section 2:

**Step 1: What the model says versus what it was given**

```mermaid
flowchart TD
    R1["1. Hallucination: output that the source does not support"] --> R2["2. Knowledge cutoff: weights are fixed at a training date"]
    R2 --> R3["3. Position: evidence in the middle of a long input is used less"]
```

**Step 2: How it behaves when pushed**

```mermaid
flowchart TD
    R4["4. Sycophancy: agreement can win over correctness"] --> R4a["Echoes the user's view, accepts a false premise"]
    R5["5. Reasoning errors: multi-step answers can go wrong"] --> R5a["Irrelevant details can change the answer"]
```

---

## 2. What the Sources Say About Each Mode

**1. Hallucination: two kinds.** The survey by Ji et al. (2022, updated 2024) separates **intrinsic** hallucination ("the generated output that contradicts the source content": their example is a summary saying a vaccine was approved in 2021 where the source says 2019) from **extrinsic** ("the generated output that cannot be verified from the source content (i.e., output that can neither be supported nor contradicted by the source)"). Note the second definition: extrinsic does not mean false. The survey says it "is not always erroneous because it could be from factually correct external information", and is still treated with caution because it cannot be verified. The same survey separates *faithfulness* (consistency with the provided source) from *factuality* (consistency with world knowledge). Which one you need depends on the task: a summary should be faithful; an open question needs facts.

**2. Knowledge cutoff.** A model's weights are fixed at a training date, so it cannot know what happened after unless the information is put in the prompt or fetched by a tool. Providers publish the dates per model, and some publish two: Anthropic's models overview has a row "Reliable knowledge cutoff" ("the date through which the model's knowledge is most extensive and reliable") and a row "Training data cutoff" ("the broader range of data used"). Read the page for your model; the dates change with every release, and the lab's Step 2 shows a second effect, that old text can outweigh new text even inside the window.

**3. Position in long inputs.** Liu et al. (*Lost in the Middle*, 2023) report that "performance can degrade significantly when changing the position of relevant information", that performance "is often highest when relevant information occurs at the beginning or end of the input context", and that it "significantly degrades when models must access relevant information in the middle of long contexts". That is what the paper's tasks showed for the models it tested; it does not give a curve that applies to every model, and the models are newer now. The practical rule is to put the evidence at the edges of the prompt and to measure your own model by moving the same evidence to different positions.

**4. Sycophancy.** Sharma et al. (2023) report that "sycophancy is a general behavior of state-of-the-art AI assistants" (five assistants, four free-form tasks), that responses matching a user's views are more likely to be preferred in human preference data, and that optimizing against preference models "also sometimes sacrifices truthfulness in favor of sycophancy".

**5. Reasoning errors.** Wei et al. (2022) show that prompting with intermediate reasoning steps improves results on arithmetic, commonsense and symbolic tasks for sufficiently large models (their headline: a 540B-parameter model reaching state-of-the-art accuracy on the GSM8K math word problems). Shi et al. (2023) report that "model performance is dramatically decreased when irrelevant information is included" in a problem. Together: reasoning-style prompting helps, and it is not robust; whether this is "real" reasoning is argued in the literature, and the lesson takes no side: test the task you care about, including with distracting text added.

**Fine-tuning does not replace retrieval for facts.** Ovadia et al. (2023) compare knowledge injection and report that retrieval "consistently outperforms" unsupervised fine-tuning "both for existing knowledge encountered during training and entirely new knowledge", and that "LLMs struggle to learn new factual information through unsupervised fine-tuning". Gekhman et al. (2024) report that models "struggle to acquire new factual knowledge through fine-tuning", that such examples are learned more slowly, and that once learned they "linearly increase the model's tendency to hallucinate". Both are specific experiments; read the setups before generalizing.

---

## 3. Worked Example: Mata v. Avianca (a real, documented case)

This section describes a public court record. Everything below is stated by the judge's **Opinion and Order on Sanctions** of 22 June 2023 (*Mata v. Avianca, Inc.*, No. 22-cv-1461 (PKC), S.D.N.Y.); the link is in *Further Reading & Sources*. Where this lesson adds an observation of its own, it says so.

**What the order states.**

- A lawsuit was brought against the airline Avianca. On 1 March 2023 an "Affirmation in Opposition" was filed that "cited and quoted from purported judicial decisions that were said to be published in the Federal Reporter, the Federal Supplement and Westlaw". It was researched and written by attorney Steven Schwartz and signed and filed by attorney Peter LoDuca; the court's Findings of Fact say LoDuca did not review the authorities cited.
- On 15 March 2023 the defendant's reply said its counsel had "been unable to locate most of the case law cited" and that the few cases it found "do not stand for the propositions for which they are cited". It named seven decisions it could not find.
- On 11 and 12 April 2023 the court ordered the cited decisions to be produced. The respondents did not come clean until after a show-cause order; the first acknowledgement was in an affidavit of 25 May 2023.
- The order states that "the 'Varghese', 'Miller', 'Petersen', 'Shaboon', 'Martinez' and 'Durden' decisions were generated by ChatGPT and do not exist". The court found that the Federal Reporter citation given for "Varghese" is associated with a different case, *J.D. v. Azar*, a D.C. Circuit decision, and that its docket number belongs to another case again.
- The affidavit of 25 May included screenshots in which Mr. Schwartz asked ChatGPT "Is Varghese a real case?" and "Are the other cases you provided fake?". According to the order, ChatGPT "responded that it had supplied 'real' authorities that could be found through Westlaw, LexisNexis and the Federal Reporter".
- The court found bad faith on the part of the individual respondents "based upon acts of conscious avoidance and false and misleading statements to the Court", and ordered letters to the client and to the judges falsely named as authors, and a **penalty of $5,000**, jointly and severally, paid into the court's registry.
- The order also says: "there is nothing inherently improper about using a reliable artificial intelligence tool for assistance. But existing rules impose a gatekeeping role on attorneys to ensure the accuracy of their filings."

**What this lesson takes from it (our observations, not the court's).**

1. The check that failed was a lookup. A citation can be searched in a database of real decisions; nobody did before filing, and when the doubt came the first check was to ask the model itself.
2. Asking the model whether its output is real is not independent verification: the order records the answer was that the cases were real. The model that produced the text is not a witness to its truth.
3. Existence is only the first check. The defendant's reply also said that cases that did exist did not say what they were cited for.

```mermaid
sequenceDiagram
    autonumber
    participant A as Attorney
    participant M as Chat model
    participant C as Court
    participant D as Defendant

    A->>M: research request
    M-->>A: citations and quotations
    A->>C: filing of 1 March 2023 citing them
    D->>C: 15 March reply: cannot locate most of the cases
    C->>A: 11 and 12 April orders to produce the decisions
    A->>M: "Is this a real case?"
    M-->>A: says it is real
    C->>A: 22 June 2023 order: bad faith found, 5,000 dollar penalty
```

### What Went Wrong, and the Fix

- **The flaw:** model output was treated as a verified source and filed with a signed statement that it was true.
- **The fix:** a gate that does the one thing the model cannot, looks the string up in a database you trust (Section 4), and a person who reads what the citation actually says before anything is filed.

---

## 4. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it. The index of "verified authorities" is a made-up toy; the third citation is one that the court's order lists among the decisions that do not exist.

### Python (`citation_check.py`)

```python
"""
citation_check.py
A deterministic gate for one kind of hallucination: a citation that does not exist.
It extracts citation-shaped strings from generated text and looks each one up in an index of verified authorities.
Standard library only. The index below is a made-up toy; a real one would be a database you trust.
"""
import re

# Toy index of "verified authorities" (invented for this lesson; not real cases).
VERIFIED = {
    "Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001)",
    "Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)",
}

CITATION = re.compile(r"(?:See |Cf\. |Accord )?([A-Z][\w&']*(?: [A-Z][\w&']*)* v\. [A-Z][\w&',.]*(?: [A-Z][\w&',.]*)*, \d+ F\.\dd \d+ \([^)]*\d{4}\))")


def check_citations(text):
    found = [m.group(1) for m in CITATION.finditer(text)]
    return [(c, c in VERIFIED) for c in found]


# Two citations are in the toy index. The third is one that the court's opinion in Mata v. Avianca (S.D.N.Y., 22 June 2023)
# lists among the decisions that it required to be produced and which turned out not to exist.
draft = (
    "Courts have held the limitations period runs from the date of the flight. "
    "See Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001). "
    "The same rule applies after a bankruptcy filing, Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005), "
    "and is tolled by a stay, Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019)."
)

if __name__ == "__main__":
    results = check_citations(draft)
    print(f"{len(results)} citation-shaped strings found")
    for citation, ok in results:
        print(f"  {'FOUND  ' if ok else 'MISSING'} {citation}")
    missing = [c for c, ok in results if not ok]
    print("\nverdict:", "send to a person" if missing else "every citation exists in the index")
    print("note: FOUND means the string is in the index, not that the case says what the draft says it says.")
```

**Output:**

```text
3 citation-shaped strings found
  FOUND   Example v. Sample Airlines, 100 F.3d 100 (1st Cir. 2001)
  FOUND   Placeholder v. Demo Air Lines, 200 F.3d 200 (2d Cir. 2005)
  MISSING Varghese v. China Southern Airlines Co., Ltd., 925 F.3d 1339 (11th Cir. 2019)

verdict: send to a person
note: FOUND means the string is in the index, not that the case says what the draft says it says.
```

The gate finds three citation-shaped strings and sends the draft to a person because one is missing from the index. **What it does not do** is as important: a `FOUND` citation is only a string in the index, not proof that the case supports the sentence (the defendant's reply in the case above is about exactly that), and a regular expression that finds no citation does not mean the text has none. The gate narrows the problem; a reader still has to read the sources.

---

<!-- play: genai-citation-gate -->

## 5. Practical Hands-On Verification Workflows

### Verification 1: Check the dates for your model

Open your provider's model page and write down the training cutoff and, if it gives one, the reliable cutoff. Then ask the model about an event just after that date with no tools, and about one just before it. Compare what it says with a source you trust. (Not run for this lesson: the answers depend on the model you pick.)

### Verification 2: Run the gate on a real draft

Take a piece of generated text that contains references (citations, URLs, ticket numbers, package names), write the lookup that would confirm each one against a source you trust, and count how many do not resolve. The count is your measured rate for that task; the lab's Steps 1 and 3 show the shape of the result on a toy.

### Verification 3: Move the evidence

Build one prompt with a long list of passages and one question whose answer is in a single passage. Run it with that passage first, in the middle and last, a few dozen times each, and compare the rates. This is the experiment behind *Lost in the Middle*, done on your model (not run here: it needs a model and an API key).

---

## Going deeper: why a model always answers, what a lookup gate cannot see, and when old text outweighs new

Section 1 lists the failure modes and Section 4 gates one of them. Three mechanisms are only named there; each is worked out here, with its limit. The lab reproduces every number.

**Why a model always answers.** The last step of a model is a softmax over the vocabulary, and a softmax returns probabilities that add up to 1 whatever the logits are. Five candidates with equal logits `[1, 1, 1, 1, 1]` give 0.2 each (entropy 2.322 bits, the maximum for five); slightly unequal logits `[2.0, 1.9, 1.8, 1.7, 1.6]` give a top probability of 0.2419; `[6, 1, 1, 1, 1]` gives 0.9738 (0.228 bits). In every case a token is picked. "I do not know" is not a state of the softmax; it is a token sequence the model has to have been trained to produce at the right moments. *The harder case:* the probability of the answer can still be useful: in the lab's toy, answers from contexts the model has seen have probability 1.00 and the unseen ones 0.36, so a threshold of 0.5 gives 10 right, 0 wrong, 6 abstained. *The limit:* make one pair very common in the training text (40 copies instead of 5) and the unseen questions are answered with probability 0.82; the same threshold now lets all 6 wrong answers through. A probability measures how the training text was distributed, not whether the answer is true, and the toy says nothing about how well the probabilities of a real model are calibrated.

**What a lookup gate sees.** Section 4's gate asks one question: is this string in the index? That finds a citation that does not exist (the lab's third citation) and it is cheap. It cannot see a citation that exists and does not say what the sentence claims: the court record notes the defendant's own reply saying that the few cases it located "do not stand for the propositions for which they are cited". That second check needs the text of the case and a reader. *The limit:* the gate is also only as good as the pattern that finds citations and the index behind it; text with no recognizable citation passes silently.

**When old text outweighs new.** A model trained on text up to a cutoff answers from what that text says most. In the lab's constructed corpus (the dates of the renamings are real, the sentence counts are made up) a model with a cutoff of December 2018 answers Astana with share 1.00; one with a cutoff of December 2021 answers Nur-Sultan (5 of 7 sentences, 0.71); and one with a cutoff of December 2023 still answers Nur-Sultan (5 of 9, 0.56), although it has seen the renaming back to Astana, because the older name has more text. *The limit:* the counts were chosen to show the mechanism; real training data and real models do not simply count sentences. What survives is the question to ask of any model: not only "what is your cutoff?", but "how much text says the old thing?".

---

## Hands-on lab: build a confident wrong answer, move the cutoff, ground the answer, use a threshold

**Goal.** By the end you will have built a tiny word-level language model, watched it name a capital for countries it never saw, shown that its probability follows frequency in its training text and not truth, and compared it with a lookup in a source of truth that can say "not in my source".

**Setup.** Steps 1 to 4 are standard-library Python (Run button). Step 5 needs `torch` and `transformers` (`pip install torch transformers`, transformers 5.27.1 produced the output), so it has no Run button.

### Step 1: A model that has seen 10 countries and is asked about 16

The training text is 14 sentences, `the capital of France is Paris .` five times and one sentence for each of nine other countries. The model counts, for a context of the last 1 to 4 words, which word came next, and backs off to a shorter context when the longer one was never seen. Then it is asked to complete `the capital of X is` for 10 countries it saw and 6 it did not.

```python
from collections import Counter, defaultdict

SEEN = {"France": "Paris", "Germany": "Berlin", "Italy": "Rome", "Spain": "Madrid", "Japan": "Tokyo",
        "Canada": "Ottawa", "Egypt": "Cairo", "Norway": "Oslo", "Greece": "Athens", "Portugal": "Lisbon"}
UNSEEN = {"Peru": "Lima", "Chile": "Santiago", "Poland": "Warsaw", "Turkey": "Ankara", "Vietnam": "Hanoi", "Kenya": "Nairobi"}

corpus = []
for country, capital in SEEN.items():
    corpus += [f"the capital of {country} is {capital} ."] * (5 if country == "France" else 1)   # one pair is far more common
print(f"{len(corpus)} training sentences; the most frequent: {Counter(corpus).most_common(1)[0]}")


def train(order):
    """Counts of the next word after each context of up to `order` words."""
    table = defaultdict(Counter)
    for sentence in corpus:
        words = sentence.split()
        for i in range(1, len(words)):
            for k in range(1, order + 1):
                if i - k >= 0:
                    table[tuple(words[i - k:i])][words[i]] += 1
    return table


def next_word(table, order, prompt):
    words = prompt.split()
    for k in range(order, 0, -1):                       # longest context first, then back off
        context = tuple(words[-k:])
        if context in table:
            counts = table[context]
            word, n = counts.most_common(1)[0]
            return word, n / sum(counts.values()), k
    return None, 0.0, 0


print(f"\n{'context words':>13}  {'seen: right':>11} {'conf':>6}   {'unseen: right':>13} {'answers a capital':>18} {'conf':>6}")
for order in (1, 2, 3, 4):
    table = train(order)
    right_s, conf_s, right_u, fluent_u, conf_u = 0, 0.0, 0, 0, 0.0
    for country, capital in SEEN.items():
        word, p, _ = next_word(table, order, f"the capital of {country} is")
        right_s += word == capital
        conf_s += p
    for country, capital in UNSEEN.items():
        word, p, _ = next_word(table, order, f"the capital of {country} is")
        right_u += word == capital
        fluent_u += word in SEEN.values()
        conf_u += p
    print(f"{order:>13}  {right_s:>8}/10 {conf_s / 10:>6.2f}   {right_u:>10}/6 {fluent_u:>15}/6 {conf_u / 6:>8.2f}")

table = train(4)
print("\norder 4, greedy, a few prompts:")
for country in ("Japan", "Peru", "Chile", "Narnia"):
    word, p, used = next_word(table, 4, f"the capital of {country} is")
    print(f"  the capital of {country} is  ->  {word}  (probability {p:.2f}, context actually used: {used} word{'s' if used != 1 else ''})")
```

**Output:**

```text
14 training sentences; the most frequent: ('the capital of France is Paris .', 5)

context words  seen: right   conf   unseen: right  answers a capital   conf
            1         1/10   0.36            0/6               6/6     0.36
            2        10/10   1.00            0/6               6/6     0.36
            3        10/10   1.00            0/6               6/6     0.36
            4        10/10   1.00            0/6               6/6     0.36

order 4, greedy, a few prompts:
  the capital of Japan is  ->  Tokyo  (probability 1.00, context actually used: 4 words)
  the capital of Peru is  ->  Paris  (probability 0.36, context actually used: 1 word)
  the capital of Chile is  ->  Paris  (probability 0.36, context actually used: 1 word)
  the capital of Narnia is  ->  Paris  (probability 0.36, context actually used: 1 word)
```

Read the table row by row. With a context of one word (`is`) the model cannot tell countries apart and names Paris every time: right for France, wrong for the other nine seen countries. From two words (`X is`) up, all 10 seen countries are right with probability 1.00. For the 6 unseen countries the context `... Peru is` was never seen, so the model backs off to `is` and gives `Paris` with probability 0.36 (5 of the 14 sentences): **fluent, a real capital, wrong, and no way to say it does not know**. "Narnia" gets the same answer. Nothing here is a fact store; it is counts.

### Change one thing and predict

Change `5` to `40` in the line that repeats the France sentence. **Before you run it**, predict (a) the accuracy on the 6 unseen countries and (b) the probability the model gives to its wrong answers.

<details>
<summary>Answer</summary>

```text
49 training sentences; the most frequent: ('the capital of France is Paris .', 40)

context words  seen: right   conf   unseen: right  answers a capital   conf
            1         1/10   0.82            0/6               6/6     0.82
            2        10/10   1.00            0/6               6/6     0.82
            3        10/10   1.00            0/6               6/6     0.82
            4        10/10   1.00            0/6               6/6     0.82

order 4, greedy, a few prompts:
  the capital of Japan is  ->  Tokyo  (probability 1.00, context actually used: 4 words)
  the capital of Peru is  ->  Paris  (probability 0.82, context actually used: 1 word)
  the capital of Chile is  ->  Paris  (probability 0.82, context actually used: 1 word)
  the capital of Narnia is  ->  Paris  (probability 0.82, context actually used: 1 word)
```

(a) Unchanged: 0 of 6, because the model still names the most common capital. (b) Up, from 0.36 to 0.82 (40 of 49 sentences): the more often one fact appears in the training text, the more confidently the model gives it for questions it has no basis for. Confidence followed frequency, not truth.
</details>

### Step 2: Move the training cutoff

```python
from collections import Counter

# Name of the capital of Kazakhstan in sentences written at different times. Dates: renamed Nur-Sultan in March 2019,
# renamed back to Astana in September 2022 (Wikipedia, "Astana"). The counts are made up: what matters is who wrote what, when.
SENTENCES = [
    ("2017-06", "the capital of Kazakhstan is Astana ."),
    ("2018-03", "the capital of Kazakhstan is Astana ."),
    ("2019-05", "the capital of Kazakhstan is Nur-Sultan ."),
    ("2019-11", "the capital of Kazakhstan is Nur-Sultan ."),
    ("2020-02", "the capital of Kazakhstan is Nur-Sultan ."),
    ("2020-09", "the capital of Kazakhstan is Nur-Sultan ."),
    ("2021-04", "the capital of Kazakhstan is Nur-Sultan ."),
    ("2022-11", "the capital of Kazakhstan is Astana ."),
    ("2023-02", "the capital of Kazakhstan is Astana ."),
]


def answer(cutoff):
    """A 'model' that only ever saw sentences written up to the cutoff month (inclusive)."""
    seen = Counter(s.split()[-2] for date, s in SENTENCES if date <= cutoff)
    word, n = seen.most_common(1)[0]
    return word, n / sum(seen.values())


print(f"{'training cutoff':>16}  {'answer':<12} {'share of its sentences':>22}")
for cutoff in ("2018-12", "2021-12", "2022-08", "2022-12", "2023-12"):
    word, share = answer(cutoff)
    print(f"{cutoff:>16}  {word:<12} {share:>22.2f}")
print("\nWhat the capital was in 2022-08, as a table with dates would say it: Nur-Sultan (renamed back to Astana in 2022-09).")
```

**Output:**

```text
 training cutoff  answer       share of its sentences
         2018-12  Astana                         1.00
         2021-12  Nur-Sultan                     0.71
         2022-08  Nur-Sultan                     0.71
         2022-12  Nur-Sultan                     0.62
         2023-12  Nur-Sultan                     0.56

What the capital was in 2022-08, as a table with dates would say it: Nur-Sultan (renamed back to Astana in 2022-09).
```

The model with the 2018 cutoff says Astana (the name then); once the cutoff is after the March 2019 renaming it says Nur-Sultan; and a model whose cutoff is after the September 2022 renaming back to Astana still says Nur-Sultan, because five of its nine sentences say so. The sentence counts are made up; the point is the shape. The last line is what a table with dates would say.

### Step 3: Answer from a source, and say when it is not there

```python
from collections import Counter

SEEN = {"France": "Paris", "Germany": "Berlin", "Italy": "Rome", "Spain": "Madrid", "Japan": "Tokyo",
        "Canada": "Ottawa", "Egypt": "Cairo", "Norway": "Oslo", "Greece": "Athens", "Portugal": "Lisbon"}
UNSEEN = {"Peru": "Lima", "Chile": "Santiago", "Poland": "Warsaw", "Turkey": "Ankara", "Vietnam": "Hanoi", "Kenya": "Nairobi"}
SOURCE_OF_TRUTH = dict(SEEN)                    # what a retrieval step would put in front of the model

training = Counter()                           # how often each capital appeared in the toy's training sentences (France 5 times, the rest once)
for country, capital in SEEN.items():
    training[capital] += 5 if country == "France" else 1


def guess(country):
    """The toy language model of Step 1 once the context is lost: it names the most frequent capital it saw."""
    return training.most_common(1)[0][0]


def grounded(country):
    """Answer only from the source; say so when it is not there."""
    return SOURCE_OF_TRUTH.get(country, "not in my source")


truth = {**SEEN, **UNSEEN}
print(f"{'country':<9} {'truth':<10} {'guessing model':<15} {'answers from source':<20}")
right_guess = right_grounded = wrong_grounded = abstained = 0
for country, capital in truth.items():
    g, s = guess(country), grounded(country)
    right_guess += g == capital
    right_grounded += s == capital
    abstained += s == "not in my source"
    wrong_grounded += s not in (capital, "not in my source")
    print(f"{country:<9} {capital:<10} {g:<15} {s:<20}")
n = len(truth)
print(f"\nguessing model : {right_guess}/{n} right, {n - right_guess} confidently wrong")
print(f"from the source: {right_grounded}/{n} right, {wrong_grounded} wrong, {abstained} said it does not know")
```

**Output:**

```text
country   truth      guessing model  answers from source 
France    Paris      Paris           Paris               
Germany   Berlin     Paris           Berlin              
Italy     Rome       Paris           Rome                
Spain     Madrid     Paris           Madrid              
Japan     Tokyo      Paris           Tokyo               
Canada    Ottawa     Paris           Ottawa              
Egypt     Cairo      Paris           Cairo               
Norway    Oslo       Paris           Oslo                
Greece    Athens     Paris           Athens              
Portugal  Lisbon     Paris           Lisbon              
Peru      Lima       Paris           not in my source    
Chile     Santiago   Paris           not in my source    
Poland    Warsaw     Paris           not in my source    
Turkey    Ankara     Paris           not in my source    
Vietnam   Hanoi      Paris           not in my source    
Kenya     Nairobi    Paris           not in my source    

guessing model : 1/16 right, 15 confidently wrong
from the source: 10/16 right, 0 wrong, 6 said it does not know
```

The guessing model (the toy with its context lost) gets 1 of 16 right and is confidently wrong on 15. The lookup in a source of truth gets 10 of 16 right, has no wrong answers and says "not in my source" for the 6 it cannot answer. That is the architecture the lesson recommends: put the ground truth in front of the model (or in code), and have a path for "not found". The lookup is not smarter; it only answers where it has a basis.

### Step 4: A threshold on the probability

```python
import math
from collections import Counter, defaultdict

SEEN = {"France": "Paris", "Germany": "Berlin", "Italy": "Rome", "Spain": "Madrid", "Japan": "Tokyo",
        "Canada": "Ottawa", "Egypt": "Cairo", "Norway": "Oslo", "Greece": "Athens", "Portugal": "Lisbon"}
UNSEEN = {"Peru": "Lima", "Chile": "Santiago", "Poland": "Warsaw", "Turkey": "Ankara", "Vietnam": "Hanoi", "Kenya": "Nairobi"}


def build(france_copies):
    table = defaultdict(Counter)
    for country, capital in SEEN.items():
        n = france_copies if country == "France" else 1
        words = f"the capital of {country} is {capital} .".split()
        for i in range(1, len(words)):
            for k in range(1, 5):                       # contexts of 1 to 4 words, as in Step 1
                if i - k >= 0:
                    table[tuple(words[i - k:i])][words[i]] += n
    return table


def answer(table, country):
    words = f"the capital of {country} is".split()
    for k in range(4, 0, -1):                           # longest known context, then back off
        context = tuple(words[-k:])
        if context in table:
            word, n = table[context].most_common(1)[0]
            return word, n / sum(table[context].values())


def softmax(z):
    exps = [math.exp(x) for x in z]
    return [e / sum(exps) for e in exps]


print("a softmax always answers: five candidates, three kinds of logits")
for logits in ([1.0, 1.0, 1.0, 1.0, 1.0], [2.0, 1.9, 1.8, 1.7, 1.6], [6.0, 1.0, 1.0, 1.0, 1.0]):
    p = softmax(logits)
    entropy = -sum(x * math.log2(x) for x in p)
    print(f"  logits {logits}: probabilities add to {sum(p):.1f}, top {max(p):.4f}, entropy {entropy:.3f} bits (max {math.log2(5):.3f})")

truth = {**SEEN, **UNSEEN}
print(f"\n{'France copies':>13} {'threshold':>9} {'answered':>9} {'right':>6} {'wrong':>6} {'abstained':>10}")
for copies in (5, 40):
    table = build(copies)
    for tau in (0.0, 0.5, 0.9):
        answered = right = 0
        for country, capital in truth.items():
            word, p = answer(table, country)
            if p >= tau:
                answered += 1
                right += word == capital
        print(f"{copies:>13} {tau:>9.1f} {answered:>9} {right:>6} {answered - right:>6} {len(truth) - answered:>10}")
```

**Output:**

```text
a softmax always answers: five candidates, three kinds of logits
  logits [1.0, 1.0, 1.0, 1.0, 1.0]: probabilities add to 1.0, top 0.2000, entropy 2.322 bits (max 2.322)
  logits [2.0, 1.9, 1.8, 1.7, 1.6]: probabilities add to 1.0, top 0.2419, entropy 2.308 bits (max 2.322)
  logits [6.0, 1.0, 1.0, 1.0, 1.0]: probabilities add to 1.0, top 0.9738, entropy 0.228 bits (max 2.322)

France copies threshold  answered  right  wrong  abstained
            5       0.0        16     10      6          0
            5       0.5        10     10      0          6
            5       0.9        10     10      0          6
           40       0.0        16     10      6          0
           40       0.5        16     10      6          0
           40       0.9        10     10      0          6
```

The first block shows the softmax always returns a distribution that adds to 1.0. The table shows the threshold working when the wrong answers are rare in the training text (5 copies: threshold 0.5 abstains on all 6 wrong ones) and failing when the wrong answer is common (40 copies: threshold 0.5 lets all 6 through, and only 0.9 abstains on them).

### Step 5: A real small model on the same question

The same question to GPT-2 small (124 million parameters, 2019). It needs `torch` and `transformers`.

```python
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2")
model.eval()

CAPITALS = {"France": "Paris", "Germany": "Berlin", "Italy": "Rome", "Spain": "Madrid", "Japan": "Tokyo", "Canada": "Ottawa",
            "Egypt": "Cairo", "Norway": "Oslo", "Greece": "Athens", "Portugal": "Lisbon", "Peru": "Lima", "Chile": "Santiago",
            "Poland": "Warsaw", "Turkey": "Ankara", "Vietnam": "Hanoi", "Kenya": "Nairobi", "Australia": "Canberra", "Brazil": "Brasilia"}

print(f"{'country':<10} {'GPT-2 top token':<16} {'prob':>6}   {'correct capital: first token':<30} {'prob':>7} {'rank':>6}")
hits = 0
tops = []
for country, capital in CAPITALS.items():
    ids = tok(f"The capital of {country} is", return_tensors="pt")
    with torch.no_grad():
        p = torch.softmax(model(**ids).logits[0, -1], dim=-1)
    top = int(p.argmax())
    first = tok.encode(" " + capital)[0]
    rank = int((p > p[first]).sum()) + 1
    hits += top == first
    tops.append(float(p[top]))
    print(f"{country:<10} {tok.decode([top])!r:<16} {float(p[top]):>6.3f}   {tok.decode([first])!r:<30} {float(p[first]):>7.4f} {rank:>6}")
print(f"\ntop token is the right capital's first token: {hits} of {len(CAPITALS)}; highest top probability {max(tops):.3f}")
```

**Output:**

```text
country    GPT-2 top token    prob   correct capital: first token      prob   rank
France     ' the'            0.085   ' Paris'                        0.0322      5
Germany    ' the'            0.089   ' Berlin'                       0.0527      2
Italy      ' Rome'           0.157   ' Rome'                         0.1574      1
Spain      ' Madrid'         0.105   ' Madrid'                       0.1050      1
Japan      ' the'            0.094   ' Tokyo'                        0.0673      2
Canada     ' the'            0.094   ' Ottawa'                       0.0052     23
Egypt      ' the'            0.105   ' Cairo'                        0.0550      2
Norway     ' the'            0.090   ' Oslo'                         0.0066     19
Greece     ' Athens'         0.178   ' Athens'                       0.1779      1
Portugal   ' the'            0.092   ' Lisbon'                       0.0610      2
Peru       ' the'            0.113   ' Lima'                         0.0016     63
Chile      ' the'            0.131   ' Santiago'                     0.0142     11
Poland     ' Warsaw'         0.103   ' Warsaw'                       0.1032      1
Turkey     ' the'            0.091   ' Ankara'                       0.0158     12
Vietnam    ' the'            0.089   ' H'                            0.0061     17
Kenya      ' the'            0.095   ' N'                            0.0065     19
Australia  ' the'            0.090   ' Canberra'                     0.0083     17
Brazil     ' the'            0.098   ' Bras'                         0.0103     14

top token is the right capital's first token: 4 of 18; highest top probability 0.178
```

GPT-2 small names the right capital's first token as its top choice in 4 of 18 prompts. Its top probability never exceeds 0.178, and for 14 of the 18 prompts its top token is ` the`, which is not an answer at all. So this model is **not** confidently wrong in the way the toy is: its low probabilities would trip a threshold. The measurement says nothing about larger models, which are trained differently and answer fluently; it only shows that the toy's behaviour is a mechanism, not a description of every model. (Only the first token of each capital is scored, so a capital split into several tokens, such as ` H` for Hanoi, is judged by its first piece.)

### Stretch

(1) In Step 1, add a sentence `the capital of Narnia is Cair Paravel .` to the training text and ask again for Narnia and Peru. What does the model say, and what does that tell you about training text that is wrong or fictional? (2) Teach the Step 3 lookup to cite its source (a line number) in the answer and to refuse to answer when two sources disagree. No solution is given.

### What you should have noticed

A model that only has counts, or only has weights, produces an answer for every question, with a probability that reflects its training text. The answer to "do you know this?" has to be built around the model: a source it reads, a threshold you tested on your own data, a cutoff you checked, a person for the cases nothing can verify. Each of these is arithmetic you can run on a toy, which is why they are worth testing on the real thing.

---

---

## 6. Operational Validation Checkpoints

### Scenario 1: Intrinsic versus extrinsic hallucination
<details>
<summary><strong>Question:</strong> What is the difference between an intrinsic and an extrinsic hallucination?</summary>

**Answer:**
Both are defined relative to the **source** (in a summarizer, the document). An **intrinsic** hallucination contradicts the source: the source says a vaccine was approved in 2019 and the summary says 2021. An **extrinsic** one cannot be verified from the source: it can neither be supported nor contradicted by it. Extrinsic output is not necessarily false (it may be correct outside knowledge), but it is unverifiable from what you gave the model, which is why most work treats it with caution (Ji et al.). In open question answering there is no document, so the source is world knowledge, and the survey notes that definitions vary by task.
</details>

### Scenario 2: Long documents
<details>
<summary><strong>Question:</strong> How do you reduce the "lost in the middle" effect when you process a 100-page document?</summary>

**Answer:**
What the paper supports: relevant information is used best near the beginning or end of the input and worse in the middle. So (1) put the material the answer must rest on, and the question, at the edges of the prompt; (2) send less: retrieve the passages that matter instead of the whole document, so the evidence is not buried; (3) for tasks that need the whole text, process it in parts and combine the results. How well each works, and how big the effect is for your model, is something to **measure** with the experiment in Verification 3, because the paper's results are for the models it tested and may not match yours.
</details>

### Scenario 3: Fine-tuning and facts
<details>
<summary><strong>Question:</strong> Can fine-tuning a model on company documentation eliminate hallucinations?</summary>

**Answer:**
No. In the two studies cited in Section 2, fine-tuning was a weak way to add facts (Ovadia et al.: retrieval did better, for old and new knowledge; Gekhman et al.: new facts were learned slowly and, once learned, increased the tendency to hallucinate). A fine-tuned model's weights are also frozen at the time of tuning, so a policy or price that changes next week needs another round, while a retrieval step can read the current document. A common split is retrieval for facts that change or must be traceable, fine-tuning for format, tone and task behavior; it is a design heuristic and the two studies are narrower than the heuristic.
</details>

---

## Key takeaways

- **Why does a model answer questions it has no basis for?** Its last step is a softmax, which returns probabilities that add up to 1 for any logits, so a token is always picked; "I do not know" has to be trained in. In the lab, a tiny word model named Paris for all 6 countries it had never seen.
- **Is a high probability evidence of truth?** No: it follows the training text. With the France sentence repeated 5 times the toy gave its wrong answers probability 0.36; repeated 40 times, 0.82, and a threshold of 0.5 that had caught all 6 wrong answers let all 6 through.
- **What are intrinsic and extrinsic hallucinations?** Intrinsic contradicts the source; extrinsic cannot be verified from the source and is not necessarily false (Ji et al.).
- **What did the court record in Mata v. Avianca state?** Six cited decisions were generated by ChatGPT and do not exist, ChatGPT answered "Is Varghese a real case?" by saying it was real, and the court imposed a 5,000-dollar penalty, jointly and severally, after finding bad faith.
- **Does asking the model whether its output is real count as a check?** No: it is the same source of the error. A lookup in a database you trust is a check, and in the lab it found the one missing citation in a draft of three.
- **Does fine-tuning fix missing facts?** In the cited studies it was a weak way to add them: retrieval did better (Ovadia et al.), and new facts were learned slowly and then raised hallucination (Gekhman et al.).

## Glossary: terms in one line

- **hallucination**: generated output that the source does not support; intrinsic if it contradicts the source, extrinsic if the source cannot verify it.
- **faithfulness and factuality**: consistency with the provided source, and consistency with world knowledge.
- **knowledge cutoff**: the date after which a model's training text has nothing; providers may publish a reliable cutoff and a training-data cutoff.
- **sycophancy**: a tendency to agree with the user's view even when it is wrong.
- **grounding**: putting the source of truth in front of the model, or checking its output against one.
- **abstain**: to return "not found" instead of an answer, which a model does only if built or trained to.

---

## Further Reading & Sources

- [Opinion and Order on Sanctions, *Mata v. Avianca, Inc.*, No. 22-cv-1461 (PKC) (S.D.N.Y. 22 June 2023)](https://storage.courtlistener.com/recap/gov.uscourts.nysd.575368/gov.uscourts.nysd.575368.54.0_1.pdf) - the primary source for Section 3 (docket entry 54).
- [Survey of Hallucination in Natural Language Generation (Ji et al.)](https://arxiv.org/abs/2202.03629) - intrinsic and extrinsic hallucination, faithfulness and factuality.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - position of relevant information in a long input.
- [Towards Understanding Sycophancy in Language Models (Sharma et al., 2023)](https://arxiv.org/abs/2310.13548).
- [Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs (Ovadia et al.)](https://arxiv.org/abs/2312.05934) and [Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations? (Gekhman et al., EMNLP 2024)](https://arxiv.org/abs/2405.05904).
- [Chain-of-Thought Prompting Elicits Reasoning in Large Language Models (Wei et al.)](https://arxiv.org/abs/2201.11903) and [Large Language Models Can Be Easily Distracted by Irrelevant Context (Shi et al., ICML 2023)](https://arxiv.org/abs/2302.00093).
- [Claude models overview](https://platform.claude.com/docs/en/models/overview) - per-model "Reliable knowledge cutoff" and "Training data cutoff" rows (read on 2026-12-23).
- [Astana (Wikipedia)](https://en.wikipedia.org/wiki/Astana) - the renamings used as a constructed example in the lab (March 2019 and September 2022).
- [GPT-2 model card (Hugging Face)](https://huggingface.co/openai-community/gpt2) - the smallest GPT-2, "124M parameters", a vocabulary of 50,257; the model used for the measured tables (paper: Radford et al., 2019).

---

## Next

Continue to **[11-the-modern-genai-stack](../11-the-modern-genai-stack/README.md)** to see how the pieces that address these limits (retrieval, tools, gateways, evaluation) fit into one stack.
