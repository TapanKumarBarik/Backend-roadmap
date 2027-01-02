# Segment Anything and Promptable Masks

**Video workshop · 05 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A click on a bicycle wheel is ambiguous. Add a positive point on the frame and a negative point on the background.
> 2. The key calculation is `p_model = scale × p_original + padding`.
> 3. With scale 2.5, the original point (100, 50) becomes (250, 125) before padding. Subtract the padding and divide by 2.5 to restore it.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/05/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/05.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/05/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/05/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/05/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/05/chapters.txt)

## Worked example

A click on a bicycle wheel is ambiguous. Add a positive point on the frame and a negative point on the background.

`p_model = scale × p_original + padding`

With scale 2.5, the original point (100, 50) becomes (250, 125) before padding. Subtract the padding and divide by 2.5 to restore it.

## Check your understanding

<details>
<summary>Does the highest predicted mask quality always identify the intended object?</summary>

No. A quality estimate can favor a wheel mask when the user wants the whole bicycle. Refine the prompt and inspect the result.

</details>

## Video walkthrough

### Image · Prompt · Mask

A designer wants to cut a bicycle out of a photograph. A point on the bicycle can tell a promptable segmentation model what to select. Segment Anything produces masks conditioned on prompts. We will trace the image features, prompt encoding and mask decoding.

### Point · Wheel · Bicycle

A click at the center of a wheel can indicate either the wheel or the bicycle. A promptable model can return multiple candidate masks. Give a positive point on the frame to clarify the whole bicycle. A negative point on a nearby object can exclude that region.

### Image encoder · Features · Reuse

The original SAM architecture uses an image encoder to produce a spatial embedding. That embedding can be reused for several prompts on the same image. The expensive image encoding can happen once. Each additional prompt still requires decoding work.

### Original · Resize · Prompt

Suppose an image is four hundred by two hundred pixels and the longest side is resized to one thousand. The scale is two point five. A point at one hundred comma fifty becomes two hundred fifty comma one hundred twenty five before any padding offset. Invert the transformation when displaying masks.

### Point · Label · Embedding

A positive point indicates a location inside the desired object. A negative point indicates a location outside it. The prompt encoder combines position information with a learned prompt type embedding. A box prompt supplies corner locations that help specify the region.

### Embed · Decode · Upsample

An image embedding can be reused for multiple prompts on the same image. The prompt encoder represents points and boxes. The decoder combines those with image features. When caching, include the checkpoint and preprocessing configuration in the key. A change in image size can invalidate the embedding.

### Tokens · Decoder · Mask

The mask decoder combines prompt tokens with image features through attention. It produces mask predictions and quality estimates. Several candidate masks can represent different interpretations of an ambiguous point. The selected mask is resized back to the original image coordinates.

### Mask · Score · Choice

If three candidate masks receive quality estimates point eight, point nine and point seven, the second is the highest scoring candidate. The intended object may still be the first. Inspect the masks or refine the prompt. Evaluate intent separately from the model's quality estimate.

### Ambiguity · Candidates · Select

A point on a bicycle wheel might mean the wheel or the entire bicycle. Compare candidate masks visually. Add a positive point on the frame or a negative point on the background. Prompt refinement can change the result without retraining the image encoder.

### Prompt · Refine · Compare

Save the original point and the next refinement. Compare masks using intersection over union on a fixed reference. A mask with area forty and intersection thirty with a reference of sixty has IoU thirty over seventy. Track interaction count as well as final overlap.

### Resize · Pad · Map back

The original SAM preprocessing resizes the image and pads it to the encoder input size. Transform prompt coordinates using the same scale. Decode masks and remove padding before resizing to the original size. Test corners and center points to catch coordinate mistakes.

### Code · Coordinates · Check

In a client, store points in original image coordinates. Transform them once at the model boundary. Write a test for the top left and bottom right corners. Round only where the model interface requires it. Avoid stretching a mask across padding.

### Quality · IoU · Review

A predicted mask quality score estimates mask quality under the model's training objective. It does not certify that the mask represents the object the user intended. Evaluate actual overlap against labeled examples. Include thin structures, occlusion and unfamiliar objects.

### Latency · Cache · Evict

If encoding takes two hundred milliseconds and each prompt takes twenty, five prompts cost three hundred milliseconds with reuse. Reencoding every time costs eleven hundred milliseconds under the same assumptions. Measure actual device timings and bound the cache by memory.

### Cache · Access · Monitor

A service can cache image embeddings using a key that includes image identity and model version. Control access to cached private images. Bound cache size and expiration. Track time for image encoding separately from prompt decoding, and preserve the user's selection when they refine a mask.

### Review · Failure · Recap

Thin structures, transparent surfaces and overlapping objects can confuse a mask decoder. Test these cases separately. Preserve human edits and access controls. The workflow is image encoding, prompt encoding, mask decoding and coordinate restoration.

### Point · Coordinate · Transform

Store a prompt as an original image coordinate and a positive or negative label. Apply the same resize scale as the image. If padding is added, account for its offset. Map the output mask back by removing padding and reversing the resize.

### Embedding · Prompt · Decoder

The image encoder runs on the image once. The prompt encoder represents points and boxes. The decoder combines these representations to produce mask logits and quality estimates. Reusing image features can reduce repeated work when a user adds another point.

### Candidate · IoU · Intent

Suppose a selected mask overlaps thirty pixels of a sixty pixel reference and has area forty. The union is seventy. IoU is about point four three. A predicted quality score is an estimate and can disagree with this measured overlap.

### Session · Cache · Privacy

Keep the original image identifier, model version and transform with cached features. Limit cache lifetime and access. Record user corrections so they are not lost on reconnect. Test the first prompt and subsequent refinements separately for latency and correctness.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2304.02643)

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
