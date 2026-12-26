# RAGAS and Evaluation Frameworks

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Evaluation Frameworks:**
> **A framework gives you names and plumbing, not truth.** Every score it prints is a count of verdicts divided by something, and the verdicts come from a judge you have to check. Before you adopt a metric, find out what it counts, how many judge calls it costs, what it ignores and what its name promises that its formula does not. Then keep the three or four metrics you can defend and run the cheap ones on every change.

---

After this lesson you can say what the common RAG metrics (faithfulness, context precision, context recall, response relevancy and their non-LLM variants) compute, reproduce their arithmetic by hand and in code from the documentation, run the real `ragas` library on constructed samples with a scripted judge so no model or key is involved, see what a 0.5B language model does as the judge, show that RAGAS "context precision" is not the precision you computed in Lesson 12, run the metrics that need no model on 300 real SciFact queries and match them to your own code, and estimate the judge-token cost of an evaluation run before you launch it. The library is `ragas` 0.4.4. Every number was produced on this machine on 2026-12-26. No provider API was called and no key exists on this machine, so where a metric needs a judge the lesson uses a scripted rule judge (a few lines of string matching, labelled as such) or Qwen2.5-0.5B-Instruct, a 0.5-billion-parameter model that is much weaker than the hosted judges used in practice.

## 1. The question this lesson answers

Lessons 12 and 13 built the checks by hand. Frameworks such as RAGAS, TruLens and DeepEval package them. What exactly does each metric count, how many language-model calls does it make, which ones need a reference answer and which do not, why do two libraries with the same metric name print different numbers, and what does an evaluation run cost before it has told you anything?

---

## 2. Visual Mental Models: The Triad and the Cost of a Verdict

### The RAG triad and what a reference adds

```mermaid
flowchart TD
    Q["Question"] --> C["Retrieved context"]
    C --> A["Answer"]
    Q -- "is the context relevant to the question?" --> C
    C -- "is the answer grounded in the context?" --> A
    A -- "does the answer address the question?" --> Q
```

TruLens names three checks that need no reference answer: context relevance (retrieval), groundedness (the answer against the context) and answer relevance (the answer against the question). RAGAS has the same three (context precision without a reference, faithfulness and response relevancy) and adds two that compare with something a person wrote: context recall (did the context contain what the reference answer says?) and the correctness family. Reference-free metrics can run on live traffic; reference-based ones need a labelled set.

### What happens inside a metric

```mermaid
flowchart TD
    I["Sample: question, response, chunks, reference"] --> P["Prompt template with a worked example"]
    P --> J["Judge call, one or many"]
    J --> V["Parsed verdicts: 1 or 0 per claim or chunk"]
    V --> F["Fraction or average precision"]
```

A metric is a prompt, a judge, a parser and a formula. The score can go wrong in each of them: the prompt can lead the judge, the judge can be wrong, the output can fail to parse (the sample then scores NaN or the call is retried at extra cost), and the formula may not compute what the name suggests. The rest of the lesson takes these apart.

### The metrics that matter, in one table

| Metric | Needs | Judge calls per sample | Formula | What it ignores |
|---|---|---|---|---|
| Faithfulness | question, response, chunks | 2 (split into statements, then verdicts) | supported statements / statements | Whether the answer addresses the question |
| Context precision (with reference) | question, reference, chunks | one per retrieved chunk | mean of precision@k over the ranks of relevant chunks | Relevant chunks that were not retrieved |
| Context recall | question, reference, chunks | 1 | reference claims attributed to the context / reference claims | Noise in the context |
| Response relevancy | question, response, embeddings | 1 prompt sampled 3 times (strictness 3), plus embeddings | mean cosine of question and generated questions, 0 if all noncommittal | Whether the answer is true |
| ID-based recall and precision | ids | 0 | set overlap | Everything but identity |
| Non-LLM context recall and precision | retrieved and reference texts | 0 | string similarity above a threshold | Meaning |

Judge-call counts for faithfulness, context precision and context recall are measured in Section 5; the response relevancy count is read from the installed source and not run here. The formulas are those of the documentation pages (read 2026-12-26) and of the installed source.

---

## 3. Worked Example: Three Constructed Samples, Four Metrics, by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The three samples below are made up and every verdict is ours. Nothing is a measurement of a real system.

**The samples.** Sample 1: question "How long is the free trial?", answer "The free trial lasts 14 days. Cards are not charged during the trial.", chunks in rank order: "The free trial lasts 14 days and needs no card." and "Annual plans are billed in advance.", reference "The free trial lasts 14 days." Sample 2: same question and chunks in the opposite order, and the answer says 30 days instead of 14. Sample 3: "Where is the data stored?", answer "The data is stored in Frankfurt.", one chunk "Customer data is stored in the Frankfurt region. Backups are kept for 35 days.", reference "Data is stored in Frankfurt. Backups are kept for 35 days."

**Faithfulness by hand.** Sample 1 has two claims: "the free trial lasts 14 days" (supported) and "cards are not charged during the trial" (supported in meaning by "needs no card"), so 2/2 = 1.0. Sample 2 has the claims "30 days" (contradicted) and the card claim (supported): 1/2 = 0.5. Sample 3 has one claim, supported: 1.0.

**Context precision by hand.** Sample 1: the chunks are relevant, not relevant, so the precision at rank 1 is 1/1 and the metric averages precision@k over the ranks that hold a relevant chunk: 1.0. Sample 2 has the same chunks reversed: not relevant, relevant, so the only relevant chunk is at rank 2, precision@2 is 1/2, and the score is 0.5. Sample 3: one relevant chunk, 1.0.

**Context recall by hand.** The reference of sample 1 has one claim, in the chunk: 1/1. Sample 3's reference has two claims, "stored in Frankfurt" and "backups kept for 35 days", both in the chunk: 2/2.

**What goes wrong, and the fix.** A person reading these gets faithfulness 1.0, 0.5, 1.0, context precision 1.0, 0.5, 1.0 and context recall 1.0, 1.0, 1.0. Everything below is the question of which judge gets those numbers, how often, and at what price. The flaw to remember from the example: context precision for sample 2 is lower because of the *order* of the chunks, and would be 1.0 for the same chunks in the other order, while the set of chunks is unchanged.

---

## 4. Runnable Python Example: The Arithmetic of the Metrics

The program is standard library only, so the Run button works. It implements the formulas of the documentation pages and checks them against the examples in the documentation (the Einstein faithfulness example, the ID-based examples, the order-sensitivity example). The verdicts are typed in by hand, so the program shows what verdicts turn into, not how to produce them.

```python
# The arithmetic of the RAGAS metrics, written from the documentation pages (docs.ragas.io, read 2026-12-26).
# The VERDICTS are typed in by hand: this program computes what a judge's verdicts turn into, it does not judge anything.
import math

def faithfulness(verdicts):                     # supported claims / claims in the response
    return sum(verdicts) / len(verdicts) if verdicts else float("nan")

def context_recall(attributed):                 # reference claims attributable to the retrieved context / reference claims
    return sum(attributed) / len(attributed) if attributed else float("nan")

def context_precision(relevant_flags):          # mean of precision@k over the ranks k that hold a relevant chunk
    seen, total = 0, 0.0
    for k, v in enumerate(relevant_flags, 1):
        seen += v
        if v:
            total += seen / k
    return total / seen if seen else 0.0        # the denominator is the relevant chunks FOUND, not the relevant chunks that exist

def id_recall(retrieved, reference):
    return len(set(retrieved) & set(reference)) / len(set(reference))

def id_precision(retrieved, reference):
    return len(set(retrieved) & set(reference)) / len(retrieved)

def cosine(u, v):
    return sum(a * b for a, b in zip(u, v)) / (math.hypot(*u) * math.hypot(*v))

def response_relevancy(question_vec, generated_vecs, noncommittal):   # mean cosine, zeroed when every generated question is noncommittal
    mean = sum(cosine(question_vec, g) for g in generated_vecs) / len(generated_vecs)
    return mean * (0 if all(noncommittal) else 1)

print("examples from the documentation pages")
print(f"  faithfulness, Einstein example, verdicts [1, 0]:            {faithfulness([1, 0]):.3f}   (docs: 1 supported of 2 = 0.5)")
print(f"  context recall, 3 of 4 reference claims attributed:         {context_recall([1, 1, 1, 0]):.3f}   (docs: 3/4 = 0.75)")
print(f"  ID-based recall, retrieved doc_1..3, reference doc_1,4,5,6: {id_recall(['doc_1', 'doc_2', 'doc_3'], ['doc_1', 'doc_4', 'doc_5', 'doc_6']):.3f}   (docs: 0.25)")
print(f"  ID-based precision, 4 retrieved, 2 in the reference:        {id_precision(['doc_1', 'doc_2', 'doc_3', 'doc_4'], ['doc_1', 'doc_4']):.3f}   (docs: 0.5)")
print(f"  context precision, relevant chunk first, then irrelevant:   {context_precision([1, 0]):.3f}")
print(f"  context precision, irrelevant first, then relevant:         {context_precision([0, 1]):.3f}   (docs: 0.49999999995)")

print("\ncontext precision is not precision@k:  one relevant chunk at rank 1, four irrelevant chunks behind it")
flags = [1, 0, 0, 0, 0]
print(f"  RAGAS context precision {context_precision(flags):.3f}    precision@5 {sum(flags) / 5:.3f}    recall of 2 relevant chunks that exist {sum(flags) / 2:.3f}")
print("context precision when the relevant chunk is last of five:", f"{context_precision([0, 0, 0, 0, 1]):.3f}")
print("context precision when nothing relevant is retrieved:      ", f"{context_precision([0, 0, 0, 0, 0]):.3f}")

print("\nresponse relevancy with 2-dimensional toy vectors (constructed): question, three generated questions")
q = (1.0, 0.0)
print(f"  similar questions:   {response_relevancy(q, [(0.9, 0.1), (0.95, 0.05), (0.8, 0.2)], [0, 0, 0]):.3f}")
print(f"  drifting questions:  {response_relevancy(q, [(0.2, 0.9), (0.3, 0.8), (0.1, 1.0)], [0, 0, 0]):.3f}")
print(f"  'I don't know' reply: {response_relevancy(q, [(0.9, 0.1), (0.95, 0.05), (0.8, 0.2)], [1, 1, 1]):.3f}   (all three generated questions flagged noncommittal)")
```

**Output:**

```text
examples from the documentation pages
  faithfulness, Einstein example, verdicts [1, 0]:            0.500   (docs: 1 supported of 2 = 0.5)
  context recall, 3 of 4 reference claims attributed:         0.750   (docs: 3/4 = 0.75)
  ID-based recall, retrieved doc_1..3, reference doc_1,4,5,6: 0.250   (docs: 0.25)
  ID-based precision, 4 retrieved, 2 in the reference:        0.500   (docs: 0.5)
  context precision, relevant chunk first, then irrelevant:   1.000
  context precision, irrelevant first, then relevant:         0.500   (docs: 0.49999999995)

context precision is not precision@k:  one relevant chunk at rank 1, four irrelevant chunks behind it
  RAGAS context precision 1.000    precision@5 0.200    recall of 2 relevant chunks that exist 0.500
context precision when the relevant chunk is last of five: 0.200
context precision when nothing relevant is retrieved:       0.000

response relevancy with 2-dimensional toy vectors (constructed): question, three generated questions
  similar questions:   0.988
  drifting questions:  0.223
  'I don't know' reply: 0.000   (all three generated questions flagged noncommittal)
```

The first six lines reproduce numbers printed on the documentation pages: 0.5 for the Einstein faithfulness example, 0.75 for three of four reference claims, 0.25 and 0.5 for the ID-based examples, and 0.5 for a relevant chunk in second place (the page prints 0.49999999995 because its code adds a tiny constant to the denominator).

The middle block is the one to read twice. With one relevant chunk at rank 1 and four irrelevant ones behind it, RAGAS context precision is **1.000**, the usual precision@5 is **0.200**, and the recall of the two relevant chunks that exist is 0.500. The name "context precision" invites you to read it as "what share of my prompt is evidence", and it is not that: it is average precision over the relevant chunks that were found, so it measures *where the relevant chunks sit*, not how many chunks are noise, and it never looks at relevant chunks that were not retrieved. Put the relevant chunk last of five and the score is 0.200; retrieve nothing relevant and it is 0.

The last block is response relevancy with toy two-dimensional vectors. The score is the mean cosine similarity between the user's question and the questions a model generates from the answer; it falls to 0.223 when the generated questions drift away and to **0.000** when every generated question is flagged as noncommittal, so an honest "I don't know" scores zero on this metric by construction. Read next to Lesson 13, that is the reason not to average all metrics into one number.

---

## 5. Practical CLI Workflows: The Real Library, Judge Calls Counted

These ran on this machine on 2026-12-26 with Python 3.13, `ragas` 0.4.4, `langchain-core` 1.9.6, `rapidfuzz` 4.0.1, `torch` 2.16.0 (CPU) and `transformers` 5.27.1. They need those libraries, so they are plain code blocks. No provider was called.

### Step 1: what does the installed library ship?

The program lists every single-turn metric class in the installed package and whether it needs a judge model or an embedding model. Reading this before you pick metrics is cheaper than reading the metric names in a blog post.

```python
# which metric classes does the installed ragas ship, and which of them need a judge model or an embedding model?
import importlib, inspect, pkgutil, warnings
warnings.filterwarnings("ignore")
import ragas.metrics as m
from ragas.metrics.base import MetricWithLLM, MetricWithEmbeddings, SingleTurnMetric
for info in sorted(pkgutil.iter_modules(m.__path__), key=lambda i: i.name):
    if not info.name.startswith("_"):
        continue
    try:
        mod = importlib.import_module(f"ragas.metrics.{info.name}")
    except Exception as e:                                   # a module with an optional dependency that is not installed
        print(f"{info.name:<28} (not importable: {type(e).__name__})"); continue
    for n, o in inspect.getmembers(mod, inspect.isclass):
        if o.__module__ == mod.__name__ and issubclass(o, SingleTurnMetric) and not n.startswith("Base"):
            print(f"{info.name:<28} {n:<40} {'judge LLM' if issubclass(o, MetricWithLLM) else 'no LLM':<10} {'+ embeddings' if issubclass(o, MetricWithEmbeddings) else ''}")
```

**Output:**

```text
_answer_correctness          AnswerCorrectness                        judge LLM  + embeddings
_answer_relevance            AnswerRelevancy                          judge LLM  + embeddings
_answer_relevance            ResponseRelevancy                        judge LLM  + embeddings
_answer_similarity           AnswerSimilarity                         no LLM     + embeddings
_answer_similarity           SemanticSimilarity                       no LLM     + embeddings
_aspect_critic               AspectCritic                             judge LLM  
_bleu_score                  BleuScore                                no LLM     
_chrf_score                  ChrfScore                                no LLM     
_context_entities_recall     ContextEntityRecall                      judge LLM  
_context_precision           ContextPrecision                         judge LLM  
_context_precision           ContextUtilization                       judge LLM  
_context_precision           IDBasedContextPrecision                  no LLM     
_context_precision           LLMContextPrecisionWithReference         judge LLM  
_context_precision           LLMContextPrecisionWithoutReference      judge LLM  
_context_precision           NonLLMContextPrecisionWithReference      no LLM     
_context_recall              ContextRecall                            judge LLM  
_context_recall              IDBasedContextRecall                     no LLM     
_context_recall              LLMContextRecall                         judge LLM  
_context_recall              NonLLMContextRecall                      no LLM     
_datacompy_score             DataCompyScore                           no LLM     
_domain_specific_rubrics     RubricsScore                             judge LLM  
_factual_correctness         FactualCorrectness                       judge LLM  
_faithfulness                Faithfulness                             judge LLM  
_faithfulness                FaithfulnesswithHHEM                     judge LLM  
_instance_specific_rubrics   InstanceRubrics                          judge LLM  
_multi_modal_faithfulness    MultiModalFaithfulness                   judge LLM  
_multi_modal_relevance       MultiModalRelevance                      judge LLM  
_noise_sensitivity           NoiseSensitivity                         judge LLM  
_nv_metrics                  AnswerAccuracy                           judge LLM  
_nv_metrics                  ContextRelevance                         judge LLM  
_nv_metrics                  ResponseGroundedness                     judge LLM  
_rouge_score                 RougeScore                               no LLM     
_simple_criteria             SimpleCriteriaScore                      judge LLM  
_sql_semantic_equivalence    LLMSQLEquivalence                        judge LLM  
_string                      ExactMatch                               no LLM     
_string                      NonLLMStringSimilarity                   no LLM     
_string                      StringPresence                           no LLM     
_summarization               SummarizationScore                       judge LLM  
```

Of the 38 classes listed, 25 need a judge model and 13 do not: the ID-based and non-LLM context metrics, BLEU, chrF, ROUGE, exact match, string presence, the string similarity, `DataCompyScore` for SQL results, and `AnswerSimilarity` and `SemanticSimilarity`, which use an embedding model instead. The family names move between versions: on this installation, importing a legacy class prints a deprecation warning that says, verbatim, "Importing Faithfulness from 'ragas.metrics' is deprecated and will be removed in v1.0. Please use 'ragas.metrics.collections' instead." The documentation page for context precision likewise says the legacy API will be deprecated in version 0.4 and removed in 1.0. Pin the version in your evaluation environment and record it with every score.

### Step 2: the real metrics with a scripted rule judge

`ragas` lets you plug in your own judge by subclassing `BaseRagasLLM`. The judge below is **not a model**: it reads the JSON that the metric's prompt carries and answers by string matching (a statement counts as supported if every word of three letters or more occurs in the context). It exists so that the library's prompts, parsers and formulas run for real, with no key, while the verdicts are deterministic and inspectable. First the three samples of the worked example:

```python
# CONSTRUCTED: (question, answer, retrieved chunks in rank order, reference answer)
samples = [
    ("How long is the free trial?", "The free trial lasts 14 days. Cards are not charged during the trial.",
     ["The free trial lasts 14 days and needs no card.", "Annual plans are billed in advance."], "The free trial lasts 14 days."),
    ("How long is the free trial?", "The free trial lasts 30 days. Cards are not charged during the trial.",
     ["Annual plans are billed in advance.", "The free trial lasts 14 days and needs no card."], "The free trial lasts 14 days."),
    ("Where is the data stored?", "The data is stored in Frankfurt.",
     ["Customer data is stored in the Frankfurt region. Backups are kept for 35 days."], "Data is stored in Frankfurt. Backups are kept for 35 days."),
]
```

Then the judge and the run. It counts every judge call and the characters of every prompt.

```python
# The real ragas 0.4.4 metric classes, driven by a SCRIPTED RULE JUDGE instead of a language model.
# The judge is a few lines of string matching, labelled as such: it exists so the metric code, the number of
# judge calls and the arithmetic can be inspected without any model or key.
import asyncio, json, re, warnings
warnings.filterwarnings("ignore")
from langchain_core.outputs import Generation, LLMResult
from ragas.dataset_schema import SingleTurnSample
from ragas.llms.base import BaseRagasLLM
from ragas.metrics import Faithfulness, LLMContextPrecisionWithReference, LLMContextRecall

words = lambda s: {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) >= 3}
sentences = lambda s: [x.strip() for x in re.split(r"(?<=[.!?])\s+", s.strip()) if x.strip()]
def covered(sentence, context, share=1.0):                      # the whole "judgement": do the words occur in the context?
    w = words(sentence); return int(bool(w) and len(w & words(context)) / len(w) >= share)

class RuleJudge(BaseRagasLLM):
    calls = []
    def _answer(self, text):
        payload = json.loads(text.split("Now perform the same with the following input\ninput: ")[-1].rsplit("\nOutput:", 1)[0])
        if "statements" in payload and "context" in payload:               # faithfulness, step 2: verdict per statement
            out = {"statements": [{"statement": s, "reason": "rule", "verdict": covered(s, payload["context"])} for s in payload["statements"]]}
        elif "question" in payload and "answer" in payload and "context" not in payload:   # faithfulness, step 1: split into statements
            out = {"statements": sentences(payload["answer"])}
        elif "context" in payload and text.count("verify if the context was useful"):      # context precision: one call per chunk
            out = {"reason": "rule", "verdict": covered(payload["answer"], payload["context"], share=0.5)}
        else:                                                                # context recall: one call per sample
            out = {"classifications": [{"statement": s, "reason": "rule", "attributed": covered(s, payload["context"])} for s in sentences(payload["answer"])]}
        return json.dumps(out)
    def generate_text(self, prompt, n=1, temperature=0.01, stop=None, callbacks=None):
        text = prompt.to_string(); RuleJudge.calls.append(len(text))
        return LLMResult(generations=[[Generation(text=self._answer(text)) for _ in range(n)]])
    async def agenerate_text(self, prompt, n=1, temperature=0.01, stop=None, callbacks=None):
        return self.generate_text(prompt, n)
    def is_finished(self, response): return True

from ragas_samples import samples                   # three constructed samples, shown in the next block
judge = RuleJudge()
metrics = {"faithfulness": Faithfulness(llm=judge), "context_precision": LLMContextPrecisionWithReference(llm=judge), "context_recall": LLMContextRecall(llm=judge)}

async def run():
    print(f"{'sample':<7} {'metric':<18} {'score':>6} {'judge calls':>12} {'prompt chars':>13}")
    for i, (q, a, ctx, ref) in enumerate(samples, 1):
        s = SingleTurnSample(user_input=q, response=a, retrieved_contexts=ctx, reference=ref)
        for name, m in metrics.items():
            RuleJudge.calls.clear()
            score = await m.single_turn_ascore(s)
            print(f"{i:<7} {name:<18} {score:6.3f} {len(RuleJudge.calls):>12} {sum(RuleJudge.calls):>13}")
asyncio.run(run())
```

**Output:**

```text
sample  metric              score  judge calls  prompt chars
1       faithfulness        0.500            2          5449
1       context_precision   1.000            2          8100
1       context_recall      1.000            1          3895
2       faithfulness        0.500            2          5449
2       context_precision   0.500            2          8100
2       context_recall      1.000            1          3895
3       faithfulness        1.000            2          5356
3       context_precision   1.000            1          4114
3       context_recall      1.000            1          3916
```

The judge-call counts are the first real finding. Faithfulness always makes **2** calls (one to split the answer into statements, one to give a verdict for each). Context recall makes **1**. Context precision makes **one call per retrieved chunk**: 2 for the samples with two chunks and 1 for sample 3. The prompts are long, 3,900 to 8,100 characters, because each carries the metric's instruction, a worked example and the data. A metric is therefore expensive in proportion to the number of chunks you retrieve, which is a good reason to evaluate with the number of chunks you actually use.

The scores show the limits of a string-matching judge. Faithfulness 0.500 on sample 1 is wrong by the reading of Section 3 (it should be 1.0): the judge cannot see that "needs no card" supports "cards are not charged". It gets sample 2 right (0.500) and sample 3 (1.000). Context precision gives 1.000, 0.500 and 1.000, exactly the hand values, so the order sensitivity is real in the library, not only in my formula. Context recall is 1.000 for all three.

### Step 3: the same metrics with Qwen2.5-0.5B as the judge

The same three samples and the same three metrics, now with the small model judging. The model answers in greedy mode with `repetition_penalty=1.0` set explicitly. This is the honest experiment about what a small judge does inside a framework that was designed around hosted models.

```python
# The same three ragas metrics and the same three samples, with Qwen2.5-0.5B-Instruct as the judge instead of the rule judge.
import asyncio, re, time, warnings
warnings.filterwarnings("ignore")
import torch
from langchain_core.outputs import Generation, LLMResult
from transformers import AutoTokenizer, AutoModelForCausalLM
from ragas.dataset_schema import SingleTurnSample
from ragas.llms.base import BaseRagasLLM
from ragas.metrics import Faithfulness, LLMContextPrecisionWithReference, LLMContextRecall
from ragas.run_config import RunConfig
import ragas_samples                                                   # the three constructed samples of the previous program
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()

class QwenJudge(BaseRagasLLM):
    log = []
    def generate_text(self, prompt, n=1, temperature=0.01, stop=None, callbacks=None):
        ids = tk.apply_chat_template([{"role": "user", "content": prompt.to_string()}], add_generation_prompt=True, return_tensors="pt", return_dict=True)
        t = time.perf_counter()
        with torch.no_grad():
            out = lm.generate(**ids, max_new_tokens=400, do_sample=False, repetition_penalty=1.0, pad_token_id=tk.eos_token_id)
        text = tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True)
        QwenJudge.log.append((ids["input_ids"].shape[1], out.shape[1] - ids["input_ids"].shape[1], time.perf_counter() - t))
        return LLMResult(generations=[[Generation(text=text) for _ in range(n)]])
    async def agenerate_text(self, prompt, n=1, temperature=0.01, stop=None, callbacks=None):
        return self.generate_text(prompt, n)
    def is_finished(self, response): return True

judge = QwenJudge(run_config=RunConfig(max_retries=1, timeout=900, max_workers=1))
metrics = {"faithfulness": Faithfulness(llm=judge), "context_precision": LLMContextPrecisionWithReference(llm=judge), "context_recall": LLMContextRecall(llm=judge)}
async def run():
    print(f"{'sample':<7} {'metric':<18} {'score':>6} {'judge calls':>12} {'prompt tok':>11} {'new tok':>8} {'seconds':>8}")
    for i, (q, a, ctx, ref) in enumerate(ragas_samples.samples, 1):
        s = SingleTurnSample(user_input=q, response=a, retrieved_contexts=ctx, reference=ref)
        for nm, m in metrics.items():
            QwenJudge.log.clear()
            try:
                score = await m.single_turn_ascore(s)
            except Exception as e:
                score = float("nan"); print("   exception:", type(e).__name__)
            L = QwenJudge.log
            print(f"{i:<7} {nm:<18} {score:6.3f} {len(L):>12} {sum(x[0] for x in L):>11} {sum(x[1] for x in L):>8} {sum(x[2] for x in L):>8.1f}")
asyncio.run(run())
```

**Output:**

```text
sample  metric              score  judge calls  prompt tok  new tok  seconds
1       faithfulness        0.500            2        1229      128     12.7
1       context_precision   0.000            2        1918       64      8.3
1       context_recall      1.000            1         917       56      5.8
2       faithfulness        1.000            2        1228      145     13.4
2       context_precision   0.000            2        1918       64      8.6
2       context_recall      1.000            1         916       56      6.0
3       faithfulness        1.000            2        1204       81      8.3
3       context_precision   0.000            1         974       33      4.4
3       context_recall      1.000            1         921       97      9.1
```

The results against the hand values of Section 3:

| Metric | Hand | Rule judge | Qwen2.5-0.5B judge |
|---|---|---|---|
| Faithfulness, samples 1 / 2 / 3 | 1.0 / 0.5 / 1.0 | 0.5 / 0.5 / 1.0 | 0.5 / 1.0 / 1.0 |
| Context precision, samples 1 / 2 / 3 | 1.0 / 0.5 / 1.0 | 1.0 / 0.5 / 1.0 | 0.0 / 0.0 / 0.0 |
| Context recall, samples 1 / 2 / 3 | 1.0 / 1.0 / 1.0 | 1.0 / 1.0 / 1.0 | 1.0 / 1.0 / 1.0 |

Two things are true at once. **The plumbing worked**: every call returned JSON that the library's parser accepted, no sample scored NaN, no exception was raised, and the number of calls per metric (2, 2 or 1 for faithfulness, one per chunk for context precision, 1 for recall) is the same as with the rule judge, so no call was retried. A wrong score here would not have been announced by an error. **The verdicts were wrong where it mattered**: the small judge scored sample 2, whose answer says 30 days against a context that says 14, as fully faithful (1.0), and it scored context precision 0.000 for all three samples, which means it gave verdict 0 to every chunk, including the chunk that states the answer. I did not log the individual verdicts and reasons, so I cannot say why; the point is that nothing in the library's output distinguishes this from a correct run. Context recall was 1.0 on all three samples, which agrees with the hand values, and a judge that always says "yes" would have produced the same column.

The cost side is visible too. On this CPU the calls took 4.4 to 13.4 seconds per metric and sample (whole run: about 77 seconds for 9 metric evaluations), with 916 to 1,918 prompt tokens per metric and sample, of which the library's own instruction and worked examples are most. Using a small local model as the judge makes the run free of provider charges and does not make the scores trustworthy: the judge needs the calibration of Lesson 13 (a labelled set, agreement measured with kappa) before any framework number built on it is believed.

### Step 4: the metrics that need no model, on 300 real queries

`IDBasedContextRecall`, `IDBasedContextPrecision`, `NonLLMContextRecall` and `NonLLMContextPrecisionWithReference` need no judge. The program feeds them the hybrid run of Lesson 12 (top 5 chunks for each of the 300 SciFact test claims, with the relevant abstracts as the reference contexts) and compares them with the metrics computed by hand.

```python
# ragas metrics that need no language model, on the SciFact runs of lesson 12 (hybrid run, top 5 as the context)
import asyncio, glob, json, os, warnings
import numpy as np
warnings.filterwarnings("ignore")
from ragas.dataset_schema import SingleTurnSample
from ragas.metrics import IDBasedContextPrecision, IDBasedContextRecall, NonLLMContextPrecisionWithReference, NonLLMContextRecall

root = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/datasets--mteb--scifact/snapshots/*/"))[0]
docs = {j["_id"]: j["title"] + ". " + j["text"] for j in map(json.loads, open(root + "corpus.jsonl", encoding="utf8"))}
qrels = {}
for line in open(root + "qrels/test.tsv", encoding="utf8").read().splitlines()[1:]:
    q, d, s = line.split("\t"); qrels.setdefault(q, {})[d] = int(s)
run = json.load(open("runs.json"))["hybrid"]
K = 5
ms = {"id_recall": IDBasedContextRecall(), "id_precision": IDBasedContextPrecision(),
      "nonllm_recall": NonLLMContextRecall(), "nonllm_precision": NonLLMContextPrecisionWithReference()}
mine = {"recall@5": [], "precision@5": [], "average precision (my code, all hits, over the 5)": []}
got = {k: [] for k in ms}
async def go():
    for q, rel in qrels.items():
        top = run[q][:K]
        s = SingleTurnSample(retrieved_context_ids=top, reference_context_ids=list(rel),
                             retrieved_contexts=[docs[d] for d in top], reference_contexts=[docs[d] for d in rel])
        for k, m in ms.items():
            got[k].append(await m.single_turn_ascore(s))
        hits = [d in rel for d in top]
        mine["recall@5"].append(sum(hits) / len(rel)); mine["precision@5"].append(sum(hits) / K)
        c = 0; ap = 0.0
        for i, h in enumerate(hits, 1):
            if h: c += 1; ap += c / i
        mine["average precision (my code, all hits, over the 5)"].append(ap / c if c else 0.0)
asyncio.run(go())
print(f"{len(qrels)} queries, hybrid top {K}; ragas {__import__('ragas').__version__}")
for k, v in got.items(): print(f"  ragas {k:<17} mean {np.mean(v):.4f}")
for k, v in mine.items(): print(f"  mine  {k:<48} {np.mean(v):.4f}")
d = np.abs(np.array(got["id_recall"]) - np.array(mine["recall@5"])).max(); print(f"max |ragas id_recall - recall@5| over queries: {d:.1e}")
d = np.abs(np.array(got["id_precision"]) - np.array(mine["precision@5"])).max(); print(f"max |ragas id_precision - precision@5| over queries: {d:.1e}")
d = np.abs(np.array(got["nonllm_precision"]) - np.array(mine["average precision (my code, all hits, over the 5)"])).max(); print(f"max |ragas nonllm_precision - my average precision| over queries: {d:.1e}")
```

**Output:**

```text
300 queries, hybrid top 5; ragas 0.4.4
  ragas id_recall         mean 0.7684
  ragas id_precision      mean 0.1680
  ragas nonllm_recall     mean 0.7684
  ragas nonllm_precision  mean 0.6681
  mine  recall@5                                         0.7684
  mine  precision@5                                      0.1680
  mine  average precision (my code, all hits, over the 5) 0.6681
max |ragas id_recall - recall@5| over queries: 0.0e+00
max |ragas id_precision - precision@5| over queries: 0.0e+00
max |ragas nonllm_precision - my average precision| over queries: 1.0e-10
```

Three results. First, `IDBasedContextRecall` and `NonLLMContextRecall` are both 0.7684 and equal my recall@5 on every one of the 300 queries (maximum difference 0): the string-similarity variant finds the same chunks as identity does because the retrieved text *is* the reference text. Second, `IDBasedContextPrecision` is 0.1680 and equals precision@5 (a query with one relevant abstract can score at most 0.2). Third, `NonLLMContextPrecisionWithReference` is **0.6681**, equal to my average precision over the relevant hits (maximum difference 1e-10, the constant in the denominator). The same library offers two metrics named "context precision" that differ by a factor of four on the same run, because one is precision@k and the other is average precision over the relevant hits. When you read a RAGAS score in a report, ask for the class name and the version.

### Step 5: what does a run cost before it starts?

The per-call token counts from Step 3 (measured with the Qwen tokenizer on the library's real prompts) give a cost model. The price is a made-up round number, 1.00 per million input tokens; the structure of the arithmetic is the evidence, not the price.

```python
# What does an evaluation run cost in judge tokens?  The per-call token counts are MEASURED (ragas 0.4.4 prompts, Qwen tokenizer,
# the run above: faithfulness 2 calls of 1,229 prompt tokens in all, context precision about 959 per chunk, context recall 917).
# The price is a MADE-UP round number, 1.00 per million input tokens, so only the structure of the arithmetic is evidence.
PER_SAMPLE_TOKENS = {                      # prompt tokens per sample, as a function of the number of retrieved chunks
    "faithfulness":      lambda chunks: 1229,
    "context_precision": lambda chunks: 959 * chunks,       # one judge call per retrieved chunk
    "context_recall":    lambda chunks: 917,
}
PRICE_PER_MILLION = 1.00

def run_cost(samples, chunks, metrics):
    tokens = samples * sum(PER_SAMPLE_TOKENS[m](chunks) for m in metrics)
    return tokens, tokens / 1e6 * PRICE_PER_MILLION

print(f"{'plan':<52} {'prompt tokens':>14} {'cost per run':>13}")
plans = [("200 samples, 5 chunks, three metrics", 200, 5, list(PER_SAMPLE_TOKENS)),
         ("same, but only 30 samples (a cached PR subset)", 30, 5, list(PER_SAMPLE_TOKENS)),
         ("200 samples, 10 chunks, three metrics", 200, 10, list(PER_SAMPLE_TOKENS)),
         ("200 samples, 5 chunks, faithfulness only", 200, 5, ["faithfulness"])]
for name, n, c, ms in plans:
    t, d = run_cost(n, c, ms)
    print(f"{name:<52} {t:>14,} {d:>13.2f}")
t, d = run_cost(200, 5, list(PER_SAMPLE_TOKENS))
print(f"\n20 full runs a day: {20 * d:.2f} per day; 20 runs of the 30-sample subset: {20 * run_cost(30, 5, list(PER_SAMPLE_TOKENS))[1]:.2f} per day")
print(f"going from 5 to 10 retrieved chunks multiplies the context-precision tokens by 2 and the whole run by "
      f"{run_cost(200, 10, list(PER_SAMPLE_TOKENS))[0] / run_cost(200, 5, list(PER_SAMPLE_TOKENS))[0]:.2f}")
```

**Output:**

```text
plan                                                  prompt tokens  cost per run
200 samples, 5 chunks, three metrics                      1,388,200          1.39
same, but only 30 samples (a cached PR subset)              208,230          0.21
200 samples, 10 chunks, three metrics                     2,347,200          2.35
200 samples, 5 chunks, faithfulness only                    245,800          0.25

20 full runs a day: 27.76 per day; 20 runs of the 30-sample subset: 4.16 per day
going from 5 to 10 retrieved chunks multiplies the context-precision tokens by 2 and the whole run by 1.69
```

A full run of 200 samples with 5 chunks and three metrics sends about 1.39 million prompt tokens, and 20 such runs a day cost 27.76 at the made-up price. Retrieving 10 chunks instead of 5 raises the run by a factor of 1.69, because context precision is the only metric that grows with the chunk count. The remedy is tiering: run the model-free metrics on every change, a cached subset of 30 samples with the judge metrics on every pull request (4.16 a day for 20 runs at the same price), and the full set nightly or before a release. Caching the judge's verdicts on samples whose inputs did not change removes most of the rest.

---

## 6. Going Deeper: What the Frameworks Claim and Where They Differ

**RAGAS.** The 2023 paper (Es et al.) presents RAGAS as a reference-free framework that measures retrieval quality, faithfulness of the generator to the passages and the quality of the generation, without ground-truth annotations. The library has since grown: its documentation lists metric families for RAG, agents, natural-language comparison, SQL and general-purpose rubrics, and the installed package contains 38 single-turn metric classes (Step 1). The three metrics the original paper centred on remain the useful core.

**TruLens.** Its page on the RAG triad names three checks, context relevance, groundedness and answer relevance, and describes groundedness as separating the response into claims and looking for evidence for each in the context. It is the same decomposition as RAGAS faithfulness under another name.

**DeepEval.** Its documentation describes RAG metrics split into generator metrics (answer relevancy, faithfulness) and retriever metrics (contextual relevancy, precision and recall). It states that almost all predefined metrics use a language model as the judge, gives each metric a pass threshold that defaults to 0.5 (the metric passes when the score is at least the threshold), and offers a command that runs evaluations under the pytest runner for continuous integration. The threshold is a policy and not a property of the metric: 0.5 means nothing until you have seen the distribution of scores of answers you consider good and bad.

**Name collisions.** Step 4 showed two "context precision" numbers that differ by a factor of four. The same name can mean different formulas between libraries, and between versions of one library. Write the formula next to the number in every report, or use the ID-based and hand-written metrics for the retrieval half where identity is available.

**Judge variance.** A judge call is a sample from a model. Two runs on the same samples can differ, particularly at temperature above 0 and with the `n > 1` completions that the response relevancy metric requests. Run the evaluation twice and look at the spread before comparing two systems; a difference smaller than the run-to-run spread of one system is noise. Lesson 12's bootstrap tells you about the sampling of queries; the judge's own noise is a second source that you measure by repeating.

**What to keep.** A defensible small set: ID-based recall and precision (free, exact) for retrieval wherever you have labelled chunks, faithfulness (or an NLI-based groundedness check, Lesson 13) for grounding, a relevance or abstention check for "did it answer", and a labelled human sample to calibrate the judge. Everything else is optional and should earn its place by catching a failure the four above do not.

---

## 7. Hands-On Lab: Run, Break, Count

**Goal.** By the end you will have run a real metric class with a judge you wrote, changed a verdict by hand and seen the score move, and estimated what a run costs.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need `ragas` 0.4.4 in a virtual environment.

### Step 1: the arithmetic

Run the program of Section 4. Then change the flags of the "precision is not precision@k" block to `[0, 1, 0, 0, 0]` and, before running, **predict** RAGAS context precision and precision@5.

### Change one thing and predict

With the single relevant chunk in second place of five, what are the two numbers?

<details>
<summary>Answer</summary>

The only relevant chunk is at rank 2, where precision@2 is 1/2; averaged over the one relevant rank the context precision is 0.500. Precision@5 is still 1/5 = 0.200, because the number of relevant chunks in the top 5 is unchanged. Position changes the first and not the second, which is exactly the difference between the two metrics.
</details>

### Step 2: break the rule judge

In `ragas_scripted.py` change the faithfulness rule from "every word occurs in the context" to "at least 80% of the words occur". Re-run. Which verdicts flip, and is the new judge better or only more lenient? Check it on sample 2 (the 30-day answer).

### Step 3: count the calls yourself

Add a fourth sample with four retrieved chunks. Before running, predict the number of judge calls for each of the three metrics, then check against the output.

### Step 4: price a run of your own

Edit `cost_model.py` for your own plan: the number of samples, chunks and metrics you would run in CI. Report the number of prompt tokens and the cost at a price you have read on a provider's page that day (and give the date next to it).

### Stretch

Wrap the NLI model of Lesson 13 as a `BaseRagasLLM` that answers the faithfulness verdict prompt (a verdict of 1 when the entailment probability is at least 0.5). Compare the scores with the rule judge's on the three samples. No solution is given.

### What you should have noticed

A metric is a prompt, a judge and a formula, and the formula's name can promise more than it computes. The number of judge calls scales with chunks, not only with samples. A scripted judge makes the plumbing testable without a model, and a model judge has to be calibrated like any instrument.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Context precision is 0.9 and users say answers lack evidence.</b></summary>

**Situation.** The framework reports context precision of 0.9, and the answers often miss supporting passages.

**Question.** What do you check?

**Answer.** Which formula the class computes. If it is average precision over the relevant chunks found, the metric ignores relevant chunks that were not retrieved: one relevant chunk at rank 1 scores 1.0 whether or not two others are missing. Check context recall or ID-based recall against labelled chunks, and report recall@k next to it (Lesson 12). A pass: recall at the prompt size is high as well. A fail: precision high and recall low, so the retriever is putting one good chunk first and missing the rest.
</details>

<details>
<summary><b>Checkpoint 2: A pull request adds one metric and the evaluation bill doubles.</b></summary>

**Situation.** A teammate adds a context-precision metric and the nightly bill roughly doubles.

**Question.** How do you explain it before reading the invoice?

**Answer.** Count calls: context precision makes one judge call per retrieved chunk, faithfulness two per sample, context recall one. With 5 chunks, context precision alone is about 3.9 times the tokens of faithfulness in the measured prompts (5 x 959 = 4,795 tokens against 1,229 for the whole faithfulness sample). Use the cost model of Step 5 with your sample count and chunk count, and decide between a smaller subset, caching, or a model-free retrieval metric.
</details>

<details>
<summary><b>Checkpoint 3: The score dropped after a library upgrade and the system did not change.</b></summary>

**Situation.** After upgrading the evaluation library the faithfulness of an unchanged system fell by 0.08.

**Question.** What do you check?

**Answer.** The library version and its prompts: a changed instruction, example or parser changes verdicts. Run the old and new versions on the labelled calibration set of Lesson 13 and compare their agreement with the labels. Pin the version in the lock file, store it with every score, and treat a library upgrade like a judge upgrade: re-calibrate before comparing across it.
</details>

---

## Key takeaways

- **What is a RAGAS metric?** A prompt, a judge, a parser and a formula; the score is only as good as the judge, and the prompts are long (3,900 to 8,100 characters in Step 2).
- **How many judge calls does a metric make?** Measured: faithfulness 2, context recall 1, context precision one per retrieved chunk, so cost grows with the chunk count (5 to 10 chunks raised the run by a factor of 1.69).
- **Is RAGAS context precision the precision you know?** No: it is average precision over the relevant chunks found, 1.000 for one relevant chunk first and four irrelevant behind it, where precision@5 is 0.200; the two "context precision" variants differed by 0.6681 against 0.1680 on 300 SciFact queries.
- **Which metrics need no judge model?** 13 of the 38 classes in the installed library, among them the ID-based and non-LLM context metrics, BLEU, chrF, ROUGE and exact match; the ID-based ones matched my recall@5 and precision@5 on every query.
- **What does a small judge do inside a framework?** Qwen2.5-0.5B returned parseable verdicts and got them wrong where it mattered: context precision 0.000 on all three samples and faithfulness 1.0 for an answer that says 30 days against a context that says 14.
- **Why is "I don't know" scored zero by response relevancy?** The score is multiplied by 0 when every generated question is flagged noncommittal, so abstention needs its own metric.
- **How do you keep evaluation affordable?** Tier it: model-free metrics on every change, a cached subset with the judge on pull requests, the full set before a release, with caching of unchanged verdicts.
- **What do you record with a score?** The library and version, the class name, the judge model and the prompt version; without them a number cannot be compared.

## Glossary: terms in one line

- **RAG triad**: context relevance, groundedness and answer relevance, the three checks that need no reference answer.
- **faithfulness**: supported statements divided by statements in the response, as judged against the retrieved chunks.
- **context precision (RAGAS)**: average precision over the relevant retrieved chunks, using relevance verdicts.
- **context recall (RAGAS)**: the share of the reference answer's claims that the retrieved context supports.
- **response relevancy**: the mean cosine similarity between the question and questions generated from the answer, zero if all are noncommittal.
- **ID-based metric**: a metric that compares chunk identifiers and needs no model.
- **judge call**: one request to the language model that produces verdicts for a metric.
- **verdict**: the 1 or 0 a judge returns for a claim or a chunk.
- **scripted judge**: a deterministic stand-in for a judge model, used here to test the plumbing.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Ragas: Automated Evaluation of Retrieval Augmented Generation (Es et al., 2023)](https://arxiv.org/abs/2309.15217) - the reference-free framework and its three aspects.
- [RAGAS documentation: available metrics](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/), with the pages for [faithfulness](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/), [context precision](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/context_precision/), [context recall](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/context_recall/) and [response relevancy](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/answer_relevance/) - formulas, inputs and the examples reproduced in Section 4. Read 2026-12-26; the installed source of `ragas` 0.4.4 was read for the prompts and the calls.
- [TruLens: the RAG triad](https://www.trulens.org/getting_started/core_concepts/rag_triad/) - context relevance, groundedness, answer relevance.
- [DeepEval: metrics introduction](https://deepeval.com/docs/metrics-introduction) - RAG metrics, judge by default, thresholds, pytest integration.
- [Lesson 12: Evaluating retrieval quality](../12-evaluating-retrieval-quality/README.md) and [Lesson 13: Evaluating generation quality](../13-evaluating-generation-quality/README.md).

---

## Next

Continue to **[15-advanced-rag-graphrag-and-agentic-rag](../15-advanced-rag-graphrag-and-agentic-rag/README.md)** for the retrieval designs that go beyond one search and one prompt, and how to tell whether they are worth their cost.
