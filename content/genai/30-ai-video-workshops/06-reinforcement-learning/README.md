# Reinforcement Learning From Scratch

**Video workshop · 07 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A robot reaches a charger on a grid. Record a transition, calculate a value target and compare it with the current estimate.
> 2. The key calculation is `Target = reward + discount × next value`.
> 3. With value 3, reward 1, next value 4 and discount 0.9, the target is 4.6. A learning rate of 0.1 updates the value to 3.16.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/07/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/07.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/07/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/07/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/07/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/07/chapters.txt)

## Worked example

A robot reaches a charger on a grid. Record a transition, calculate a value target and compare it with the current estimate.

`Target = reward + discount × next value`

With value 3, reward 1, next value 4 and discount 0.9, the target is 4.6. A learning rate of 0.1 updates the value to 3.16.

## Check your understanding

<details>
<summary>What changes at a true terminal state?</summary>

There is no future value to bootstrap. The target is the immediate reward. Time-limit truncation may require different handling.

</details>

## Video walkthrough

### Agent · Action · Reward

A robot must reach a charging station. Each move changes its position and may earn a reward. Reinforcement learning studies how an agent chooses actions to maximize expected return over time. The environment supplies transitions and rewards. The agent learns from the consequences of its choices.

### Grid · Action · Reward

Consider a grid with a charger at the far right. Moving right can cost one unit of reward but eventually earn ten at the charger. A policy that maximizes immediate reward may stop. A return combines future rewards, allowing delayed success to influence the choice.

### State · Policy · Transition

A state summarizes information needed to choose an action. A policy maps states to actions or action probabilities. After the agent acts, the environment returns a new state and reward. If the observation omits important information, the agent may need history or a belief state.

### Return · Discount · Calculate

For rewards two, zero and five with discount point nine, the return is two plus zero plus four point zero five. The total is six point zero five. If discount becomes zero, only the first reward matters. With discount one in a finite episode, all rewards count equally.

### Reward · Discount · Return

Suppose rewards are two, zero and five. With discount point nine, the return is two plus point nine times zero plus point nine squared times five. That equals six point zero five. Discounting changes the weight of delayed rewards and can help define finite values in continuing tasks.

### Value · Target · Update

Suppose the current value is three and the target is four point six. With learning rate point five, the update adds point eight. The new estimate is three point eight. Repeated samples change the estimate as the policy and observed transitions change.

### Value · Action value · Choice

A value function estimates expected return from a state under a policy. An action value also conditions on the first action. In a tiny grid, moving right may earn no immediate reward but reach the charger sooner. Long term value can favor that action.

### Explore · Random · Greedy

With epsilon point one and four actions, an epsilon greedy policy chooses a random action ten percent of the time. If random choice includes the greedy action, its total probability is point nine two five when the greedy action is unique. Each other action has probability point zero two five.

### Explore · Exploit · Update

An epsilon greedy policy sometimes chooses a random action and otherwise chooses the current best estimate. Exploration gathers information about alternatives. Too little exploration can lock in a poor route. Too much can waste attempts after the route is learned.

### Transition · Terminal · Bootstrap

At a true terminal state there is no future value to add. At a time limit, the correct bootstrap depends on whether the underlying task continues. Store termination and truncation separately. Test both cases with a small trajectory whose target you can calculate by hand.

### Bellman · Target · Error

A temporal difference update compares the current value estimate with reward plus discounted next value. If the estimate is three, reward is one and next value is four with discount point nine, the target is four point six. The error is one point six.

### Policy · Environment · Replay

An episode log should include state, action, reward and next state. Save the policy version and random seed. Off policy algorithms can reuse experience under their assumptions. On policy methods need data from the relevant current policy distribution. Mixing stale data can bias updates.

### Train · Evaluate · Compare

Separate training episodes from evaluation. Track return, success rate and steps to goal across several seeds. Reward design can create shortcuts the designer did not intend. Inspect trajectories as well as aggregate scores before deploying a policy.

### Code · Evaluate · Seeds

Run the same training procedure with several random seeds. Report the spread of evaluation returns and success rates. Compare with a random policy and a simple hand coded baseline. Plot learning curves against environment steps, since different algorithms can consume different amounts of compute.

### Simulator · Safety · Recap

A physical robot can damage equipment during exploration. Start in a simulator and constrain actions. Test transfer under changed friction and sensor noise. The core loop is observe, act, receive reward and update. Next we'll optimize a stochastic policy directly.

### Reward · Audit · Safety

A robot rewarded only for reaching a charger might learn to collide with obstacles if collisions are not constrained. Inspect trajectories and define safety constraints. Reward shaping can change the task. Validate behavior under disturbances before permitting real world actions.

### State · Reward · Return

A state value estimates future discounted return under a policy. For a terminal transition with reward five, the target is five. For a nonterminal transition with next value four and discount point nine, a reward of one gives a target of four point six.

### Table · Update · Repeat

A tabular update moves an estimate toward its target. With learning rate point one and error one point six, add point one six. A smaller rate changes estimates slowly. A large rate responds quickly but can be noisy when rewards vary.

### Policy · Trajectory · Evaluate

Log the state and action at each step of a grid episode. Add discounted rewards to calculate return. Compare several episodes under the same policy. Report success rate and return distribution because an average can hide rare failures.

### Environment · Constraint · Test

A reward for speed can encourage a robot to take risky shortcuts. Define collision constraints and inspect trajectories. Test changed starting positions and obstacles. A simulator can help explore failures before any real deployment.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://incompleteideas.net/book/the-book-2nd.html)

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
