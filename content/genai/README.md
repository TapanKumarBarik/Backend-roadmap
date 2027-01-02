# GenAI Engineering: Python → Agents, MCP & Production LLM Systems

Learn to design, build, evaluate and serve real LLM-powered systems: chatbots, RAG pipelines, tool-using agents, multi-agent workflows and MCP tools. You also learn what happens underneath (tokens, transformers, GPUs, inference serving), so you know why a system behaves as it does and not only which library call to make.

> **New to all of this?** Start with [AI concepts, one by one](/ai-concepts/): the 22 ideas this course is built on, from tokens and attention to RAG, MCP, LoRA and the agent harness, each in plain words with a diagram you can play with. About 45 minutes.

## Who this is for

You are comfortable with Python: functions, classes, `async` and `await`, virtual environments, and calling an HTTP API from code. Nothing else is assumed. There is no machine-learning background to bring: the first tracks start from "what is generative AI", and the transformer is built up from plain intuition, not research-paper notation.

## What you will be able to do

- Explain how a language model reads and writes text: tokens, embeddings, attention and the transformer block.
- Call the OpenAI, Anthropic and Gemini APIs, choose a model for a job, and write prompts and structured outputs that hold up.
- Build retrieval: embeddings, chunking, vector search, and a RAG system you can evaluate.
- Build an agent by hand, then with LangChain and LangGraph, then as several cooperating agents, and connect tools through the Model Context Protocol.
- Serve a model (KV cache, batching, vLLM), measure quality and cost, and guard an LLM application against its usual failures.

By the end of track 15, with track 16 as an optional extension to speech and images, you should be able to design an agentic RAG system, justify each choice in it (retrieval strategy, agent framework, serving stack), instrument it and defend its safety.

## The path

Go in order within a group. The groups build on each other: you cannot reason well about agents without knowing what a token and a context window are, and you cannot debug a RAG pipeline without understanding embeddings.

### How models work

| # | Track | What it covers |
|---|-------|-----------------|
| 00 | [GenAI Foundations](00-genai-foundations/README.md) | What generative AI actually is, how we got from rule-based systems to transformers, capabilities and limits, the shape of the modern GenAI stack |
| 01 | [Tokens & Language Modeling](01-tokens-and-language-modeling/README.md) | What a token is, tokenization algorithms (BPE), vocabularies and context windows, next-token prediction, embeddings as vectors |
| 02 | [Transformer Architecture](02-transformer-architecture/README.md) | Attention, self-attention step by step, multi-head attention, positional encoding, the full transformer block, encoder-only, decoder-only and encoder-decoder |
| 03 | [Landmark Models: BERT, GPT & MoE](03-landmark-models-bert-gpt-and-moe/README.md) | Masked language modeling (BERT), causal language modeling (GPT), how the GPT generations differ, why decoder-only architectures won, Mixture-of-Experts models |

### Training and hardware

| # | Track | What it covers |
|---|-------|-----------------|
| 04 | [Training, Fine-Tuning & Alignment](04-training-fine-tuning-and-alignment/README.md) | Pretraining at a glance, supervised fine-tuning, RLHF and DPO, parameter-efficient fine-tuning (LoRA, QLoRA), quantization |
| 05 | [GPUs & GenAI Hardware](05-gpus-and-genai-hardware/README.md) | Why GPUs and not CPUs, GPU architecture for software engineers, VRAM and the real bottleneck, mixed precision, distributed training basics |

### Using models

| # | Track | What it covers |
|---|-------|-----------------|
| 06 | [OpenAI & the Model Landscape](06-openai-and-the-model-landscape/README.md) | The OpenAI API, model families and how to choose one, function calling and structured outputs, the wider landscape (Anthropic, Google, open-weight models), small language models and on-device AI, pricing and context windows |
| 07 | [Prompt Engineering](07-prompt-engineering/README.md) | Anatomy of a good prompt, few-shot and chain-of-thought, system prompts, structured and JSON outputs, prompt injection |

### Retrieval

| # | Track | What it covers |
|---|-------|-----------------|
| 08 | [Embeddings & Vector Databases](08-embeddings-and-vector-databases/README.md) | Embedding models and similarity, chunking strategies, vector database overview, approximate nearest neighbor search, picking and operating a vector database |
| 09 | [Retrieval-Augmented Generation (RAG)](09-retrieval-augmented-generation/README.md) | RAG architecture, retrieval strategies and hybrid search, reranking, evaluating RAG systems, common failure modes |

### Agents

| # | Track | What it covers |
|---|-------|-----------------|
| 10 | [AI Agents](10-ai-agents/README.md) | What an agent actually is, the ReAct loop, tool calling, planning and memory, single-agent design patterns, built by hand with no framework |
| 11 | [LangChain & LangGraph](11-langchain-and-langgraph/README.md) | The framework layer for what track 10 built by hand: LangChain's core abstractions, chains and memory, tools and retrievers, LangGraph's graph model, state, cycles and checkpointing |
| 12 | [Agent Orchestration & Multi-Agent Systems](12-agent-orchestration-and-multi-agent-systems/README.md) | Why multi-agent, orchestrator-worker patterns, supervisor and swarm patterns, inter-agent communication, framework comparison |
| 13 | [Model Context Protocol (MCP)](13-model-context-protocol-mcp/README.md) | What MCP is and why it exists, host, client and server architecture, building an MCP server, MCP against function calling, the ecosystem |
| 17 | [Agent Harness Engineering](17-agent-harness-engineering/README.md) | An agent is a model plus a harness: the loop, the tools, the context and the safety around the model |

### Serving and quality

| # | Track | What it covers |
|---|-------|-----------------|
| 14 | [Inference & Serving: vLLM](14-inference-and-serving-vllm/README.md) | The serving problem, KV cache and continuous batching, PagedAttention and vLLM, quantized and multi-GPU serving, choosing a serving stack |
| 15 | [Evaluation, Observability & Safety](15-evaluation-observability-and-safety/README.md) | Evaluating LLM outputs, hallucination detection, guardrails, observability and tracing for agents, cost monitoring |
| 18 | [Evaluation Harnesses and Benchmarks](18-evaluation-harnesses-and-benchmarks/README.md) | The program that produces an evaluation score: how a harness works, running real ones, and a regression gate built on their logs |
| 16 | [Speech & Multimodal Models](16-speech-and-multimodal-models/README.md) | Speech recognition (Whisper-style), text-to-speech, realtime speech-to-speech voice agents, vision and multimodal LLMs |
| 19 | [Vision-Language Models in Practice](19-vision-language-models-in-practice/README.md) | How a vision encoder is joined to a language model, and what that means for quality, cost and serving |

### Security, platforms and production

| # | Track | What it covers |
|---|-------|-----------------|
| 23 | [AI Security and Governance](23-ai-security-and-governance/README.md) | Threat-modelling an LLM application, prompt injection, poisoned retrieval, unsafe tools, privacy, supply chain, governance and a red-team exercise |
| 24 | [Context Engineering](24-context-engineering/README.md) | What goes into a context and in what order: budgets, selection, compaction, memory and tool output |
| 25 | [Managed AI Platforms](25-managed-ai-platforms/README.md) | Hosted model and agent services on the major clouds, agent toolkits, DSPy, and managed against self-hosted |
| 26 | [LLMOps in Production](26-llmops-in-production/README.md) | Versioning, release gates, rollouts, cost controls, monitoring and incident response for LLM applications |
| 27 | [AI-Assisted Development and Python for AI](27-ai-assisted-development-and-python-for-ai/README.md) | Using coding assistants well, Python habits for AI work, and serving a model with FastAPI |

### Case studies and interviews

| # | Track | What it covers |
|---|-------|-----------------|
| 28 | [AI System Design Case Studies and the Design Document](28-ai-system-design-case-studies/README.md) | Worked designs of complete AI features and a written design document |
| 29 | [AI Engineer Interview Prep](29-ai-engineer-interview-prep/README.md) | The questions AI-engineer interviews ask, and a mock interview |
| 30 | [AI Video Workshops](30-ai-video-workshops/README.md) | Ten vision, reinforcement learning and diffusion video lessons with labs and revision guides |

### Coming next

These tracks have their outline and lesson list, and the lessons are being written one at a time.

| # | Track | What it will cover |
|---|-------|-----------------|
| 20 | [Inference Performance: Kernels and Compilers](20-inference-performance-kernels-and-compilers/README.md) | Where inference time goes inside a GPU, fused attention kernels, CUDA graphs, Triton and compilers |
| 21 | [Serving at Scale: Parallelism and Routing](21-serving-at-scale-parallelism-and-routing/README.md) | Splitting a model across GPUs, separating prefill from decode, caching across machines, routing, latency targets and cost per token |
| 22 | [Model Compression and On-Device Inference](22-model-compression-and-on-device-inference/README.md) | Quantisation in depth, pruning, distillation, and running models on a laptop, a phone or in the browser |

## How a lesson works

Every lesson follows the same shape: the idea in plain words, a diagram, a worked example, code you can read and run, hands-on exercises, an independent challenge with no code given, common mistakes, and a checkpoint quiz. Do the exercises: reading alone does not make the idea stick.

The last lesson of a track is a capstone project that ties the track together. The code is Python throughout, because the ecosystem's SDKs (OpenAI, LangChain, vLLM and the MCP SDKs) are Python first.

## Where to start

- Never seen a transformer: begin with [AI concepts, one by one](/ai-concepts/), then track 00.
- Already build with the APIs: go to track 06 for the model landscape, then 08 and 09 for retrieval.
- Want agents quickly: tracks 10 and 13, then 17. Read tracks 01 and 02 when you meet a word you do not know.
