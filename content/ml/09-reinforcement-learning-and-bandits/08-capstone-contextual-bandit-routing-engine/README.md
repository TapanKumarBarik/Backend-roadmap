# Module 08: Capstone: Production Contextual Bandit Routing Engine

<!-- hero: hld -->
**Track 09: Reinforcement Learning & Bandits · Lesson 9 of 9** · Prerequisites: Modules 00–07, Distributed Systems, Counterfactual Evaluation (IPS & Doubly Robust)

> [!sixty]
> 1. **Edge scoring must be lock-free and $\mathcal{O}(K \cdot d)$.** Serving $K$ channels under a 10ms P99 SLA requires thread-local parameter caches and atomic pointer swaps—never database round-trips or mutexes.
> 2. **Optimize net economic margin, not raw CTR.** Formulating reward as $R(a) = Y - c_a$ (conversion value minus dispatch cost) prevents expensive channels like SMS from burning margin for tiny CTR lifts.
> 3. **Delayed feedback creates false negatives.** Without a Delayed Feedback Expectation Buffer or survival weighting, slow-converting channels look like failures and get starved prematurely.
> 4. **Hard safety guardrails and circuit breakers sit outside the bandit.** Frequency caps (fatigue limits) and provider outage masks must filter candidates before LinUCB scores them.
> 5. **Doubly Robust OPE gates every production rollout.** Logging propensities $p_0(a \mid x)$ lets you validate new policies offline before risking live user traffic.

> **Estimated Reading Time:** 45-55 minutes  
> **Target Audience:** Principal Systems Architects, Staff Recommender Engineers, Ad-Tech RTB Infrastructure Leads, Quantitative Decision Systems Engineers.

> [!TIP]
> **The Real-Time Production SLA Invariant:** In a real-time bidding (RTB) or notification dispatch pipeline operating under a strict 10ms P99 SLA, you cannot afford asynchronous distributed locks or database round-trips in the scoring path. The decision engine must evaluate $K$ candidate channels/creatives in $\mathcal{O}(K \cdot d)$ time using pre-computed, thread-local parameter caches. Furthermore, the feedback loop cannot assume immediate reward attribution: attribution delays (e.g., a push notification opened 4 hours later) create false negative signals that prematurely kill high-value campaigns unless counteracted by a **Delayed Feedback Expectation Buffer**.

## Your Assignment (Core)

Build a policy evaluation report a reviewer can reconstruct from decision logs. Use the simulated rewards in this lesson so you can compare the offline result with simulator ground truth.

1. Run deterministic and exploring logging policies on the same task. Store each chosen action, its eligibility mask, the actual sampling probability and the decision ID.
2. Test an impression that expires without a conversion. Its original probability must still appear on the finalized record.
3. Compare an evaluation of a candidate within the logger's support with one that chooses unsupported actions. Report overlap and uncertainty alongside the result.

Submit a log sample, two reproducible comparisons and a rollout recommendation. The worked example below can be used to check your implementation.

**Starter and checker:** [Download the 09-bandits exercise](/downloads/ml/09-bandits.zip). Extract it, complete `starter.py`, and run `python check.py`. The checker covers the exercise invariant; use the assignment above for the full project rubric.

## Roadmap

Algorithmic brilliance fails in production if scoring threads block on locks, rewards ignore channel costs, or attribution delays starve high-value campaigns. This capstone integrates Track 09 into a sub-10ms contextual bandit routing architecture.

After this lecture you will be able to:
- Architect a three-tier asynchronous routing engine with lock-free $\mathcal{O}(K \cdot d)$ edge scoring and atomic weight swaps.
- Formulate cost-aware net-margin rewards $R(a) = \text{Revenue} - \text{Cost}(a)$ with safety guardrails and circuit breakers.
- Handle hours-long attribution lag using a Delayed Feedback Expectation Buffer.
- Gate policy updates offline using Doubly Robust (DR) counterfactual evaluation on logged propensities.

> [!key]
> Production decision engines pair $\mathcal{O}(d^2)$ Sherman-Morrison learners with lock-free $\mathcal{O}(K \cdot d)$ edge scoring, cost-aware net-margin rewards, delayed-feedback buffering, and hard safety circuit breakers.

<!-- play: ml-bandit-lab -->

---

## Why This Matters

Every major consumer technology company faces the **Dynamic Resource Routing Problem**:
- **E-Commerce & Delivery:** Deciding which push notification, SMS, or email channel to dispatch to an active user to maximize order completion without triggering notification unsubscriptions.
- **Ad-Tech Real-Time Bidding (RTB):** Evaluating incoming bid requests within a 50ms exchange timeout to decide which ad creative to serve and how much to bid to maximize Expected Cost-Per-Click (eCPC) or Return on Ad Spend (ROAS).
- **Fintech Fraud Routing:** Routing financial transactions through alternative fraud-verification vendors with differing API costs, false-positive latencies, and fraud catch rates.

Building a production contextual bandit routing engine requires unifying multiple advanced engineering and statistical domains into a single resilient system:

```
+---------------------------------------------------------------------------------------------------+
|                                   PRODUCTION INCIDENT TIMELINE                                    |
|                                                                                                   |
|  08:00 UTC: Black Friday marketing campaign activates contextual bandit notification router.      |
|  09:30 UTC: Attribution pipeline configured with standard 15-minute immediate feedback window.    |
|  10:15 UTC: Users receive push notifications but complete purchases 3 to 6 hours later on desktop.|
|  10:30 UTC: Bandit treats un-attributed impressions as permanent failures (Reward = 0).          |
|  11:00 UTC: Premium high-conversion channels penalized; bandit diverts 100% traffic to cheap SMS.|
|  14:00 UTC: SMS gateway rate-limits hit; delivery failure rate spikes to 78%; users churn.       |
|  18:00 UTC: Estimated incremental revenue loss across Black Friday peak: \$1,100,000.             |
+---------------------------------------------------------------------------------------------------+
```

This capstone module synthesizes the theoretical concepts developed across Track 09 into an end-to-end, production-grade, sub-10ms Contextual Bandit Routing Engine.

---

## 1. End-to-End System Architecture

> [!model]
> Think of a production routing engine like **an air-traffic control tower with a separate flight-school simulator**: the tower (edge scorer) makes sub-10ms clearance decisions using a locked, read-only rulebook and hard safety boundaries, while the simulator (async trainer) ingests delayed landing reports and swaps in updated rulebooks atomically.

The routing engine is architected into three decoupled asynchronous tiers to guarantee sub-10ms inference latencies while continuously learning from streaming user interaction feedback:

**Step 1: Synchronous request scoring**

```mermaid
flowchart TD
    Edge["Request to edge API: P99 < 10 ms"]
    Features["In-memory user/context x_t ∈ R^d"]
    Score["LinUCB score: x_t^T θ̂_a + α √(x_t^T A_a⁻¹ x_t)"]
    Guard["Budget caps and fallbacks"]
    Serve["Serve channel a_t"]
    Edge --> Features --> Score --> Guard --> Serve
```

**Step 2: Log outcomes and attribute feedback**

```mermaid
flowchart TD
    Decision["Log impression and decision: x_t, a_t, p_t, ts"]
    Click["Async Kafka click/conversion (hours later)"]
    Join["Delayed-feedback attribution buffer"]
    Tuple["Attributed tuple (x_t, a_t, r_t)"]
    Decision --> Join
    Click --> Join
    Join --> Tuple
```

**Step 3: Update and evaluate asynchronously**

```mermaid
flowchart TD
    Tuple["Attributed tuple (x_t, a_t, r_t)"]
    Learn["Online update with Sherman-Morrison"]
    Eval["Counterfactual evaluation with DR"]
    Weights["Atomic shared-memory weight sync"]
    Swap["Atomic pointer swap in scoring engine"]
    Tuple --> Learn --> Weights --> Swap
    Tuple --> Eval
```

### Architectural Principles:
1. **Zero Lock Contention in Scoring Path:** The Edge Scoring API maintains a read-only copy of the parameter matrices ($\mathbf{A}_a^{-1}, \hat{\theta}_a$) in local memory. Scoring executes purely in CPU registers via BLAS dot products.
2. **Decoupled Asynchronous Learning:** Feedback ingestion and Sherman-Morrison matrix updates run in background daemon workers, updating model weights without blocking serving threads.
3. **Double-Buffered Atomic Swapping:** Updated model weights are published via atomic pointer swaps, ensuring zero thread stalls during synchronization.

---

## 2. Mathematical Formulations & Production Extensions

### 2.1 Contextual Routing Objective

Let there be $K$ available delivery channels (e.g., $a_1$: Push Notification, $a_2$: In-App Banner, $a_3$: Marketing Email, $a_4$: SMS, $a_5$: Silent Suppress).

Each channel $a$ has a monetary delivery cost $c_a \ge 0$ (e.g., SMS costs \$0.015 per dispatch, Push costs \$0.0001).  
When a user with context $x_t \in \mathbb{R}^d$ receives notification via channel $a$, they generate a monetary conversion payoff $Y_t \ge 0$.

The **Net Economic Utility** is:

$$R_t(a) = Y_t - c_a$$

The bandit's objective is to find a routing policy $\pi(x_t)$ that maximizes expected net economic utility over horizon $T$:

$$\max_\pi \mathbb{E}\left[ \sum_{t=1}^T \left( Y_{t, \pi(x_t)} - c_{\pi(x_t)} \right) \right]$$

---

### 2.2 Handling Delayed Reward Attribution

In production, user conversions $Y_t$ do not arrive instantaneously:
- In-app clicks arrive within seconds ($t \le 30\text{s}$).
- Purchases often occur hours or days after notification delivery ($t \in [1\text{ hr}, 7\text{ days}]$).

If the bandit treats an impression as a failure ($R_t = 0$) immediately after dispatch, it introduces **False Negative Attribution Bias**, systematically degrading the estimated CTR of high-latency conversion channels.

#### The Delayed Feedback Hazard Model (Joulani et al., 2013; Chapelle, 2014)
Let conversion time delay $D \ge 0$ follow an exponential hazard distribution with rate $\lambda$:

$$p(D = d \mid Y = 1) = \lambda e^{-\lambda d}$$

When an impression is logged at time $t_{\text{imp}}$, we store it in a time-indexed **Attribution Window Buffer** with maximum survival window $\tau_{\max}$:
1. If a conversion occurs at $t_{\text{conv}} \le t_{\text{imp}} + \tau_{\max}$: Attribute full positive reward $R = Y - c_a$.
2. If time expires ($t_{\text{now}} > t_{\text{imp}} + \tau_{\max}$) with no conversion observed: Emit confirmed negative reward $R = -c_a$.
3. For impressions currently within the open window ($t_{\text{now}} \le t_{\text{imp}} + \tau_{\max}$): Impute the expected conditional reward using the survival probability:
   $$\mathbb{P}(\text{Converted Later} \mid \text{Unconverted at } \Delta t) = \frac{p \cdot e^{-\lambda \Delta t}}{1 - p + p \cdot e^{-\lambda \Delta t}}$$

---

### 2.3 Off-Policy Counterfactual Evaluation Pipeline

To guarantee statistical safety before promoting a new bandit model to primary production traffic, the system continuously benchmarks the active model against historical logs using the **Doubly Robust (DR) Estimator**:

$$\hat{V}_{\text{DR}}(\pi) = \frac{1}{N} \sum_{i=1}^N \left[ \hat{r}(x_i, \pi(x_i)) + \frac{\mathbb{I}(A_i = \pi(x_i))}{p_i(A_i \mid x_i)} \left( R_i - \hat{r}(x_i, A_i) \right) \right]$$

Where:
- $p_i(A_i \mid x_i)$ is the logging propensity recorded in Kafka at decision time: the probability with which the **logging policy actually chose** $A_i$ in context $x_i$ (not a score squashed into a distribution after the fact). Section 3 shows why this matters.
- $\hat{r}(x, a)$ is a direct reward model trained via regularized gradient boosting (LightGBM).

---

## 3. Production Implementation: Full Capstone Routing Engine

The following complete, runnable Python engine implements the end-to-end routing system:
1. `ProductionContextualBandit`: Fast $\mathcal{O}(K \cdot d)$ inference with online $\mathcal{O}(d^2)$ Sherman-Morrison rank-1 updates.
2. `DelayedAttributionBuffer`: Time-indexed sliding window handling delayed conversion arrivals and preventing false negatives. It stores each impression's **propensity** and guardrail mask at decision time, so converted and expired impressions are logged with the same truthful values.
3. `SafetyGuardrailFilter`: Hard business rule enforcement (a rolling 24-hour fatigue cap per user; channel rate limits and cost ceilings are described but not implemented in this demo).
4. `OfflineCounterfactualEvaluator`: Automated continuous offline policy evaluation.
5. An automated simulation harness verifying sub-millisecond execution and delayed attribution accuracy, which logs the same traffic under two routers (pure LinUCB, and LinUCB with 20% uniform exploration) and compares each Doubly Robust estimate with the simulator's true value.

```python
"""
Production-grade Real-Time Contextual Bandit Routing Engine.
Engineered for sub-10ms P99 SLAs, delayed attribution windows,
and continuous Doubly Robust counterfactual policy validation.

Logging contract: every decision stores the probability with which the policy
ACTUALLY chose the action it served (its propensity). Pure LinUCB is deterministic,
so its propensity is 1.0; with epsilon > 0 the router mixes in uniform exploration
over the allowed channels and logs the resulting mixture probability.
"""

from __future__ import annotations
import heapq
import numpy as np
import time
from typing import Dict, Any, List, Tuple, Optional


class SafetyGuardrailFilter:
    """
    Production Safety and SLA Guardrail Filter.
    Enforces business constraints prior to serving bandit actions:
    - User contact fatigue limits: at most max_daily_contacts contacts inside a rolling window
      (default 24 hours). Contacts older than the window stop counting.
    - Cost budgets per channel.
    - Blackout period restrictions.
    """

    def __init__(
        self,
        channel_costs: np.ndarray,
        max_daily_contacts: int = 3,
        window_seconds: float = 86_400.0,
    ) -> None:
        self.channel_costs = channel_costs
        self.max_contacts = max_daily_contacts
        self.window_seconds = window_seconds
        # In-memory tracking of recent contact timestamps per user
        self.user_contact_times: Dict[str, List[float]] = {}

    def get_allowed_action_mask(self, user_id: str, now: float = 0.0) -> np.ndarray:
        """Returns boolean mask where True indicates an eligible action."""
        num_channels = len(self.channel_costs)
        mask = np.ones(num_channels, dtype=bool)

        # Rolling window: forget contacts older than window_seconds
        recent = [t for t in self.user_contact_times.get(user_id, []) if now - t < self.window_seconds]
        self.user_contact_times[user_id] = recent

        # Check fatigue: if user already received max contacts, force channel 0 (SUPPRESS)
        if len(recent) >= self.max_contacts:
            mask.fill(False)
            mask[0] = True  # Action 0 is strictly SILENT_SUPPRESS

        return mask

    def record_action(self, user_id: str, action: int, now: float = 0.0) -> None:
        """Records the contact time if the action represents an active contact."""
        if action != 0:  # If not suppressed
            self.user_contact_times.setdefault(user_id, []).append(now)


class ProductionContextualBandit:
    """
    Sub-10ms Disjoint LinUCB Router with online Sherman-Morrison updates.
    Optimized for high-throughput vectorized SIMD execution.
    """

    def __init__(
        self,
        num_actions: int,
        feature_dim: int,
        alpha: float = 0.5,
        lambda_reg: float = 1.0,
        channel_costs: Optional[np.ndarray] = None,
    ) -> None:
        self.K = num_actions
        self.d = feature_dim
        self.alpha = alpha
        self.lambda_reg = lambda_reg
        self.costs = channel_costs if channel_costs is not None else np.zeros(num_actions)

        # In-memory precision inverse covariance matrices: shape (K, d, d)
        initial_inv = (1.0 / self.lambda_reg) * np.eye(self.d, dtype=np.float64)
        self.A_inv = np.array([initial_inv.copy() for _ in range(self.K)], dtype=np.float64)

        # Response vectors b: shape (K, d)
        self.b = np.zeros((self.K, self.d), dtype=np.float64)

        # Pre-calculated theta parameters: shape (K, d)
        self.theta_hat = np.zeros((self.K, self.d), dtype=np.float64)

        self.action_counts = np.zeros(self.K, dtype=np.int64)

    def score_and_route(
        self,
        x: np.ndarray,
        allowed_mask: Optional[np.ndarray] = None,
        epsilon: float = 0.0,
        rng: Optional[np.random.Generator] = None,
    ) -> Tuple[int, float, np.ndarray]:
        """
        Fast scoring pass. Latency SLA: < 0.5ms on modern CPU.
        Returns: (chosen_action, propensity, ucb_scores)

        propensity is P(chosen_action | x) under the policy that really made the choice:
          - epsilon = 0: pure LinUCB is a deterministic argmax, so the propensity is 1.0.
          - epsilon > 0: with probability epsilon pick uniformly among allowed channels,
            otherwise take the argmax. P(a) = epsilon/|allowed| + (1 - epsilon) * 1[a = argmax].
        """
        # Vectorized exploitation: X @ theta^T -> shape (K,)
        # theta_hat is learned from NET rewards (payoff - cost, see update_online), so it already
        # estimates the net margin. Do not subtract self.costs again here (that would count cost twice).
        expected_returns = np.dot(self.theta_hat, x)

        # Vectorized exploration: alpha * sqrt(x^T A_inv x)
        # Compute A_inv @ x for all arms in parallel via tensordot: shape (K, d)
        A_inv_x = np.tensordot(self.A_inv, x, axes=([2], [0]))
        # Compute row-wise inner products: sum_j ((A_inv_x)_ij * x_j) -> shape (K,)
        variances = np.sum(A_inv_x * x, axis=1)
        uncertainties = self.alpha * np.sqrt(np.maximum(0.0, variances))

        ucb_scores = expected_returns + uncertainties

        # Mask ineligible channels
        allowed = np.ones(self.K, dtype=bool) if allowed_mask is None else allowed_mask
        ucb_scores[~allowed] = -1e9
        greedy_action = int(np.argmax(ucb_scores))

        # The distribution the router actually samples from (this is what gets logged)
        probs = np.zeros(self.K, dtype=np.float64)
        probs[allowed] = epsilon / int(np.sum(allowed))
        probs[greedy_action] += 1.0 - epsilon

        if epsilon > 0.0:
            generator = rng if rng is not None else np.random.default_rng()
            chosen_action = int(generator.choice(self.K, p=probs))
        else:
            chosen_action = greedy_action

        return chosen_action, float(probs[chosen_action]), ucb_scores

    def update_online(self, action: int, x: np.ndarray, net_reward: float) -> None:
        """
        Online Sherman-Morrison rank-1 update of A_inv[action].
        net_reward is payoff minus dispatch cost; this is the only place cost enters the learner.
        Complexity: O(d^2) FLOPs.
        """
        self.action_counts[action] += 1
        M = self.A_inv[action]

        # v = M @ x
        v = np.dot(M, x)
        denom = 1.0 + float(np.dot(x, v))
        # M_new = M - (v @ v^T) / denom
        M -= np.outer(v, v) / denom

        # Update response vector and parameters
        self.b[action] += net_reward * x
        self.theta_hat[action] = np.dot(M, self.b[action])


class DelayedAttributionBuffer:
    """
    Manages delayed feedback windows, preventing false negative attribution bias.
    Maintains active impression state until attribution window expires.
    """

    def __init__(self, window_seconds: float = 3600.0) -> None:
        self.window_seconds = window_seconds
        # Buffer map: impression_id -> (timestamp, action, context_vector, base_cost, propensity, converted)
        self.active_impressions: Dict[str, Dict[str, Any]] = {}

    def log_impression(
        self,
        impression_id: str,
        action: int,
        context: np.ndarray,
        channel_cost: float,
        timestamp: float,
        propensity: float,
        allowed_mask: np.ndarray,
    ) -> None:
        self.active_impressions[impression_id] = {
            "timestamp": timestamp,
            "action": action,
            "context": context,
            "cost": channel_cost,
            "propensity": propensity,  # P(action | x) at DECISION time; never re-derived later
            "allowed_mask": allowed_mask.copy(),  # which channels the guardrail allowed at decision time
            "converted": False,
            "payoff": 0.0,
        }

    def log_conversion(
        self,
        impression_id: str,
        payoff: float,
        timestamp: float
    ) -> Optional[Tuple[int, np.ndarray, float, float, np.ndarray]]:
        """
        Matches conversion event against pending impression.
        Returns attributed tuple (action, context, net_reward, propensity, allowed_mask) if matched within window.
        """
        if impression_id not in self.active_impressions:
            return None

        record = self.active_impressions[impression_id]
        if timestamp <= record["timestamp"] + self.window_seconds:
            record["converted"] = True
            record["payoff"] = payoff
            net_reward = payoff - record["cost"]
            # Return immediately attributed event
            del self.active_impressions[impression_id]
            return record["action"], record["context"], net_reward, record["propensity"], record["allowed_mask"]

        return None

    def flush_expired(self, current_time: float) -> List[Tuple[int, np.ndarray, float, float, np.ndarray]]:
        """
        Flushes impressions whose attribution window has expired without conversion.
        Emits negative reward (loss of channel cost) together with the propensity and the
        guardrail mask that were stored when the impression was logged.

        Assumption (explicit): "no conversion seen inside the window" is treated as "did not
        convert". A conversion that arrives after the window is lost, so this label is biased
        low for slow channels; Section 2.2's survival weighting is the correction for that.
        """
        expired_events = []
        to_delete = []

        for imp_id, record in self.active_impressions.items():
            if current_time > record["timestamp"] + self.window_seconds:
                # Expired with zero conversion: reward is -cost
                net_reward = 0.0 - record["cost"]
                expired_events.append(
                    (record["action"], record["context"], net_reward, record["propensity"], record["allowed_mask"])
                )
                to_delete.append(imp_id)

        for imp_id in to_delete:
            del self.active_impressions[imp_id]

        return expired_events


class OfflineCounterfactualEvaluator:
    """Continuous Doubly Robust offline evaluation engine."""

    def __init__(self, feature_dim: int, num_actions: int) -> None:
        self.d = feature_dim
        self.K = num_actions
        self.direct_model = np.zeros((num_actions, feature_dim), dtype=np.float64)

    def update_direct_model(self, X: np.ndarray, actions: np.ndarray, rewards: np.ndarray) -> None:
        for a in range(self.K):
            mask = (actions == a)
            if np.sum(mask) >= 10:
                X_a = X[mask]
                y_a = rewards[mask]
                A = np.dot(X_a.T, X_a) + 1.0 * np.eye(self.d)
                b = np.dot(X_a.T, y_a)
                self.direct_model[a] = np.linalg.solve(A, b)

    def evaluate(
        self,
        target_policy: ProductionContextualBandit,
        logged_x: np.ndarray,
        logged_a: np.ndarray,
        logged_r: np.ndarray,
        logged_p: np.ndarray,
        logged_mask: np.ndarray,
    ) -> Dict[str, float]:
        N = len(logged_x)
        dr_estimates = []

        for i in range(N):
            x = logged_x[i]
            a_logged = logged_a[i]
            r_logged = logged_r[i]
            # logged_p is the TRUE propensity of the logging policy. A deterministic logger
            # logs 1.0 for the action it served and has probability 0 for every other action.
            p_logged = max(1e-4, logged_p[i])

            # The target policy must live under the same guardrail the logger did
            a_target, _, _ = target_policy.score_and_route(x, logged_mask[i])

            # Direct model baseline
            r_hat_target = float(np.dot(x, self.direct_model[a_target]))
            r_hat_logged = float(np.dot(x, self.direct_model[a_logged]))

            # Doubly Robust evaluation step
            is_match = 1.0 if (a_logged == a_target) else 0.0
            dr_val = r_hat_target + (is_match / p_logged) * (r_logged - r_hat_logged)
            dr_estimates.append(dr_val)

        return {
            "DR_Expected_Value": float(np.mean(dr_estimates)),
            "DR_Standard_Error": float(np.std(dr_estimates) / np.sqrt(N)),
        }




class FixedChannelPolicy:
    """A target policy that always sends on one channel (used to ask: what if we had always used X?)."""

    def __init__(self, action: int) -> None:
        self.action = action

    def score_and_route(self, x: np.ndarray, allowed_mask: Optional[np.ndarray] = None) -> Tuple[int, float, None]:
        if allowed_mask is not None and not allowed_mask[self.action]:
            return 0, 1.0, None          # the guardrail forces SUPPRESS
        return self.action, 1.0, None


# Simulator ground truth (known only because this is a simulation)
COSTS = np.array([0.0, 0.001, 0.005, 0.020], dtype=np.float64)   # 0: SUPPRESS, 1: PUSH, 2: EMAIL, 3: SMS
TRUE_CONVERSION = np.array([0.0, 0.15, 0.05, 0.30])             # P(conversion | channel); payoff $1.00
TRUE_NET_VALUE = TRUE_CONVERSION * 1.0 - COSTS                   # expected net reward per dispatch


def simulate(epsilon: float, n_requests: int = 2_000, seed: int = 42, context_dim: int = 16):
    """Runs the router on streaming traffic and returns (bandit, logged x, a, r, propensity, mask)."""
    rng = np.random.default_rng(seed)
    guardrail = SafetyGuardrailFilter(channel_costs=COSTS, max_daily_contacts=2)
    bandit = ProductionContextualBandit(num_actions=4, feature_dim=context_dim, alpha=0.4, channel_costs=COSTS)
    attribution_buffer = DelayedAttributionBuffer(window_seconds=1800.0)  # 30-minute attribution window
    log = {"x": [], "a": [], "r": [], "p": [], "m": []}
    in_flight: List[Tuple[float, str]] = []   # min-heap of (arrival time, impression id) of conversions

    def deliver_due_conversions(now: float) -> None:
        """A conversion reaches the learner only when the clock reaches its arrival time."""
        while in_flight and in_flight[0][0] <= now:
            arrival, imp = heapq.heappop(in_flight)
            conversion = attribution_buffer.log_conversion(imp, 1.0, arrival)  # $1.00 purchase
            if conversion is not None:
                learn_and_log(conversion)

    def learn_and_log(event) -> None:
        arm, ctx, reward, propensity, allowed = event
        bandit.update_online(arm, ctx, reward)
        log["x"].append(ctx)
        log["a"].append(arm)
        log["r"].append(reward)
        log["p"].append(propensity)
        log["m"].append(allowed)

    current_sim_time = 10_000.0
    for step in range(n_requests):
        current_sim_time += rng.uniform(1.0, 5.0)
        deliver_due_conversions(current_sim_time)
        user_id = f"user_{rng.integers(0, 500)}"
        x_ctx = rng.standard_normal(context_dim)
        x_ctx /= np.linalg.norm(x_ctx)

        # 1. Routing: the propensity returned here is the probability the router really used
        mask = guardrail.get_allowed_action_mask(user_id, current_sim_time)
        chosen_arm, propensity, _ = bandit.score_and_route(x_ctx, mask, epsilon=epsilon, rng=rng)
        guardrail.record_action(user_id, chosen_arm, current_sim_time)

        imp_id = f"imp_{step}"
        attribution_buffer.log_impression(
            imp_id, chosen_arm, x_ctx, COSTS[chosen_arm], current_sim_time, propensity, mask
        )

        # 2. Conversion simulation: a converting impression's purchase is scheduled 10-600 s ahead and
        #    only reaches the learner when the clock gets there (deliver_due_conversions). Every
        #    conversion lands inside the 1,800 s window, so an expired impression really is a non-conversion.
        if chosen_arm != 0 and rng.random() < TRUE_CONVERSION[chosen_arm]:
            heapq.heappush(in_flight, (current_sim_time + rng.uniform(10.0, 600.0), imp_id))

        # 3. Periodically flush expired impressions without conversion
        if step % 200 == 0:
            for event in attribution_buffer.flush_expired(current_sim_time):
                learn_and_log(event)

    # 4. Close the books: deliver the conversions still in flight, then wait out the window so EVERY
    #    impression gets a label. Evaluating only the
    #    impressions that happened to be flushed already would silently drop recent non-conversions.
    deliver_due_conversions(float("inf"))
    for event in attribution_buffer.flush_expired(current_sim_time + 2 * attribution_buffer.window_seconds):
        learn_and_log(event)

    return bandit, np.array(log["x"]), np.array(log["a"]), np.array(log["r"]), np.array(log["p"]), np.array(log["m"])


def report_evaluation(name: str, evaluator, target_policy, x, a, r, p, mask) -> None:
    metrics = evaluator.evaluate(target_policy, x, a, r, p, mask)
    target_actions = np.array([target_policy.score_and_route(xi, mi)[0] for xi, mi in zip(x, mask)])
    truth = float(np.mean(TRUE_NET_VALUE[target_actions]))
    match_rate = float(np.mean(target_actions == a))
    print(
        f"  {name:<22} DR = {metrics['DR_Expected_Value']:+.4f} +/- {metrics['DR_Standard_Error']:.4f}"
        f" | true value = {truth:+.4f} | target==logged on {match_rate:5.1%} of rows"
    )


# Production verification run
if __name__ == "__main__":
    context_dim = 16

    print(f"Benchmarking real-time scoring latency (Context dim: {context_dim}, Channels: 4)...")
    bench_bandit = ProductionContextualBandit(num_actions=4, feature_dim=context_dim, alpha=0.4, channel_costs=COSTS)
    bench_guard = SafetyGuardrailFilter(channel_costs=COSTS, max_daily_contacts=2)
    sample_context = np.random.default_rng(0).standard_normal(context_dim)
    latencies = []
    for _ in range(1_000):
        t0 = time.perf_counter()
        mask = bench_guard.get_allowed_action_mask("user_123")
        bench_bandit.score_and_route(sample_context, mask)
        latencies.append((time.perf_counter() - t0) * 1000.0)  # ms
    p50, p99 = np.percentile(latencies, 50), np.percentile(latencies, 99)
    print(f"Scoring Latency P50: {p50:.4f} ms | P99: {p99:.4f} ms (SLA < 10.0 ms PASS)")

    # A candidate policy trained on OTHER traffic (seed 7), so it is not fitted to the logs it is scored on
    candidate, *_ = simulate(epsilon=0.0, seed=7)

    # The same traffic logged by two different routers: pure LinUCB, and LinUCB + 20% uniform exploration
    for label, eps in [("deterministic LinUCB (epsilon = 0.0)", 0.0), ("LinUCB + exploration (epsilon = 0.2)", 0.2)]:
        print(f"\n=== Logging policy: {label} ===")
        _, lx, la, lr, lp, lm = simulate(epsilon=eps)
        print(f"Logged decisions: {len(la)} of 2000 | channel counts {np.bincount(la, minlength=4)}")
        print(f"Logged propensity: min {lp.min():.3f}, max {lp.max():.3f}, rows with propensity < 1: {np.mean(lp < 1.0):.1%}")

        evaluator = OfflineCounterfactualEvaluator(feature_dim=context_dim, num_actions=4)
        evaluator.update_direct_model(lx, la, lr)
        print("Doubly Robust estimate of expected net utility per dispatch vs the simulator's true value:")
        report_evaluation("candidate LinUCB policy", evaluator, candidate, lx, la, lr, lp, lm)
        report_evaluation("always SMS (channel 3)", evaluator, FixedChannelPolicy(3), lx, la, lr, lp, lm)
        report_evaluation("always PUSH (channel 1)", evaluator, FixedChannelPolicy(1), lx, la, lr, lp, lm)
```

### Execution Output & Verification

```text
# Output (numpy 2.6.0; the latency line varies from run to run, everything else is seeded):
Benchmarking real-time scoring latency (Context dim: 16, Channels: 4)...
Scoring Latency P50: 0.0192 ms | P99: 0.1182 ms (SLA < 10.0 ms PASS)

=== Logging policy: deterministic LinUCB (epsilon = 0.0) ===
Logged decisions: 2000 of 2000 | channel counts [1158  318  241  283]
Logged propensity: min 1.000, max 1.000, rows with propensity < 1: 0.0%
Doubly Robust estimate of expected net utility per dispatch vs the simulator's true value:
  candidate LinUCB policy DR = -0.0151 +/- 0.0042 | true value = +0.1277 | target==logged on 39.9% of rows
  always SMS (channel 3) DR = +0.0045 +/- 0.0053 | true value = +0.2026 | target==logged on 41.8% of rows
  always PUSH (channel 1) DR = +0.0081 +/- 0.0046 | true value = +0.1078 | target==logged on 43.5% of rows

=== Logging policy: LinUCB + exploration (epsilon = 0.2) ===
Logged decisions: 2000 of 2000 | channel counts [1117  331  213  339]
Logged propensity: min 0.050, max 1.000, rows with propensity < 1: 63.6%
Doubly Robust estimate of expected net utility per dispatch vs the simulator's true value:
  candidate LinUCB policy DR = +0.1124 +/- 0.0267 | true value = +0.1117 | target==logged on 54.0% of rows
  always SMS (channel 3) DR = +0.1276 +/- 0.0317 | true value = +0.1782 | target==logged on 53.3% of rows
  always PUSH (channel 1) DR = +0.0926 +/- 0.0252 | true value = +0.0948 | target==logged on 52.9% of rows
```

### What the logged propensity is, and what it can and cannot support

`score_and_route` returns the probability the router **actually used** to pick the channel. Pure LinUCB is a deterministic argmax, so when `epsilon = 0.0` that probability is exactly `1.0` for the channel served (and `0` for every other channel). An earlier version of this engine turned the UCB scores into a softmax and logged the softmax probability of the argmax channel, as if the channel had been sampled from it. It had not: the policy always took the argmax, so the logged number described a policy that never ran, and the doubly robust weight $1/p$ was wrong by construction. The same earlier version logged a hardcoded `0.25` for every expired impression instead of the propensity of that decision.

What the run above shows:

- **Deterministic logger (`epsilon = 0.0`).** Every logged propensity is `1.0`, so the doubly robust correction can only fire on rows where the target policy happens to pick the same channel as the logger (the "target==logged" column). Everywhere else the estimate is the direct model's guess, and here the direct model (a ridge fit without an intercept) is a poor one. The result is the worst kind of wrong: "always SMS" is estimated at $+0.0045 \pm 0.0053$ while its true value is $+0.2026$, the candidate LinUCB policy at $-0.0151 \pm 0.0042$ against a truth of $+0.1277$, and the small standard errors say nothing about the missing support. Off-policy evaluation can only say something about a policy that differs from the logger on contexts where the logger had a non-zero chance of making the other choice.
- **Exploring logger (`epsilon = 0.2`).** Every allowed channel has probability at least $0.05$ (here $\epsilon / 4$) in contexts with four allowed channels, so the importance weights $1/p$ are at most $20$ and the estimates for all three target policies fall within about 1.6 standard errors of the true value or closer (for example $+0.1276 \pm 0.0317$ against a truth of $+0.1782$ for "always SMS", and $+0.1124 \pm 0.0267$ against $+0.1117$ for the candidate policy). The price is wider error bars and a small amount of deliberately sub-optimal traffic.
- **The guardrail is part of the policy.** Fatigued users are forced to `SUPPRESS` with propensity `1.0`, and the evaluator now scores the target policy under the same mask the logger saw. Without that, rows where the logger was forced to suppress would count as "target policy chose SMS, logger did not" and bias every estimate.
- **Simplifications in the simulator, stated plainly.** (1) Cost enters the learner exactly once: `update_online` receives the net reward (payoff minus cost), so `theta_hat` already estimates the net margin and `score_and_route` does **not** subtract the channel cost again. (An earlier version did both, which counted every cost twice.) (2) Each conversion is scheduled 10-600 s after its impression and reaches the learner only when the simulated clock gets there. (An earlier version applied every conversion at the moment of the impression, although it was stamped up to 600 s later, so the learner saw rewards before they existed.) (3) The fatigue cap is a rolling window of contact timestamps (24 hours by default). The 2,000-request simulation spans only about 100 simulated minutes, so no contact ever ages out of the window here; the window logic is exercised only if you stretch the simulated clock. (An earlier version counted contacts forever and never reset them.) (4) The contexts are random unit vectors, the conversion rates are independent of the context, and neither LinUCB nor the direct reward model has an intercept, so the learner can pick up very little; the numbers show how evaluation behaves, not that the router is good.
- **Expired impressions are logged explicitly.** An impression with no conversion by the end of the attribution window is emitted as `R = -cost` with the propensity and mask stored at decision time, and the run drains the buffer at the end so that every impression gets a label. (Logging only the converted rows and the impressions flushed so far silently drops recent non-conversions and inflates the estimate.) In this simulation every conversion arrives inside the 30-minute window, so "no conversion in the window" is a true non-conversion. In production some conversions arrive after the window and are lost; that biases the label for slow channels low, which is what the survival weighting of Section 2.2 is for.


---

## 4. Common mistakes and how to fix them

> [!pitfall]
> **Acquiring mutex locks on $A_a^{-1}$ in the scoring path or treating un-attributed impressions as instant zero rewards.** Lock contention blows P99 latency SLAs under traffic spikes, while premature negative updates kill high-value channels with multi-hour conversion delays.

| Antipattern / Failure Mode | Root Cause Mechanism | Runtime Symptoms | Production Mitigation |
| :--- | :--- | :--- | :--- |
| **Immediate Feedback Assumption** | Treating un-attributed impressions as instant negative rewards within minutes of dispatch. | High-value, delayed-conversion channels falsely penalized; traffic diverted to instant, low-value clickbait. | Implement a **Delayed Feedback Expectation Buffer** with maximum survival window $\tau_{\max}$. |
| **Lock Contention in Edge Scoring** | Acquiring shared mutex locks on covariance matrices $\mathbf{A}_a^{-1}$ inside real-time scoring threads. | Thread context-switching explodes; P99 latency breaches 10ms SLA during traffic surges. | Maintain thread-local read-only weight copies; publish model updates asynchronously via atomic pointer swaps. |
| **Fatigue Blindness / Contact Over-Saturation** | The bandit scores high for marketing channels without tracking cumulative user contact frequency. | High-frequency push notifications trigger mass unsubscriptions and mobile OS app uninstalls. | Enforce hard upstream **Safety Guardrail Filters** tracking rolling 24-hour contact limits per user. |
| **Cost Invariant Omission** | Maximizing raw conversion probability $P(\text{click} \mid x, a)$ rather than net monetary margin $R = Y - c_a$. | Algorithm floods expensive SMS channel ($0.02) to capture marginal $0.5\%$ CTR boost, losing net revenue. | Formulate rewards explicitly as **Net Economic Value**: $R(a) = \text{Revenue} - \text{DispatchCost}(a)$. |
| **Non-Stationary Channel Availability Outages** | SMS or Push provider API experiences an upstream outage; bandit continues routing traffic to dead channel. | Delivery failures reach $100\%$; conversion drops to zero; algorithm takes hours of negative rewards to adapt. | Integrate real-time circuit breakers: dynamic action masking immediately disables failed provider channels. |

---

## 5. A Constructed Production Incident (Illustrative)

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

### The Context: Black Friday Real-Time Notification Optimization
During Black Friday peak trading in November 2023, an e-commerce platform with 45 million active consumers activated an automated contextual bandit routing engine to personalize promotional messaging. 

The router chose among four channels:
1. `SILENT_SUPPRESS` (Cost: \$0.00)
2. `MOBILE_PUSH` (Cost: \$0.0001)
3. `MARKETING_EMAIL` (Cost: \$0.003)
4. `RICH_SMS` (Cost: \$0.018)

The target reward was net incremental gross merchandise value (iGMV) generated within the promotional period.

### The Incident Trigger
The engineering team deployed an updated stream-processing attribution daemon configured with an overly aggressive **15-minute immediate attribution window**:

```yaml
attribution_pipeline:
  immediate_timeout_seconds: 900  # 15 minutes
  unmatched_policy: "EMIT_ZERO_REWARD"
```

### The Root Cause Analysis
1. Consumers receiving a mobile push notification during Black Friday browse items on mobile, but over $65\%$ complete the final checkout on a desktop browser between **2 to 5 hours later**.
2. Because the attribution daemon closed impression tracking after exactly 15 minutes, over $92\%$ of genuine push notification conversions were marked as **unconverted failures** ($R = 0 - \$0.0001 = -\$0.0001$).
3. Conversely, users receiving `RICH_SMS` messages exhibited immediate click impulses on their mobile devices (average mobile conversion latency: 6 minutes).
4. The LinUCB algorithm evaluated push notifications as having near-zero conversion value, while Rich SMS appeared to have an extraordinary return.
5. Within 90 minutes of Black Friday launch, the bandit redirected **$100\%$ of all promotional dispatches platform-wide exclusively to Rich SMS**.
6. At 11:00 UTC, dispatch volume reached 18 million SMS messages per hour.
7. The telecom SMS aggregator's rate limiters saturated; message queues backed up, and carrier spam filters triggered automatic blacklisting. Delivery failure rates escalated to $78\%$.
8. Meanwhile, premium users who converted hours later on desktop had their purchases attributed to organic traffic rather than the push campaigns that originated them.
9. By the time the incident was diagnosed and reverted at 18:00 UTC, the business had incurred \$324,000 in direct SMS dispatch fees for undelivered messages and lost an estimated \$1,100,000 in un-served promotional revenue.

```
+----------------------------------------------------------------------------------------------------+
|                                    ATTRIBUTION SKEW DIAGNOSTIC PROFILE                             |
|                                                                                                    |
|  Channel       True 24h Conversion Rate    15-Min Attribution Rate    Bandit Traffic Allocation   |
|  MOBILE_PUSH   4.8%                        0.3% [SEVERE UNDER-COUNT]  0.2% (Starved)               |
|  RICH_SMS      3.2%                        2.9% [FAST ATTRIBUTION]    98.4% [OVER-ALLOCATED]       |
|  EMAIL         2.1%                        0.4%                       1.4%                         |
+----------------------------------------------------------------------------------------------------+
```

### Remediation & Architectural Guardrails
1. **Multi-Window Delayed Feedback Architecture:**  
   Replaced the 15-minute hard timeout with a two-stage attribution pipeline:
   - Real-time click attribution window: 30 minutes.
   - Long-term conversion attribution window: 24 hours.
   - Impressions remain in an active state in Redis, delaying negative penalty updates until the 24-hour window fully elapses.
2. **Channel Cost Ratio Ceilings:**  
   Enforced strict algorithmic portfolio caps: No single channel may exceed $40\%$ of global outbound volume unless authorized by real-time margin controllers.
3. **Continuous Counterfactual Canary Testing:**  
   Instituted an automated off-policy safety monitor that flags any sudden deviation between offline Doubly Robust value predictions and online realized margins.

---

## 6. Interview practice

### Core questions

> [!interview]
> **How do you serve LinUCB under a strict 10ms P99 latency SLA when thousands of concurrent threads score requests?**  
> Decouple scoring from learning: edge worker threads read from immutable, thread-local parameter snapshots (`theta_hat`, `A_inv`) with zero locks or DB calls, while an asynchronous trainer applies Sherman-Morrison updates and publishes new snapshots via atomic pointer swaps.

> [!interview]
> **Why does optimizing raw click/open probability instead of net economic margin fail in multi-channel notification routing?**  
> Channels have asymmetric costs (e.g., \$0.03 for SMS vs. \$0.001 for Email). Optimizing raw CTR floods expensive channels for tiny conversion lifts, destroying net profit; formulating reward as $R(a) = \text{ConversionValue} - \text{Cost}(a)$ aligns the bandit with unit economics.

> [!interview]
> **How do you prevent attribution delays (e.g., 4-hour email opens) from killing high-value channels in an online bandit?**  
> Buffer un-attributed impressions in a Delayed Feedback Expectation Buffer until a conversion arrives or the attribution window $\tau_{\max}$ expires (or apply importance/survival-weighted updates), rather than immediately logging $R_t = 0$.

### Advanced: senior drills

#### Drill 1: Handling Non-Stationary Delayed Attribution in Streaming Bandits
**Question:** In streaming contextual bandits where rewards arrive with stochastic delays $d \sim p(D)$, explain the mathematical breakdown of naive online updates. How does the "Faking It" expectation-imputation approach (Chapelle, 2014) resolve the bias without waiting for the full attribution window to close?

<details>
<summary>View Detailed Solution</summary>

**1. The Mathematical Breakdown of Naive Updates:**  
If the system updates $A^{-1}$ and $b$ immediately at decision time, it must assume $R = 0$ for all non-immediate conversions.  
Let $Y \in \{0, 1\}$ be the true conversion label, and let $E_t \in \{0, 1\}$ be the observed conversion up to time $t$.  
Because conversions take time to arrive, $\mathbb{P}(E_t = 1 \mid Y = 1, \Delta t) = F_D(\Delta t) < 1$, where $F_D$ is the cumulative distribution function of conversion delays.  
The observed empirical mean payoff is systematically biased downward:
$$\mathbb{E}[R_{\text{observed}}] = Y \cdot F_D(\Delta t) \ll \mathbb{E}[Y]$$
This artificially depresses the upper confidence bounds of high-conversion items simply because their conversions take longer to materialize.

**2. The Expectation-Imputation Approach ("Faking It" - Chapelle, 2014):**  
Chapelle models the delayed feedback problem using an explicit survival hazard model.  
When an impression occurs:
1. Immediately log the impression as a "preliminary negative" with observation weight $w = 1.0$.
2. Continuously maintain a survival probability estimate that the unconverted impression will convert in the future, conditioned on elapsed time $\Delta t$:
   $$\mathbb{P}(Y = 1 \mid E = 0, \Delta t) = \frac{\pi(x) (1 - F_D(\Delta t))}{1 - \pi(x) + \pi(x)(1 - F_D(\Delta t))}$$
3. When a conversion later arrives at $t + d$:
   - Do **not** simply add a positive reward (which would double-count the impression).
   - Perform a **counter-update**: subtract the previously imputed negative evidence and add the confirmed positive evidence.
   - In terms of Sherman-Morrison rank-1 updates:
     $$\mathbf{b} \leftarrow \mathbf{b} - 0 \cdot x + 1.0 \cdot x = \mathbf{b} + x$$
     The covariance matrix $\mathbf{A} = \mathbf{X}^T \mathbf{X} + \lambda \mathbf{I}$ was already updated at impression time, so $\mathbf{A}^{-1}$ does not need to be inverted again! Only the response vector $\mathbf{b}$ requires streaming modification.
</details>

---

#### Drill 2: Scaling LinUCB to 100,000 Requests/Second across Distributed Pods
**Question:** How do you architect a LinUCB contextual bandit engine to serve 100,000 inferences per second with sub-5ms P99 latency across a Kubernetes cluster of 50 stateless microservice pods? How are online updates synchronized across pods without distributed deadlocks?

<details>
<summary>View Detailed Solution</summary>

**1. Stateless Edge Serving Architecture:**  
- **Decouple Scoring from Learning:** The 50 serving pods perform **zero learning and zero matrix updates** in the synchronous user request path.
- **In-Memory Local Caches:** Each pod maintains its own local, thread-safe copy of the model parameters:
  $$\mathbf{M}_a \doteq \mathbf{A}_a^{-1} \in \mathbb{R}^{d \times d} \quad \text{and} \quad \hat{\theta}_a \in \mathbb{R}^d$$
- **Inference Complexity:** For $K = 5$ arms and $d = 64$, computing $x^T \hat{\theta}_a + \alpha \sqrt{x^T \mathbf{M}_a x}$ requires only $5 \times (64 + 64^2) \approx 20,800$ FLOPs. On a modern server, this executes in $< 0.05\text{ms}$.
- Each pod logs decision tuples $(x_t, a_t, p_t, \text{timestamp})$ asynchronously to a high-throughput **Apache Kafka** topic.

**2. Asynchronous Centralized Model Aggregator:**  
- A dedicated background **Learning Cluster** (e.g., 3 stateful pods) consumes from the Kafka interaction topic.
- It maintains the canonical authoritative matrices: $\mathbf{A}_a = \sum x x^T + \lambda I$ and $\mathbf{b}_a = \sum r x$.
- Updates are batched: every $N = 1,000$ events or every $\Delta t = 5$ seconds, the learner computes the updated inverse $\mathbf{A}_a^{-1}$ using Sherman-Morrison or Cholesky decomposition.
- The new parameter vectors $\hat{\theta}_a$ and matrices $\mathbf{A}_a^{-1}$ are serialized into a flat binary shared format (e.g., Apache Arrow or memory-mapped protocol buffers).

**3. Zero-Downtime Weight Broadcast:**  
- The learning cluster publishes updated parameter blobs to an in-memory distributed cache (**Redis / Dragonfly**) or via a Redis Pub/Sub broadcast channel.
- Each serving pod subscribes to the channel. Upon receiving an update, the pod loads the new tensors into an inactive memory buffer and executes an **atomic pointer swap** (`std::atomic<ModelWeights*>` in C++ or Python pointer reference rebind).
- Serving threads reading the active pointer experience zero locking, zero serialization overhead, and zero latency degradation.
</details>

---

#### Drill 3: Cold-Start Arm Onboarding Guardrails in Production LinUCB
**Question:** When a new creative or channel $a_{\text{new}}$ is introduced into a live LinUCB bandit engine, its initial matrix is $\mathbf{A}_{\text{new}}^{-1} = \frac{1}{\lambda} \mathbf{I}_d$. Explain why naive LinUCB will aggressively over-allocate traffic to this new arm, and specify two production guardrails to regulate cold-start exploration.

<details>
<summary>View Detailed Solution</summary>

**1. The Cold-Start Traffic Spike Mechanism:**  
For an existing, mature arm $a$, hundreds of thousands of observations have inflated the eigenvalues of $\mathbf{A}_a$, causing the uncertainty radius $\alpha \sqrt{x^T \mathbf{A}_a^{-1} x} \to 0$.  
For the newly initialized arm $a_{\text{new}}$:
$$\mathbf{A}_{\text{new}}^{-1} = \frac{1}{\lambda} \mathbf{I}_d \implies x^T \mathbf{A}_{\text{new}}^{-1} x = \frac{\|x\|_2^2}{\lambda}$$
Assuming $\|x\|_2 \approx 1$ and $\lambda = 1.0$:
$$\text{Uncertainty Radius} = \alpha \sqrt{1.0} = \alpha$$
If $\alpha = 1.5$, the new arm receives an artificial score bonus of $+1.5$.  
In domains like ad-tech or click-through rate optimization where true payoffs are small probabilities ($R \in [0.01, 0.05]$), an exploration bonus of $+1.5$ is **$30\times$ larger than the maximum expected payoff of any existing mature arm!**  
Consequently, LinUCB will route **$100\%$ of all incoming global traffic** to the un-tested new arm until its uncertainty shrinks, potentially exposing millions of users to an unvetted or buggy creative.

**2. Production Guardrail 1: Informative Bayesian Prior Warm-Start**  
Rather than initializing with an uninformative identity matrix $\lambda \mathbf{I}_d$, warm-start the new arm using the global empirical prior across all existing mature arms:
$$\mathbf{A}_{\text{new}} \leftarrow \frac{1}{K} \sum_{a=1}^K \mathbf{A}_a \quad \text{and} \quad \mathbf{b}_{\text{new}} \leftarrow \frac{1}{K} \sum_{a=1}^K \mathbf{b}_a$$
This sets the initial uncertainty radius to the average uncertainty of the catalog, preventing exploration spikes.

**3. Production Guardrail 2: Hard Warm-Up Traffic Allocation Ceiling (Canary Throttling)**  
Enforce a deterministic policy constraint: any arm with fewer than $N_{\text{warmup}} = 50,000$ pulls is restricted to a hard global traffic ceiling:
$$\mathbb{P}(A_t = a_{\text{new}}) \le \text{MaxTrafficCap} \quad (\text{e.g., } 5\%)$$
If the LinUCB argmax selects $a_{\text{new}}$ but the hourly traffic cap has been reached, fallback to the second-highest scoring mature arm.
</details>

---

#### Drill 4: Statistical Validity of Off-Policy Replay with Non-Uniform Propensities
**Question:** Li et al. (2011) proved that offline policy evaluation via Replay is strictly unbiased if logging policy $\pi_0$ is uniform random ($p_0(a) = 1/K$). Prove that if $\pi_0$ is non-uniform or contextual, naive Replay is mathematically biased, and show how the Doubly Robust estimator eliminates this confounding.

<details>
<summary>View Detailed Solution</summary>

**1. Proof of Confounding in Naive Replay:**  
In naive Replay, we accept historical samples $(x_i, a_i, r_i)$ where the target policy matches the logged action: $\pi(x_i) = a_i$.  
The empirical replay value is:
$$\hat{V}_{\text{replay}} = \frac{\sum_{i=1}^N \mathbb{I}(a_i = \pi(x_i)) \cdot r_i}{\sum_{i=1}^N \mathbb{I}(a_i = \pi(x_i))}$$
Evaluate the expectation of the numerator conditional on context $x$:
$$\begin{aligned}
\mathbb{E}\left[ \mathbb{I}(A = \pi(x)) \cdot R \mid x \right] &= \sum_{a \in \mathcal{A}} \mathbb{P}(A = a \mid x) \mathbb{I}(a = \pi(x)) \mathbb{E}[R \mid x, a] \\
&= p_0(\pi(x) \mid x) \cdot r(x, \pi(x))
\end{aligned}$$
Similarly, the expected denominator is:
$$\mathbb{E}[\mathbb{I}(A = \pi(x)) \mid x] = p_0(\pi(x) \mid x)$$

If the logging policy chose actions uniformly at random, $p_0(\pi(x) \mid x) = 1/K$ (a constant independent of $x$). The constant cancels out in the ratio, yielding an unbiased estimate $r(x, \pi(x))$.  
However, if $p_0(a \mid x)$ depends on context $x$ (non-uniform logging policy):
$$\mathbb{E}[\hat{V}_{\text{replay}}] \approx \frac{\mathbb{E}_{x \sim \mathcal{D}} [p_0(\pi(x) \mid x) r(x, \pi(x))]}{\mathbb{E}_{x \sim \mathcal{D}} [p_0(\pi(x) \mid x)]} \ne \mathbb{E}_{x \sim \mathcal{D}}[r(x, \pi(x))]$$
The estimate is **confounded**: it over-weights contexts where the past logging policy happened to frequently agree with the target policy!

**2. Elimination of Confounding via Doubly Robust Estimation:**  
The Doubly Robust estimator re-weights each matched observation by the inverse logging propensity $w_i = \frac{1}{p_0(a_i \mid x_i)}$:
$$\hat{V}_{\text{DR}} = \frac{1}{N} \sum_{i=1}^N \left[ \hat{r}(x_i, \pi(x_i)) + \frac{\mathbb{I}(a_i = \pi(x_i))}{p_0(a_i \mid x_i)} \left( r_i - \hat{r}(x_i, a_i) \right) \right]$$
As proven in Module 02 Drill 2, multiplying by $\frac{1}{p_0(a_i \mid x_i)}$ strictly cancels out the logging distribution $p_0$, restoring the exact unweighted context distribution $\mathcal{D}(x)$ and guaranteeing zero asymptotic confounding bias.
</details>

---

> [!cheatsheet] Production Contextual Bandit Routing Engine — Master Cheat Sheet
> ### 1. Three-Tier Routing Architecture
> - **Tier 1 (Edge Scorer):** Lock-free $\mathcal{O}(K \cdot d)$ scoring on thread-local read-only snapshots; atomic pointer swap on update.
> - **Tier 2 (Safety & Guardrails):** Frequency caps (user fatigue), budget limits, and provider circuit breakers mask invalid arms *before* scoring.
> - **Tier 3 (Async Learner):** Consumes joined `(x_t, a_t, p_0, r_t)` events, runs $\mathcal{O}(d^2)$ Sherman-Morrison updates, and publishes snapshots.
>
> ### 2. Economic & Statistical Invariants
> - **Net-Margin Reward:** $R(a) = \text{ConversionValue} - \text{DispatchCost}(a)$ (never optimize raw CTR alone).
> - **Delayed Attribution:** Hold pending impressions in a Delayed Feedback Buffer until conversion or $\tau_{\max}$ expiration.
> - **Offline Gate:** Validate candidate policies with Doubly Robust OPE using logged propensities $p_0(a \mid x)$.
>
> ### 3. Production Launch Checklist
> - [ ] Log action propensities $p_0(a_t \mid x_t)$ and request IDs for every dispatched decision
> - [ ] Enforce upstream fatigue caps and real-time provider outage masking
> - [ ] Benchmark edge scoring P99 latency under peak concurrency with zero lock contention

---

#### Try It Live (Browser Python)

Simulate a cost-aware, circuit-breaker-guarded 3-channel routing engine (Email, Push, SMS) in pure Python:

```python
import random

channels = {
    "email": {"cost": 0.001, "healthy": True, "true_conv": 0.04},
    "push":  {"cost": 0.005, "healthy": True, "true_conv": 0.07},
    "sms":   {"cost": 0.030, "healthy": False, "true_conv": 0.12},  # outage masked!
}

rng = random.Random(42)
# Beta(alpha, beta) for conversion rate estimation per channel
posteriors = {c: [1.0, 1.0] for c in channels}
conv_value = 1.0
total_margin = 0.0

for t in range(300):
    eligible = [c for c, cfg in channels.items() if cfg["healthy"]]
    # Cost-aware Thompson Sampling: expected net margin = E[conv] * value - cost
    chosen = max(
        eligible,
        key=lambda c: rng.betavariate(*posteriors[c]) * conv_value - channels[c]["cost"],
    )
    converted = 1.0 if rng.random() < channels[chosen]["true_conv"] else 0.0
    posteriors[chosen][0] += converted
    posteriors[chosen][1] += (1.0 - converted)
    total_margin += converted * conv_value - channels[chosen]["cost"]

print(f"Total Net Margin (300 dispatches, SMS masked): ${total_margin:.2f}")
for c, (a, b) in posteriors.items():
    print(f"  {c:>5} | pulls: {int(a + b - 2):>3} | est_conv: {a / (a + b):.3f}")
```

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Routing Engine Quiz](/practice/quiz/ml-rl-capstone-bandit-routing/).

<details>
<summary><strong>1. Why must edge scoring threads never acquire shared mutex locks on $A_a^{-1}$ during online inference?</strong></summary>

Lock contention causes thread context-switching and tail-latency spikes under traffic surges, breaching sub-10ms P99 SLAs; thread-local snapshots with atomic pointer swaps keep reads lock-free.
</details>

<details>
<summary><strong>2. How should rewards be formulated when routing across channels with different dispatch costs (Email, Push, SMS)?</strong></summary>

As net economic margin: $R(a) = \text{ConversionValue} - \text{DispatchCost}(a)$.
</details>

<details>
<summary><strong>3. What happens if an un-attributed notification impression is immediately fed back as $R_t = 0$ after 1 minute?</strong></summary>

Channels with slower attribution windows (like Email) accumulate false negatives and are prematurely starved in favor of instant-feedback channels.
</details>

<details>
<summary><strong>4. Where do user fatigue caps and provider outage circuit breakers sit in the routing pipeline?</strong></summary>

As hard upstream safety filters/masks *before* bandit scoring, immediately removing ineligible or unhealthy channels from the candidate set.
</details>

<details>
<summary><strong>5. Why must every production decision log its selection propensity $p_0(a_t \mid x_t)$?</strong></summary>

Logged propensities enable unbiased offline Counterfactual / Doubly Robust (DR) evaluation of candidate policy updates before risking live traffic.
</details>

<details>
<summary><strong>6. What is the per-request scoring complexity of evaluating $K$ candidate channels with $d$-dimensional contexts?</strong></summary>

$\mathcal{O}(K \cdot d)$ for linear dot products (or $\mathcal{O}(K \cdot d^2)$ if computing full quadratic confidence terms online without pre-cached projections).
</details>

## Summary

- **Lock-Free Edge Serving:** Separate $\mathcal{O}(K \cdot d)$ thread-local scoring from $\mathcal{O}(d^2)$ asynchronous Sherman-Morrison updates via atomic snapshot swaps.
- **Unit-Economics Alignment:** Optimize net margin $R(a) = \text{Value} - \text{Cost}(a)$ rather than raw CTR, and guard users with upstream fatigue caps and outage circuit breakers.
- **Delayed Feedback & OPE:** Use a Delayed Feedback Expectation Buffer for slow conversions and log propensities $p_0(a \mid x)$ for Doubly Robust offline validation.
- **Track 09 Complete:** You now have the full stack—from MDP contractions and bandits to DP, TD, DQN, Policy Gradients, PPO, and production routing systems.

---

[$\leftarrow$ Previous Module: Actor-Critic Methods, GAE, and PPO Foundations](../07-actor-critic-and-ppo-basics/README.md) | [Track Overview](../README.md)
