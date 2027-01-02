# Diffusion Transformers Explained

**Video workshop · 10 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A 64 by 64 latent is split into patches for a transformer denoiser. Compare patch widths while holding latent resolution fixed.
> 2. The key calculation is `Tokens = (latent side / patch side)²`.
> 3. Patch width 2 gives 1024 tokens and 1,048,576 attention pairs per head. Width 4 gives 256 tokens and 65,536 pairs.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/10/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/10.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/10/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/10/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/10/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/10/chapters.txt)

## Worked example

A 64 by 64 latent is split into patches for a transformer denoiser. Compare patch widths while holding latent resolution fixed.

`Tokens = (latent side / patch side)²`

Patch width 2 gives 1024 tokens and 1,048,576 attention pairs per head. Width 4 gives 256 tokens and 65,536 pairs.

## Check your understanding

<details>
<summary>Why must the scheduler match the prediction type?</summary>

A noise prediction and a velocity prediction require different update equations. Check the checkpoint configuration before changing schedulers.

</details>

## Video walkthrough

### Latents · Patches · Tokens

A latent diffusion model works on a compressed image representation. A diffusion transformer can split the noisy latent into patches and project them to tokens. A transformer mixes those tokens to predict a denoising target. The output is reshaped back into the latent grid.

### Latent · Grid · Tokens

A latent grid of sixty four by sixty four with four channels contains sixteen thousand three hundred eighty four values. Patches of two by two produce a thirty two by thirty two grid, or one thousand twenty four tokens. Each raw patch has sixteen values before projection.

### Noise level · Embedding · Blocks

The denoiser needs the current timestep or noise level. A time embedding is transformed and supplied to the transformer blocks. Some designs use adaptive layer normalization to modulate features. The modulation depends on the conditioning and can change across denoising steps.

### Time · Modulate · Block

A timestep embedding can produce scale and shift vectors for adaptive normalization. The block normalizes token features, then applies a conditioning dependent transformation. Some designs also gate residual branches. The exact equations depend on the checkpoint architecture.

### Attention · MLP · Residual

A block mixes token information with attention and transforms features with a feed forward network. Residual connections preserve the input path. Unlike causal language modeling, image denoising can often attend across the entire latent grid. Check the actual attention mask in the architecture.

### Tokens · Attention · Shape

For one thousand twenty four tokens, full attention has about one million forty eight thousand five hundred seventy six score pairs per head. Doubling patch width to four reduces tokens to two hundred fifty six and pairs to sixty five thousand five hundred thirty six. Other costs scale differently.

### Class · Text · Conditioning

A class conditioned model can embed a class label. Text conditioned systems may use cross attention to text features or combine modalities in a joint sequence. The conditioning path affects both cost and flexibility. The original DiT study focused on class conditioned image generation.

### Predict · Unpatchify · Update

The transformer head predicts values for each latent patch. Rearrange the patch outputs into the original latent grid. A scheduler interprets the prediction according to its configured target. Check whether the model predicts noise, velocity or another quantity before updating.

### Predict · Schedule · Update

At each sampling step, the transformer predicts noise or another parameterization expected by the scheduler. The scheduler updates the latent. Repeat with fixed model weights, then decode the latent to pixels. A prediction type mismatch can produce corrupted outputs.

### Condition · Guidance · Cost

Classifier free guidance can evaluate conditional and unconditional predictions. Combining them requires additional work compared with one prediction. Batching the two branches may improve utilization while increasing memory. Distilled systems can use different guidance mechanisms. Measure actual model evaluations.

### Patch size · Compute · Quality

Halving latent patch width creates four times as many image tokens. Full attention score pairs can grow about sixteenfold. Other block operations scale differently. Measure actual memory and latency. Efficient attention kernels can reduce memory traffic while preserving the attention operation.

### Schedule · Steps · Decode

With thirty denoising steps and a single evaluation per step, the transformer runs thirty times. Text encoding and final latent decoding add separate costs. Some solvers require more evaluations. Profile end to end latency and peak memory at the target resolution.

### Train · Evaluate · Compare

Train with randomly sampled timesteps and known noise targets. Save the noise schedule, latent scaling and conditioning configuration. Compare samples using fixed seeds and prompts. Evaluate image quality and diversity alongside compute. A lower denoising loss alone does not establish better generation.

### Train · Loss · Check

Sample a clean latent and a noise level, construct the corresponding noisy latent, then predict the training target. Check latent scaling and timestep conventions. Test reconstruction algebra on a known example. Save the scheduler and preprocessing configuration with the weights.

### Serve · Monitor · Recap

A generation service should bound resolution, step count and queue depth. Track model evaluations, GPU time and decoder latency. Reuse text embeddings when appropriate. The diffusion transformer combines patch tokens with repeated denoising updates. Its scheduler and conditioning are part of the model contract.

### Compare · Serve · Recap

Compare a diffusion transformer and a U-Net under matched prompts, seeds and quality criteria where possible. Report hardware and resolution. Bound generation requests and record model versions. Patch size, conditioning and the scheduler jointly shape the serving cost.

### Grid · Patch · Count

A latent grid of sixty four by sixty four with patch width two has thirty two patches per side. That is one thousand twenty four tokens. Each patch has four spatial positions and four channels, giving sixteen raw values to project.

### Tokens · Attention · Pairs

At one thousand twenty four tokens, a dense attention matrix has one million forty eight thousand five hundred seventy six entries per head. With patch width four, there are two hundred fifty six tokens and sixty five thousand five hundred thirty six entries. That is sixteen times fewer pairs.

### Time · Modulation · Residual

Adaptive normalization can derive scale and shift vectors from a timestep embedding. A block normalizes token features and applies the conditioning dependent scale and shift. Some variants also gate residual updates. Inspect the checkpoint equations because these choices vary.

### Predict · Reassemble · Sample

A patch prediction head outputs values for each latent patch. Rearrange them into the original spatial grid, then apply the scheduler update. Test the reshape and permutation with numbered patches. For generation, compare fixed seeds at several step counts and measure full latency.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2212.09748)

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
