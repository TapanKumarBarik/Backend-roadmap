# Embeddings as Lookup Tables

> **Difficulty**: Intermediate | **Estimated Time**: 30m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Embedding Tables:**
> **An embedding layer is a table with one row per token, and "embedding a token" means reading its row.** It gives exactly the answer a one-hot vector times a weight matrix would give, without doing the multiplication. The table is learned together with the rest of the model, and in some models the same table is reused, transposed, to turn the final hidden state back into one score per token.

---

**The question this lesson answers.** How does a Transformer turn the integer ids from a tokenizer into the vectors that attention works on, and how many parameters does that cost? After it you can show that a lookup equals a one-hot matrix product, say what weight tying means, and compute the size of an embedding table from a model's configuration.

## 1. Visual Mental Models: From Id to Vector and Back

The tokenizer (Track 01) produces integers. The first layer of the model replaces each integer with a vector of $d_{model}$ numbers by reading one row of a matrix $E$ with $|V|$ rows, one per token in the vocabulary. At the other end of the model, a final matrix turns the last hidden state into one score (a logit) per vocabulary entry.

```mermaid
flowchart TD
    A["Token ids: 3, 1, 3"] --> B["Read rows 3, 1, 3 of E (|V| x d_model)"]
    B --> C["Vectors, one per position, into the attention layers"]
    C --> D["Final hidden state h (d_model numbers)"]
    D --> E2["Output head: one dot product per vocabulary row"]
    E2 --> F["Logits: |V| scores"]
```

If the output head is the same matrix $E$ (read the other way: $h E^T$), the model is **weight-tied**. If it is a second matrix of the same shape, the model is **untied** and carries the table twice.

The original Transformer paper ([arXiv:1706.03762](https://arxiv.org/abs/1706.03762), Section 3.4) does both things at once: it uses "learned embeddings to convert the input tokens and output tokens to vectors of dimension $d_{model}$", shares "the same weight matrix between the two embedding layers and the pre-softmax linear transformation", and "in the embedding layers, we multiply those weights by $\sqrt{d_{model}}$" (22.63 for the paper's $d_{model} = 512$). The paper does not say why it scales; the lesson does not guess.

---

## 2. Why a Lookup Is a One-Hot Matrix Product

Let $E$ have $|V|$ rows and let $\mathbf{1}_k$ be the row vector with a 1 at position $k$ and 0 everywhere else. Then

$$\mathbf{1}_k E = \sum_{j} (\mathbf{1}_k)_j \, E_{j,:} = 0 \cdot E_{0,:} + \dots + 1 \cdot E_{k,:} + \dots + 0 \cdot E_{|V|-1,:} = E_{k,:}$$

Every term but one is multiplied by zero, so the product is row $k$. That is the whole proof, and it is why this lesson can call the embedding layer a matrix product that nobody computes. A framework reads the row directly: it finds the memory at `base + k * d_model * bytes_per_number` and copies $d_{model}$ numbers.

The difference is cost. For Llama 3 8B ($|V| = 128{,}256$, $d_{model} = 4{,}096$) the one-hot product would do $128{,}256 \times 4{,}096 = 525{,}336{,}576$ multiply-adds per token, nearly all of them by zero, against reading 4,096 numbers. The result is identical.

One more consequence, which the next lessons use: the table is the only place the model sees which token it is. Two occurrences of the same token get the same vector here (the program below checks it). Everything that tells them apart, their position and their neighbours, is added later.

---

## 3. Worked Example: A Six-Token Table

> [!NOTE]
> **A constructed example, not a real model.** The six rows below are made up so the arithmetic fits on a page. No tokenizer or trained model produced them. The numbers in the tables are printed by the program in Section 4.

The table $E$ has 6 rows and 4 columns. The tokenizer returned the ids $[3, 1, 3]$.

- **Lookup**: row 3 is $[0.2, 0.2, 0.2, -0.5]$ and row 1 is $[0.5, 0.1, -0.4, 0.2]$. The sequence becomes three vectors: row 3, row 1, row 3.
- **One-hot product**: $\mathbf{1}_3 E$ gives the same row 3, and $\mathbf{1}_1 E$ the same row 1. For all three tokens the two routes agree exactly, and the two occurrences of id 3 get the same vector.

Now the output side with a tied head. Take a made-up final hidden state $h = [0.4, -0.1, 0.5, 0.2]$. The logit of token $i$ is the dot product of $h$ with row $i$ of $E$, so all six logits come from one product $h E^T$:

| token id | 0 | 1 | 2 | 3 | 4 | 5 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| logit | 0.21 | 0.03 | -0.16 | 0.06 | 0.42 | -0.21 |

Token 4 has the highest logit because its row, $[0.0, -0.1, 0.7, 0.3]$, has the largest dot product with $h$. In a tied model, the same row that was read to represent token 4 on the way in is the one that scores token 4 on the way out; that is the sharing, and it is why tied models spend half as many numbers on the vocabulary.

---

## 4. Runnable Python Example: Lookup, One-Hot, Tied Head, Table Sizes

The program uses only the standard library, so the Run button runs it in your browser. The model rows at the end use totals taken from published files (see Going deeper); the rest is computed. The output shown was produced by running it.

```python
import math

# A tiny embedding table: 6 tokens, 4 numbers each (made up for the example).
E = [[0.10, -0.20, 0.30, 0.00],
     [0.50, 0.10, -0.40, 0.20],
     [-0.30, 0.60, 0.00, 0.10],
     [0.20, 0.20, 0.20, -0.50],
     [0.00, -0.10, 0.70, 0.30],
     [-0.60, 0.40, 0.10, 0.10]]
ids = [3, 1, 3]                                   # the token ids a tokenizer produced


def one_hot(i, size):
    return [1.0 if j == i else 0.0 for j in range(size)]


def vec_mat(v, m):
    return [sum(v[k] * m[k][j] for k in range(len(m))) for j in range(len(m[0]))]


gathered = [E[i] for i in ids]                                    # what a framework does: read row i
multiplied = [vec_mat(one_hot(i, len(E)), E) for i in ids]        # the same thing as a one-hot matrix product
print("rows by lookup  :", gathered[0], gathered[1])
print("rows by one-hot :", multiplied[0], multiplied[1])
print("identical for all", len(ids), "tokens:", gathered == multiplied)
print("same id, same vector:", gathered[0] == gathered[2])

# What the one-hot route would cost for a real vocabulary
V, d = 128_256, 4096                                # Llama 3 8B
print(f"\nper token: gather reads {d:,} numbers; the one-hot product does {V * d:,} multiply-adds")

# The output side with tied weights: logits = h . E^T, one dot product per vocabulary row
h = [0.4, -0.1, 0.5, 0.2]                           # a made-up final hidden state
logits = [sum(a * b for a, b in zip(h, row)) for row in E]
top = max(range(len(E)), key=lambda i: logits[i])
print("\nlogits with a tied output head:", [round(x, 3) for x in logits], "-> best token", top)

# Parameters in the embedding table, from published configs
print()
print(f"{'model':<14}{'vocab':>9}{'width':>7}{'embedding':>14}{'total':>16}{'tied':>6}{'share of total':>16}")
for name, vocab, width, total, tied in [
        ("GPT-2 small", 50257, 768, 124_439_808, True),
        ("Llama 2 7B", 32000, 4096, 6_738_415_616, False),
        ("Llama 3 8B", 128256, 4096, 8_030_261_248, False),
        ("Gemma 2 9B", 256000, 3584, 9_241_705_984, True)]:
    emb = vocab * width
    share = 100 * emb / total
    print(f"{name:<14}{vocab:>9,}{width:>7,}{emb:>14,}{total:>16,}{str(tied):>6}{share:>15.1f}%")

# An id outside the table is an error, not a silent wrong answer, in a bounds-checked lookup
try:
    E[6]
except IndexError as err:
    print("\nid 6 in a 6-row table:", err)
```

**Output:**

```text
rows by lookup  : [0.2, 0.2, 0.2, -0.5] [0.5, 0.1, -0.4, 0.2]
rows by one-hot : [0.2, 0.2, 0.2, -0.5] [0.5, 0.1, -0.4, 0.2]
identical for all 3 tokens: True
same id, same vector: True

per token: gather reads 4,096 numbers; the one-hot product does 525,336,576 multiply-adds

logits with a tied output head: [0.21, 0.03, -0.16, 0.06, 0.42, -0.21] -> best token 4

model             vocab  width     embedding           total  tied  share of total
GPT-2 small      50,257    768    38,597,376     124,439,808  True           31.0%
Llama 2 7B       32,000  4,096   131,072,000   6,738,415,616 False            1.9%
Llama 3 8B      128,256  4,096   525,336,576   8,030,261,248 False            6.5%
Gemma 2 9B      256,000  3,584   917,504,000   9,241,705,984  True            9.9%

id 6 in a 6-row table: list index out of range
```

The last line shows what a bounds-checked lookup does with an id outside the table: it fails loudly. What a given framework does with a bad id depends on the framework and the device, so check that every id is smaller than the vocabulary size before the lookup.

---

## Going deeper: how big is the table, and who ties it?

The sizes in the program's last table come from the models' own files, opened for this lesson:

| Model | Source | What the files show |
| :--- | :--- | :--- |
| GPT-2 small | `openai-community/gpt2` on the Hugging Face Hub | `config.json`: `n_embd` 768, `vocab_size` 50,257. The weights file has a tensor `wte` of shape 50,257 x 768 and no separate output matrix, so the head reuses it (tied). |
| Llama 2 7B | `NousResearch/Llama-2-7b-hf` (a public mirror) | `vocab_size` 32,000, `hidden_size` 4,096, `tie_word_embeddings: false`; the weight index lists both `model.embed_tokens.weight` and `lm_head.weight`. |
| Llama 3 8B | `NousResearch/Meta-Llama-3-8B` (a public mirror) | `vocab_size` 128,256, `hidden_size` 4,096, `tie_word_embeddings: false`. |
| Gemma 2 9B | `unsloth/gemma-2-9b` (a public mirror) | `vocab_size` 256,000, `hidden_size` 3,584; the weight index lists `model.embed_tokens.weight` and no `lm_head` entry, so the head reuses it (tied). |

The totals are the parameter counts the Hub reports for those files, except GPT-2: its file also stores 12 attention-mask buffers of 1,024 x 1,024 (12,582,912 numbers that are not parameters), so its total of 137,022,720 is cut to the standard 124,439,808.

What the table says:

- **The share depends on the vocabulary and the model size.** GPT-2 small spends 31.0% of its parameters on the one table it has; Llama 2 7B spends 1.9% on its input table; Gemma 2 9B's 256,000-entry vocabulary makes up 9.9% of the model.
- **Tying is a decision, not a law.** Of the four models, two tie and two do not. This lesson does not claim to know why Meta or Google chose as they did, because the files do not say.
- **Untying costs a second table.** Llama 3 8B carries 1,050,673,152 numbers for its two vocabulary matrices, 13.1% of 8,030,261,248. Were Gemma 2 9B untied, its two tables would be 1,835,008,000 of 10,159,209,984, which is 18.1%.
- **Memory.** The Llama 3 8B input table at 2 bytes per number is 1,050,673,152 bytes, which is 1.05 GB in decimal units or 0.98 GiB in binary ones. Check which unit a source uses before comparing two sizes.

---

## Hands-on lab: look up, multiply, tie

**Goal.** By the end you will have shown that a lookup equals a one-hot product on your own numbers, scored a vocabulary with a tied head, and computed the size and share of an embedding table for a configuration you choose.

**Setup.** Python 3, standard library only (Run button). The program of Section 4 is the starting point.

1. **Run the program.** The output should match the one above exactly (all the numbers are deterministic).
2. **Change a row.** Edit row 3 of `E`, run again, and check that both occurrences of id 3 changed together and that the lookup and the one-hot product still agree.
3. **Move the hidden state.** Replace `h` with a copy of row 2 of `E`. Predict which token gets the highest logit, then run it. (Token 2 should win with 0.46, with token 5 close behind at 0.43: a row does not have to be the only good match.)
4. **Add a model.** Add a line for a model of your own to the last table: its vocabulary, width and total, from a `config.json` you have opened.

### Change one thing and predict

In the table of models, change Gemma 2 9B from `True` to `False` as if it were untied: add a second table of the same size to the total. **Before you run it**, predict the share of vocabulary matrices in the model.

<details>
<summary>Answer</summary>

The total becomes 9,241,705,984 + 917,504,000 = 10,159,209,984, and the two tables hold 2 x 917,504,000 = 1,835,008,000 numbers, which is 18.1% of it (the tied model's single table was 9.9%). Untying nearly doubles the share and adds 917,504,000 parameters, about 1.7 GiB in 16-bit numbers.
</details>

### Stretch

For a vocabulary of 50,000 tokens, find the width $d_{model}$ at which an untied embedding and output head together would be 10% of a model of 1 billion parameters. Then say whether a model that wide is plausible. No solution is given.

### What you should have noticed

An embedding is a table read, the one-hot product is only a way of describing the read, and the output head is a second table of the same shape unless the model ties it. The table's size is vocabulary times width, so it matters most for small models and for models with very large vocabularies.

---

## Key takeaways

- **What is an embedding layer?** A matrix with one row per vocabulary entry; embedding a token id means reading that row, giving a vector of $d_{model}$ numbers.
- **Why is a lookup the same as a one-hot matrix product?** The one-hot vector multiplies every row by zero except the chosen one, so the product is that row; for Llama 3 8B skipping the product saves 525,336,576 multiply-adds per token.
- **What is weight tying?** Reusing the embedding matrix, transposed, as the output head, so the logit of a token is the dot product of the hidden state with that token's row.
- **How big is an embedding table?** Vocabulary size times $d_{model}$: 525,336,576 numbers for Llama 3 8B, 917,504,000 for Gemma 2 9B, 38,597,376 for GPT-2 small.
- **Do all models tie?** No: GPT-2 small and Gemma 2 9B do (their files hold one table), Llama 2 7B and Llama 3 8B do not (two tables).
- **What does the table not know?** Position and context: two occurrences of the same token get the same vector from it, so everything that tells them apart is added by later layers.

## Glossary: terms in one line

- **embedding matrix**: the table of $|V|$ rows and $d_{model}$ columns that holds one learned vector per token.
- **one-hot vector**: a vector of zeros with a single 1, whose product with a matrix selects one row.
- **weight tying**: using the embedding matrix, transposed, as the output head as well.
- **logit**: the unnormalised score for a token before the softmax.
- **vocabulary size**: the number of rows in the table, which fixes the range of valid token ids.
- **hidden size**: the width $d_{model}$ of each position's vector, the number of columns of the table.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.4: learned embeddings, the shared weight matrix and the scaling by the square root of $d_{model}$.
- [openai-community/gpt2](https://huggingface.co/openai-community/gpt2) - config and weights file (tensor names and shapes) for GPT-2 small.
- [NousResearch/Llama-2-7b-hf](https://huggingface.co/NousResearch/Llama-2-7b-hf) and [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - public mirrors whose `config.json` files give the Llama 2 and Llama 3 settings used above.
- [unsloth/gemma-2-9b](https://huggingface.co/unsloth/gemma-2-9b) - a public mirror of the Gemma 2 9B config and weight index.

---

## Next

Continue to **[03-what-attention-actually-computes](../03-what-attention-actually-computes/README.md)** to see how the vectors this layer produces are mixed together by attention.
