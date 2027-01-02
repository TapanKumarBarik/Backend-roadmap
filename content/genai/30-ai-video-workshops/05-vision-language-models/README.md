# Multimodal Vision Language Models

**Video workshop · 06 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A user asks which quarter leads in a chart. Read the bar labels and values, then compare the answer against the image region.
> 2. The key calculation is `Context positions = visual tokens + text tokens`.
> 3. For values 12, 18 and 15, the second bar leads with 18. A correct category with an invented value is still an error.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/06/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/06.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/06/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/06/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/06/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/06/chapters.txt)

## Worked example

A user asks which quarter leads in a chart. Read the bar labels and values, then compare the answer against the image region.

`Context positions = visual tokens + text tokens`

For values 12, 18 and 15, the second bar leads with 18. A correct category with an invented value is still an error.

## Check your understanding

<details>
<summary>How can a crop change a document answer?</summary>

A crop may preserve small text that full-image resizing loses. It can also remove context such as units or dates. Map evidence back to the source.

</details>

## Video walkthrough

### Image · Tokens · Answer

A user uploads a chart and asks which quarter had the most sales. A vision language model can combine image features with text tokens to generate an answer. The image must be encoded into a representation the language model can use. The result depends on both visual evidence and language reasoning.

### Image · Tokens · Budget

Suppose a vision encoder produces four hundred visual tokens and a prompt contains one hundred text tokens. A joint sequence has five hundred positions before generation. The exact cache and attention cost depends on architecture. Count actual tokens after preprocessing rather than estimating from file size.

### Patch grid · Encoder · Features

A vision encoder divides the image into patches or processes crops. It returns feature vectors. Some systems project these vectors into the language model's embedding space. Higher resolution can preserve small text but increases the number of visual tokens and the cost of processing them.

### Chart · Extract · Verify

A chart contains values twelve, eighteen and fifteen. To answer which quarter leads, compare all three. Eighteen is largest. If the model reads the labels in the wrong order, its arithmetic can be correct while the answer is wrong. Preserve the chart region as evidence.

### Project · Insert · Attend

A multimodal projector maps visual features to the language model's width. The system inserts visual representations into the prompt sequence or uses cross attention. Text queries can then use image information. Architecture details vary across models, so inspect the actual checkpoint configuration.

### Features · Project · Width

A visual feature matrix with one hundred ninety six rows and width seven hundred sixty eight can be mapped into a language width of one thousand twenty four. A dense projection has seven hundred eighty six thousand four hundred thirty two weights before bias. Actual projectors may use multiple layers.

### Read chart · Compare · Answer

Suppose a chart shows sales of twelve, eighteen and fifteen units. The second bar is tallest. If the model reads eighteen as eighty, the comparison may still select the same bar while reporting the wrong value. Evaluate both the selected category and the extracted number.

### Full image · Crop · Compare

A receipt has a small total at the bottom. First ask the model to identify the relevant region. Crop that region with surrounding context and rerun the question. Compare the exact text and amount against a reference. Cropping may remove the currency symbol or date.

### Pretrain · Instruction · Align

Training may combine image text alignment with instruction tuning on visual question answering. The language model learns to respond to requests grounded in visual input. Data quality matters. A fluent answer can still contain an unsupported claim about the image.

### Question · Evidence · Abstain

Ask whether a label is readable before asking for its value. An answer of unreadable is useful when the pixels lack detail. A model may fill missing text from a familiar template. Check unsupported claims on deliberately blurred examples and measure the abstention rate.

### Evidence · Crop · Verify

For documents, a crop can make small text easier to read. Optical character recognition can provide an independent text signal. Preserve page and bounding box references. Ask the model to cite the visible evidence and abstain when the relevant region is unreadable.

### Train · Align · Instruct

An alignment stage can train visual features to work with a language model. Instruction tuning then uses questions and expected responses. Hold out documents by source to avoid near duplicate leakage. Evaluate both visual grounding and ordinary language behavior after tuning.

### Tokens · Context · Cost

A larger image can produce hundreds or thousands of visual tokens. Those tokens consume context and can increase attention and cache memory. Compare a full image with targeted crops on the same questions. Record answer accuracy, time to first token and peak memory.

### Latency · Transfer · Privacy

Record image decoding, visual encoding, prompt processing and generation time separately. Large images can dominate prefill. Enforce dimension limits before decoding. Avoid retaining private uploads beyond the declared policy and restrict access to any cached embeddings.

### Evaluate · Privacy · Review

Build a test set with charts, receipts and ambiguous images. Score exact values and unsupported claims separately. Restrict access to uploaded images and define retention. When evidence is weak, route the question to review. A confident sentence is not proof that the visual reading was correct.

### Code · Test · Report

Construct a test record containing an image path, question, expected answer and evidence region. Compare normalized numeric answers and inspect mismatches. Include unanswerable questions. Report results by task type so strong captioning cannot hide weak document reading.

### Pixels · Features · Project

A matrix of one hundred ninety six visual tokens by seven hundred sixty eight features can be projected into a language width of one thousand twenty four. The output has one hundred ninety six rows and one thousand twenty four columns. Projection alone does not guarantee alignment.

### Question · Evidence · Answer

Ask which bar is highest in a chart with values twelve, eighteen and fifteen. The second is highest at eighteen. Change only the label under that bar. A grounded system should update the answer to reflect the new label while preserving the value.

### Crop · Map · Verify

A crop beginning at x one hundred and y two hundred uses local coordinates. A point at ten comma twenty maps back to one hundred ten comma two hundred twenty when no scaling is applied. Preserve this transform for evidence links.

### Evaluate · Split · Report

Create separate evaluation groups for charts, text documents and natural images. Measure exact numeric accuracy for charts and evidence support for answers. Include unreadable examples. A model that abstains appropriately can be more useful than one that guesses confidently.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2304.08485)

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
