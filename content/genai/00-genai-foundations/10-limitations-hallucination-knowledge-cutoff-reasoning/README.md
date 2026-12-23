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

## 5. Practical Hands-On Verification Workflows

### Verification 1: Check the dates for your model

Open your provider's model page and write down the training cutoff and, if it gives one, the reliable cutoff. Then ask the model about an event just after that date with no tools, and about one just before it. Compare what it says with a source you trust. (Not run for this lesson: the answers depend on the model you pick.)

### Verification 2: Run the gate on a real draft

Take a piece of generated text that contains references (citations, URLs, ticket numbers, package names), write the lookup that would confirm each one against a source you trust, and count how many do not resolve. The count is your measured rate for that task; the lab's Steps 1 and 3 show the shape of the result on a toy.

### Verification 3: Move the evidence

Build one prompt with a long list of passages and one question whose answer is in a single passage. Run it with that passage first, in the middle and last, a few dozen times each, and compare the rates. This is the experiment behind *Lost in the Middle*, done on your model (not run here: it needs a model and an API key).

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

## Further Reading & Sources

- [Opinion and Order on Sanctions, *Mata v. Avianca, Inc.*, No. 22-cv-1461 (PKC) (S.D.N.Y. 22 June 2023)](https://storage.courtlistener.com/recap/gov.uscourts.nysd.575368/gov.uscourts.nysd.575368.54.0_1.pdf) - the primary source for Section 3 (docket entry 54).
- [Survey of Hallucination in Natural Language Generation (Ji et al.)](https://arxiv.org/abs/2202.03629) - intrinsic and extrinsic hallucination, faithfulness and factuality.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - position of relevant information in a long input.
- [Towards Understanding Sycophancy in Language Models (Sharma et al., 2023)](https://arxiv.org/abs/2310.13548).
- [Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs (Ovadia et al.)](https://arxiv.org/abs/2312.05934) and [Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations? (Gekhman et al., EMNLP 2024)](https://arxiv.org/abs/2405.05904).
- [Chain-of-Thought Prompting Elicits Reasoning in Large Language Models (Wei et al.)](https://arxiv.org/abs/2201.11903) and [Large Language Models Can Be Easily Distracted by Irrelevant Context (Shi et al., ICML 2023)](https://arxiv.org/abs/2302.00093).
- [Claude models overview](https://platform.claude.com/docs/en/models/overview) - per-model "Reliable knowledge cutoff" and "Training data cutoff" rows (read on 2026-12-23).
- [Astana (Wikipedia)](https://en.wikipedia.org/wiki/Astana) - the renamings used as a constructed example in the lab (March 2019 and September 2022).

---

## Next

Continue to **[11-the-modern-genai-stack](../11-the-modern-genai-stack/README.md)** to see how the pieces that address these limits (retrieval, tools, gateways, evaluation) fit into one stack.
