# Federated Learning

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 4 of 8** · Prerequisites: [Training with Differential Privacy](../02-training-with-differential-privacy/README.md), [Track 12: Optimisation for ML](../../12-optimisation-for-ml/README.md)

> [!sixty]
> 1. **Federated Learning (FL) keeps raw data on-device, shipping only model updates.** A central coordinator broadcasts global weights $w_t$, clients train locally for $E$ epochs, and the server aggregates updates—dramatically reducing data-transfer exposure and regulatory friction.
> 2. **FedAvg trades communication rounds for local computation.** Weighted averaging $w_{t+1} = \sum_k \frac{n_k}{n} w_{t+1}^k$ cuts communication $10$–$100\times$ compared to synchronized distributed SGD, but diverges under **non-IID data** due to **client drift**.
> 3. **Non-IID heterogeneity is the primary optimization bottleneck.** When each client's local distribution $P_k(x, y)$ differs, local SGD steps pull $w_t^k$ toward different local optima; **FedProx** ($\frac{\mu}{2}\|w - w_t\|^2$) and **SCAFFOLD** control variates curb drift.
> 4. **Federated Learning alone is NOT Differential Privacy.** Unprotected client gradients or weight deltas can be inverted (Deep Leakage from Gradients) to reconstruct raw images or text—requiring **Secure Aggregation (SecAgg)** and **User-Level DP**.
> 5. **Cross-device and cross-silo FL have opposite systems constraints.** Cross-device (millions of phones) battles intermittent connectivity, stragglers, and tiny bandwidth; cross-silo (10–50 hospitals/banks) has reliable links and strict auditability.

## Roadmap

Centralizing user logs, medical scans, or keyboard strokes into a single data lake is often blocked by GDPR, HIPAA, or mobile bandwidth limits. **Federated Learning** (McMahan et al., 2017) flips the architecture: move the model to the data instead of moving the data to the model.

After this lecture you will be able to:
- Implement the **FedAvg** protocol and contrast **Cross-Device** vs. **Cross-Silo** federated architectures.
- Diagnose **client drift** caused by **non-IID** client distributions and mitigate it with **FedProx** proximal regularization.
- Explain why FL alone does not prevent **gradient inversion attacks**, and combine **Secure Aggregation (SecAgg)** with **User-Level DP-FedAvg**.
- Design FL systems around **stragglers**, **communication compression**, and **client selection bias**.

> [!key]
> Federated Learning provides **data minimization** (raw records never leave the client), *not* formal privacy by itself: without Secure Aggregation and User-Level Differential Privacy, an honest-but-curious server can invert client weight updates back into raw training examples.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2019, researchers Zhu, Liu, and Han demonstrated **Deep Leakage from Gradients (DLG)**: given a single shared gradient vector $\nabla_w \ell(w, x, y)$ from an image or text model, an attacker on the aggregation server can optimize a dummy input $(x', y')$ to match the observed gradient—reconstructing pixel-accurate faces and verbatim sentences in seconds.

In production FL deployments (mobile keyboards, hospital consortia, connected vehicles), teams hit three recurring failure modes:
1. **The "FL = Private" Fallacy:** Shipping unencrypted per-client gradients to a central server exposes raw user inputs to gradient inversion and membership inference—especially when a client has a small local dataset ($n_k = 1\text{–}32$).
2. **Non-IID Client Drift:** A cross-silo consortium of 12 hospitals trains a sepsis predictor with `FedAvg` and $E = 10$ local epochs. Because Hospital A treats mostly geriatric ICU patients and Hospital B treats pediatric ER patients, local models drift apart and the averaged global model oscillates worse than centralized training.
3. **Selection Bias from Stragglers:** A mobile FL job only accepts updates from phones that are charging on Wi-Fi overnight. Low-end devices time out and are dropped, silently biasing the global model toward affluent users with newer hardware.

---

## 1. Architectural & Mathematical Foundations

### The Federated Averaging (FedAvg) Protocol

In each communication round $t = 0, 1, \dots, T-1$:

```mermaid
sequenceDiagram
    participant S as Coordinator Server
    participant C1 as Client 1 (n_1 rows)
    participant C2 as Client K (n_K rows)
    S->>C1: Broadcast global weights w_t
    S->>C2: Broadcast global weights w_t
    Note over C1: Run E local SGD epochs on D_1 -> w_{t+1}^1
    Note over C2: Run E local SGD epochs on D_K -> w_{t+1}^K
    C1->>S: Upload delta_1 = w_{t+1}^1 - w_t (masked via SecAgg)
    C2->>S: Upload delta_K = w_{t+1}^K - w_t (masked via SecAgg)
    Note over S: Aggregate w_{t+1} = w_t + sum (n_k / n) * delta_k
```

> [!model]
> Think of `FedAvg` like **regional store managers meeting once a month**: each manager spends $E$ days tuning pricing strategies for their local neighborhood ($w_{t+1}^k$), then headquarters averages their adjustments weighted by store size ($n_k / n$). If neighborhoods are similar, monthly meetings save travel; if neighborhoods have wildly different customers (non-IID), managers pull the company in opposite directions (**client drift**).

Mathematically, FL minimizes the global weighted empirical risk across $K$ clients:

$$\min_{w \in \mathbb{R}^d} F(w) = \sum_{k=1}^K \frac{n_k}{n} F_k(w), \quad \text{where } F_k(w) = \frac{1}{n_k} \sum_{i \in \mathcal{D}_k} \ell(w; x_i, y_i), \quad n = \sum_{k=1}^K n_k$$

At round $t$, a subset $S_t$ of $m$ clients receives $w_t$, performs $E$ local epochs of SGD with learning rate $\eta$ to obtain $w_{t+1}^k$, and the server updates:

$$w_{t+1} = \sum_{k \in S_t} \frac{n_k}{\sum_{j \in S_t} n_j} w_{t+1}^k$$

### Non-IID Heterogeneity & FedProx

When client data is **non-IID** (label skew, feature skew, or quantity skew), $\nabla F_k(w^*) \neq 0$ at the global optimum $w^*$. Taking many local steps ($E \gg 1$) moves each client toward its own local optimum $w_k^*$, so the average $\sum \frac{n_k}{n} w_k^*$ does **not** equal $w^*$ (**client drift**).

**FedProx** (Li et al., 2020) adds a proximal regularization term to each client's local objective, penalizing divergence from the broadcast global model $w_t$:

$$\min_{w} h_k(w; w_t) = F_k(w) + \frac{\mu}{2} \|w - w_t\|_2^2$$

#### Hand-Worked Numeric Example: Client Drift vs. FedProx

Suppose two equally sized clients ($n_1 = n_2$) have quadratic local losses $F_1(w) = \frac{1}{2}(w - 2)^2$ and $F_2(w) = \frac{1}{2}(w - 6)^2$.
- **Global Optimum:** $F(w) = \frac{1}{2} F_1(w) + \frac{1}{2} F_2(w)$ is minimized at $w^* = \frac{2 + 6}{2} = 4.0$.
- **With $E = 1$ step ($\eta = 0.5$) from $w_0 = 0$:**
  - $\nabla F_1(0) = -2 \implies w_1^1 = 0 - 0.5(-2) = 1.0$.
  - $\nabla F_2(0) = -6 \implies w_1^2 = 0 - 0.5(-6) = 3.0$.
  - Average: $w_1 = \frac{1.0 + 3.0}{2} = 2.0$ (moves cleanly toward $4.0$).
- **If $F_1$ has curvature $10\times$ steeper**, $F_1(w) = 5(w - 2)^2$ and $F_2(w) = \frac{1}{2}(w - 6)^2$, then $w^* = \frac{10(2) + 1(6)}{11} = 2.36$. If both clients run $E \to \infty$ local epochs to convergence, $w^1 \to 2.0$ and $w^2 \to 6.0$, so `FedAvg` returns $\frac{2+6}{2} = 4.0 \neq 2.36$—an irreducible drift bias! Adding FedProx ($\mu > 0$) tethers both clients toward $w_t$, shrinking drift.

> [!pitfall]
> Setting local epochs $E$ too high on non-IID data does not speed up convergence—it increases **client drift** and forces the server to take smaller effective global step sizes. Always tune $E$ and $\mu$ (or server momentum) jointly against validation loss.

### Cross-Device vs. Cross-Silo Federated Learning

| Dimension | Cross-Device FL | Cross-Silo FL |
| :--- | :--- | :--- |
| **Clients** | $10^5$–$10^8$ mobile/IoT devices | $2$–$100$ organizations (hospitals, banks) |
| **Availability** | $< 5\%$ online at once; frequent dropouts | $\approx 100\%$ always available |
| **Bottleneck** | Uplink bandwidth & battery | Legal/governance & compute heterogeneity |
| **Privacy Threat** | Malicious server inferring individual users | Competitor silos inferring proprietary cohorts |
| **Typical Defenses** | SecAgg + User-Level DP-FedAvg | SecAgg / MPC / TEEs + DP |

---

## 2. Production Implementation & Try It Live

### Closing the Privacy Gap: SecAgg + User-Level DP-FedAvg

1. **Secure Aggregation (SecAgg, Bonawitz et al., 2017):** Clients add pairwise random masks $r_{u,v}$ (derived via Diffie-Hellman key agreement) to their updates such that $\sum_{u \in S_t} \sum_{v \in S_t} r_{u,v} = 0$. The server **only** sees the exact sum $\sum_{k \in S_t} \Delta w_t^k$, never any individual client's $\Delta w_t^k$—defeating per-client gradient inversion!
2. **User-Level DP-FedAvg:** Even the global sum can memorize a single user. To bound **user-level** sensitivity, each client clips its *entire round update* $\Delta w_t^k$ to $L_2$ norm $C$ before SecAgg, and the server adds Gaussian noise $\mathcal{N}(0, \sigma^2 C^2 I)$ to the aggregated update.

### Try It Live (Browser Python)

This pure-Python simulation compares **FedAvg** vs. **FedProx** across 5 non-IID clients with heterogeneous local curvatures and optima, demonstrating how excessive local steps cause client drift and how FedProx ($\mu > 0$) stabilizes convergence toward the true global optimum:

```python
import random

def global_loss(w, clients):
    # clients: list of (curvature_a, optimum_b, weight_n)
    total_n = sum(n for _, _, n in clients)
    return sum((n / total_n) * 0.5 * a * ((w - b) ** 2) for a, b, n in clients)

def run_fl(clients, rounds=15, local_steps=10, lr=0.05, mu=0.0):
    w = 0.0
    total_n = sum(n for _, _, n in clients)
    history = []
    for _ in range(rounds):
        w_next = 0.0
        drift_sq = 0.0
        for a, b, n in clients:
            wk = w
            for _ in range(local_steps):
                # Local gradient + FedProx proximal term mu * (wk - w)
                grad = a * (wk - b) + mu * (wk - w)
                wk -= lr * grad
            w_next += (n / total_n) * wk
            drift_sq += (wk - w) ** 2
        w = w_next
        history.append((w, global_loss(w, clients), drift_sq / len(clients)))
    return history

# 5 non-IID clients with varying curvatures and optima
# True global optimum w* = sum(n*a*b) / sum(n*a)
clients = [
    (4.0, 1.0, 100),
    (1.0, 5.0, 100),
    (0.5, 8.0, 100),
    (3.0, 2.0, 100),
    (0.8, 6.5, 100),
]
w_star = sum(n * a * b for a, b, n in clients) / sum(n * a for a, _, n in clients)
print(f"True global optimum w* = {w_star:.4f}, min loss = {global_loss(w_star, clients):.4f}\n")

for name, mu in [("FedAvg (mu=0.0)", 0.0), ("FedProx (mu=2.0)", 2.0), ("FedProx (mu=5.0)", 5.0)]:
    hist = run_fl(clients, rounds=20, local_steps=15, lr=0.05, mu=mu)
    w_final, loss_final, drift = hist[-1]
    print(f"{name:18s} | w_final={w_final:.4f} | global_loss={loss_final:.4f} | avg_drift={drift:.4f}")
```

---

## 3. Common Pitfalls & Case Study

### Systems & Privacy Pitfalls

1. **System Heterogeneity & Stragglers:** In cross-device FL, if you set a 30-second deadline per round, slow devices drop out. If slow devices correlate with older hardware or rural networks, the global model suffers **participation bias**. FedProx naturally handles partial work (accepting fewer local epochs from slower devices), and **asynchronous / buffered FL** decouples round barriers.
2. **Communication Compression:** ResNet-50 weights are ~100 MB per round. Top-$k$ sparsification, 8-bit quantization, or LoRA-only federated fine-tuning cuts uplink traffic by $10$–$100\times$ with minimal accuracy loss.
3. **Poisoning & Byzantine Clients:** A compromised client can scale its update $\Delta w_t^k$ by $100\times$ to inject a backdoor trigger. Norm clipping (already required for User-Level DP!) and robust aggregators (trimmed mean, coordinate-wise median) bound single-client influence.

### Case Study: Mobile Next-Word Prediction with User-Level DP-FedAvg

A smartphone keyboard team trained a next-word prediction LSTM across millions of devices:
- **Phase 1 (Naive FedAvg):** Raw weight deltas were sent to the server. Red-teaming showed that rare 4-word phrases typed by a single user could be recovered via shadow-model membership inference on the server logs.
- **Phase 2 (SecAgg + User-Level DP-FedAvg):**
  1. Each phone clipped its entire round update $\Delta w_t^k$ to $L_2$ norm $C = 0.5$.
  2. Updates were masked with **SecAgg** so the server only saw the sum across $m = 1{,}000$ phones per round.
  3. The server added Gaussian noise ($\sigma = 1.1$) to the sum, achieving **user-level** $(\varepsilon = 1.8, \delta = 10^{-7})$-DP over 2,000 rounds.
- **Outcome:** Next-word top-3 accuracy dropped by only `0.6%` while eliminating individual-user memorization.

---

> [!cheatsheet] Federated Learning — Master Cheat Sheet
> ### 1. FedAvg & FedProx
> - **Global Objective:** $\min_w \sum_{k=1}^K \frac{n_k}{n} F_k(w)$.
> - **FedAvg Update:** $w_{t+1} = \sum_{k \in S_t} \frac{n_k}{\sum_{j \in S_t} n_j} w_{t+1}^k$.
> - **FedProx Objective:** $F_k(w) + \frac{\mu}{2}\|w - w_t\|_2^2$ (bounds client drift on non-IID data).
>
> ### 2. Privacy Stack in FL
> - **FL alone $\neq$ Private:** Unmasked gradients leak raw data via gradient inversion (DLG).
> - **SecAgg:** Pairwise cryptographic masking hides individual client updates from the server.
> - **User-Level DP-FedAvg:** Clip *each client's entire update* $\Delta w_t^k$ to norm $C$ + add server-side Gaussian noise.
>
> ### 3. Production Checklist
> - [ ] Measure non-IID skew and tune local epochs $E$ + proximal term $\mu$ (or server momentum)
> - [ ] Pair SecAgg with User-Level DP clipping + noise to protect against both server and output leakage
> - [ ] Audit client participation rates across device tiers to prevent straggler selection bias
> - [ ] Apply gradient compression (quantization / LoRA) for bandwidth-constrained mobile clients

---

## Interview questions

> [!interview]
> **Why is Federated Learning by itself insufficient to guarantee user privacy?**  
> FL keeps raw data on the client, but it still transmits model gradients or weight updates $\Delta w_t^k$ to the server. An honest-but-curious server can run **gradient inversion attacks** (like Deep Leakage from Gradients) to reconstruct raw inputs, or run **membership inference** on the global model. Full privacy requires **Secure Aggregation** (hiding individual updates) plus **User-Level Differential Privacy** (clipping per-client updates and adding noise to the aggregate).

> [!interview]
> **What is client drift in FedAvg, and how does FedProx address it?**  
> When client datasets are non-IID, each client's local loss $F_k(w)$ has a different minimizer $w_k^*$. Running multiple local SGD epochs ($E > 1$) pulls each client's weights toward $w_k^*$ rather than the global optimum $w^*$, causing the averaged model to converge slowly or to a biased point. **FedProx** adds a proximal penalty $\frac{\mu}{2}\|w - w_t\|_2^2$ to each client's local objective, keeping local updates tethered near the broadcast global model $w_t$.

> [!interview]
> **How does User-Level Differential Privacy in FL differ from Example-Level DP-SGD?**  
> Example-level DP-SGD protects a single training row by clipping each *sample's* gradient. In FL, a single user owns an entire local dataset $\mathcal{D}_k$ (hundreds of messages or photos). **User-Level DP-FedAvg** clips each *client's entire round update* $\Delta w_t^k$ to norm $C$ and adds Gaussian noise at the server, protecting all records belonging to that user simultaneously.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Federated Learning Quiz](/practice/quiz/ml-priv-federated-learning/).

<details>
<summary><strong>1. In FedAvg, how are client updates weighted during server aggregation?</strong></summary>

Proportional to each participating client's local dataset size: $\frac{n_k}{\sum_{j \in S_t} n_j}$.
</details>

<details>
<summary><strong>2. What happens to FedAvg convergence when data is strongly non-IID and local epochs $E$ is set very large?</strong></summary>

**Client drift** increases: each client moves toward its own local optimum $w_k^*$, causing the averaged global model to oscillate or converge to a suboptimal point.
</details>

<details>
<summary><strong>3. What does Secure Aggregation (SecAgg) guarantee, and what does it NOT guarantee?</strong></summary>

SecAgg guarantees the server only learns the **sum** of participating clients' updates (preventing per-client gradient inversion), but it does **not** prevent the final global model from memorizing user data—that requires User-Level DP.
</details>

<details>
<summary><strong>4. In FedProx, what is the role of the proximal term $\frac{\mu}{2}\|w - w_t\|_2^2$?</strong></summary>

It penalizes local weights $w$ for drifting too far from the global broadcast weights $w_t$, stabilizing convergence under non-IID data and system heterogeneity.
</details>

<details>
<summary><strong>5. Why does dropping slow mobile devices (stragglers) in cross-device FL hurt model quality?</strong></summary>

It introduces **client selection bias** because hardware speed and network reliability correlate with user demographics, regions, and usage patterns.
</details>

<details>
<summary><strong>6. What is the key difference between Cross-Device FL and Cross-Silo FL?</strong></summary>

Cross-Device FL coordinates millions of unreliable, bandwidth-limited edge devices (e.g., smartphones), whereas Cross-Silo FL coordinates a small number (2–100) of reliable institutional nodes (e.g., hospitals or banks).
</details>

## Summary

- **Federated Learning** trains models across decentralized clients via **FedAvg**, keeping raw data on-device and reducing communication via local epochs $E$.
- **Non-IID Client Drift** degrades `FedAvg` when local objectives diverge; **FedProx** ($\frac{\mu}{2}\|w - w_t\|^2$) and server momentum mitigate drift.
- **Privacy Requires Defense-in-Depth:** Pair **Secure Aggregation** (masking individual updates) with **User-Level DP-FedAvg** (per-client update clipping + server Gaussian noise).
- **Systems Design:** Account for straggler selection bias, uplink compression, and Byzantine norm clipping.
- **Up Next:** [Correlation, Causation and Confounders](../04-correlation-causation-and-confounders/README.md) pivots to the second half of Track 14: moving from predictive association to causal effect estimation.

---

Previous: [Training with Differential Privacy](../02-training-with-differential-privacy/README.md) · Next: [Correlation, Causation and Confounders](../04-correlation-causation-and-confounders/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
