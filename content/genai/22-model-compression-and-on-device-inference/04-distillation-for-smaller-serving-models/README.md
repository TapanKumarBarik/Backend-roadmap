# Knowledge Distillation — How Small Models Learn from Large Models

“My parcel never arrived. Can I get my money back?” A reviewer sends the ticket to **refunds**. A small model sees “parcel” and chooses **delivery**. A larger model gets the destination right and ranks delivery well above billing. Can the small model learn something useful from that second choice?

## What the teacher adds

In this example the shop routes by the requested action. A tracking question goes to delivery. An explicit request for money back goes to refunds. A duplicate charge goes to billing. The student and teacher use that same class order.

| Training signal | Refunds | Delivery | Billing |
| --- | ---: | ---: | ---: |
| Reviewed label | 100% | 0% | 0% |
| Teacher at temperature 1 | 76.19% | 19.05% | 4.76% |
| Student before training | 16.67% | 66.67% | 16.67% |

The label specifies the correct team. The teacher also ranks the alternatives. These are illustrative scores. A useful teacher must earn that trust on new examples, especially when a policy changes.

## Try temperature before training

Open the [interactive lab](/downloads/genai/kd17/lab.html). The teacher’s three scores are the natural logarithms of 16, 4 and 1. Softmax turns those scores into positive votes and divides each by their sum.

At temperature 1, refunds has 16 of 21 votes. Divide the scores by 2 before exponentiating and the votes become their square roots, 4, 2 and 1. Refunds now has 4 of 7 votes. **The ranking stays the same.** More of the probability is visible in the alternatives.

## Two updates change the destination

Choose **Training**, leave the teacher weight at 0.5 and the temperature at 2, then step twice. The reviewed answer contributes a hard-label loss. The comparison with the teacher contributes a second loss, scaled by the temperature squared. Both affect the update.

| Step | Refunds | Delivery | Billing | Mixed loss | Destination |
| --- | ---: | ---: | ---: | ---: | --- |
| 0 | 16.67% | 66.67% | 16.67% | 1.36098 | Delivery |
| 1 | 39.99% | 44.22% | 15.80% | 0.62260 | Delivery |
| 2 | 59.30% | 28.70% | 12.00% | 0.31229 | Refunds |

These percentages use ordinary temperature at prediction time. They are rounded independently. The lab adjusts three scores for one ticket. In a network, gradients update shared weights, so learning on one ticket can also affect another.

Switch to **Old policy** and repeat. The teacher now directs missing parcels to delivery even when the customer explicitly requests a refund. After two updates delivery still leads. Compare **Labels only**. The verified answer alone corrects this ticket in one step. To measure real transfer, test all three recipes on unseen requests.

## What can the student learn from?

| Available signal | What to compare | Paper |
| --- | --- | --- |
| Class scores | Distributions at the same temperature | [Hinton, Vinyals and Dean](https://arxiv.org/pdf/1503.02531) |
| Hidden states | Aligned features, sometimes through a projection | [FitNets](https://arxiv.org/pdf/1412.6550) |
| Masked text and hidden states | Observed token, teacher probabilities and representation direction | [DistilBERT](https://arxiv.org/pdf/1910.01108) |
| Generated answers | Complete replies tokenized for the student | [Sequence-Level Knowledge Distillation](https://arxiv.org/pdf/1606.07947) |
| Student-generated prefixes | Teacher and student probabilities along sampled paths | [MiniLLM](https://arxiv.org/pdf/2306.08543) |
| Checked explanations | Separate prediction and explanation tasks | [Distilling Step-by-Step!](https://arxiv.org/pdf/2305.02301) |

## Would you ship the student?

Two systems each route 980 of 1,000 tickets correctly. The teacher misses 2 of the 50 urgent tickets. The student misses 10. A limit of 3 urgent misses rules out the student even though their overall accuracy matches.

In **Serving**, try a fallback that sends 20% of tickets to the teacher. At one million tickets a month, a student costing $1 per thousand and a teacher costing $4 per thousand would save $2,200 monthly compared with the teacher alone. Those example prices tell us nothing about which urgent mistakes get fixed. Evaluate the combined system before making a release decision.

Use [the guide](/downloads/genai/kd17/Guide.pdf#page=34) to calculate the first gradient, [the formula sheet](/downloads/genai/kd17/Cheat-sheet.pdf) to review and [the Python example](/downloads/genai/kd17/Python-project.zip) to reproduce the numbers. Compare this approach with [quantization](../01-weight-quantisation-in-depth/README.md), which changes how individual values are represented.

Continue with [Pruning and Sparsity](../03-pruning-and-sparsity/README.md) to see which connections you can remove and when that actually speeds up a request.

[Return to Model Compression and On-Device Inference](../README.md)
