# Mixture of Experts Explained

DeepSeek-V3 has 671 billion parameters and activates about 37 billion per token. Where do the other weights go? Follow one token through a router, two small neural networks and a weighted sum. By the end, you can explain what those numbers tell you about memory and speed.

## Start with one token

Consider “we sat on the bank” and “we went to the bank”. The final token can have the same ID in both sentences. Attention to earlier words can still produce different hidden states. A router scores that evolving state at its own layer.

Use the [routing simulator](/downloads/genai/moe15/lab.html) to change the input. These coordinates and weights are invented for the lesson. They are small enough to check on paper.

| Expert | Scoring rule | Input (2, 1) | Input (1, 3) |
| --- | --- | --- | --- |
| A | x | 2 | 1 |
| B | y | 1 | 3 |
| C | y − x | −1 | 2 |
| D | 0 | 0 | 0 |

The first input selects A and B. The second selects B and C. Both pairs have a score gap of one, so normalizing just the two winners gives the same percentages in each case.

## Calculate the output

Subtract the largest selected score before exponentiating. For scores 2 and 1, the shifted pair is 0 and −1. The exponentials are 1 and about 0.3679. Divide each by their sum.

| Step | First coordinate | Second coordinate |
| --- | --- | --- |
| A contributes 73.11% of (3, 0) | 2.193 | 0 |
| B contributes 26.89% of (0, 4) | 0 | 1.076 |
| Combined update | 2.193 | 1.076 |
| Add the original (2, 1) | 4.193 | 2.076 |

The normalized mixture lies on the line segment joining the two expert answers. Adding the residual can take you outside that segment. The [Python example](/downloads/genai/moe15/Python-project.zip) checks the numbers with the standard library.

## Why two lost routes can mean one lost update

Choose **Capacity** in the lab. Four tokens each visit two experts. A receives tokens 1, 3 and 4. B receives 1, 2 and 4. C and D each receive one. With two slots per expert, two assignments overflow even though eight slots exist.

Both lost assignments belong to token 4. Switch to **Reordered**. The same two experts still overflow, but each original token retains at least one route. That difference matters when interpreting a drop rate.

## Read the papers with the video

| Chapter | Where to look | Question to answer |
| --- | --- | --- |
| 10–11 | [Switch Transformers](https://arxiv.org/pdf/2101.03961), figures 2–3 and equations 4–6 | How does the top-one gate preserve a learning signal? |
| 11 | [Sparsely-Gated MoE](https://arxiv.org/pdf/1701.06538), section 2.1 | How can noise change the winning pair? |
| 12 | [Mixtral of Experts](https://arxiv.org/pdf/2401.04088), figures 1, 7 and 8 | What does the routing analysis tell us about specialization? |
| 13 | [DeepSeekMoE](https://arxiv.org/pdf/2401.06066), shared experts | Which paths run for every token? |
| 13–15 | [DeepSeek-V3](https://arxiv.org/pdf/2412.19437), sections 2.1.2 and 4.2 | Which quantities refer to a layer, a token or the whole model? |

## Test your mental model

A token takes two routes out of eight. Does that put one quarter of the full model in memory? Does it make an answer arrive four times faster? Try **Memory** in the simulator and compare raw weight storage, visits and distinct experts. Then work through the timing puzzle on page 31 of the [illustrated guide](/downloads/genai/moe15/Guide.pdf).

Keep the [one-page formula sheet](/downloads/genai/moe15/Cheat-sheet.pdf) nearby. For a shorter review, revisit [routing and load balancing](../13-moe-routing-and-load-balancing/README.md) and [Mixtral in practice](../14-mixtral-and-moe-in-practice/README.md).
