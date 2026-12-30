# Track 03: Recurrent Networks & Sequence Models

> **Curriculum Path:** [Neural Networks Curriculum](../../neural-networks/README.md) $\to$ **Track 03: Recurrent Networks & Sequence Models**  
> **Prerequisites:** [Track 00: Perceptrons, MLPs & Backpropagation](../00-perceptrons-mlps-and-backpropagation/README.md), [Track 01: Optimization, Regularization & PyTorch](../01-optimization-regularization-and-pytorch/README.md).  
> **Estimated Total Duration:** 8-10 hours  
> **Target Audience:** Principal Systems Engineers, Deep Learning Researchers, and Infrastructure Architects building high-throughput sequential models, streaming audio/NLP pipelines, and the bridge to modern Transformer architectures.

---

## Executive Overview

Where feedforward and convolutional networks operate on static spatial representations, **Track 03: Recurrent Networks & Sequence Models** establishes how neural networks model **temporal dynamics, causality, and variable-length structures over time**.

Across 9 comprehensive master modules, this track develops the theoretical foundations, numerical stability considerations, and production systems engineering required to master sequential computation:
- The four canonical sequence topologies and ragged tensor batching mechanisms.
- The state recurrence of Vanilla RNNs and analytical Backpropagation Through Time (BPTT).
- The Jacobian spectral radius decay and why additive gradient highways in LSTMs and GRUs resolve vanishing gradients.
- Distributed semantic word representations (Word2Vec, GloVe, FastText) and subword hashing.
- Temporal Convolutional Networks (TCNs) using dilated causal convolutions to break the recurrent serialization bottleneck.
- Attention mechanisms (Bahdanau additive vs Luong multiplicative) resolving Seq2Seq information bottlenecks.
- The mathematical bridge from recurrent attention to parallel Self-Attention, Multi-Head Attention, and Positional Encodings.
- Capstone implementation of an autoregressive character language model with Nucleus sampling and a Bidirectional LSTM-CRF sequence tagger with Viterbi decoding.

---

## Curriculum Roadmap

**Step 1: Build recurrent sequence models**

```mermaid
flowchart TD
    A["00 Sequence patterns"] --> B["01 Vanilla RNN and BPTT"]
    B --> C["02 LSTM"]
    C --> D["03 GRU and bidirectional RNNs"]
```

**Step 2: Extend to other sequence architectures**

**Step 2: Extend to other sequence architectures**

```mermaid
flowchart TD
    A["00 Sequence patterns"] --> B["04 Embeddings"]
    A --> C["05 TCN"]
    D["03 GRU / BiRNN"] --> E["06 Attention"]
```

**Step 3: Bridge attention to the capstone**

```mermaid
flowchart TD
    A["06 Encoder-decoder attention"] --> B["07 Self-attention"]
    B --> C["08 Character LM and BiLSTM-CRF"]
    D["03 GRU and bidirectional RNNs"] --> C
```

---

## Module Index

### 1. [Sequence Modeling Patterns: One-to-Many, Many-to-One, Many-to-Many, and Seq2Seq](00-sequence-modeling-many-to-one-and-seq2seq/README.md)
- **Topics:** Markovian bounds, autoregressive factorization, 4 canonical sequence topologies, ragged sequence batching, zero-token padding waste, binary loss masking, causal attention masks, PyTorch `PackedSequence` internal memory layouts, and dynamic bucketing.
- **Constructed Engineering Scenario (illustrative):** \$4.2M fraud detection timeout and false-positive failure in a cross-border payment gateway due to bias attractor drift on unmasked zero-padded tensors.

### 2. [Recurrent Neural Networks and Backpropagation Through Time (BPTT)](01-recurrent-neural-networks-and-bptt/README.md)
- **Topics:** Hidden recurrence state transitions $\mathbf{h}_t = \tanh(\mathbf{W}_{hh}\mathbf{h}_{t-1} + \dots)$, analytical BPTT Jacobian derivation, spectral radius $\rho(\mathbf{W}_{hh})$, vanishing and exploding gradients, gradient norm vs value clipping, and Truncated BPTT (TBPTT).
- **Constructed Engineering Scenario (illustrative):** \$6.84M flash liquidation failure in a quantitative trading platform triggered by unclipped gradient explosion during a VIX volatility spike.

### 3. [LSTM Internals: Forget, Input, and Output Gates, Cell State, and Vanishing Gradient Resolution](02-lstm-gates-cell-state-and-vanishing-gradients/README.md)
- **Topics:** Constant Error Carousel (CEC), the 6 core LSTM equations, additive cell state gradient highway $\frac{\partial \mathbf{C}_t}{\partial \mathbf{C}_{t-1}} \approx \mathbf{f}_t$, why forget gate bias MUST be initialized to $+1.0$, peephole connections, coupled input-forget gates (CIFG), and fused gate projection GEMMs.
- **Constructed Engineering Scenario (illustrative):** \$1.92M emergency call drop outage in a cloud VoIP routing service caused by default zero forget gate bias in a custom C++ inference engine.

### 4. [Gated Recurrent Units (GRU), Bidirectional Encoders, and Deep Stacked Recurrent Networks](03-gru-bidirectional-rnns-and-stacked-layers/README.md)
- **Topics:** GRU reset and update gates, convex linear interpolation, $25\%$ parameter savings vs LSTM, bidirectional sequence encoders, the non-causality constraint, vertical vanishing gradients in deep recurrent stacks, inter-layer residual connections, and locked variational recurrent dropout.
- **Constructed Engineering Scenario (illustrative):** \$3.1M streaming telephony timeout in a contact-center speech platform caused by deploying a non-causal Bidirectional GRU into a real-time WebSocket transcription pipeline.

### 5. [Dense Word Representations: Word2Vec, GloVe, and FastText](04-word-embeddings-word2vec-glove-and-fasttext/README.md)
- **Topics:** Distributional hypothesis, Skip-Gram with Negative Sampling (SGNS), Continuous Bag of Words (CBOW), the $3/4$ power smoothed unigram distribution, GloVe weighted least squares on co-occurrence ratios, FastText subword character $n$-gram hashing, and vector semantic arithmetic.
- **Constructed Engineering Scenario (illustrative):** \$2.4M peak-traffic GMV loss in an e-commerce marketplace due to out-of-vocabulary zero-vector fallback in static Word2Vec lookups.

### 6. [1D Convolutions and Temporal Convolutional Networks (TCNs) for Sequences](05-1d-convolutions-and-tcn-for-sequences/README.md)
- **Topics:** Breaking the recurrent serialization bottleneck, 1D causal convolutions with asymmetric left-padding, dilated convolutions for exponential receptive fields $RF = 1 + (k-1)(2^L - 1)$, Temporal Residual Blocks, Weight Normalization, and stateful FIFO circular ring buffers for streaming.
- **Constructed Engineering Scenario (illustrative):** \$1.6M wind turbine mechanical failure in an industrial IoT monitoring platform caused by symmetric padding lookahead leakage during offline training of a predictive maintenance 1D CNN.

### 7. [Encoder-Decoder Architectures, Teacher Forcing, and Attention Mechanisms](06-encoder-decoder-and-bahdanau-attention/README.md)
- **Topics:** The Seq2Seq fixed-vector information bottleneck, Bahdanau additive attention ($e_{ij} = \mathbf{v}_a^T \tanh(\mathbf{W}_a \mathbf{s}_{i-1} + \mathbf{U}_a \mathbf{h}_j)$), Luong multiplicative attention ($\mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$), Teacher Forcing vs Exposure Bias, Scheduled Sampling, and Beam Search with length penalty.
- **Constructed Engineering Scenario (illustrative):** \$2.8M patent translation failure in a legal translation service caused by unmasked padding tokens attracting Softmax mass in Bahdanau attention, creating an infinite repetition loop.

### 8. [From Recurrent Attention to Self-Attention: The Architectural Bridge to Transformers](07-self-attention-bridge-to-transformers/README.md)
- **Topics:** Ablating recurrence, Query-Key-Value information retrieval mechanics, Scaled Dot-Product Attention $\text{Softmax}(\mathbf{Q}\mathbf{K}^T / \sqrt{d_k})\mathbf{V}$, mathematical proof of the $\sqrt{d_k}$ variance normalizer, Multi-Head Attention (MHA), permutation equivariance, Sinusoidal Positional Encodings, and KV-cache dynamics.
- **Constructed Engineering Scenario (illustrative):** \$1.34M cloud GPU waste in an AI code-generation platform caused by omitting $\sqrt{d_k}$ in a custom CUDA FlashAttention kernel, causing Softmax saturation and zero-gradient deadlock.

### 9. [Capstone: Character-Level Autoregressive Language Model and BiLSTM Sequence Tagger](08-capstone-character-level-language-model-and-ner/README.md)
- **Topics:** End-to-end generative and discriminative sequence modeling: Causal character-level LSTM language model, Temperature scaling limits ($\tau \to 0$ and $\tau \to \infty$), Top-$k$ and Top-$p$ (Nucleus) sampling, Shannon cross-entropy perplexity, Named Entity Recognition (NER) under BIO grammar, Linear-Chain Conditional Random Fields (CRF), and the Viterbi dynamic programming lattice decoder.
- **Constructed Engineering Scenario (illustrative):** \$2.1M cyber intelligence breach in a log-parsing NER pipeline caused by unconstrained independent Softmax emitting illegal `O -> I-MALWARE` BIO sequences that were silently dropped by downstream regex security parsers.

---

## Learning Outcomes & Project Expectations

By completing Track 03, you will be able to:
- **Model variable-length sequences safely:** Implement dynamic padding, binary loss masking, and PyTorch `PackedSequence` batching without leaking padding tokens into hidden states or attention weights.
- **Diagnose and stabilize recurrent training:** Analyze BPTT Jacobian spectra, apply gradient norm clipping and Truncated BPTT, and configure LSTM forget-gate biases and GRU/BiRNN topologies for causal vs. non-causal workloads.
- **Architect non-recurrent and attention-based sequence models:** Build dilated causal Temporal Convolutional Networks (TCNs), Bahdanau/Luong Seq2Seq attention decoders, and Scaled Dot-Product Multi-Head Self-Attention.
- **Deliver end-to-end sequence systems:** Train and verify an autoregressive character-level language model (temperature, top-$k$, and nucleus sampling) and a BiLSTM-CRF sequence tagger with Viterbi BIO grammar constraints.

### Capstone & Module Expectations
- **Runnable PyTorch implementations:** Each module contains a self-contained Python/PyTorch implementation (`torch`, `numpy`) that you can extract to a `.py` file or notebook cell and run on CPU without external datasets.
- **Verification checks:** In the [Module 08 Capstone](08-capstone-character-level-language-model-and-ner/README.md), your implementation must pass all three automated checks: exact perplexity-to-cross-entropy consistency, deterministic cold-temperature sampling, and Viterbi rejection of illegal BIO transitions (both illegal mid-sequence `O -> I-*` jumps and illegal `START -> I-*` initial tags).
