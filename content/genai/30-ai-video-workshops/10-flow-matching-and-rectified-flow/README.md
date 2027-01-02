# Flow Matching and Rectified Flow From Scratch

**Video workshop · 11 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. Construct a path from noise to data using x(t) = (1 − t)z + ty.
> 2. Train a velocity predictor with target y − z.
> 3. Generate by integrating the learned field from fresh noise.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/11/lesson.mp4)
- [Download the seven-page revision PDF](/notes/ai-video-workshops/11.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/11/interactive-lab.html)
- [Run the NumPy training example](/downloads/ai-video-workshops/11/mechanism.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/11/chapters.txt)

## Worked example

Let z = −1, y = 3 and t = 0.25. Then x = 0.75(−1) + 0.25(3) = 0 and the target velocity is 4. A prediction of 3.5 has squared error 0.25.

| Time | Position | Target velocity |
| --- | --- | --- |
| 0 | −1 | 4 |
| 0.25 | 0 | 4 |
| 0.5 | 1 | 4 |
| 1 | 3 | 4 |

## Check your understanding

<details>
<summary>Why can a generated trajectory differ from a straight training pair?</summary>

The velocity predictor sees only position and time. Different pairs may assign different velocities at that location. Squared-error regression learns their conditional mean, whose integral curves can be curved.

</details>

<details>
<summary>What does doubling the Euler step count change?</summary>

It doubles the number of field evaluations for ordinary Euler. For v(t) = 2t, the endpoint is 1 − 1/n, so doubling n halves the numerical error. Other fields can behave differently.

</details>

## Video walkthrough

### From noise to a photograph

Imagine a camera that starts with random television snow and produces a photograph of a bicycle. At each moment a model must decide which direction to move every pixel. What if we could teach that direction directly? This is the central idea behind flow matching. We will build a small version with points on a plane, then connect the same training and sampling steps to images.

### The two phases

Training and generation are different jobs. During training we can see both a noise sample and a real data sample. We create an intermediate point and calculate a target velocity. During generation the real sample is unavailable. We start from fresh noise and ask the trained network for a velocity repeatedly. The numerical solver moves the point until time reaches one.

### Choose a path

Let z be noise and y be a data point. At time zero our point is z. At time one it is y. A simple path is one minus t times z, plus t times y. At time one quarter, we have three quarters of the noise and one quarter of the data. This is a training construction. Other paths are possible, and the choice affects the target velocity.

### Calculate a position

Take one coordinate. Noise is minus one and data is three. At time one quarter, the position is three quarters times minus one, plus one quarter times three. The result is zero. At time one half, the position is one. At time three quarters, it is two. Move the slider in the lab after the video and check each value yourself.

### Differentiate the path

Differentiate that straight line with respect to time. The derivative is data minus noise. In our example it is three minus negative one, which equals four. The target is constant along this particular pair's line. In several dimensions we subtract coordinate by coordinate. A velocity is a vector, so it has both magnitude and direction.

### Two coordinates

Suppose noise is at minus two, zero, and data is at two, two. Their difference is four, two. Halfway along the line the position is zero, one. If the step size is one tenth, the displacement is point four, point two. This simple arithmetic is the foundation of the training target, even when the vector has millions of image coordinates.

### Fit the velocity

The network receives the current position and time, and predicts a vector. We compare it with the target using squared error. In one dimension, if the target is four and the prediction is three point five, the squared error is point two five. In multiple dimensions we sum or average coordinate errors. Backpropagation changes the network weights to reduce the average loss across sampled pairs.

### A training batch

For each example, sample a data point, noise, and a time between zero and one. Construct the intermediate point, calculate the target and run the network. Repeat for a batch, average the loss, and take an optimizer step. No generated trajectory needs to be solved during this basic training step. The Python example fits a small velocity regressor using sampled pairs.

### Why paths can cross

A straight training line is not necessarily the path a generated sample follows. Different pairs can pass through the same position at the same time with different targets. A network receiving only position and time cannot know which pair produced the point. Under squared error, the best prediction is the conditional mean of the target velocity given that position and time.

### Read the vector field

Imagine placing an arrow at every point on a sheet of paper. The arrow tells us how to move from that point at a particular time. The network approximates this changing vector field. In a Gaussian toy example, the mean field can be calculated exactly, so we can compare a learned estimate with the reference. Individual sampled lines and the resulting flow trajectories can differ.

### Integrate at inference

The flow solves an ordinary differential equation. The derivative of the current point is the predicted velocity at that point and time. Euler's method takes a small step by adding step size times velocity. Then it evaluates the field again at the new location. Ten steps require ten model evaluations with ordinary Euler integration. More steps can reduce discretization error at additional cost.

### A worked Euler step

Start at minus one with a constant velocity of four. With a step size of one quarter, the next point is zero. The next three points are one, two, and three. For this constant field Euler is exact. Real learned fields vary with time and position, so a large step can miss the true trajectory. Compare results across step counts using the lab.

### When a step is too large

Consider a different field where velocity equals two times time. Starting at zero, the exact final position is one, because the integral of two times time from zero to one is one. Four left endpoint Euler steps give zero point seven five. Eight steps give zero point eight seven five. This controlled example isolates numerical error without confusing it with model error.

### What rectification changes

Rectified flow learns an ordinary differential equation from pairs connected by straight lines. A reflow stage can use endpoints generated by an earlier learned flow as new paired examples. Training again on those pairs can produce straighter trajectories. Straightness can make coarse numerical integration more accurate. It is a training outcome to measure, and a single step is not guaranteed to work well.

### Coupling matters

A coupling describes how source and target samples are paired. Independent random pairs can create crossing paths. Reflow uses a learned transport to obtain a different coupling. In practice the new endpoints inherit errors from the earlier model. Evaluate the final distribution and path curvature together. A visually straight trajectory alone does not prove the generated samples cover the data well.

### Relation to diffusion

Diffusion models often learn to predict noise, a score, or another parameterization of a denoising process. Flow matching learns a velocity field along a chosen probability path. Some diffusion paths can also be expressed through a related deterministic ordinary differential equation. The objectives and time conventions vary. Check the model's scheduler and prediction type before swapping a sampler.

### The conditional path in the paper

The flow matching paper describes conditional probability paths, including a Gaussian path that approaches a data point with a small residual variance. Our straight interpolation is a convenient zero residual teaching example. The paper's more general construction can retain a small final standard deviation. Conditional targets are computable from the sampled endpoint and noise, which makes training practical.

### Condition on a prompt

For text to image generation, a text encoder converts a prompt into conditioning features. The velocity network receives noisy image latents, time and those features. A decoder turns the final latent into pixels. The toy points in this lesson omit the encoder and decoder so that we can inspect the transport. Real systems also need data processing, conditioning dropout and evaluation.

### Measure the cost

Suppose one network evaluation takes twenty milliseconds. Twenty sequential Euler evaluations take roughly four hundred milliseconds of network time, before encoding, decoding and queueing. A different solver may use multiple evaluations per step. Record actual function evaluations, end to end latency, memory, and quality. Batch size and hardware can change the result substantially.

### Separate sources of error

If samples look poor, first compare a fine step solver with a coarse one using the same initial noise and prompt. A large difference suggests numerical error matters. If both are poor, inspect the model, training data and conditioning. Track diversity as well as visual quality. Evaluate on held out prompts and keep the random seeds fixed for comparisons.

### Try it yourself

Open the interactive lab. Set noise to minus one, data to three, and move time to one quarter. Verify that the point is zero and the target velocity is four. Then switch to the numerical integration example. Increase the number of steps and watch the endpoint approach one. The downloadable Python code trains a small regressor and compares its samples with a Gaussian reference.

### From path to generation

We began with noise and a destination. Training constructs intermediate points and velocity targets. A network learns the average velocity at each position and time. Generation integrates that field from fresh noise. Rectification and reflow can improve path geometry, while solver choices determine the cost of following it. Next, we can examine how a vision transformer represents an image as patches.

## Try it locally

Install NumPy and run `python mechanism.py`. The script fits a small velocity regressor to independently sampled Gaussian pairs and compares Euler samples with the target distribution. Use the lab to vary the endpoints, time and solver step count.

## Further reading

- [Flow Matching for Generative Modeling](https://arxiv.org/abs/2210.02747)
- [Flow Straight and Fast](https://arxiv.org/abs/2209.03003)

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
