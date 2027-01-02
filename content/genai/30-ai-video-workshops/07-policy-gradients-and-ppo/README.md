# Policy Gradients and PPO

**Video workshop · 08 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A policy makes a left turn more likely after a good rollout. Compare positive and negative advantages under the same probability ratio.
> 2. The key calculation is `L = min(rA, clip(r, 0.8, 1.2)A)`.
> 3. For r=1.25 and A=2, the objective is min(2.5, 2.4)=2.4. For A=-2, it is min(-2.5, -2.4)=-2.5.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/08/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/08.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/08/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/08/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/08/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/08/chapters.txt)

## Worked example

A policy makes a left turn more likely after a good rollout. Compare positive and negative advantages under the same probability ratio.

`L = min(rA, clip(r, 0.8, 1.2)A)`

For r=1.25 and A=2, the objective is min(2.5, 2.4)=2.4. For A=-2, it is min(-2.5, -2.4)=-2.5.

## Check your understanding

<details>
<summary>Does clipping guarantee a bound on the actual policy change?</summary>

No. It removes some incentives in the surrogate objective. Monitor approximate KL and the clipping fraction during updates.

</details>

## Video walkthrough

### Policy · Sample · Return

A policy gradient method adjusts the parameters of a policy using sampled trajectories. Imagine a robot choosing left or right. The policy produces probabilities. We sample an action and observe the eventual return. The update should make actions associated with better outcomes more likely.

### Action · Log probability · Gradient

A two action policy assigns probability point four to left and point six to right. If left leads to a better than expected return, a policy gradient update can increase its log probability. The advantage determines the sign and weight of the update.

### Log probability · Advantage · Gradient

The score function estimator uses the gradient of the log probability of the action, weighted by return or advantage. An advantage estimates how much better an action was than a baseline. Subtracting an appropriate baseline can reduce variance without changing the expected policy gradient.

### Ratio · Clip · Calculate

The old probability is point four and the new probability is point five. Their ratio is one point two five. With clipping epsilon point two, the clipped ratio is one point two. For a positive advantage of two, the two terms are two point five and two point four. PPO uses the smaller.

### Old policy · New policy · Ratio

Proximal policy optimization collects actions with an old policy. During an update, compute the probability under the new policy divided by the old probability. If an action moves from point four to point five, the ratio is one point two five. Store old log probabilities with the rollout.

### Negative · Ratio · Minimum

For advantage minus two and ratio one point two five, the unclipped term is minus two point five. The clipped term is minus two point four. Taking the minimum gives minus two point five. This asymmetry keeps a penalty for moving probability toward a bad action.

### Ratio · Clip · Objective

The clipped surrogate objective limits the incentive for some large probability changes. With epsilon point two, a positive advantage and ratio one point two five, the clipped term uses one point two. PPO takes the minimum of clipped and unclipped terms. Clipping does not impose a hard bound on policy change.

### Residual · Lambda · Sum

A temporal difference residual is reward plus discounted next value minus current value. Generalized advantage estimation accumulates residuals with powers of discount times lambda. At episode boundaries, mask continuation appropriately. Test a two step trajectory with known values before training.

### Rollout · Advantage · Epoch

Generalized advantage estimation combines temporal difference residuals across time. The lambda parameter controls the weighting of longer estimates. Normalize advantages carefully and mask episode boundaries. Reuse rollout minibatches for a limited number of optimization epochs, then collect fresh data.

### Rollout · Epoch · Update

Collect a batch of trajectories with a frozen behavior policy. Store action log probabilities and value estimates. Shuffle minibatches for a limited number of epochs. Recompute new probabilities during optimization. If approximate KL grows too large, stop and collect fresh experience.

### Policy loss · Value loss · Entropy

An implementation often combines policy loss, value prediction loss and an entropy bonus. Entropy encourages exploration. The relative coefficients affect learning. Monitor approximate KL divergence, clipping fraction and value error. A large policy shift can justify stopping an update early.

### Value · Entropy · Balance

The value head predicts return. A squared error or clipped value loss can train it. An entropy bonus discourages premature certainty. Log the individual terms and gradient norms. A single combined loss can hide a failing value function or an overly aggressive policy update.

### Reward · Debug · Evaluate

If training collapses, inspect reward scale, terminal handling and action log probabilities. Distinguish true termination from time limit truncation when bootstrapping. Evaluate with independent seeds and report variation. A single successful rollout gives weak evidence of a reliable policy.

### Log ratio · Stable · Check

Compute the ratio by exponentiating new log probability minus old log probability. This avoids dividing two tiny probabilities directly. For continuous actions, use the correct joint log density. Check action transformations and their Jacobian terms when the distribution is squashed.

### Constraints · Deployment · Recap

PPO is used for continuous and discrete control with suitable distributions. It requires fresh interaction data and can be expensive. Validate action constraints and fallback behavior before real deployment. The central idea is a policy update guided by advantages and a clipped probability ratio.

### Evaluate · Constraint · Recap

Evaluate against fixed seeds and changed environment settings. A higher training reward can hide unsafe behavior. Inspect failure trajectories and action bounds. PPO's clipped objective limits incentives for some updates, while actual policy divergence still needs monitoring.

### Old log p · New log p · Ratio

If old probability is point four and new probability is point five, the log ratio is log of point five minus log of point four. Exponentiating gives one point two five. Store the old log probability during rollout so the denominator stays fixed during updates.

### Positive · Clip · Minimum

For advantage two and ratio one point two five, the raw surrogate is two point five. With epsilon point two, the clipped surrogate is two point four. The minimum is two point four. Optimizers commonly minimize the negative of this objective.

### Negative · Clip · Minimum

With advantage minus two, the raw term is minus two point five and the clipped term is minus two point four. The minimum is minus two point five. This example shows why the sign of the advantage matters when interpreting clipping.

### Rollout · GAE · Diagnose

A temporal difference residual is reward plus discounted next value minus current value. GAE sums future residuals weighted by discount and lambda. Mask true terminal boundaries. Inspect advantage statistics, approximate KL and clipping fraction before increasing the number of update epochs.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/1707.06347)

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
