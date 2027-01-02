# Image Segmentation and U-Net

**Video workshop · 04 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A small foreground region occupies 1% of a scan. Compare a background-only mask with a mask that finds the region.
> 2. The key calculation is `Dice = 2 × intersection / (predicted area + reference area)`.
> 3. For areas 40 and 60 with intersection 30, Dice is 0.6 and IoU is 30/70, about 0.429.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/04/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/04.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/04/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/04/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/04/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/04/chapters.txt)

## Worked example

A small foreground region occupies 1% of a scan. Compare a background-only mask with a mask that finds the region.

`Dice = 2 × intersection / (predicted area + reference area)`

For areas 40 and 60 with intersection 30, Dice is 0.6 and IoU is 30/70, about 0.429.

## Check your understanding

<details>
<summary>Why can pixel accuracy hide a failed foreground model?</summary>

When foreground occupies 1% of pixels, predicting only background gets 99% pixel accuracy and zero foreground Dice.

</details>

## Video walkthrough

### Pixels · Classes · Mask

A medical image can contain several tissue regions. A single image label cannot tell a reviewer where each region lies. Semantic segmentation assigns a class to each pixel. Instance segmentation also separates individual objects of the same class. A mask is the spatial output we will build.

### Mask A · Mask B · Dice

A predicted mask contains forty pixels. The reference has sixty. Thirty pixels overlap. Dice is twice thirty divided by one hundred, or point six. IoU is thirty divided by seventy, about point four three. Both describe overlap but use different denominators.

### Logits · Softmax · Label

For a three class mask, each pixel has three logits. Softmax across the class axis gives normalized scores. The largest score selects a class for that pixel. A batch can have shape batch by classes by height by width before the argmax.

### Logits · Channel · Argmax

For a single pixel, suppose three class logits are one, two and zero. The largest belongs to class one under zero based indexing. Argmax selects it without needing softmax. Use softmax when you need normalized scores for inspection or a loss that expects probabilities.

### Encode · Bottleneck · Decode

U-Net reduces spatial resolution through an encoder, then upsamples through a decoder. Downsampling collects broader context. Upsampling restores resolution. Skip connections carry high resolution features to the decoder so boundaries can be localized more precisely.

### Down · Skip · Up

An encoder feature of shape thirty two by sixteen by sixteen can be saved for a decoder stage. If the upsampled feature has the same shape, concatenate along channels to get sixty four by sixteen by sixteen. A following convolution reduces the channel count as needed.

### 16 × 16 · 8 × 8 · 4 × 4

A feature map can halve its width and height at each downsampling stage. The decoder reverses those changes. When concatenating a skip feature, spatial dimensions must match. If the decoder has thirty two channels and the skip has thirty two, concatenation gives sixty four.

### Background · Imbalance · Loss

If one hundred of ten thousand pixels are foreground, a background only prediction has ninety nine percent pixel accuracy. Its foreground Dice is zero. Track foreground metrics and inspect missed regions. A weighted loss can emphasize rare classes, but tune it on held out data.

### Overlap · Dice · Loss

Dice measures overlap between a predicted region and a reference. For binary masks it is twice the intersection divided by the sum of the two areas. If the intersection is thirty and the areas are forty and sixty, Dice is point six. Define how empty masks are handled.

### Crop · Flip · Align

A horizontal flip sends an x coordinate to width minus one minus x under zero based indexing. Apply the same mapping to the image and mask. For class masks use nearest neighbor interpolation. Verify a few transformed pairs visually.

### Class imbalance · Weight · Evaluate

A small lesion may occupy only one percent of pixels. Predicting background everywhere can yield high pixel accuracy. Report per class Dice or intersection over union. Consider weighted cross entropy or a combined overlap loss, and validate on representative cases.

### Tile · Blend · Stitch

For a tile of side two hundred fifty six and overlap sixty four, the stride is one hundred ninety two. Accumulate predictions in original coordinates. Weight overlapping regions and divide by the sum of weights. Check border coverage and seams.

### Augment · Align · Check

Apply the same geometric transform to the image and its mask. Use nearest neighbor interpolation for discrete class labels. Bilinear interpolation can invent invalid label values. Inspect overlays after augmentation to verify that boundaries remain aligned.

### Threshold · Region · Review

A binary model can threshold a sigmoid score at point five. Raising the threshold generally shrinks the predicted foreground. Evaluate the effect on false positives and missed regions. For high impact use, document uncertainty and route questionable cases to qualified review.

### Serve · Tile · Stitch

Large images may exceed device memory. Run overlapping tiles and combine predictions in shared coordinates. Edges can have less context, so blending or cropping borders may help. Test seams on complete images. Keep a human review path for uncertain high impact outputs.

### Code · Test · Evaluate

In a training loop, use logits with a compatible binary cross entropy loss or multiclass cross entropy. Keep target shapes and types explicit. Test a perfect synthetic mask and a disjoint mask. Their overlap scores should behave as expected.

### Target · Prediction · Intersection

Represent a binary mask as zeros and ones. Count the pixels that are one in both masks for the intersection. For a differentiable soft Dice loss, use probabilities instead of hard decisions during training. Define smoothing and empty mask behavior explicitly.

### Logits · Loss · Gradient

For binary segmentation, a numerically stable binary cross entropy with logits combines the sigmoid and loss computation. Feed raw logits to that loss. For multiclass segmentation, use class logits and integer targets. Confirm that ignored pixels are excluded from the loss and metrics.

### Skip · Decode · Boundary

A coarse feature map can identify a region while losing its exact border. A skip connection supplies higher resolution encoder features to the decoder. Compare masks with and without that connection under the same training recipe. Inspect boundary errors separately from region overlap.

### Data · Split · Audit

Adjacent frames from the same scan can be nearly identical. Split by patient or source group where appropriate. Evaluate on unseen groups and report per class scores. For sensitive applications, review privacy, uncertainty and failure cases with qualified domain experts.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/1505.04597)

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
