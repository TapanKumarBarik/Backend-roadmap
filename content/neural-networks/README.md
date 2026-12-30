# Neural Networks: Perceptrons → PyTorch → Vision, Sequences, Diffusion & Deployment

A ground-up curriculum on how neural networks work mathematically, how to build and train them reliably in PyTorch, and how modern deep architectures (CNNs, RNNs, VAEs, GANs, Diffusion, Graph Neural Networks, and Vision Transformers) are engineered and deployed in production.

> **Build status:** All 7 tracks (68 modules) are fully authored with quizzes, cheat sheets, interactive labs, and runnable Python/PyTorch examples. Builds on [Machine Learning](../ml/README.md) and hands off into Transformer/LLM specialization in [GenAI Engineering](../genai/README.md).

---

## 1. What Is a Neural Network?

A **neural network** is a composable function built by chaining simple linear transformations ($Wx + b$) with element-wise non-linearities (such as ReLU or GELU). By stacking layers and adjusting weights using **backpropagation** and **gradient descent**, a neural network learns hierarchical representations directly from raw inputs—pixels, text tokens, time series, or graphs—without hand-crafting every feature.

---

## 2. What Should I Already Know? (Prerequisites)

If you are already comfortable with a topic below, skip straight ahead. Otherwise, review the linked refresher before starting Track 00:

| Prerequisite | Required Concepts | Refresher Link |
|---|---|---|
| **Python** | Functions, loops, classes, collections, imports | [Python Refresher](../learn/00-python-refresher/README.md) |
| **NumPy** | Arrays, tensor shapes, indexing, broadcasting | [Python Data Stack & EDA](../ml/00-python-data-stack-and-eda/README.md) |
| **Linear Algebra** | Vectors, matrices, dot products, matrix multiplication | [Math for Machine Learning](../ml/02-math-for-machine-learning/README.md) |
| **Calculus** | Derivatives, partial derivatives, the chain rule | [Math for Machine Learning](../ml/02-math-for-machine-learning/README.md) |
| **NN Math Bridge** | Batch matrix shapes, transposes, $\odot$ scaling, log-sum-exp | [Math Bridge for Neural Networks](../ml/02-math-for-machine-learning/10-math-bridge-for-neural-networks/README.md) |
| **ML Evaluation** | Train / validation / test splits, loss functions, overfitting | [ML Foundations & Evaluation](../ml/01-ml-foundations-and-evaluation/README.md) |
| **Probability** | Expectation, variance, Gaussian & categorical distributions | [Probability & Statistics for ML](../ml/11-probability-and-statistics-for-ml/README.md) |

---

## 3. Quick Readiness Self-Check

Before starting Track 00, verify you can answer these 7 questions:

1. **Can you multiply a $(3 \times 4)$ matrix by a $(4 \times 1)$ vector and state the output shape?** → If unsure, review [Math for ML](../ml/02-math-for-machine-learning/README.md).
2. **Can you identify why adding a $(32, 10)$ array to a $(10,)$ array works via broadcasting, while $(32, 10) + (32,)$ fails?** → Review [Python Data Stack](../ml/00-python-data-stack-and-eda/README.md).
3. **Can you compute $\frac{d}{dx}(3x^2 + 2x - 5)$ and apply the chain rule to $\sin(x^2)$?** → Review [Math for ML](../ml/02-math-for-machine-learning/README.md).
4. **Can you explain why tuning hyperparameters on the test set leaks information and invalidates final accuracy?** → Review [ML Foundations](../ml/01-ml-foundations-and-evaluation/README.md).
5. **Can you state the difference between a learned parameter (weights) and a hyperparameter (learning rate)?** → Review [ML Foundations](../ml/01-ml-foundations-and-evaluation/README.md).
6. **Can you write a clean Python function that computes the mean and variance of a list of numbers?** → Review [Python Refresher](../learn/00-python-refresher/README.md).
7. **Can you explain why unscaled features spanning $[0, 1]$ and $[0, 10^6]$ distort gradient descent steps?** → Review [Probability & ML Foundations](../ml/01-ml-foundations-and-evaluation/README.md).

---

## 4. Where Do I Begin & Which Lessons Are Essential?

- **Start at Track 00** (`00-perceptrons-mlps-and-backpropagation`) to build intuition with small numerical examples, a café-order backpropagation walkthrough, and a pure-NumPy MLP.
- **Core Foundation (Essential for everyone):** **Track 00** + **Track 01** (`Optimization, Regularization & PyTorch`).
- **Architecture Specializations (Pick based on your goal):**
  - **Computer Vision:** Track 02 (CNNs) → Track 05 (Vision Transformers) → Track 06 (Deployment)
  - **NLP & Transformers:** Track 03 (Sequences & Attention) → [GenAI Transformer Architecture](../genai/02-transformer-architecture/README.md)
  - **Generative Modeling:** Track 02 (CNNs) → Track 04 (VAEs, GANs & Diffusion)
  - **Graphs & Multimodal:** Track 05 (GNNs, ViTs & Tabular DL)
  - **ML Systems & Production:** Track 06 (Profiling, Quantization, ONNX & Serving)

---

## 5. What Will You Build?

- **Connected Flagship Project — Handwritten Digit Recognition Service:**
  - *Track 00:* Single neuron → NumPy MLP → numerical gradient verification
  - *Track 01:* PyTorch reimplementation → optimizer/init comparison → validation & checkpointing
  - *Track 02:* Convolutional classifier → feature-map & error analysis
  - *Track 06:* ONNX export → INT8 quantization & parity check → HTTP inference service with latency/quality monitoring
- **Specialization Capstones:** Transfer-learned defect detector (Track 02), character LM & BiLSTM-CRF tagger (Track 03), denoising autoencoder & $\beta$-VAE (Track 04), and Graph + ViT fraud classifier (Track 05).

---

## Tracks (7 Tracks · 68 Modules — 100% Complete)

| # | Track | Modules | Focus |
|---|---|---|---|
| **00** | [Perceptrons, MLPs & Backpropagation](00-perceptrons-mlps-and-backpropagation/README.md) | 10 | Neurons, activation functions, forward/backward pass, micrograd, NumPy MLP |
| **01** | [Optimization, Regularization & PyTorch](01-optimization-regularization-and-pytorch/README.md) | 11 | Vanishing/exploding gradients, init, AdamW, Norm, PyTorch tensors & training |
| **02** | [Convolutional Neural Networks & Vision](02-convolutional-neural-networks-and-vision/README.md) | 10 | Convolutions, ResNets, detection, segmentation, Grad-CAM, transfer learning |
| **03** | [Recurrent Networks & Sequence Models](03-recurrent-networks-and-sequence-models/README.md) | 9 | RNNs, BPTT, LSTMs, GRUs, embeddings, TCNs, attention, BiLSTM-CRF |
| **04** | [Autoencoders, VAEs, GANs & Diffusion](04-autoencoders-vaes-gans-and-diffusion/README.md) | 10 | Manifolds, DAE, ELBO & VAEs, VQ-VAE, WGAN-GP, DDPM/DDIM, Latent Diffusion |
| **05** | [Graph Neural Networks & Vision Transformers](05-graph-neural-networks-and-vision-transformers/README.md) | 9 | Message passing, GCN/GAT, ViT, CLIP multimodal, tabular deep learning |
| **06** | [Neural Network Performance & Deployment](06-neural-network-performance-and-deployment/README.md) | 9 | Profiling, mixed precision, DDP/FSDP, pruning, distillation, INT8 ONNX serving |
