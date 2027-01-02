# Object Detection From Scratch

**Video workshop · 03 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A warehouse camera predicts two boxes for one parcel. Decode coordinates, calculate overlap and decide which prediction to keep.
> 2. The key calculation is `IoU = intersection / (area A + area B - intersection)`.
> 3. Two 10 by 10 boxes overlap by 60. Their union is 140 and IoU is 60/140, about 0.429.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/03/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/03.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/03/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/03/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/03/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/03/chapters.txt)

## Worked example

A warehouse camera predicts two boxes for one parcel. Decode coordinates, calculate overlap and decide which prediction to keep.

`IoU = intersection / (area A + area B - intersection)`

Two 10 by 10 boxes overlap by 60. Their union is 140 and IoU is 60/140, about 0.429.

## Check your understanding

<details>
<summary>What happens to recall when a confidence threshold rises?</summary>

It can fall as true detections are removed. Sweep thresholds and compare precision and recall using a fixed matching protocol.

</details>

## Video walkthrough

### Image · Boxes · Labels

A warehouse camera must count boxes on a conveyor. Classification gives one label for the image. Object detection predicts a class and a location for each object. A bounding box can be represented by its top left and bottom right coordinates.

### Box A · Box B · Union

Let box A span zero to ten on both axes. Box B spans four to fourteen horizontally and zero to ten vertically. Their intersection is six by ten, or sixty. Their union is one hundred plus one hundred minus sixty, or one hundred forty. IoU is about point four three.

### Coordinates · Area · IoU

Intersection over union measures overlap between a predicted box and a reference box. If both boxes have area one hundred and their intersection is sixty, the union is one hundred forty. IoU is sixty divided by one hundred forty, about point four three.

### Center · Width · Corners

A box centered at ten comma eight with width six and height four has corners seven comma six and thirteen comma ten. If coordinates are normalized, multiply by the appropriate image dimensions. Check whether a model uses center width height or corner coordinates before applying overlap calculations.

### Scores · Threshold · Candidates

A detector may produce several candidate boxes for one object. A score threshold removes weak candidates. Raising it can reduce false positives while missing real objects. The right threshold depends on the cost of a missed box and a false alarm.

### Scores · Sort · NMS

Suppose three same class boxes have scores point nine, point eight and point six. The second overlaps the first at IoU point eight. With a suppression threshold point five, keep the first and remove the second. Compare the third with the retained box before deciding whether to keep it.

### Feature maps · Head · Boxes

A detection head predicts class scores and box coordinates from image features. Some detectors use anchors as reference boxes. Others predict distances or coordinates without predefined anchors. Decode predictions back into the original image coordinate system before comparing boxes.

### Anchors · Offset · Decode

An anchor is a reference rectangle. A head can predict offsets relative to its center and log scale changes for width and height. Decode offsets using the training convention. A small error in scale or coordinate order can move a box far from its target.

### Overlap · Suppress · Keep

Nonmaximum suppression sorts candidates by score, keeps the best and removes sufficiently overlapping candidates of the same class. Repeat until none remain. Two nearby real objects can overlap heavily, so an aggressive threshold can remove a true detection.

### Queries · Cost · Assignment

A set detector may output ten candidate queries for three objects. Construct a cost between each prediction and target using class and box terms. A matching algorithm selects one prediction per target. Unmatched queries learn the no object class under the model's loss.

### Queries · Matching · Loss

DETR uses a set of learned object queries and matches predictions to targets with a bipartite assignment. The training objective includes class and box terms. Set prediction reduces the need for conventional nonmaximum suppression. Query count limits the number of predictions.

### Precision · Recall · Threshold

If eight detections are true positives and two are false positives, precision is eighty percent. If twelve objects exist, recall is eight over twelve, about sixty seven percent. A different score threshold changes both counts. Plot the curve instead of selecting one convenient point.

### Precision · Recall · AP

Precision is true positives divided by all predicted positives. Recall is true positives divided by all labeled positives. Average precision summarizes a precision recall curve under a matching rule. State the IoU threshold and class averaging convention when comparing results.

### Resize · Pad · Restore

A four hundred by two hundred image resized into a two hundred square becomes two hundred by one hundred. Center padding adds fifty pixels above and below. A predicted point at one hundred comma seventy five maps to two hundred comma fifty in the original image.

### Resize · Infer · Restore

Letterboxing preserves aspect ratio by adding padding. To restore boxes, subtract padding and divide by the resize scale. Clip coordinates to image bounds. Test the inverse transform with a known box. In production track small object recall and latency under realistic camera traffic.

### Test · Match · Report

Write unit tests for identical boxes, disjoint boxes and one box inside another. Their IoUs should be one, zero and the area ratio. Evaluate crowded scenes separately. Matching and threshold conventions must be consistent across model comparisons.

### Corners · Clamp · Area

For corner coordinates, intersection width is the maximum of zero and the smaller right edge minus the larger left edge. Compute height the same way. Multiply to get intersection area. Reject invalid boxes and guard against a zero union before division.

### NMS · Threshold · Tradeoff

Two boxes with scores point nine and point eight overlap at point seven. A suppression threshold of point five removes the lower score. A threshold of point eight retains both. Whether that is correct depends on whether the boxes describe one object or two.

### Match · Count · Average

At a fixed IoU threshold, match predictions to ground truth according to the evaluation protocol. Duplicate predictions usually count as false positives after a target is matched. Sweep the score threshold to form a precision recall curve. Report the dataset and averaging convention.

### API · Coordinates · Test

Create a test image with a known rectangle. Resize and pad it, then transform the rectangle forward and backward. The restored corners should match within rounding tolerance. Include boxes touching each image edge and a narrow object to catch coordinate errors.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2005.12872)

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
