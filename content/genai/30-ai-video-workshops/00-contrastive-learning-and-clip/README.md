# Contrastive Learning and CLIP

**Video workshop · 01 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. A photo search for a yellow kayak returns a canoe. Test paired captions and inspect the similarity matrix.
> 2. The key calculation is `S = normalize(I) @ normalize(T).T`.
> 3. For two scores 0.9 and 0.1 at temperature 0.1, the first softmax probability is about 0.9997. At temperature 1 it is about 0.6900.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/01/lesson.mp4)
- [Download the revision PDF](/notes/ai-video-workshops/01.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/01/interactive-lab.html)
- [Runnable Python example](/downloads/ai-video-workshops/01/mechanism.py)
- [Worked calculations in Python](/downloads/ai-video-workshops/01/worked_example.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/01/chapters.txt)

## Worked example

A photo search for a yellow kayak returns a canoe. Test paired captions and inspect the similarity matrix.

`S = normalize(I) @ normalize(T).T`

For two scores 0.9 and 0.1 at temperature 0.1, the first softmax probability is about 0.9997. At temperature 1 it is about 0.6900.

## Check your understanding

<details>
<summary>Why can a caption in the same batch be a false negative?</summary>

A different image may depict the same object. The diagonal-only target treats a valid match as a negative.

</details>

## Video walkthrough

### Image · Encoder · Vector

Imagine searching a photo collection for a yellow kayak. No file has that exact name. A model can encode the text and each image into vectors, then rank images by similarity. Contrastive learning teaches matching pairs to be close relative to mismatched pairs.

### Cosine · Norm · Dot

For a vector three and four, the Euclidean norm is five. Normalize it to point six and point eight. A second vector zero and two becomes zero and one. Their cosine is point eight. Multiplying either original vector by a positive constant leaves that cosine unchanged.

### Pair · Positive · Negative

A training batch contains images and their captions. The caption paired with each image is its positive. Other captions in the batch act as negatives for that image. Some negatives may also describe it correctly. This false negative problem matters when captions are generic.

### Logits · Exp · Probability

Take similarity scores point nine and point one with temperature point one. Divide by temperature to get nine and one. The first softmax probability is about point nine nine seven. With temperature one, the same pair gives about point six nine. Temperature controls the sharpness of the comparison.

### Vector · Normalize · Compare

We often normalize vectors to unit length. Their dot product then equals cosine similarity. For vectors one zero and zero point eight point six, the similarity is point eight. The result measures direction, and the original magnitude is removed.

### Batch · Matrix · Targets

For three image caption pairs, build a three by three similarity matrix. Targets are zero, one and two for the three rows. Transpose the matrix for the text direction. A duplicate caption can create an unfair negative, so inspect the pairing rules before scaling the batch.

### Scores · Softmax · Loss

For two pairs, suppose the similarity matrix has point nine and point one in its first row, and point two and point eight in its second. A temperature scales the scores before softmax. Cross entropy rewards the diagonal entries that identify the paired captions.

### Encode · Cache · Search

A million vectors of width five hundred twelve stored as thirty two bit floats occupy about two gigabytes before index overhead. Normalize once and use an approximate nearest neighbor index if exact search is too expensive. Measure recall against an exact search baseline.

### Image loss · Text loss · Average

CLIP trains in both directions. Each image must identify its caption among the batch. Each caption must identify its image. Compute cross entropy on the score matrix and its transpose, then average the losses. The two directions share the same embeddings.

### Prompt · Ensemble · Class

Create several descriptions per class, such as a close photo of a kayak and a kayak on water. Encode each, normalize and combine using a documented rule. Compare the new image with the class vectors. Test whether a different prompt template changes the winning class.

### Pixels · Text · Shared space

An image encoder can be a vision transformer. A text encoder processes tokenized captions. Projection layers map both outputs to a shared dimension. The encoders need not have identical architectures. Their matching objective aligns the outputs across the two modalities.

### Train · Validate · Audit

In a retrieval test with ten queries, eight have their correct image in the first five results. Recall at five is eighty percent for this one relevant item per query setup. Inspect the two misses. Repeat on unseen sources and check for duplicate images across splits.

### Prompt · Class vectors · Rank

For zero shot classification, write candidate descriptions such as a photo of a kayak and a photo of a canoe. Encode them once. Compare a new image with each description. The highest score wins among the supplied candidates. An absent class cannot win.

### Code · Verify · Compare

In Python, multiply the normalized image matrix by the transpose of the normalized text matrix. The result has shape batch by batch. Use cross entropy with diagonal targets in both directions. Check that permuting captions and leaving targets unchanged increases loss on a well aligned example.

### Recall · Latency · Safety

For image retrieval, precompute image vectors and index them. Evaluate recall at ten on labeled queries. Check difficult negatives such as similar boats. Prompt wording and domain shift can alter results. A similarity score is not a calibrated probability of correctness. Try a small batch of two matched pairs in the lab. Swap captions and watch the diagonal lose its advantage. Inspect retrieval failures across different environments and groups. Dataset selection influences the representation. The original CLIP paper is a useful starting point for the training design.

### Deploy · Monitor · Review

Version the image encoder, text encoder and index together. An index built with one projection cannot reliably serve queries from an unrelated projection. During a model migration, build a second index and compare recall and latency before switching traffic.

### Normalize · Matmul · Cross entropy

In the code, normalize image features along the embedding axis. Do the same for text features. Multiply images by transposed text features and scale by the learned logit scale. The diagonal holds paired examples. Compute cross entropy on rows and columns with the same integer targets.

### Temperature · Gradient · Scale

A small temperature magnifies score differences. This can make hard negatives dominate the gradient. Check the model's convention because some checkpoints store the logarithm of the inverse temperature. Avoid applying the scale twice when using a library's returned logits.

### Index · Rerank · Evaluate

An approximate index can miss the exact nearest neighbor. Build a small exact baseline using a matrix product. Compare top ten results with the index at several search budgets. Separate retrieval recall from whether the embedding represents the user's intent.

### Prompt · Domain · Failure

Test a query for a blue kayak beside a red canoe. Swap the colors and compare rankings. A model may recognize both objects but confuse their attributes. Use compositional test pairs and inspect scores. A high similarity by itself cannot verify the relationship.

## Try it locally

Save the Python example and run `python mechanism.py` with Python 3. The example uses the standard library and includes assertions. Open the interactive lab in a browser and predict the result before moving the slider.

## Further reading

[Original reference](https://arxiv.org/abs/2103.00020)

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
