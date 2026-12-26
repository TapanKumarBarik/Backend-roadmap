# Track 02: Transformer Architecture

Every model in this curriculum — GPT, BERT, Llama, Claude, whichever
chat product you use daily — is a transformer. This track builds the
architecture up from the linear algebra you actually need (dot products,
nothing heavier), computes self-attention by hand on a tiny example, and
ends with you implementing a working mini-transformer in PyTorch. No
research-paper notation assumed.

For a guided tour of the original paper, [watch Attention Is All You Need](../00-genai-foundations/06-the-transformer-moment/README.md). Follow one translation through the encoder and decoder, then use the chapters to revisit each calculation.

## Modules

1. [The Problem Transformers Solve](00-the-problem-transformers-solve/README.md)
2. [The Math You Actually Need: Vectors, Matrices, Dot Products](01-the-math-you-actually-need-vectors-matrices-dot-products/README.md)
3. [Embeddings as Lookup Tables](02-embeddings-as-lookup-tables/README.md)
4. [What Attention Actually Computes](03-what-attention-actually-computes/README.md)
5. [Queries, Keys and Values](04-queries-keys-and-values/README.md)
6. [Self-Attention Step by Step, By Hand](05-self-attention-step-by-step-by-hand/README.md)
7. [Scaled Dot-Product Attention](06-scaled-dot-product-attention/README.md)
8. [Attention Masks and Causal Masking](07-attention-masks-and-causal-masking/README.md)
9. [Multi-Head Attention](08-multi-head-attention/README.md)
10. [Why Positional Information Is Needed](09-why-positional-information-is-needed/README.md)
11. [Sinusoidal Positional Encoding](10-sinusoidal-positional-encoding/README.md)
12. [Rotary Position Embeddings (RoPE)](11-rotary-position-embeddings/README.md)
13. [The Feed-Forward Network](12-the-feed-forward-network/README.md)
14. [Residual Connections and Layer Normalization](13-residual-connections-and-layer-normalization/README.md)
15. [The Complete Transformer Block](14-the-complete-transformer-block/README.md)
16. [Stacking Blocks Into a Model](15-stacking-blocks-into-a-model/README.md)
17. [Encoder-Only vs. Decoder-Only vs. Encoder-Decoder](16-encoder-only-vs-decoder-only-vs-encoder-decoder/README.md)
18. [Implementing a Mini Transformer in PyTorch](17-implementing-a-mini-transformer-in-pytorch/README.md)
19. [Capstone Project](18-capstone-project/README.md)
