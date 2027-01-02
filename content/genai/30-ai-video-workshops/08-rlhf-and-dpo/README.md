# RLHF and DPO Explained

**Video workshop · 09 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. Two support answers are ranked by a reviewer. Score the chosen and rejected responses under both policy and reference models.
> 2. The key calculation is `Loss = -log sigmoid(beta × difference of log ratios)`.
> 3. Chosen log ratio is -2 - (-3) = 1. Rejected log ratio is -4 - (-4) = 0. At beta 0.1 the DPO loss is about 0.6444.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/09/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/09.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/09/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/09/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/09/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/09/chapters.txt)

## Worked example

Two support answers are ranked by a reviewer. Score the chosen and rejected responses under both policy and reference models.

`Loss = -log sigmoid(beta × difference of log ratios)`

Chosen log ratio is -2 - (-3) = 1. Rejected log ratio is -4 - (-4) = 0. At beta 0.1 the DPO loss is about 0.6444.

## Check your understanding

<details>
<summary>Why mask prompt tokens in response log probabilities?</summary>

The comparison is about the response conditioned on the prompt. Inconsistent masking can introduce unrelated terms into the preference objective.

</details>

## Video walkthrough

### Prompt · Answers · Preference

A language model writes two answers to a support question. One cites the correct refund policy and the other invents a date. A reviewer prefers the first. Preference learning uses such comparisons to shape model behavior. The quality of the comparisons is central to the result.

### Chosen · Rejected · Log ratio

Suppose a policy assigns log probability minus two to a chosen answer and minus four to a rejected answer. The reference assigns minus three and minus four. The chosen log ratio is one, the rejected ratio is zero. Their difference is one before scaling by beta.

### Pairs · Reward model · Score

A reward model can learn to score a preferred answer above a rejected one. A common objective uses the log sigmoid of their score difference. The absolute score has limited meaning. Evaluate whether the model generalizes to new prompts and whether reviewers agree.

### Beta · Sigmoid · Loss

With beta point one and a log ratio difference of one, the DPO loss is minus log sigmoid of point one, about point six four four. If the difference increases, the loss decreases. The reference terms are fixed for a given pair during the update.

### Policy · Reward · KL

In reinforcement learning from human feedback, a policy can be optimized against a learned reward. A KL penalty discourages excessive drift from a reference policy. The penalty coefficient controls a tradeoff. A reward model can be exploited, so monitor independent quality measures.

### Tokens · Mask · Sum

An answer may contain several tokens. Sum their conditional log probabilities after the prompt. Do not include padding or accidentally score the prompt differently between chosen and rejected examples. Test the mask with a short pair and inspect each token's contribution.

### Reference · Chosen · Rejected

Direct preference optimization trains on preference pairs using policy and reference log probabilities. It increases the relative preference for the chosen answer compared with the rejected answer. The reference model supplies a baseline. The standard objective avoids an explicit online reward model rollout loop.

### Reward · Preference · Noise

If two reviewers disagree on a pair, the label is uncertain. Review the rubric and examples before treating one answer as definitively better. A preference for longer answers can become a learned shortcut. Include pairs where a shorter answer is more accurate.

### Log ratios · Difference · Loss

For each answer, sum token log probabilities over the response. Subtract the reference log probability from the policy log probability. Compare the chosen and rejected differences. The DPO loss applies a scaled log sigmoid to that comparison. Mask prompt tokens consistently.

### Reference · KL · Drift

A reference policy provides a baseline for measuring changes in behavior. In reward optimization a KL penalty can discourage large deviations. The penalty strength affects the reward tradeoff. Evaluate capability regressions and safety behavior on held out tasks as well as preference win rate.

### Data · Bias · Review

Preference labels may favor verbosity, politeness or a particular style. Audit pairs for conflicting instructions and duplicates. Include difficult cases where a concise accurate answer beats a longer one. Split by prompt groups to reduce leakage between training and evaluation.

### Prompt · Split · Leakage

Two paraphrases of the same prompt can leak between training and validation. Group related prompts before splitting. Audit duplicate answers and source overlap. Otherwise preference accuracy may overstate performance on genuinely new requests.

### Train · Evaluate · Red team

Track held out preference accuracy and task performance. Test factuality, refusal behavior and regressions on important capabilities. Offline preference accuracy does not guarantee better responses in a live setting. Compare against the reference model with blinded human review where feasible.

### Data · Train · Evaluate

For a small DPO implementation, compute policy log probabilities for both responses and reference log probabilities without gradients. Form the difference of log ratios and apply the log sigmoid loss. Backpropagate through the policy only. Verify the sign with a synthetic pair.

### Choice · Tradeoff · Recap

RLHF can optimize an interactive reward but introduces rollout and reward modeling complexity. DPO can use a fixed preference dataset with a simpler training objective. Both depend on data and assumptions. Choose based on available feedback, compute and independent evaluation results.

### Offline · Live · Review

A model can win an offline preference test and still fail a task in deployment. Use blinded comparisons with clear criteria and representative prompts. Monitor factual errors and latency. Roll out changes gradually and retain a known working checkpoint for rollback.

### Chosen · Reference · Ratio

Suppose chosen policy log probability is minus two and reference log probability minus three. Their difference is one. For the rejected answer both are minus four, so the difference is zero. The chosen relative advantage in this example is one.

### Difference · Beta · Loss

Multiply the log ratio difference by beta. At beta point one, the argument is point one. The negative log sigmoid is about point six four four. A larger chosen relative score reduces this loss. Check the sign with a synthetic pair before training.

### Tokens · Mask · Sum

For a response with two token log probabilities minus point two and minus point five, the response log probability is minus point seven. Exclude prompt and padding tokens. Apply the same masking convention to policy and reference scores.

### Dataset · Split · Review

If a reviewer consistently prefers longer answers, the model may learn verbosity as a shortcut. Include accurate concise examples and audit reviewer agreement. Group related prompts across splits. Evaluate task success and factuality alongside preference win rates.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2305.18290)

## Continue the series

1. [Contrastive Learning and CLIP](../00-contrastive-learning-and-clip/README.md)
2. [Convolutional Neural Networks From Scratch](../01-convolutional-neural-networks/README.md)
3. [Object Detection From Scratch](../02-object-detection/README.md)
4. [Image Segmentation and U-Net](../03-image-segmentation-and-unet/README.md)
5. [Segment Anything and Promptable Masks](../04-segment-anything/README.md)
6. [Multimodal Vision Language Models](../05-vision-language-models/README.md)
7. [Reinforcement Learning From Scratch](../06-reinforcement-learning/README.md)
8. [Policy Gradients and PPO](../07-policy-gradients-and-ppo/README.md)
9. [RLHF and DPO Explained](../08-rlhf-and-dpo/README.md)
10. [Diffusion Transformers Explained](../09-diffusion-transformers/README.md)
11. [Flow Matching and Rectified Flow From Scratch](../10-flow-matching-and-rectified-flow/README.md)
12. [Vision Transformers From Scratch](../11-vision-transformers-from-scratch/README.md)
