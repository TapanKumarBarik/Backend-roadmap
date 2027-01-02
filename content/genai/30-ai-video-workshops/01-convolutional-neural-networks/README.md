# Convolutional Neural Networks From Scratch

**Video workshop · 02 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A factory camera detects cracks. Slide a 3 by 3 filter over a 32 by 32 image and track the feature map.
> 2. The key calculation is `O = floor((H + 2P - K) / S) + 1`.
> 3. With H=32, P=1, K=3 and S=2, the output side is 16. Sixteen 3-channel 3 by 3 filters have 448 parameters including biases.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/02/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/02.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/02/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/02/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/02/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/02/chapters.txt)

## Worked example

A factory camera detects cracks. Slide a 3 by 3 filter over a 32 by 32 image and track the feature map.

`O = floor((H + 2P - K) / S) + 1`

With H=32, P=1, K=3 and S=2, the output side is 16. Sixteen 3-channel 3 by 3 filters have 448 parameters including biases.

## Check your understanding

<details>
<summary>Does doubling image width double the number of filter parameters?</summary>

No. The same filter weights are reused at every spatial location. Compute and activation memory can grow.

</details>

## Video walkthrough

### Pixels · Kernel · Feature map

A camera needs to detect a crack in a metal part. A convolution slides a small learned filter across the image. At each location it multiplies corresponding numbers and adds them. The resulting feature map records where that local pattern produced a strong response.

### Input · Kernel · Output

Take a three by three patch with rows one two three, four five six and seven eight nine. A kernel with a one in the center and zeros elsewhere returns five. Slide right and repeat. Convolution libraries commonly implement cross correlation without flipping the kernel.

### 3 × 3 · Slide · Repeat

Take a three by three patch with a bright center and zeros around it. A filter with one at the center and zeros elsewhere returns the center value. Slide it one pixel right and calculate again. Real filters learn all their weights through backpropagation.

### Edge · Multiply · Sum

A vertical edge filter can use minus one, zero and one in each row. On a patch with dark left columns and bright right columns, positive contributions add. Reverse the edge and the sign changes. ReLU may remove the negative response, so another filter can learn the opposite direction.

### Channels · Sum · Bias

An RGB filter has a kernel for each input channel. Multiply and sum across space and channels, then add a bias. A three by three filter with three input channels has twenty seven weights. Sixteen output filters need four hundred thirty two weights plus sixteen biases.

### Channels · Parameters · Count

A layer with three input channels, sixteen output channels and a three by three kernel has sixteen times three times nine weights. That is four hundred thirty two. Add sixteen biases for four hundred forty eight parameters. Spatial image size does not change this count.

### Padding · Stride · Shape

For input width thirty two, kernel three, padding one and stride one, the output width remains thirty two. With stride two it becomes sixteen. The general formula uses the floor of input plus twice padding minus kernel, divided by stride, plus one. Apply it separately to height and width.

### Shape · Stride · Floor

For width thirty two, padding one, kernel three and stride two, compute thirty two plus two minus three, divided by two. The floor is fifteen. Add one to get sixteen. Check odd sized inputs too, because the floor can discard a final position.

###  ReLU · Pool · Features

ReLU replaces negative activations with zero. Max pooling selects a maximum over each region, reducing spatial resolution. Pooling can discard precise locations. A detector may retain high resolution features or use learned downsampling to preserve information needed for localization.

### Field · Layer · Field

Start with a single pixel receptive field. A three by three stride one layer expands it to three. A second expands it to five. With strides, track the jump between neighboring features as well. This explains why deeper features can combine local edges into larger shapes.

### Train · Loss · Gradient

Stack convolutions and nonlinearities, then pool features into a classifier. Cross entropy compares logits with class labels. Backpropagation computes gradients for shared filters across all locations. Optimizer updates change the same filter wherever it is applied in the next forward pass.

### Pool · Flatten · Logits

A feature tensor of sixteen channels by eight by eight contains one thousand twenty four values per image. Global average pooling gives sixteen values. A linear head maps those to class logits. Pooling reduces parameters but removes explicit location information from the head.

### Receptive field · Depth · Context

A receptive field is the input region that can influence one output. Two stride one three by three layers have a five by five theoretical receptive field. Dilation and strides change that calculation. Effective influence can be smaller than the theoretical region.

### Code · Train · Inspect

In PyTorch, create a convolution, activation and pooling block. Print the shape after each operation. Use cross entropy on raw logits and integer labels. After backward, inspect a filter gradient. Verify that an optimizer step changes the filter weights.

### Test · Deploy · Recap

Check a model on new lighting conditions and unseen parts. Inspect false negatives on small cracks. Measure preprocessing and inference latency together. Convolutions provide a useful locality bias, while transformers offer flexible global interactions. Next we'll use image features to locate objects.

### Cost · Measure · Optimize

For a convolution, approximate multiply accumulates by output height times width times output channels times input channels times kernel area. This excludes some overhead. Benchmark the actual implementation at the intended batch size and precision. Memory traffic can dominate small layers.

### Patch · Multiply · Sum

Take a two by two input patch with values one, two, three and four. A kernel with values one, zero, zero and minus one returns minus three. Move one column right and repeat. This is cross correlation, the operation commonly called convolution in deep learning libraries.

### Stride · Dilation · Field

A dilated three point kernel with dilation two spans five input positions. Its effective width is dilation times kernel width minus one, plus one. With stride one, output size depends on this effective width and padding. Test the formula on an odd input size.

### Gradient · Shared weights · Update

A shared kernel contributes to many output locations. During backpropagation, each location contributes to the gradient of the same parameter. A filter response can be large and still have a small gradient if the loss is insensitive to it. Inspect both activations and gradients.

### Baseline · Augment · Compare

For a defect classifier, split by manufacturing batch before training. Random crops must retain the defect label. Train a small convolutional baseline and record recall for rare defects. Evaluate on a later production batch to expose changes in camera or lighting.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://pytorch.org/docs/stable/generated/torch.nn.Conv2d.html)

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
