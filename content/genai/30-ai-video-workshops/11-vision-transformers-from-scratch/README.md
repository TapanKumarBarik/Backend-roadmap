# Vision Transformers From Scratch

**Video workshop · 12 of 12** · Narration by Michael, a synthetic voice.

> [!sixty]
> 1. Divide an image into patches and project each patch to model width.
> 2. Add position embeddings and a class token, then run transformer blocks.
> 3. Read the final class state with a task head and measure the cost of patch size.

## Study materials

- [Play the lesson video](/downloads/ai-video-workshops/12/lesson.mp4)
- [Download the seven-page revision PDF](/notes/ai-video-workshops/12.pdf)
- [Open the interactive lab](/downloads/ai-video-workshops/12/interactive-lab.html)
- [Run the NumPy Vision Transformer](/downloads/ai-video-workshops/12/mechanism.py)
- [Video chapter timestamps](/downloads/ai-video-workshops/12/chapters.txt)

## Worked example

A 4 × 4 grayscale image with 2 × 2 patches gives four patch vectors. The top-left patch of the numbered image is [1, 2, 5, 6]. Project each vector from width 4 to width 8 and prepend a class token. The encoder receives a 5 × 8 matrix.

For a 224 × 224 RGB image, patch width 16 gives 196 patches. Each patch has 768 input values. With a class token, full attention has 197² = 38,809 query-key pairs per head. At patch width 8, there are 785 tokens and 616,225 pairs per head.

## Check your understanding

<details>
<summary>Why do position embeddings matter?</summary>

Standard self-attention is permutation equivariant. Position embeddings provide spatial identity so the model can distinguish arrangements of otherwise identical patch content.

</details>

<details>
<summary>What do the toy model's logits mean?</summary>

The weights are random and untrained. The logits demonstrate the forward computation and do not classify real parcels. A trained checkpoint and appropriate validation data are needed for useful predictions.

</details>

## Video walkthrough

### A picture as a sequence

Imagine a warehouse camera looking for a damaged parcel. A language transformer reads a sequence of tokens. A camera gives us a grid of pixels. How can the same attention mechanism read both? A Vision Transformer divides the image into patches, turns each patch into a vector, and lets those vectors exchange information. We will trace every shape through a tiny model.

### The whole pipeline

Our example starts with a four by four grayscale image. We divide it into four two by two patches. Each patch becomes a four number vector. A learned projection maps that vector into the model width. We add a class token and position information, run transformer blocks, and read a classification head. The tiny implementation is available with the lesson.

### Cut the image into patches

Take a four by four image and choose a patch width of two. The number of patches is height divided by patch width, times width divided by patch width. That gives two times two, or four. We will use non overlapping patches in row major order. A larger image follows the same rule when both dimensions divide evenly.

### Flatten without losing the order

Look at the top left patch. Its rows contain one, two, then five, six. Flattening in row major order gives one, two, five, six. The top right patch becomes three, four, seven, eight. For color images each pixel has three channels, so a two by two RGB patch contains twelve values. The order must match the projection weights.

### Project into model width

A linear projection maps a flattened patch into a vector of dimension D. If the patch contains four numbers and D is eight, the projection matrix has four rows and eight columns, with an optional eight dimensional bias. The same projection is applied to each patch. It learns useful combinations of pixels during training.

### Count the shapes

For a two hundred twenty four by two hundred twenty four RGB image with patch width sixteen, there are fourteen patches per side and one hundred ninety six patches total. Each patch contains seven hundred sixty eight numbers. In a base model with width seven hundred sixty eight, the projection maps each patch to that width. A class token adds one position.

### Why position is needed

Attention compares token representations. Without positional information, swapping two patch tokens simply permutes their outputs in a standard attention layer. The class token cannot reliably tell whether a wheel was above or below a frame. Learned position embeddings give each sequence position a distinct vector. We add them to the projected tokens before the encoder.

### The class token

A class token is a learned vector prepended to the patch sequence. It does not correspond to a region of the image. As attention mixes information, its representation can aggregate evidence from patches. After the last encoder block, a classification head reads that state. Some vision transformer variants pool patch states instead, so check the architecture you are using.

### Queries keys and values

Each token is projected into a query, a key and a value. A query asks what information this token needs. Keys help score the relevance of other tokens. Values contain the information that can be mixed into the result. Scores are scaled by the square root of the key dimension, then a softmax converts each row into weights.

### Read an attention row

Suppose a class query assigns scores zero, zero, zero and zero to four patch keys. Softmax gives each patch weight one quarter. The output is the average of their value vectors. If the scores change, the mixture changes. These weights describe one attention operation. They do not by themselves establish a causal explanation for the final prediction.

### Multiple attention heads

A multi head layer splits the model width across several heads. Each head has its own projected queries, keys and values. With width eight and two heads, each head uses four dimensions. We concatenate the head outputs and project them back to width eight. Different heads can learn different relationships, though a specific interpretation is not guaranteed.

### Inside the encoder block

A typical pre normalization block first normalizes each token, applies multi head self attention, and adds the original token state through a residual connection. It then normalizes again, applies a position wise multilayer perceptron, and adds another residual. The perceptron mixes features within a token. Attention mixes information across tokens.

### Follow the residual shapes

The sequence length and model width remain unchanged through a standard encoder block. Our four patches plus one class token give a five by eight matrix. Attention returns five vectors of width eight. The feed forward network may expand each vector internally, then project it back. Residual additions require matching shapes. Stack blocks to build a deeper representation.

### Read the classification head

At the end, take the class token state and apply the classification head. For three classes and width eight, a linear head has an eight by three weight matrix and three biases. It produces three logits. Softmax can turn those logits into probabilities. The weights must be trained before these numbers have a meaningful relationship to parcel damage.

### Train on labeled images

For supervised classification, compare the logits with the correct label using cross entropy. Backpropagation updates the head, transformer blocks, patch projection and learned embeddings. Data augmentation can help the model generalize. Keep a held out validation set and check class imbalance. A model that memorizes a small training set can still fail on new camera views.

### The attention cost

Full attention forms a score for each query and key pair. With one hundred ninety seven tokens including the class token, there are thirty eight thousand eight hundred nine pairs per head. If patch width halves from sixteen to eight, the number of patches quadruples. The pair count grows roughly sixteen fold. Other layers and memory costs also matter.

### Choose a patch size

Small patches preserve finer spatial detail and increase sequence length. Large patches reduce attention cost but can hide tiny defects. For a parcel camera, test both choices on small scratches and large tears. Compare accuracy, latency and memory at the same resolution. Changing the patch size also changes the projection shape and may require adapting pretrained weights.

### Fine tuning a pretrained model

The original vision transformer study emphasized pretraining on large image datasets and transferring to downstream tasks. For a new classifier, load a compatible checkpoint, replace the head, and fine tune on labeled examples. Resolution changes may require interpolating positional embeddings. Check the preprocessing, normalization and patch ordering expected by the checkpoint.

### Compare with convolution

A convolution uses local filters with shared weights across spatial positions. A standard vision transformer uses patch projection and global attention within each block. Both use learned representations, and hybrid designs exist. The best choice depends on data, compute and the task. Evaluate a practical baseline before assuming one architecture will win.

### Serve images consistently

A production service must decode images safely, resize and normalize them consistently, and batch compatible shapes. Record the checkpoint and preprocessing version. Measure end to end latency, including decoding and transfers, along with model time. Test unusual aspect ratios and corrupt files. Keep a validation set that represents real camera conditions.

### Beyond classification

A classification head produces one set of scores for the entire image. Detection and segmentation need spatial predictions as well. They can use patch features with task specific heads or different architectures. When a tiny defect matters, check whether the patch resolution and downstream head preserve enough detail. Evaluate localization as well as class accuracy.

### Experiment with the lab

In the lab, change the image dimensions and patch width. Predict the number of patches before checking the result. Then inspect the attention pair count and projection size. Try doubling the image width and height while keeping the patch width fixed. Finally, run the Python example to print the tiny model's intermediate shapes and attention weights.

### From pixels to predictions

We started with a grid of pixels. Patches became vectors, projections set the model width, and position embeddings preserved spatial identity. Attention mixed information across tokens, while residual blocks refined each representation. The class token fed a prediction head. Next we can connect these ideas to the architecture of latent image generation systems and their inference costs.

## Try it locally

Install NumPy and run `python mechanism.py`. The example patchifies a 4 × 4 image, runs two encoder blocks and prints attention weights and logits. Its random weights are for inspection. In the lab, vary patch width and compare token counts and attention pairs.

## Further reading

- [Original Vision Transformer paper](https://arxiv.org/abs/2010.11929)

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
