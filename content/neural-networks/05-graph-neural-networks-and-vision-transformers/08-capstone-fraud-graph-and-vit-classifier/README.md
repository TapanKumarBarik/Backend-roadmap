# Capstone: Multi-Relational Fraud Graph & Document ViT Classifier

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Production fraud requires both relational graphs and visual inspection.** RGAT captures multi-relational rings (`TransfersTo`, `SharesDevice`, `SharesIP`), while a Document ViT catches tampered KYC IDs/receipts.
> 2. **Relation-specific projections handle heterogeneous schemas.** Devices, IPs, and accounts live in different feature spaces and mix homophilic (`SharesDevice`) with heterophilic (`TransfersTo`) edges.
> 3. **Gated multimodal fusion resists missing or noisy modalities.** A learned sigmoid gate $g = \sigma(\mathbf{W}_g[\mathbf{h}_{\text{graph}} \parallel \mathbf{h}_{\text{doc}}])$ dynamically shifts weight when KYC images are absent.
> 4. **Chronological splits and point-in-time filtering prevent leakage.** Random splits leak future chargebacks and future ring edges into past transactions.
> 5. **Extreme imbalance demands Focal Loss and PR-AUC.** At $0.1\%$ fraud rates, accuracy is meaningless; monitor PR-AUC, Recall@FPR$=0.1\%$, and p99 latency under bounded fanout.
> **Prerequisites:** [Module 00: Graphs as ML Data](../00-graphs-as-ml-data-molecules-social-and-fraud-nets/README.md), [Module 03: Graph Attention Networks (GAT)](../03-graph-attention-networks-gat/README.md), [Module 05: Vision Transformers (ViT)](../05-vision-transformers-vit-patch-embeddings/README.md), [Module 07: Tabular Deep Learning](../07-tabular-deep-learning-entity-embeddings-and-ft-transformer/README.md).  
> **Estimated Time:** 35–40 min reading · 30–40 min hands-on | **Hardware:** CPU-only for small synthetic multimodal verification; CUDA GPU recommended for full ViT + RGAT batch training  
> **Target Audience:** Principal AI Engineers, Chief Fraud Systems Architects, and Enterprise Multimodal AI Platform Leaders designing end-to-end fraud defense ecosystems.

This module is part of [Track 05: Graph Neural Networks & Vision Transformers](../README.md).

---

## Roadmap

Real-world financial defense systems never rely on a single modality: fraud rings coordinate across shared devices and transfer graphs while submitting forged KYC documents. This capstone unites Track 05 into one production-grade multimodal architecture.

After this lecture you will be able to:
- Architect an end-to-end Relational Graph Attention Network (RGAT) + Document Vision Transformer (ViT) fraud platform.
- Implement gated cross-modal fusion with LayerNorm alignment and modality-dropout resilience for missing documents.
- Enforce strict temporal split hygiene and point-in-time subgraph filtering to eliminate future leakage.
- Evaluate imbalanced fraud classifiers with Focal Loss, PR-AUC, and interpretable edge/patch attention maps.

> [!key]
> A production multimodal fraud detector pairs relation-specific graph attention (RGAT) with global document patch attention (ViT) through a LayerNorm-aligned gated fusion head—trained under strict chronological splits and modality dropout.

## Why this matters

> [!model]
> Think of the **RGAT + Document ViT Capstone** like **a two-specialist fraud investigation desk**: the Graph Investigator traces money-laundering rings and shared devices across the relational network (`RGAT`), the Document Forensics Analyst inspects uploaded IDs for tampering (`ViT`), and the Chief Risk Officer (`Gated Fusion`) weighs whichever specialist has stronger evidence—even when one file is missing.

In modern financial technology (FinTech), neo-banking, and digital payment infrastructure, fraud has evolved from isolated individual opportunistic theft to **industrialized, multi-modal syndicate attacks**. Organised crime rings execute sophisticated synthetic identity fraud:
1. **Digital Document Forgery (KYC Onboarding):** Fraudsters generate deepfake passports, altered driver's licenses, and synthetic utility bills with manipulated fonts, spliced photo portraits, and synthetic digital holograms.
2. **Relational Syndicate Topology (Graph Layering):** Thousands of synthetic accounts interact via complex, multi-hop financial webs: sharing physical device fingerprints, IP subnets, residential addresses, and executing circular velocity transfers to mimic legitimate economic activity.

Traditional financial defense infrastructure fails catastrophically because it is **siloed**:
- The Know-Your-Customer (KYC) onboarding pipeline uses a standalone computer vision model to verify documents at registration.
- The transaction monitoring pipeline uses standalone tabular rules (GBDTs / XGBoost) to score individual payment transactions weeks later.

**Step 1: See why siloed checks miss syndicates**

```mermaid
flowchart TD
    Photo["Uploaded ID photo"] --> OCR["Standalone document OCR: PASS, image looks valid"]
    Transactions["Account transactions"] --> Rules["Standalone XGBoost: PASS below $5,000"]
    OCR --> Silo["Disconnected pipelines: zero multi-hop visibility"]
    Rules --> Silo
```

**Step 2: Encode the document image**

```mermaid
flowchart TD
    Document["Document image 224 x 224 x 3"] --> ViT["ViT KYC inspector"]
    ViT --> Forgery["Forgery token v_doc in R^D"]
```

**Step 3: Encode the heterogeneous graph**

```mermaid
flowchart TD
    Graph["Users, devices, IPs, accounts"] --> RGAT["Multi-relational GAT"]
    RGAT --> Relations["Relational attention over ring edges"]
```

**Step 4: Tokenize applicant telemetry**

```mermaid
flowchart TD
    Telemetry["Applicant tabular telemetry"] --> Tokenizer["Tabular feature tokenizer"]
```

**Step 5: Fuse representations and score risk**

```mermaid
flowchart TD
    Inputs["Forgery token v_doc in R^D<br/>Relational graph representation<br/>Tabular feature tokens"]
    Inputs --> Fusion["Gated multimodal cross-attention"]
    Fusion --> Risk["Calibrated fraud probability y_hat in [0, 1]<br/>Real-time target under 50 ms P99"]
```

When a syndicate creates 10,000 synthetic accounts, each account's transactions appear modest and legitimate in isolation. However, in the **topological graph domain**, their shared hardware identifiers and circular financial flows form distinctive ring topologies.

This Capstone synthesizes the entire curriculum of Track 05 into a unified, production-grade multimodal fraud defense platform:
1. An end-to-end **Vision Transformer (ViT)** analyzing KYC identity documents for digital forgery artifacts.
2. A **Multi-Relational Graph Attention Network (RGAT)** propagating relational signals across heterogeneous transaction topologies.
3. A **Gated Cross-Attention Fusion Head** unifying visual, relational, and tabular telemetry into a real-time risk score operating under strict $50\text{ ms}$ P99 inference latency SLAs.

## How it works

Trace one fraud-scoring forward pass for a single applicant ($B = 1$) with an ego-graph of $N = 4$ nodes, a $224 \times 224$ KYC image, and latent dimension $D = 64$:

```text
Graph (N=4, F=16) ──[ 2-hop RGAT ]──▶ h_graph: (1, 64) ─┐
                                                         ├──[ LayerNorm + Sigmoid Gate g ]──▶ h_fused: (1, 64) ──▶ Risk: (1, 1)
KYC Image (1,3,224,224) ──[ ViT ]───▶ h_doc:   (1, 64) ─┘
```

With a tiny 2-D slice $\mathbf{h}_{\text{graph}} = [0.8, -0.4]$ (strong ring signal), $\mathbf{h}_{\text{doc}} = [0.6, 0.9]$ (clean-looking ID), and gate weights $\mathbf{w}_g = [1.2, -0.5, 0.8, 0.3]$:
1. **Gate computation:** $z_g = 1.2(0.8) + (-0.5)(-0.4) + 0.8(0.6) + 0.3(0.9) = 1.91 \implies g = \sigma(1.91) \approx 0.8710$.
2. **Gated fusion:** $\mathbf{h}_{\text{fused}} = 0.8710\,[0.8, -0.4] + 0.1290\,[0.6, 0.9] \approx [0.7742, -0.2323]$ (shape `(1, 2)`).
3. **Missing-document fallback:** If the KYC image is absent, a learned missing-modality token replaces $\mathbf{h}_{\text{doc}}$ so $g$ shifts weight cleanly onto $\mathbf{h}_{\text{graph}}$ without `NaN`s.

**Predict before you slide:** In the lab below, predict how RGAT depth vs. ViT patch count trades off expressive discrimination against per-request latency.

<!-- play: nn-gnn-vit-lab -->

---

## Deliverables, Baseline & 7-Part Evaluation Rubric

> [!NOTE]
> **Staged Evaluation Protocol (Graph $\to$ Image $\to$ Multimodal):** Never train the fused model blind. Always verify each branch independently on a strictly chronological split before enabling gated cross-modal fusion:
> 1. **Stage 1 — Graph-only baseline (RGAT):** Evaluate relational fraud ring detection (`PR-AUC`, `Recall@FPR=0.1%`) with document features masked out.
> 2. **Stage 2 — Image-only baseline (Document ViT):** Evaluate standalone KYC document forgery detection (`PR-AUC`, patch attention saliency).
> 3. **Stage 3 — Multimodal fusion (RGAT + ViT + Tabular):** Enable LayerNorm-aligned gated fusion with modality dropout ($p=0.15$) and verify that multimodal PR-AUC strictly exceeds both Stage 1 and Stage 2, including under missing-document ablation.

### Required Deliverables

**Starter Code:** [Download starter script](/downloads/neural-networks/capstone-05-fraud-graph-vit-starter.py)
1. **Staged Baselines Table:** Chronological test `PR-AUC`, `Recall@FPR=0.1%`, and P99 inference latency (ms) for Stage 1 (Graph-only RGAT), Stage 2 (Image-only ViT), and Stage 3 (Gated Multimodal).
2. **Leakage & Missing-Modality Audit:** Point-in-time edge filter ($t_{\text{edge}} \le T_{\text{tx}}$) verification and missing-KYC-image ablation report.
3. **Explainability Artifacts:** Top-attended RGAT edges ($\alpha_{ij}$) and ViT patch attention rollout for at least 3 true-positive syndicate cases.

### 7-Part Evaluation Rubric

| Criterion | Weight | What Strong Work Demonstrates |
| :--- | :---: | :--- |
| **Mathematical understanding** | 15% | Correct relation-specific RGAT attention, Focal Loss $(\alpha, \gamma)$ weighting, and gated fusion math |
| **Correct implementation** | 25% | Clean RGAT + ViT + LayerNorm-aligned gated fusion with bounded fanout and missing-modality token |
| **Data prep & evaluation** | 20% | Strictly chronological train/val/test splits, point-in-time edge filtering, and staged graph $\to$ image $\to$ multimodal ablation |
| **Debugging & experimentation** | 15% | Diagnosing lazy-modality collapse, hub saturation, or cold-start isolated nodes |
| **Reproducibility** | 10% | Fixed random seeds, deterministic split indices, and self-contained verification script |
| **Performance & engineering** | 10% | Bounded 2-hop neighbor fanout ($S_1, S_2$) meeting $< 50\text{ ms}$ P99 latency budget |
| **Explanation of results** | 5% | Clear analysis of where graph structure catches what document ViT misses (and vice versa) |

---

## 1. System Architecture: The Unified Graph-ViT Defense Platform

The production capstone processes an onboarding or high-risk transaction request via three tightly integrated pipelines:

```
[Inbound Transaction / KYC Request]
              |
              +-----------------------------------------+-----------------------------------------+
              |                                         |                                         |
              v                                         v                                         v
   [1. Document Image (224x224)]            [2. Heterogeneous Ego-Graph]             [3. Tabular Account Telemetry]
              |                                         |                                         |
     (Patch Embeddings P=16)                  (Multi-Relational Edges)                   (Continuous & Categorical)
              |                                         |                                         |
     [ViT-B Encoder: 4 Layers]              [RGAT Backbone: 2 Layers]                 [Feature Tokenizer Layer]
              |                                         |                                         |
   v_doc in R^D (Tamper Embed)                h_u in R^D (Ring Topology)               t_tab in R^D (Credit/Risk)
              |                                         |                                         |
              +-----------------------------------+-----+-----------------------------------------+
                                                  |
                                                  v
                               [Gated Cross-Attention Fusion Block]
                                                  |
                                       z_fusion in R^(2*D)
                                                  |
                                                  v
                                     [Calibrated Risk Head]
                                                  |
                              P(Fraud) in [0, 1] (Decision: BLOCK / REVIEW / APPROVE)
```

### 1.1 Document Verification Vision Transformer
Given an uploaded document image $I \in \mathbb{R}^{H \times W \times C}$ (e.g., $224 \times 224 \times 3$), the ViT backbone:
1. Decomposes the image into $N = \frac{HW}{P^2} = 14 \times 14 = 196$ non-overlapping spatial patches ($P = 16$).
2. Projects patches into embedding dimension $D = 64$ via a 2D convolution.
3. Prepends a learnable `[CLS]` token and adds 1D learnable position embeddings.
4. Executes $L_{\text{vis}} = 4$ Pre-LN Transformer blocks with multi-head self-attention, capturing micro-texture splicing boundaries and font compression artifacts.
5. Emits the normalized document latent vector $\mathbf{v}_{\text{doc}} \in \mathbb{R}^D$.

### 1.2 Multi-Relational Graph Attention Network (RGAT)
The transaction environment is modeled as a heterogeneous multigraph $\mathcal{G} = (\mathcal{V}, \mathcal{E}, \mathcal{R})$, where:
- $\mathcal{V}$ contains entities: User accounts, Physical Devices, IP addresses, and Bank Accounts.
- $\mathcal{E}$ contains directed edges annotated with relation type $r \in \mathcal{R}$ (e.g., $r_1 = \text{TransfersTo}, \, r_2 = \text{SharesDevice}, \, r_3 = \text{AssociatedIP}$).

In standard GAT, a single attention mechanism is shared across all edges. In **RGAT (Relational Graph Attention Network)**, each relation type $r \in \mathcal{R}$ has its **own dedicated parameter matrices**:
- Relation projection matrix $\mathbf{W}_r \in \mathbb{R}^{D \times D}$.
- Relation attention vector $\mathbf{a}_r \in \mathbb{R}^{2D}$.

For node $i$ and neighbor $j \in \mathcal{N}_r(i)$ under relation $r$:

$$e_{ij}^r = \text{LeakyReLU}\left( \mathbf{a}_r^T \left[ \mathbf{W}_r \mathbf{h}_i \,\|\, \mathbf{W}_r \mathbf{h}_j \right] \right)$$

$$\alpha_{ij}^r = \frac{\exp\left( e_{ij}^r \right)}{\sum_{r' \in \mathcal{R}} \sum_{k \in \mathcal{N}_{r'}(i)} \exp\left( e_{ik}^{r'} \right)}$$

$$\mathbf{h}_i^{(l+1)} = \sigma\left( \sum_{r \in \mathcal{R}} \sum_{j \in \mathcal{N}_r(i)} \alpha_{ij}^r \mathbf{W}_r \mathbf{h}_j^{(l)} \right)$$

This allows the network to assign high attention weight to suspicious relations (e.g., `SharesDevice` with a known fraudster) while dampening benign relations (e.g., `AssociatedIP` pointing to a commercial cellular gateway).

### 1.3 Gated Multimodal Cross-Attention Fusion
The applicant's final state is a combination of:
1. Document visual embedding $\mathbf{v}_{\text{doc}} \in \mathbb{R}^D$.
2. Relational graph embedding $\mathbf{h}_u \in \mathbb{R}^D$.
3. Tabular telemetry embedding $\mathbf{t}_{\text{tab}} \in \mathbb{R}^D$.

To prevent clean document features from washing out strong graph fraud signals, the model fuses modalities via a **Gated Highway Cross-Attention mechanism**:

$$\mathbf{g} = \text{Sigmoid}\left( \mathbf{W}_g [\mathbf{h}_u \,\|\, \mathbf{v}_{\text{doc}}] + \mathbf{b}_g \right) \in \mathbb{R}^D$$

$$\mathbf{z}_{\text{fusion}} = \mathbf{g} \odot \mathbf{h}_u + (1 - \mathbf{g}) \odot \mathbf{v}_{\text{doc}}$$

$$\mathbf{z}_{\text{final}} = \left[ \mathbf{z}_{\text{fusion}} \,\|\, \mathbf{t}_{\text{tab}} \right] \in \mathbb{R}^{2D}$$

$$\hat{y} = \text{Sigmoid}\left( \text{MLP}(\mathbf{z}_{\text{final}}) \right) \in [0, 1]$$

---

## 2. Constructed Engineering Scenario

### The \$14.23M Multi-State Synthetic Identity Syndicate Breach

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #FIN-FRAUD-9901
SEVERITY: P1 (Catastrophic Enterprise Fraud Outage)
SYSTEM: Global Neo-Bank Digital Onboarding & Real-Time Lending Stack
DATE: October 08, 2024
FINANCIAL LOSS: $14,230,000 in uncollateralized loan bust-outs across 10,400 accounts
================================================================================
```

#### Incident Timeline
- **T-00:00 (Sep 01 - Sep 30):** An organized cybercrime syndicate registers 10,400 synthetic user accounts over 30 days.
  - The syndicate uses high-quality digitally generated fake driver's licenses with altered portrait photographs.
  - Each account uses an emulator to cycle device fingerprints, but clusters of 5 to 20 accounts share recurring hardware canvas hashes and subnet routing IPs.
- **T+30:00 (Oct 01, 00:00 UTC):** The standalone KYC vision vendor verifies 99.1% of the submitted identity documents as authentic.
- **T+35:00 (Oct 05, 12:00 UTC):** The standalone tabular transaction model (GBDT) evaluates each account. Because accounts established 30 days of clean, low-velocity utility payments, credit lines are automatically expanded from \$500 to \$5,000 per user.
- **T+38:00 (Oct 08, 02:00 - 05:00 UTC):** Coordinated bust-out: all 10,400 accounts simultaneously execute maximum instant balance transfers, draining **\$14,230,000** into crypto-offramps within a 3-hour window.
- **T+42:00 (Oct 08, 09:00 UTC):** Risk Operations identifies that 10,400 accounts are completely unresponsive. Chargebacks mount; credit facilities are frozen.

**Step 1: Separate models approve the coordinated inputs**

```mermaid
sequenceDiagram
    participant Ring as Synthetic crime ring
    participant Models as Isolated KYC and tabular GBDT

    Ring->>Models: Upload 10,400 altered IDs
    Note over Models: Vision evaluates images alone and passes with confidence 0.98
    Ring->>Models: Send 30 days of clean micro-transfers
    Note over Models: Tabular model evaluates accounts alone and passes with score 0.02
```

**Step 2: Trace credit expansion to the loss**

```mermaid
sequenceDiagram
    participant GBDT as Tabular GBDT
    participant Bank as Core banking payout engine
    participant Ring as Synthetic crime ring

    GBDT-->>Bank: Raise credit lines to $5,000 per account
    Ring->>Bank: Send simultaneous $5,000 bust-out transfers
    Bank->>Bank: Disburse $14,230,000 in instant capital
    Note over Bank: No graph correlation at ingestion causes the loss
```

#### Root Cause Analysis
1. **Siloed Ingestion Architecture:** The vision KYC model and tabular transaction scoring operated on disconnected databases. The vision model had zero access to device graphs; the tabular model had zero access to document tamper embeddings.
2. **Failure to Model Relational Topology:** Although the IDs appeared valid in isolation, **10,400 accounts were interconnected via 420 dense relational cliques** in the hardware device and IP graph. A 2-hop relational graph attention layer would have detected that every applicant was connected to accounts sharing identical device canvas hashes.
3. **Absence of Gated Multimodal Fusion:** The banking engine evaluated rules via additive boolean thresholds ($\text{Score} = \text{KYC\_Pass} \wedge \text{Tabular\_Pass}$) rather than learning a joint cross-attention representation where relational risk dynamically downweights visual verification confidence.

#### Architecture Remediation
- Deployed the **Unified Graph-ViT Capstone Architecture**: integrated document Vision Transformers directly with a real-time Multi-Relational Graph Attention Network (RGAT).
- Engineered the Gated Cross-Attention Fusion Head: if an applicant's graph neighborhood exhibits high ring density ($\mathbf{h}_u$ anomaly), the gating vector $\mathbf{g} \to 1.0$, completely discounting the clean document score.
- Benchmarked live inference latency: optimized sparse SpMM and ViT patch projections to execute the full multimodal forward pass in **$34.2\text{ ms}$** (well below the $50\text{ ms}$ SLA ceiling).

---

## Build it step by step

Below is the complete, self-contained, production-grade PyTorch Capstone implementation. It contains:
1. **Document Verification Vision Transformer (ViT-Tiny)** extracting document authenticity vectors.
2. **Multi-Relational Graph Attention Network (RGAT Layer)** operating on heterogeneous edge relations.
3. **Gated Multimodal Fusion Head & Calibrated Risk Predictor**.
4. **Meaningful Training, Held-Out Calibration & Disaggregated Latency Benchmark** training on correlated multimodal fraud signals, evaluating ROC-AUC, PR-AUC, Brier score, and ECE on a held-out test split, and separating batch throughput from individual P50/P95/P99 request latency.

```python
"""
CAPSTONE: Multi-Relational Fraud Ring GAT & Document ViT Classifier.
A unified multimodal deep learning architecture for enterprise FinTech defense.
Zero external library dependencies (pure PyTorch implementation).
"""

import math
import time
from typing import Dict, List, Tuple, Optional
import torch
import torch.nn as nn
import torch.nn.functional as F


# ============================================================================
# 1. Document Verification Vision Transformer (ViT Core)
# ============================================================================

class DocumentViT(nn.Module):
    """
    Vision Transformer designed to extract digital forgery artifacts from KYC documents.
    Image (B, 3, 224, 224) -> Normalized Document Embedding v_doc (B, embed_dim).
    """
    def __init__(
        self,
        img_size: int = 224,
        patch_size: int = 16,
        in_channels: int = 3,
        embed_dim: int = 64,
        depth: int = 4,
        num_heads: int = 4
    ) -> None:
        super().__init__()
        assert img_size % patch_size == 0
        self.num_patches = (img_size // patch_size) ** 2
        self.embed_dim = embed_dim

        # 1. Patch Projection (Conv2d formulation)
        self.patch_proj = nn.Conv2d(
            in_channels, embed_dim,
            kernel_size=patch_size, stride=patch_size
        )
        # 2. Learnable [CLS] token and 1D Position Embeddings
        self.cls_token = nn.Parameter(torch.randn(1, 1, embed_dim) * 0.02)
        self.pos_embed = nn.Parameter(torch.randn(1, self.num_patches + 1, embed_dim) * 0.02)
        
        # 3. Stacked Pre-LN Transformer Blocks
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=embed_dim,
            nhead=num_heads,
            dim_feedforward=embed_dim * 4,
            dropout=0.0,
            activation="gelu",
            batch_first=True,
            norm_first=True
        )
        self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=depth)
        self.norm = nn.LayerNorm(embed_dim)

    def forward(self, images: torch.Tensor) -> torch.Tensor:
        B = images.shape[0]
        # (B, C, H, W) -> (B, embed_dim, grid, grid) -> (B, num_patches, embed_dim)
        patches = self.patch_proj(images).flatten(2).transpose(1, 2)
        
        # Prepend [CLS] token and add position embeddings
        cls_tokens = self.cls_token.expand(B, -1, -1)
        tokens = torch.cat([cls_tokens, patches], dim=1) + self.pos_embed
        
        # Forward through Transformer Encoder
        out = self.transformer(tokens)
        
        # Extract [CLS] token representation and L2-normalize
        v_doc = self.norm(out[:, 0])
        return F.normalize(v_doc, p=2, dim=-1)


# ============================================================================
# 2. Multi-Relational Graph Attention Network (RGAT)
# ============================================================================

class MultiRelationalGATLayer(nn.Module):
    """
    Relational Graph Attention Network (RGAT) Layer.
    Computes relation-specific attention coefficients across heterogeneous edge types:
    e_ij^r = LeakyReLU( a_r^T [ W_r h_i || W_r h_j ] )
    """
    def __init__(
        self,
        in_dim: int,
        out_dim: int,
        num_relations: int = 3,
        negative_slope: float = 0.2
    ) -> None:
        super().__init__()
        self.in_dim = in_dim
        self.out_dim = out_dim
        self.num_relations = num_relations
        self.negative_slope = negative_slope

        # Relation-specific weight matrices W_r
        self.w_rel = nn.Parameter(torch.empty(num_relations, in_dim, out_dim))
        
        # Relation-specific attention vectors a_r = [a_src || a_dst] of shape (num_relations, 2 * out_dim)
        self.a_src = nn.Parameter(torch.empty(num_relations, out_dim))
        self.a_dst = nn.Parameter(torch.empty(num_relations, out_dim))
        
        self.bias = nn.Parameter(torch.zeros(out_dim))
        self.reset_parameters()

    def reset_parameters(self) -> None:
        nn.init.xavier_uniform_(self.w_rel)
        nn.init.xavier_uniform_(self.a_src)
        nn.init.xavier_uniform_(self.a_dst)

    def forward(
        self,
        h: torch.Tensor,
        edge_index: torch.Tensor,
        edge_type: torch.Tensor
    ) -> torch.Tensor:
        """
        Args:
            h: Node representations (N, in_dim).
            edge_index: Graph edge tensor (2, M) where [0] is src, [1] is dst.
            edge_type: LongTensor of shape (M,) denoting relation index r in {0..num_relations-1}.
        Returns:
            Updated node representations (N, out_dim).
        """
        num_nodes = h.shape[0]
        num_edges = edge_index.shape[1]
        src_idx, dst_idx = edge_index[0], edge_index[1]

        # 1. Compute relation-projected representations for each edge
        # Gather relation matrices for each edge: (M, in_dim, out_dim)
        w_edges = self.w_rel[edge_type]
        
        # Project source and destination nodes along their specific relation:
        # h[src_idx] has shape (M, in_dim) -> unsqueeze to (M, 1, in_dim)
        h_src_proj = torch.bmm(h[src_idx].unsqueeze(1), w_edges).squeeze(1) # (M, out_dim)
        h_dst_proj = torch.bmm(h[dst_idx].unsqueeze(1), w_edges).squeeze(1) # (M, out_dim)

        # 2. Compute Attention Logits:
        # a_src[edge_type] has shape (M, out_dim)
        src_scores = (h_src_proj * self.a_src[edge_type]).sum(dim=-1)
        dst_scores = (h_dst_proj * self.a_dst[edge_type]).sum(dim=-1)
        raw_logits = F.leaky_relu(src_scores + dst_scores, negative_slope=self.negative_slope)

        # 3. Numerically Stable Softmax over incoming neighborhoods
        max_logits = torch.zeros(num_nodes, dtype=h.dtype, device=h.device).fill_(float('-inf'))
        max_logits.scatter_reduce_(0, dst_idx, raw_logits, reduce="amax", include_self=False)
        stabilized = raw_logits - max_logits[dst_idx]
        exp_logits = torch.exp(stabilized)

        sum_exp = torch.zeros(num_nodes, dtype=h.dtype, device=h.device)
        sum_exp.scatter_reduce_(0, dst_idx, exp_logits, reduce="sum", include_self=False)
        alpha = exp_logits / torch.clamp(sum_exp[dst_idx], min=1e-12) # (M,)

        # 4. Message aggregation: alpha * h_src_proj
        messages = h_src_proj * alpha.unsqueeze(-1) # (M, out_dim)
        out = torch.zeros(num_nodes, self.out_dim, dtype=h.dtype, device=h.device)
        out.scatter_reduce_(0, dst_idx.unsqueeze(-1).expand(-1, self.out_dim), messages, reduce="sum", include_self=False)

        # Add bias and non-linearity
        return F.relu(out + self.bias)


# ============================================================================
# 3. Gated Multimodal Cross-Attention Fusion & Risk Head
# ============================================================================

class MultimodalRiskFusionHead(nn.Module):
    """
    Gated Fusion mechanism combining:
    - v_doc in R^D (Vision KYC Inspector)
    - h_graph in R^D (RGAT Ring Detector)
    - t_tab in R^D (Account Telemetry Tokenizer)
    """
    def __init__(self, embed_dim: int = 64) -> None:
        super().__init__()
        self.norm_doc = nn.LayerNorm(embed_dim)
        self.norm_graph = nn.LayerNorm(embed_dim)

        # Gating network: computes weight g in [0, 1] balancing graph vs document signals
        self.gate_net = nn.Sequential(
            nn.Linear(embed_dim * 2, embed_dim),
            nn.ReLU(),
            nn.Linear(embed_dim, embed_dim),
            nn.Sigmoid()
        )
        
        # Risk Prediction MLP
        self.classifier = nn.Sequential(
            nn.Linear(embed_dim * 2, embed_dim),
            nn.LayerNorm(embed_dim),
            nn.ReLU(),
            nn.Dropout(0.1),
            nn.Linear(embed_dim, 1)
        )

    def forward(
        self,
        v_doc: torch.Tensor,
        h_graph: torch.Tensor,
        t_tab: torch.Tensor
    ) -> torch.Tensor:
        """
        Args:
            v_doc: Document visual embedding (B, embed_dim).
            h_graph: Graph topological embedding (B, embed_dim).
            t_tab: Tabular account telemetry (B, embed_dim).
        Returns:
            Unnormalized fraud risk logits (B, 1).
        """
        v_doc_norm = self.norm_doc(v_doc)
        h_graph_norm = self.norm_graph(h_graph)

        # Gated fusion of LayerNorm-aligned graph and document embeddings
        gate = self.gate_net(torch.cat([h_graph_norm, v_doc_norm], dim=-1)) # (B, embed_dim)
        fused_vis_graph = gate * h_graph_norm + (1.0 - gate) * v_doc_norm
        
        # Combine with tabular telemetry
        joint_state = torch.cat([fused_vis_graph, t_tab], dim=-1) # (B, 2 * embed_dim)
        logits = self.classifier(joint_state)
        return logits


# ============================================================================
# 4. End-to-End Capstone Model
# ============================================================================

class UnifiedFraudDetectionSystem(nn.Module):
    """
    Full Multimodal FinTech Defense System unifying Vision Transformer (ViT),
    Multi-Relational Graph Attention Network (RGAT), and Tabular Embeddings.
    """
    def __init__(
        self,
        embed_dim: int = 64,
        num_node_types: int = 4,
        num_relations: int = 3,
        num_tab_features: int = 5
    ) -> None:
        super().__init__()
        self.embed_dim = embed_dim
        
        # 1. Vision KYC Backbone
        self.vit = DocumentViT(img_size=224, patch_size=16, embed_dim=embed_dim, depth=3, num_heads=4)
        
        # 2. Graph RGAT Backbone (2 Layers)
        self.node_embed = nn.Embedding(num_node_types, embed_dim)
        self.rgat1 = MultiRelationalGATLayer(embed_dim, embed_dim, num_relations=num_relations)
        self.rgat2 = MultiRelationalGATLayer(embed_dim, embed_dim, num_relations=num_relations)
        
        # 3. Tabular Feature Tokenizer
        self.tab_proj = nn.Linear(num_tab_features, embed_dim)
        
        # 4. Multimodal Fusion & Risk Head
        self.fusion = MultimodalRiskFusionHead(embed_dim=embed_dim)

    def forward_logits(
        self,
        doc_images: torch.Tensor,
        target_node_ids: torch.Tensor,
        node_type_ids: torch.Tensor,
        edge_index: torch.Tensor,
        edge_type: torch.Tensor,
        tabular_feats: torch.Tensor
    ) -> torch.Tensor:
        """
        Executes end-to-end multimodal forward pass and returns raw risk logits.
        """
        # 1. Document Vision Inspection: (B, D)
        v_doc = self.vit(doc_images)
        
        # 2. Multi-Relational Graph Propagation
        h = self.node_embed(node_type_ids)
        h = self.rgat1(h, edge_index, edge_type)
        h = self.rgat2(h, edge_index, edge_type)
        h_target = h[target_node_ids] # Extract embeddings for batch applicant accounts (B, D)
        
        # 3. Tabular Account Telemetry Projection: (B, D)
        t_tab = F.relu(self.tab_proj(tabular_feats))
        
        # 4. Gated Multimodal Risk Prediction
        return self.fusion(v_doc, h_target, t_tab)

    def forward(
        self,
        doc_images: torch.Tensor,
        target_node_ids: torch.Tensor,
        node_type_ids: torch.Tensor,
        edge_index: torch.Tensor,
        edge_type: torch.Tensor,
        tabular_feats: torch.Tensor
    ) -> torch.Tensor:
        """
        Executes real-time end-to-end multimodal inference and returns probabilities in [0, 1].
        """
        return torch.sigmoid(
            self.forward_logits(
                doc_images, target_node_ids, node_type_ids, edge_index, edge_type, tabular_feats
            )
        )


# ============================================================================
# 5. Meaningful Multimodal Dataset Generator (Inductive Point-in-Time Splits)
# ============================================================================

def generate_synthetic_fintech_split(
    num_users: int = 128,
    fraud_rate: float = 0.25,
    seed: int = 1337
) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
    """
    Generates an isolated inductive split (no cross-split edge or label leakage)
    where fraud labels correlate with all three modalities:
      1. Document ViT: tampered KYC images contain localized splice artifacts.
      2. Relational Graph: fraud rings share a small pool of fraud devices/IPs
         and form circular transfer cliques.
      3. Tabular Telemetry: higher velocity, newer account age, higher loan ratio.
    """
    gen = torch.Generator().manual_seed(seed)
    labels = (torch.rand(num_users, 1, generator=gen) < fraud_rate).float()
    is_fraud = labels.squeeze(-1) > 0.5

    # 1. Document images (224x224x3) with realistic noise + localized tamper artifacts for fraud
    doc_images = torch.randn(num_users, 3, 224, 224, generator=gen) * 0.25
    for u in range(num_users):
        if is_fraud[u]:
            # Spliced portrait / altered font block in top-left & bottom-right patches
            doc_images[u, 0, 16:48, 16:48] += 1.6
            doc_images[u, 2, 160:192, 160:192] -= 1.6
        else:
            # Smooth benign watermark band
            doc_images[u, 1, 80:112, 80:112] += 0.5

    # 2. Construct isolated split graph: users + shared devices + IPs
    num_fraud_devices = 2
    num_clean_devices = max(8, num_users // 4)
    num_fraud_ips = 2
    num_clean_ips = max(6, num_users // 6)
    total_nodes = num_users + num_fraud_devices + num_clean_devices + num_fraud_ips + num_clean_ips

    node_types = torch.zeros(total_nodes, dtype=torch.long)
    dev_start = num_users
    ip_start = dev_start + num_fraud_devices + num_clean_devices
    node_types[dev_start:ip_start] = 1  # Devices
    node_types[ip_start:] = 2           # IPs

    edges: List[Tuple[int, int]] = []
    edge_types: List[int] = []
    fraud_indices = torch.nonzero(is_fraud, as_tuple=False).squeeze(-1).tolist()
    clean_indices = torch.nonzero(~is_fraud, as_tuple=False).squeeze(-1).tolist()

    for u in range(num_users):
        if is_fraud[u]:
            d = dev_start + (u % num_fraud_devices)
            ip = ip_start + (u % num_fraud_ips)
        else:
            d = dev_start + num_fraud_devices + (u % num_clean_devices)
            ip = ip_start + num_fraud_ips + (u % num_clean_ips)

        # Relation 0: SharesDevice (bidirectional)
        edges.extend([(u, d), (d, u)])
        edge_types.extend([0, 0])

        # Relation 1: AssociatedIP (bidirectional)
        edges.extend([(u, ip), (ip, u)])
        edge_types.extend([1, 1])

    # Relation 2: TransfersTo (fraud rings form circular cliques; clean users transfer to peers)
    for idx, u in enumerate(fraud_indices):
        if len(fraud_indices) > 1:
            nxt = fraud_indices[(idx + 1) % len(fraud_indices)]
            edges.append((u, nxt))
            edge_types.append(2)
    for idx, u in enumerate(clean_indices):
        if len(clean_indices) > 1:
            nxt = clean_indices[(idx + 1) % len(clean_indices)]
            edges.append((u, nxt))
            edge_types.append(2)

    edge_index = torch.tensor(edges, dtype=torch.long).T
    edge_type = torch.tensor(edge_types, dtype=torch.long)
    target_nodes = torch.arange(num_users, dtype=torch.long)

    # 3. Tabular features: (AccountAge, Balance, TxVelocity, CreditScore, LoanRatio)
    tab_feats = torch.randn(num_users, 5, generator=gen) * 0.6
    fraud_shift = torch.tensor([-1.1, -0.5, 1.4, -0.8, 1.3])
    clean_shift = torch.tensor([0.5, 0.3, -0.4, 0.4, -0.4])
    tab_feats[is_fraud] += fraud_shift
    tab_feats[~is_fraud] += clean_shift

    return doc_images, target_nodes, node_types, edge_index, edge_type, tab_feats, labels


# ============================================================================
# 6. Discrimination & Calibration Metrics (Pure PyTorch)
# ============================================================================

def compute_roc_auc(y_true: torch.Tensor, y_prob: torch.Tensor) -> float:
    """Computes exact ROC-AUC via trapezoidal integration over sorted scores."""
    y_t = y_true.reshape(-1)
    y_p = y_prob.reshape(-1)
    pos_total = float((y_t == 1).sum().item())
    neg_total = float((y_t == 0).sum().item())
    if pos_total == 0.0 or neg_total == 0.0:
        return 0.5

    order = torch.argsort(y_p, descending=True)
    y_sorted = y_t[order]
    tps = torch.cumsum(y_sorted, dim=0)
    fps = torch.cumsum(1.0 - y_sorted, dim=0)

    tpr = torch.cat([torch.tensor([0.0]), tps / pos_total])
    fpr = torch.cat([torch.tensor([0.0]), fps / neg_total])
    return float(torch.trapezoid(tpr, fpr).item())


def compute_pr_auc(y_true: torch.Tensor, y_prob: torch.Tensor) -> float:
    """Computes Average Precision (step-wise PR-AUC) on sorted predictions."""
    y_t = y_true.reshape(-1)
    y_p = y_prob.reshape(-1)
    pos_total = float((y_t == 1).sum().item())
    if pos_total == 0.0:
        return 0.0

    order = torch.argsort(y_p, descending=True)
    y_sorted = y_t[order]
    tps = torch.cumsum(y_sorted, dim=0)
    ranks = torch.arange(1, y_sorted.numel() + 1, dtype=torch.float32)
    precisions = tps / ranks
    return float(((precisions * y_sorted).sum() / pos_total).item())


def compute_brier_score(y_true: torch.Tensor, y_prob: torch.Tensor) -> float:
    """Computes Brier score: mean squared error of predicted probabilities."""
    return float(torch.mean((y_prob.reshape(-1) - y_true.reshape(-1)) ** 2).item())


def compute_ece(y_true: torch.Tensor, y_prob: torch.Tensor, n_bins: int = 10) -> float:
    """Computes Expected Calibration Error (ECE) across uniform probability bins."""
    y_t = y_true.reshape(-1)
    y_p = y_prob.reshape(-1)
    bin_boundaries = torch.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = float(y_t.numel())

    for i in range(n_bins):
        lo, hi = bin_boundaries[i], bin_boundaries[i + 1]
        in_bin = (y_p >= lo) & (y_p <= hi if i == n_bins - 1 else y_p < hi)
        count = int(in_bin.sum().item())
        if count > 0:
            avg_conf = float(y_p[in_bin].mean().item())
            avg_acc = float(y_t[in_bin].mean().item())
            ece += (count / n) * abs(avg_acc - avg_conf)
    return ece


def percentile(values: List[float], q: float) -> float:
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(math.ceil((q / 100.0) * len(ordered))) - 1))
    return ordered[idx]


# ============================================================================
# 7. Training, Held-Out Evaluation & Disaggregated Latency Benchmark
# ============================================================================

def run_capstone_verification() -> None:
    print("[*] ====================================================================")
    print("[*] CAPSTONE: MULTIMODAL FRAUD GRAPH & DOCUMENT ViT TRAINING & AUDIT")
    print("[*] ====================================================================")
    torch.manual_seed(1337)
    embed_dim = 64

    # 1. Generate chronological/inductive Train, Validation, and Held-Out Test splits
    train_data = generate_synthetic_fintech_split(num_users=128, fraud_rate=0.25, seed=101)
    val_data = generate_synthetic_fintech_split(num_users=64, fraud_rate=0.25, seed=202)
    test_data = generate_synthetic_fintech_split(num_users=96, fraud_rate=0.25, seed=303)

    system = UnifiedFraudDetectionSystem(
        embed_dim=embed_dim,
        num_node_types=3,
        num_relations=3,
        num_tab_features=5
    )

    optimizer = torch.optim.AdamW(system.parameters(), lr=3e-3, weight_decay=1e-4)
    criterion = nn.BCEWithLogitsLoss()

    # 2. Train on labeled training split & monitor held-out validation split
    tr_imgs, tr_targets, tr_ntypes, tr_eidx, tr_etype, tr_tab, tr_labels = train_data
    va_imgs, va_targets, va_ntypes, va_eidx, va_etype, va_tab, va_labels = val_data

    print("[+] Training UnifiedFraudDetectionSystem on 128 labeled onboarding requests...")
    for epoch in range(1, 19):
        system.train()
        optimizer.zero_grad()
        logits = system.forward_logits(tr_imgs, tr_targets, tr_ntypes, tr_eidx, tr_etype, tr_tab)
        loss = criterion(logits, tr_labels)
        loss.backward()
        optimizer.step()

        if epoch % 6 == 0:
            system.eval()
            with torch.no_grad():
                val_probs = system(va_imgs, va_targets, va_ntypes, va_eidx, va_etype, va_tab)
                val_pr_auc = compute_pr_auc(va_labels, val_probs)
            print(f"    Epoch {epoch:2d} | Train BCE: {loss.item():.4f} | Val PR-AUC: {val_pr_auc:.4f}")

    # 3. Held-Out Test Evaluation: Discrimination & Probability Calibration
    system.eval()
    te_imgs, te_targets, te_ntypes, te_eidx, te_etype, te_tab, te_labels = test_data
    with torch.no_grad():
        test_probs = system(te_imgs, te_targets, te_ntypes, te_eidx, te_etype, te_tab)

    assert test_probs.shape == (te_targets.shape[0], 1)
    assert not torch.isnan(test_probs).any(), "NaN found in output probabilities!"
    assert torch.all(test_probs >= 0.0) and torch.all(test_probs <= 1.0)

    roc_auc = compute_roc_auc(te_labels, test_probs)
    pr_auc = compute_pr_auc(te_labels, test_probs)
    brier = compute_brier_score(te_labels, test_probs)
    ece = compute_ece(te_labels, test_probs, n_bins=10)

    print("\n--- Held-Out Test Discrimination & Calibration Audit (N=96) ---")
    print(f"[+] Held-Out ROC-AUC:     {roc_auc:.4f} (Random baseline: 0.5000)")
    print(f"[+] Held-Out PR-AUC:      {pr_auc:.4f} (Positive base rate: {te_labels.mean().item():.4f})")
    print(f"[+] Held-Out Brier Score: {brier:.4f} (Lower is better)")
    print(f"[+] Held-Out ECE (10-bin):{ece:.4f} (Lower is better)")

    assert roc_auc >= 0.85, f"Held-out ROC-AUC too low: {roc_auc:.4f}"
    assert pr_auc >= 0.70, f"Held-out PR-AUC too low: {pr_auc:.4f}"
    assert brier <= 0.18, f"Held-out Brier score poorly calibrated: {brier:.4f}"

    # 4. Disaggregated Latency & Throughput Benchmark
    #    Distinguish:
    #      - Batch processing time vs throughput (req/s)
    #      - Individual request latency (batch_size=1): model inference time vs complete request time
    #      - Queue waiting time + model inference time = complete request processing time
    batch_size = 16
    b_imgs = te_imgs[:batch_size]
    b_targets = te_targets[:batch_size]
    b_tab = te_tab[:batch_size]

    with torch.no_grad():
        for _ in range(3):
            _ = system(b_imgs, b_targets, te_ntypes, te_eidx, te_etype, b_tab)

        batch_times_ms: List[float] = []
        for _ in range(10):
            t0 = time.perf_counter()
            _ = system(b_imgs, b_targets, te_ntypes, te_eidx, te_etype, b_tab)
            batch_times_ms.append((time.perf_counter() - t0) * 1000.0)

    avg_batch_ms = sum(batch_times_ms) / len(batch_times_ms)
    throughput_rps = batch_size / (avg_batch_ms / 1000.0)
    amortized_per_item_ms = avg_batch_ms / batch_size

    # Measure individual request latency (batch_size=1) across 30 requests
    single_img = te_imgs[:1]
    single_target = torch.tensor([0], dtype=torch.long)
    single_tab = te_tab[:1]
    # Bounded 1-hop ego-graph slice for a single applicant
    ego_mask = (te_eidx[0] == 0) | (te_eidx[1] == 0)
    ego_eidx = te_eidx[:, ego_mask]
    ego_etype = te_etype[ego_mask]

    model_infer_ms: List[float] = []
    queue_wait_ms: List[float] = []
    complete_req_ms: List[float] = []

    with torch.no_grad():
        _ = system(single_img, single_target, te_ntypes, ego_eidx, ego_etype, single_tab)
        for idx in range(30):
            # Simulated request arrival / queue waiting time (e.g., 0.5-2.5 ms jitter)
            t_enqueue = time.perf_counter()
            simulated_queue_delay = 0.0005 + (idx % 5) * 0.0004
            time.sleep(simulated_queue_delay)
            t_dequeue = time.perf_counter()

            # Feature & subgraph extraction + model inference + decision postprocessing
            t_infer_start = time.perf_counter()
            prob = system(single_img, single_target, te_ntypes, ego_eidx, ego_etype, single_tab)
            _ = "REJECT" if prob.item() > 0.5 else "APPROVE"
            t_done = time.perf_counter()

            q_ms = (t_dequeue - t_enqueue) * 1000.0
            inf_ms = (t_done - t_infer_start) * 1000.0
            total_ms = (t_done - t_enqueue) * 1000.0

            queue_wait_ms.append(q_ms)
            model_infer_ms.append(inf_ms)
            complete_req_ms.append(total_ms)

    print("\n--- Disaggregated Latency & Throughput Audit ---")
    print(f"[+] Batch Processing Time (B={batch_size}): avg={avg_batch_ms:.2f} ms | Throughput={throughput_rps:.1f} req/s")
    print(f"    (Note: batch_time/B = {amortized_per_item_ms:.2f} ms is amortized compute, NOT individual request latency.)")
    print(f"[+] Individual Request Model Inference Time (B=1, bounded ego-graph):")
    print(f"    P50={percentile(model_infer_ms, 50):.2f} ms | P95={percentile(model_infer_ms, 95):.2f} ms | P99={percentile(model_infer_ms, 99):.2f} ms")
    print(f"[+] Queue Waiting Time (simulated): P50={percentile(queue_wait_ms, 50):.2f} ms | P99={percentile(queue_wait_ms, 99):.2f} ms")
    print(f"[+] Complete Request Processing Time (Queue + Inference + Decision):")
    print(f"    P50={percentile(complete_req_ms, 50):.2f} ms | P95={percentile(complete_req_ms, 95):.2f} ms | P99={percentile(complete_req_ms, 99):.2f} ms")
    print("    (Production SLA target: < 50 ms P99 on GPU/TensorRT with cached ViT embeddings.)")

    print("\n[*] ====================================================================")
    print("[*] CAPSTONE VERIFICATION COMPLETED: ALL CHECKS PASSED.")
    print("[*] ====================================================================")


if __name__ == "__main__":
    run_capstone_verification()
```

### 3.1 Latency & Throughput Terminology: Avoiding Benchmark Misdirection

Dividing batch processing time by batch size (`batch_time / B`) measures **amortized per-item compute time** (the inverse of throughput), **not** the latency experienced by a single user. In production, a single applicant in a batch of 16 still waits for the entire batch to finish—plus any time spent waiting for the batch to form.

| Metric | Definition | Why It Matters |
|---|---|---|
| **Batch processing time** | Wall-clock time to execute a forward pass on $B$ items together | Determines GPU/CPU utilization and dynamic-batching efficiency |
| **Throughput (req/s)** | $B / T_{\text{batch}}$ (or concurrent completions per second) | Measures cluster capacity and cost per million transactions |
| **Individual request latency** | End-to-end time for a single request ($B=1$ or tagged request) | Reflects actual user-facing responsiveness |
| **P50 / P95 / P99 latency** | 50th, 95th, and 99th percentile of individual request latency | Captures tail spikes caused by GC, hub nodes, or thread contention |
| **Queue waiting time** | Time a request sits in the ingress or batching queue before execution | Dominates tail latency during traffic bursts or dynamic-batching timeouts |
| **Model inference time** | Pure `forward()` execution time on prepared tensors | Isolates ViT + RGAT + Fusion compute cost |
| **Complete request processing time** | `Queue wait + ego-graph/feature prep + model inference + decision` | The true number compared against the $< 50\text{ ms}$ P99 SLA |

---

## Common mistakes and debugging

> [!pitfall]
> **Randomly splitting transactions across time or training without modality dropout destroys production fraud performance.** Random splits leak future fraud ring edges into training neighborhoods, while omitting modality dropout causes the gated fusion head to over-rely on one modality ("lazy modality") or crash when KYC images are missing.

### 4.1 Modality Dominance Collapse
- **Antipattern:** Training the joint multimodal network end-to-end from scratch without gradient balancing.
- **Root Cause:** The tabular network and ViT converge in dozens of epochs, while the multi-relational graph attention network requires hundreds of iterations to structure sparse edge weights. The gating network locks $\mathbf{g} \to 0$ early in training, permanently starving the RGAT of gradients.
- **Production Fix:** **Two-Stage Staged Pretraining**: Pretrain the Document ViT and the RGAT backbone independently with contrastive or self-supervised objectives, then freeze or fine-tune with a reduced learning rate ($0.1\times$) during multimodal fusion training.

### 4.2 Dynamic Cold-Start Graph Disconnection
- **Antipattern:** An onboarding applicant is a completely new user with zero prior transactions; hence, node $u_{\text{new}}$ is completely isolated in the graph ($d_u = 0$).
- **Root Cause:** The RGAT layer computes $\sum_{j \in \emptyset} \alpha_{ij} \mathbf{h}_j = \mathbf{0}$, causing zero-vector representation that corrupts the fusion layer.
- **Production Fix:** Initialize cold-start accounts with virtual edges connecting to their declared device fingerprint and IP subnet nodes, and incorporate self-loops so that node $u$'s state default-updates to its projected tabular features.

### 4.3 High-Degree Device Hub Saturation
- **Antipattern:** Commercial VPN exit nodes or public library terminals act as massive hubs connected to 500,000 distinct user accounts.
- **Root Cause:** In the RGAT layer, the softmax denominator $\sum_{k \in \mathcal{N}(i)} \exp(e_{ik})$ sums over 500,000 edges, diluting attention coefficients to $\alpha < 10^{-6}$ and causing GPU memory exhaustion.
- **Production Fix:** Apply **Degree-Thresholded Neighborhood Sampling**: cap relational neighbors at $S_r = 15$ for public infrastructure nodes, or prune high-degree hub nodes into dedicated virtual relation categories.

---

## Check your understanding

### Practical Exercises & Self-Assessment Drills

### Drill 1: Manual Step-by-Step Multi-Relational Attention Calculation
Consider a target user node $u_1$ connected to two neighbors via distinct relations:
- Neighbor $d_1$ (Device node) connected via relation $r = 0$ (`SharesDevice`).
- Neighbor $u_2$ (User node) connected via relation $r = 1$ (`TransfersTo`).

Assume:
- Input representations: $\mathbf{h}_{u_1} = [1, 0]^T, \, \mathbf{h}_{d_1} = [0, 1]^T, \, \mathbf{h}_{u_2} = [1, 1]^T$.
- Relation projection matrices $\mathbf{W}_0, \mathbf{W}_1 \in \mathbb{R}^{2 \times 2}$:
  $$\mathbf{W}_0 = \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix} (\text{Identity}), \quad \mathbf{W}_1 = \begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix} (\text{Swap})$$
- Relation attention vectors:
  $$\mathbf{a}_0 = [\mathbf{a}_{\text{src}}^0 \,\|\, \mathbf{a}_{\text{dst}}^0] = [1, 0, \, 1, 0]^T, \quad \mathbf{a}_1 = [\mathbf{a}_{\text{src}}^1 \,\|\, \mathbf{a}_{\text{dst}}^1] = [0, 1, \, 0, 1]^T$$
- Non-linearity: LeakyReLU with $\alpha = 0.2$.

1. Compute projected representations for each edge.
2. Compute raw attention logits $e_{d_1 \to u_1}^0$ and $e_{u_2 \to u_1}^1$.
3. Compute normalized attention coefficients $\alpha_{d_1 \to u_1}^0$ and $\alpha_{u_2 \to u_1}^1$.

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: Compute Projected Representations**
- **Edge 1: $d_1 \to u_1$ (Relation 0: Identity):**
  $$\mathbf{W}_0 \mathbf{h}_{d_1} = \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix} \begin{bmatrix} 0 \\ 1 \end{bmatrix} = \begin{bmatrix} 0 \\ 1 \end{bmatrix} (\text{source})$$
  $$\mathbf{W}_0 \mathbf{h}_{u_1} = \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix} \begin{bmatrix} 1 \\ 0 \end{bmatrix} = \begin{bmatrix} 1 \\ 0 \end{bmatrix} (\text{target})$$

- **Edge 2: $u_2 \to u_1$ (Relation 1: Swap):**
  $$\mathbf{W}_1 \mathbf{h}_{u_2} = \begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix} \begin{bmatrix} 1 \\ 1 \end{bmatrix} = \begin{bmatrix} 1 \\ 1 \end{bmatrix} (\text{source})$$
  $$\mathbf{W}_1 \mathbf{h}_{u_1} = \begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix} \begin{bmatrix} 1 \\ 0 \end{bmatrix} = \begin{bmatrix} 0 \\ 1 \end{bmatrix} (\text{target})$$

**Step 2: Compute Raw Attention Logits**
- **Edge 1 ($d_1 \to u_1$, Relation 0):**
  $$\text{Source score} = \mathbf{a}_{\text{src}}^0 \cdot (\mathbf{W}_0 \mathbf{h}_{d_1}) = \begin{bmatrix} 1 & 0 \end{bmatrix} \begin{bmatrix} 0 \\ 1 \end{bmatrix} = 0$$
  $$\text{Target score} = \mathbf{a}_{\text{dst}}^0 \cdot (\mathbf{W}_0 \mathbf{h}_{u_1}) = \begin{bmatrix} 1 & 0 \end{bmatrix} \begin{bmatrix} 1 \\ 0 \end{bmatrix} = 1$$
  $$e_1 = \text{LeakyReLU}(0 + 1) = \mathbf{1.0}$$

- **Edge 2 ($u_2 \to u_1$, Relation 1):**
  $$\text{Source score} = \mathbf{a}_{\text{src}}^1 \cdot (\mathbf{W}_1 \mathbf{h}_{u_2}) = \begin{bmatrix} 0 & 1 \end{bmatrix} \begin{bmatrix} 1 \\ 1 \end{bmatrix} = 1$$
  $$\text{Target score} = \mathbf{a}_{\text{dst}}^1 \cdot (\mathbf{W}_1 \mathbf{h}_{u_1}) = \begin{bmatrix} 0 & 1 \end{bmatrix} \begin{bmatrix} 0 \\ 1 \end{bmatrix} = 1$$
  $$e_2 = \text{LeakyReLU}(1 + 1) = \mathbf{2.0}$$

**Step 3: Masked Softmax Normalization**
$$\alpha_1 = \frac{\exp(1.0)}{\exp(1.0) + \exp(2.0)} = \frac{2.7183}{2.7183 + 7.3891} = \frac{2.7183}{10.1074} \approx \mathbf{0.2689}$$

$$\alpha_2 = \frac{\exp(2.0)}{\exp(1.0) + \exp(2.0)} = \frac{7.3891}{10.1074} \approx \mathbf{0.7311}$$

**Result:** Edge 2 (`TransfersTo`) receives $73.11\%$ of attention weight; Edge 1 (`SharesDevice`) receives $26.89\%$.
</details>

---

> [!cheatsheet] Capstone Fraud Graph & Document ViT — Master Cheat Sheet
> ### 1. Multimodal Architecture
> - **RGAT Branch:** Relation-specific projections $\mathbf{W}_r$ + edge-masked attention across `TransfersTo`, `SharesDevice`, `SharesIP`.
> - **Document ViT Branch:** Patch embeddings + Pre-LN self-attention over KYC images, with a learned missing-modality token.
> - **Gated Fusion:** $\mathbf{h}_{\text{fused}} = g \cdot \operatorname{LN}(\mathbf{h}_{\text{graph}}) + (1 - g) \cdot \operatorname{LN}(\mathbf{h}_{\text{doc}})$, where $g = \sigma(\mathbf{W}_g[\mathbf{h}_{\text{graph}} \parallel \mathbf{h}_{\text{doc}}])$.
>
> ### 2. Training & Evaluation Hygiene
> - **Temporal Integrity:** Chronological train/val/test splits + point-in-time edge filtering ($t_{\text{edge}} \le T_{\text{tx}}$).
> - **Imbalance & Robustness:** Focal Loss + modality dropout + differential LR (lower LR for pretrained ViT).
>
> ### 3. Production Checklist
> - [ ] Enforce point-in-time temporal edge filtering to prevent future-edge leakage
> - [ ] Apply `LayerNorm` to both $\mathbf{h}_{\text{graph}}$ and $\mathbf{h}_{\text{doc}}$ before gated fusion
> - [ ] Cap RGAT neighbor fanout for $<50\text{ms}$ real-time p99 scoring and evaluate with PR-AUC / Recall@FPR

### Try It Live (Browser Python)

Run this pure-Python simulation of gated multimodal fusion combining an RGAT graph embedding and a Document ViT embedding into a fraud risk probability:

```python
import math

h_graph = [0.8, -0.4]
h_doc = [0.6, 0.9]
w_gate = [1.2, -0.5, 0.8, 0.3]

z_gate = sum(w * x for w, x in zip(w_gate, h_graph + h_doc))
g = 1.0 / (1.0 + math.exp(-z_gate))
h_fused = [g * h_graph[d] + (1.0 - g) * h_doc[d] for d in range(2)]

w_risk = [1.5, -0.8]
risk_prob = 1.0 / (1.0 + math.exp(-(sum(w * h for w, h in zip(w_risk, h_fused)) - 0.2)))
print(f"Gate g={g:.4f} | h_fused={[round(v, 4) for v in h_fused]} | Fraud risk={risk_prob:.4f}")
```

---

## Interview practice

### Scenario Drills

### Question 1: Multimodal Fusion Architectures
**Interviewer:** *"Compare Late Fusion (concatenation before final linear layer) vs. Gated Fusion vs. Cross-Attention Fusion for combining Document Vision tokens with Graph Relational embeddings in fraud detection. Which architecture handles missing modalities best?"*

**Candidate Model Answer:**
"**1. Late Fusion (Simple Concatenation: $\mathbf{z} = [\mathbf{v}_{\text{doc}} \,\|\, \mathbf{h}_{\text{graph}}]$):**
- **Pros:** Minimal computational overhead; simple linear projection.
- **Cons:** Rigid static combination. The network learns fixed global weights for each modality. If a fraudster uploads a perfectly forged clean document ($\mathbf{v}_{\text{doc}} \approx \text{clean}$), the clean document features dilute the positive graph fraud signal $\mathbf{h}_{\text{graph}}$, generating false negatives.

**2. Gated Highway Fusion ($\mathbf{z} = \mathbf{g} \odot \mathbf{h}_{\text{graph}} + (1 - \mathbf{g}) \odot \mathbf{v}_{\text{doc}}$):**
- **Pros:** Dynamic instance-dependent routing. The gating network $\mathbf{g} = \sigma(\mathbf{W} [\mathbf{h} \,\|\, \mathbf{v}])$ inspects both embeddings: if the graph embedding indicates a 99% probability of ring collusion, the gate saturates to $\mathbf{g} \approx 1.0$, completely suppressing the document signal.
- **Handling Missing Modalities:** Superior. If a document is missing or corrupted (e.g., zero vector $\mathbf{v} = \mathbf{0}$), the gating network automatically routes $100\%$ of attention mass to the graph state.

**3. Cross-Attention Fusion ($\text{Attn}(\mathbf{Q}=\mathbf{h}_{\text{graph}}, \, \mathbf{K}=\mathbf{V}=\mathbf{V}_{\text{doc}})$):**
- **Pros:** Maximum expressive capacity. The graph representation queries individual spatial patch tokens of the document, matching specific transaction anomalies to localized forgery patches.
- **Cons:** Significantly higher computational latency ($\mathcal{O}(N_{\text{patches}} \cdot D)$), making it difficult to maintain $< 50\text{ ms}$ inference SLAs under high QPS. Gated Highway Fusion represents the optimal production sweet spot between latency and dynamic expressiveness."

---

### Question 2: Graph Scalability Under Strict Latency SLAs
**Interviewer:** *"Your multimodal fraud model must score transactions within a strict $50\text{ ms}$ P99 latency SLA at 15,000 QPS. How do you design the graph retrieval, neighbor sampling, and inference caching infrastructure to prevent timeout cascades?"*

**Candidate Model Answer:**
"To guarantee $< 50\text{ ms}$ P99 latency across 15,000 QPS:

**1. Subgraph In-Memory Cache (Graph Store):**  
Querying an external disk-backed graph database (e.g., Neo4j) over network RPC adds $20-40\text{ ms}$ of latency, instantly exhausting the SLA budget. We deploy an in-memory distributed graph store (e.g., partitioned RedisGraph or a custom C++ shared-memory CSR adjacency engine) running co-located on the inference cluster nodes. 2-hop ego-nets are fetched in $< 2.5\text{ ms}$.

**2. Bounded Inductive Neighborhood Sampling:**  
We enforce strict sampling ceilings: $S_1 = 15$ for hop 1, and $S_2 = 10$ for hop 2. Total nodes evaluated per inference request are strictly bounded to at most $1 + 15 + 150 = 166$ nodes, eliminating neighbor explosion from viral hubs.

**3. Asynchronous Decoupled Inference & Feature Caching:**  
- **Precomputed Document Embeddings:** Document verification is evaluated once during onboarding; its normalized embedding $\mathbf{v}_{\text{doc}} \in \mathbb{R}^{64}$ is cached in Redis ($< 1\text{ ms}$ key lookup). The ViT forward pass ($18\text{ ms}$) is bypassed entirely during transaction scoring.
- **Dual-Track Execution:** For standard transactions, the graph embedding $\mathbf{h}_u$ is refreshed asynchronously via background streaming graph workers (Kafka + Flink). The real-time inference gateway only executes the lightweight 2-layer RGAT and Gated Fusion head ($< 6.2\text{ ms}$ on GPU via TensorRT), ensuring P99 latency stays well below $15\text{ ms}$."

---

### Question 3: Handling Class Imbalance in FinTech Graph Learning
**Interviewer:** *"In real-world transaction graphs, true fraud accounts represent only $0.05\%$ of all entities ($1 : 2,000$ imbalance). How do you configure loss functions, negative sampling, and decision thresholds to prevent the GNN from trivializing to the majority class?"*

**Candidate Model Answer:**
"**1. Loss Function Formulation (Focal Loss with Class Weighting):**  
Standard Binary Cross-Entropy is overwhelmed by the massive volume of easy-negative legitimate transactions. We implement **Focal Loss** with $\gamma = 2.0$ and positive class weight $\alpha = 0.75$:
$$\mathcal{L}_{\text{Focal}} = -\alpha (1 - p_t)^\gamma \log(p_t)$$
The modulating factor $(1 - p_t)^\gamma$ dynamically suppresses gradients from well-classified clean accounts ($p_t > 0.99$), forcing gradient updates to focus exclusively on hard, ambiguous borderline syndicate accounts.

**2. Topology-Aware Hard Negative Sampling:**  
Instead of training link prediction or edge scoring on uniform random non-edges, we sample **hard negatives**: clean accounts that share an IP or physical device with a known fraudster (1-hop or 2-hop distance). This forces the RGAT attention heads to learn the subtle relational boundary separating innocent co-habitants from actual syndicate conspirators.

**3. Cost-Sensitive Metric Optimization (PR-AUC & Precision@Recall):**  
We strictly prohibit accuracy or ROC-AUC as optimization targets. Models are tuned on **Precision-Recall AUC (PR-AUC)** and evaluated at operational recall operating points: e.g., *'Maximize Precision subject to Recall $\ge 90\%$'*. Decision thresholds are calibrated via cost-benefit utility matrices that weigh the financial cost of a false positive (customer friction / support tickets: $\sim \$20$) against a false negative (unrecovered bust-out loss: $\sim \$5,000$)."

---

### Quick-Fire Interview Questions

> [!interview]
> **Why use relation-specific RGAT instead of homogeneous GAT on a financial fraud graph?**  
> Fraud graphs have heterogeneous node and edge types (`SharesDevice` is homophilic among fraudsters, while `TransfersTo` to legitimate merchants is heterophilic). Relation-specific projections $\mathbf{W}_r$ and attention vectors $\mathbf{a}_r$ allow the model to weigh each edge type appropriately.

> [!interview]
> **How do you prevent "lazy modality" collapse and handle missing KYC documents in production?**  
> Apply `LayerNorm` to both branches before fusion so scales match, train with stochastic modality dropout (replacing missing images with a learned missing-modality embedding), and optionally add auxiliary per-modality supervision losses.

> [!interview]
> **What breaks when a fraud GNN is evaluated using a random train/test split?**  
> Future chargebacks and future fraud-ring edges appear in the training neighborhood of earlier transactions, creating massive temporal data leakage that inflates offline AUC while failing in live production.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Fraud Graph & Document ViT Quiz](/practice/quiz/nn05-08-capstone-fraud-graph-vit/).

<details>
<summary><strong>1. What does the Document ViT branch contribute that the RGAT graph branch cannot see?</strong></summary>

Visual tampering, synthetic fonts, or layout inconsistencies inside uploaded KYC identity documents or receipts.
</details>

<details>
<summary><strong>2. What does a sigmoid gate value $g = 0.87$ mean in $\mathbf{h}_{\text{fused}} = g\mathbf{h}_{\text{graph}} + (1-g)\mathbf{h}_{\text{doc}}$?</strong></summary>

The fusion layer weights the RGAT graph embedding at $87\%$ and the Document ViT embedding at $13\%$.
</details>

<details>
<summary><strong>3. Why must fraud GNNs use chronological splits and point-in-time edge filtering?</strong></summary>

To prevent future transactions and post-fraud chargeback edges from leaking into historical training neighborhoods.
</details>

<details>
<summary><strong>4. Why is PR-AUC preferred over accuracy in fraud detection?</strong></summary>

At $0.1\%$ fraud prevalence, a trivial all-negative classifier achieves $99.9\%$ accuracy while catching zero fraud.
</details>

<details>
<summary><strong>5. How do RGAT and ViT support analyst explainability in compliance reviews?</strong></summary>

RGAT edge attention weights $\alpha_{ij}$ highlight suspicious transfers/devices, while ViT attention maps highlight tampered document patches.
</details>

<details>
<summary><strong>6. True or False: Running full-graph RGAT over millions of nodes per transaction meets a $50\text{ms}$ payment SLA without neighbor sampling.</strong></summary>

False: bounded-fanout sampling or cached embeddings are required to meet real-time p99 latency SLAs.
</details>

## References

- [Kipf & Welling (2017), *Semi-Supervised Classification with Graph Convolutional Networks*](https://arxiv.org/abs/1609.02907)
- [Dosovitskiy et al. (2020), *An Image is Worth 16x16 Words: Vision Transformers*](https://arxiv.org/abs/2010.11929)
- [Radford et al. (2021), *Learning Transferable Visual Models From Natural Language Supervision (CLIP)*](https://arxiv.org/abs/2103.00020)

## Summary

- **Multimodal Defense:** RGAT models multi-relational fraud rings while Document ViT inspects KYC imagery for visual tampering.
- **Gated Resilience:** LayerNorm-aligned gated fusion with modality dropout gracefully handles missing documents and prevents single-modality collapse.
- **Temporal & Scale Discipline:** Chronological splits, point-in-time edge filtering, and capped neighbor fanout keep offline metrics honest and serving latency bounded.
- **Actionable Explainability:** Per-edge attention and patch saliency maps give fraud analysts auditable evidence for every alert.

[$\leftarrow$ Previous Module: Tabular Deep Learning](../07-tabular-deep-learning-entity-embeddings-and-ft-transformer/README.md) | [Track Overview](../README.md)
