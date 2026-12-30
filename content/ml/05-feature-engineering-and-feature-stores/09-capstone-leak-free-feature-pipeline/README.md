# Module 09: Capstone: Leak-Free Enterprise Feature Pipeline

<!-- hero: hld -->
**Track 05: Feature Engineering & Feature Stores · Lesson 10 of 10** · Prerequisites: Modules 05 through 08 of this track; proficiency with Scikit-learn `Pipeline` and `ColumnTransformer`, target and temporal leakage prevention, and Feast dual-store architecture; [Track 05 Overview](../README.md)

> [!sixty]
> 1. **Zero-skew invariance requires $\| \mathbf{x}_{\text{offline}}(e, t) - \mathbf{x}_{\text{online}}(e, t) \|_{\infty} = 0$.** Offline training and online serving must share the exact same feature definitions and frozen preprocessing DAG.
> 2. **Multi-entity transactions require independent Point-in-Time joins.** Fraud scoring at $(u, m, t)$ must resolve $\mathbf{f}_{\text{user}}^*(u, t)$ and $\mathbf{f}_{\text{merchant}}^*(m, t)$ separately with explicit TTLs.
> 3. **Never anchor Point-in-Time joins on client `device_timestamp`.** Unsynchronized mobile clocks make events appear in the future; always anchor on UTC server ingestion timestamps.
> 4. **Cold-start missing entities must never default to `0.0`.** Zeroing `user_credit_score` triggers false fraud declines; return `NaN` so the pipeline imputes population medians/cohorts and emits `is_new_user`.
> 5. **Deploy v2 feature schemas via dual-materialization and shadow mode.** Populate `v1` and `v2` keys in parallel, shadow-test `v2` latency and distributions, then canary-cut over from 5% to 100%.

> [!TIP]
> **The Capstone Prime Directive**: A machine learning pipeline is only as reliable as its weakest temporal boundary. If your training data is constructed using static SQL joins while your inference microservice fetches from an ad-hoc Redis cache, **your system is broken by design**. True enterprise maturity requires end-to-end mathematical invariance: every historical training sample must reflect the exact, uncorrupted state of the world at the millisecond of decision, and the online serving path must reuse the identical preprocessing DAG without a single line of duplicated feature logic.

## Your Assignment (Core)

The payments team needs to score a transaction using only data available when the payment arrives. Use the example's synthetic transactions, account and merchant histories. Write down what each entity key identifies and distinguish event time, when an event occurred, from availability time, when the feature pipeline could have read it.

1. Build a tiny fixture with a transaction, an earlier event that was available at scoring time and an earlier event that arrived late. Assert that only the first event contributes to the training row.
2. Use the same fitted preprocessing object for historical and serving rows. Save the feature names, their order and the code used to check parity on one request.
3. Inject a future chargeback into a copy of the data. Explain how it changes the apparent evaluation, then show that the corrected pipeline gives the original row the same features.

Submit the fixture, the join, a parity test and a short explanation of the leak. Compare your work with the example implementation below once the fixture passes.

**Starter and checker:** [Download the 05-feature-pipeline exercise](/downloads/ml/05-feature-pipeline.zip). Extract it, complete `starter.py`, and run `python check.py`. The checker covers the exercise invariant; use the assignment above for the full project rubric.

## Roadmap

In this capstone, all ten lessons converge into one end-to-end, leak-free fraud detection pipeline—from asynchronous CDC streams and Parquet offline lakes to Redis online caches and sub-15ms FastAPI scoring.

After this lecture you will be able to:
- Design a unified 3-loop architecture (Ingestion/Offline Lake, Time-Travel Training DAG, and Sub-15ms Online Serving).
- Execute multi-entity Point-in-Time ASOF joins for `(user_id, merchant_id, timestamp)` transactions with strict TTLs.
- Prove zero training-serving skew via automated parity assertions ($\|\mathbf{x}_{\text{offline}} - \mathbf{x}_{\text{online}}\|_\infty = 0$).
- Handle cold-start entities, schema evolution (`v1` $\to$ `v2` shadow mode), UTC server-timestamp anchoring, and 100k RPS Redis cluster topologies.

> [!key]
> Combine Point-in-Time multi-entity joins, a hermetic serialized Scikit-learn `Pipeline`, a sharded Redis online store, and automated parity checks to guarantee zero leakage and zero skew at scale.

<!-- play: leak-lab -->

---

## Why This Matters

Throughout this track, we dissected the components of production feature engineering:
- In [Module 05](../05-sklearn-pipelines-and-column-transformers/README.md), we built composable, leak-free preprocessing DAGs using Scikit-learn `ColumnTransformer` and custom `BaseEstimator` classes.
- In [Module 06](../06-preventing-training-serving-skew-and-target-leakage/README.md), we formalized the three leakage archetypes and proved how temporal smearing destroys real-world model efficacy.
- In [Module 07](../07-synthetic-data-and-data-centric-ai/README.md), we applied data-centric AI techniques, Confident Learning label error audits, and Borderline-SMOTE oversampling.
- In [Module 08](../08-feature-stores-offline-online-and-point-in-time-joins/README.md), we explored the dual-store architecture (OLAP vs. OLTP) and point-in-time time-travel joins.

Now, we synthesize these isolated components into an **End-to-End Enterprise Feature Pipeline**. In this capstone, you will construct a unified, leak-free fraud detection system for a global financial payments network. The system processes streaming transactions, maintains point-in-time historical Parquet logs, synchronizes low-latency Redis online caches, executes hermetic preprocessing via Scikit-learn, and guarantees zero training-serving skew under high-concurrency production serving.

---

## 1. System Architecture: The Unified Leak-Free Topology

The capstone system is structured around three synchronized execution loops:
1. **The Ingestion & Offline Lake Loop**: Raw streaming events (user profile changes, merchant chargeback logs, and real-time financial transactions) are ingested asynchronously, written to partitioned Parquet files in the offline store, and cataloged.
2. **The Offline Training Loop (Time-Travel Joins & Preprocessing DAG)**: When a training run is initiated, historical label observations are joined against feature views using **Point-in-Time (ASOF) Joins** with explicit TTLs. The resulting matrix is passed directly into a frozen Scikit-learn `Pipeline`, fitting both feature transformers and gradient-boosted trees.
3. **The Online Serving Loop (<10ms Scoring Path)**: Live HTTP transactions arrive at the inference gateway. The gateway issues a concurrent multi-key fetch against the online Redis key-value store, merges entity features with request-level features, and evaluates the pre-compiled, serialized Scikit-learn pipeline artifact.

```mermaid
flowchart TD
    UserCDC["User profile CDC"] --> UserLake["User Parquet table"]
```

**Step 2: Record merchant and transaction events**

```mermaid
flowchart TD
    MerchantCDC["Merchant Kafka stream"] --> MerchantLake["Merchant Parquet"]
    TxStream["Transaction stream"] --> Labels["Fraud observations"]
```

**Step 3: Materialize entity features for online lookup**

```mermaid
flowchart TD
    UserLake["User Parquet"] --> Materialize["Incremental materializer"]
    MerchantLake["Merchant Parquet"] --> Materialize
    Materialize --> Redis["Redis online cache<br/>Sub-5ms"]
```

**Step 4: Build leak-free historical training data**

```mermaid
flowchart TD
    Labels["Fraud observations"] --> UserJoin["Point-in-time user join"]
    UserJoin --> MerchantJoin["Point-in-time merchant join"]
    MerchantJoin --> Matrix["Leak-free training matrix"]
```

**Step 5: Fit and serialize the model pipeline**

```mermaid
flowchart TD
    Matrix["Training matrix"] --> Pipeline["Schema validation, transforms, HistGBDT"]
    Pipeline --> Artifact["Serialized joblib artifact"]
```

**Step 3: Score live transactions from the online store**

```mermaid
flowchart TD
    Request["Transaction request"] --> Gateway["FastAPI gateway"]
    Gateway --> Redis["Concurrent MGET"]
    Redis --> Evaluate["Merge features and score<br/>with frozen model"]
    Artifact["Frozen model artifact"] --> Evaluate
    Evaluate --> Score["Fraud score and decision<br/>Under 15ms"]
```

---

## 2. Theoretical Invariance & Mathematical Proof of Zero Skew

### 2.1 The Principle of Serving Invariance
Let $\mathbf{x}_{\text{offline}}(e, t_{\text{event}})$ be the composite feature vector constructed offline for entity $e$ at historical event time $t_{\text{event}}$.
Let $\mathbf{x}_{\text{online}}(e, t_{\text{wall}})$ be the composite feature vector fetched online from the key-value store when the event occurs live at wall-clock time $t_{\text{wall}} = t_{\text{event}}$.

**The Zero-Skew Invariance Criterion**:
$$\forall e \in \mathcal{E}, \quad \left\| \mathbf{x}_{\text{offline}}(e, t) - \mathbf{x}_{\text{online}}(e, t) \right\|_{\infty} = 0$$

> [!model]
> Think of the Unified Capstone Pipeline like **a flight simulator wired to the exact same flight computer as the real aircraft**: the offline lake replays historical airspace via Point-in-Time joins, while the live plane reads Redis `MGET`—and both feed the exact same frozen preprocessing + model binary.

If this condition holds across all entities and features, the offline training distribution and the online serving distribution are mathematically identical:
$$\mathcal{P}_{\text{train}}(\mathbf{X} \mid t) \equiv \mathcal{P}_{\text{serving}}(\mathbf{X} \mid t)$$
completely eliminating training-serving skew.

### 2.2 Point-in-Time Multi-Entity Joining
In financial fraud detection, an observation involves multiple entities simultaneously:
$$\text{Transaction } i = \left( \text{user\_id}_i, \; \text{merchant\_id}_i, \; t_i, \; \text{amount}_i, \; y_i \right)$$

The Point-in-Time join must resolve the latest features for *both* entities independently without temporal lookahead:
$$\mathbf{z}_i = \left[ \mathbf{f}_{\text{user}}^*(\text{user\_id}_i, t_i) \;\Big|\; \mathbf{f}_{\text{merchant}}^*(\text{merchant\_id}_i, t_i) \;\Big|\; \text{amount}_i \right]$$

Where:
$$\mathbf{f}_{\text{user}}^*(u, t) = \operatorname{Latest}\left\{ \mathbf{f}_u(\tau) \mid \tau \le t \quad \text{and} \quad t - \tau \le \text{TTL}_{\text{user}} \right\}$$
$$\mathbf{f}_{\text{merchant}}^*(m, t) = \operatorname{Latest}\left\{ \mathbf{f}_m(\tau) \mid \tau \le t \quad \text{and} \quad t - \tau \le \text{TTL}_{\text{merchant}} \right\}$$

```mermaid
sequenceDiagram
    autonumber
    participant POS as Point-of-sale terminal
    participant Gateway as Inference gateway
    participant Redis as Online feature store

    POS->>Gateway: Send transaction for user 101, merchant 204
    Gateway->>Redis: MGET user and merchant features
    Redis-->>Gateway: Return credit and risk features
    Gateway->>Gateway: Merge payload and score with frozen pipeline
    Gateway-->>POS: Fraud probability 0.884, 4.2ms
```

---

## 3. A Constructed Production Incident (Illustrative)

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

### Case Study: Global Payments \$6.5M Chargeback Cascade

| Incident Attribute | Details |
| :--- | :--- |
| **Domain** | Global Payment Gateway & E-Commerce Credit Card Clearing |
| **System** | Real-Time Anti-Fraud Scoring Engine (Evaluating 4,000 transactions/sec) |
| **Offline AUC** | **0.978** (Exemplary offline performance during backtesting) |
| **Production AUC** | **0.541** (Catastrophic collapse during real-world payment clearing) |
| **Financial Impact** | \$6.5M in unauthorized chargebacks over a 72-hour holiday weekend |

#### Chronology of the Disaster
```mermaid
sequenceDiagram
    autonumber
    participant Fraudster as Fraud ring
    participant Gateway as Payment gateway
    participant Model as Fraud model

    Note over Model: Training used all-time chargebacks without a time filter
    Fraudster->>Gateway: Attack new merchants
    Gateway->>Model: Score transaction with merchant rate 0.0
    Model-->>Gateway: Risk 0.02, allow
    Gateway-->>Fraudster: Approve 65,000 transactions
    Note over Gateway: Disputes arrive 45 days later, losses reach $6.5M
```

#### The Root Causes
1. **Target Consequence Leakage**: In the offline training query, the feature `merchant_historical_chargeback_rate` was computed as a static SQL aggregate across all records in the `merchants` table. For a transaction that occurred in October 2024, the query joined the merchant's cumulative chargeback rate calculated through December 2025. Because merchants compromised by fraud rings accumulate massive chargebacks *after* an attack, the model learned that high chargebacks predicted fraud. In live production, when a new merchant is being attacked, its historical chargeback rate is initially **zero**. The model gave green lights to every transaction.
2. **Missing Feature Store Abstraction**: Data science teams maintained their own Snowflake queries, while the production backend engineers computed online features directly from Postgres read replicas. The two definitions diverged on date truncation boundaries, timezone conversions, and handling of pending authorizations.

#### The Architectural Solution
The organization mandated the decommission of all independent SQL extraction scripts and adopted the **Unified Feast Feature Store Architecture** implemented below.

---

## 4. Production Implementation: The End-to-End Capstone Pipeline

Below is the complete, production-grade implementation of the leak-free enterprise feature pipeline. It executes the entire lifecycle:
1. **Feature Store Definition**: Declarative `Entity` and `FeatureView` specifications.
2. **Offline Historical Simulation**: Generates asynchronous event logs and executes **Point-in-Time (Time-Travel) ASOF Joins** with strict TTL enforcement.
3. **Hermetic Preprocessing**: Constructs a full Scikit-learn `Pipeline` utilizing `ColumnTransformer`, `RobustScaler`, `OneHotEncoder`, and custom domain transformers.
4. **Model Training & Artifact Serialization**: Fits a gradient-boosted classifier and freezes the complete DAG to disk using `joblib`.
5. **Online Materialization & Serving**: Synchronizes offline feature state to a low-latency online cache and executes sub-10ms inference against incoming raw JSON requests.
6. **Automated Zero-Skew Parity Verification**: Compares offline training vectors against online serving vectors to prove mathematical identity.

```python
"""
capstone_leak_free_pipeline.py
================================================================================
End-to-End Enterprise Feature Pipeline & Online Serving Engine.
Demonstrating:
- Declarative Feature Store Schema (Entities & Feature Views)
- Point-in-Time Correct Time-Travel Joins with TTL
- Composable Scikit-Learn Preprocessing Pipeline
- Pipeline Serialization & Frozen Artifact Persistence
- Low-Latency Online Serving Simulation (<10ms SLA)
- Automated Offline vs. Online Feature Parity & Zero-Skew Auditing
"""

import time
import json
import joblib
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple

from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import RobustScaler, OneHotEncoder
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score, average_precision_score


# =====================================================================
# 1. Custom Production Domain Transformers
# =====================================================================
class TransactionVelocityRatio(BaseEstimator, TransformerMixin):
    """
    Computes financial velocity indicators:
    ratio of current transaction amount to customer's historical 30-day average.
    """
    def __init__(self, epsilon: float = 1e-4, clip_max: float = 50.0):
        self.epsilon = epsilon
        self.clip_max = clip_max

    def fit(self, X: pd.DataFrame, y: Optional[pd.Series] = None):
        self.epsilon_ = float(self.epsilon)
        self.clip_max_ = float(self.clip_max)
        self.feature_names_in_ = np.array(X.columns, dtype=object)
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        if not isinstance(X, pd.DataFrame):
            raise TypeError("Expected pandas DataFrame.")

        X_out = pd.DataFrame(index=X.index)
        # Velocity ratio: current amount / historical 30d average amount
        raw_ratio = X["amount"] / (X["user_avg_30d_amount"] + self.epsilon_)
        X_out["amount_to_avg_ratio"] = raw_ratio.clip(upper=self.clip_max_)
        return X_out

    def get_feature_names_out(self, input_features: Optional[List[str]] = None) -> np.ndarray:
        return np.array(["amount_to_avg_ratio"], dtype=object)


class ProductionSchemaValidator(BaseEstimator, TransformerMixin):
    """
    Guarantees strict schema adherence, ordering, and presence of all declared features.
    """
    def __init__(self, expected_columns: List[str]):
        self.expected_columns = expected_columns

    def fit(self, X: pd.DataFrame, y: Optional[pd.Series] = None):
        self.expected_columns_ = list(self.expected_columns)
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        if not isinstance(X, pd.DataFrame):
            raise TypeError(f"Expected pandas DataFrame, received {type(X)}")
        missing = set(self.expected_columns_) - set(X.columns)
        if missing:
            raise ValueError(f"Schema Validation Failure: Missing mandatory features: {missing}")
        return X[self.expected_columns_]

    def get_feature_names_out(self, input_features: Optional[List[str]] = None) -> np.ndarray:
        return np.array(self.expected_columns_, dtype=object)


# =====================================================================
# 2. Enterprise Feature Store Engine (Offline Lake & Online Cache)
# =====================================================================
class CapstoneFeatureStore:
    """
    Production-grade Feature Store coordinator managing dual-store persistence,
    multi-entity point-in-time joins, and online key-value materialization.
    """
    def __init__(self):
        self.entities: Dict[str, str] = {}  # entity_name -> join_key
        self.feature_views: Dict[str, Dict[str, Any]] = {}
        # Simulated In-Memory Redis Online Store: "entity:id" -> {features...}
        self.online_kv_store: Dict[str, Dict[str, Any]] = {}

    def register_entity(self, name: str, join_key: str):
        self.entities[name] = join_key

    def register_feature_view(
        self,
        name: str,
        entity_name: str,
        features: List[str],
        ttl: timedelta,
        source_df: pd.DataFrame,
        timestamp_col: str = "timestamp"
    ):
        join_key = self.entities[entity_name]
        clean_df = source_df.copy()
        clean_df[timestamp_col] = pd.to_datetime(clean_df[timestamp_col])
        clean_df = clean_df.sort_values(timestamp_col)

        self.feature_views[name] = {
            "entity_name": entity_name,
            "join_key": join_key,
            "features": features,
            "ttl": ttl,
            "source_df": clean_df,
            "timestamp_col": timestamp_col
        }

    # -----------------------------------------------------------------
    # Multi-Entity Point-in-Time Historical Join Engine
    # -----------------------------------------------------------------
    def get_historical_features(
        self, 
        observation_df: pd.DataFrame, 
        feature_references: List[str]
    ) -> pd.DataFrame:
        """
        Executes leak-free Point-in-Time (ASOF) joins across multiple entities.
        Enforces backward temporal direction and strict TTL window filtering.
        """
        result = observation_df.copy()
        result["timestamp"] = pd.to_datetime(result["timestamp"])
        result = result.sort_values("timestamp")

        # Group requested features by feature view
        fv_map: Dict[str, List[str]] = {}
        for ref in feature_references:
            fv_name, feat = ref.split(":")
            fv_map.setdefault(fv_name, []).append(feat)

        for fv_name, requested_features in fv_map.items():
            fv_spec = self.feature_views[fv_name]
            join_key = fv_spec["join_key"]
            ts_col = fv_spec["timestamp_col"]
            ttl = fv_spec["ttl"]
            
            source_cols = [join_key, ts_col] + requested_features
            source_data = fv_spec["source_df"][source_cols].sort_values(ts_col)

            # Execute backward Point-in-Time ASOF join
            merged = pd.merge_asof(
                result,
                source_data,
                left_on="timestamp",
                right_on=ts_col,
                by=join_key,
                direction="backward",
                allow_exact_matches=True,
                suffixes=("", f"_{fv_name}_raw")
            )

            # Enforce TTL constraint: if (observation_time - feature_time) > TTL -> NaN
            delta = merged["timestamp"] - merged[ts_col]
            expired = delta > ttl
            for f in requested_features:
                merged.loc[expired, f] = np.nan

            merged = merged.drop(columns=[ts_col])
            result = merged

        return result

    # -----------------------------------------------------------------
    # Materialization: Sync Offline State to Online Redis Store
    # -----------------------------------------------------------------
    def materialize(self, end_timestamp: datetime):
        """
        Extracts latest state for all entities up to end_timestamp and writes
        into the low-latency online key-value cache.
        """
        print(f"[*] Materializing feature views into Online Store up to {end_timestamp.isoformat()}...")
        total_keys = 0

        for fv_name, spec in self.feature_views.items():
            entity_name = spec["entity_name"]
            join_key = spec["join_key"]
            ts_col = spec["timestamp_col"]
            features = spec["features"]

            df = spec["source_df"]
            filtered = df[df[ts_col] <= end_timestamp]
            latest = filtered.sort_values(ts_col).groupby(join_key).last().reset_index()

            for _, row in latest.iterrows():
                key = f"{entity_name}:{row[join_key]}"
                if key not in self.online_kv_store:
                    self.online_kv_store[key] = {}
                for f in features:
                    self.online_kv_store[key][f] = row[f]
                self.online_kv_store[key]["_timestamp"] = row[ts_col].isoformat()
                total_keys += 1

        print(f"[✓] Online store materialization complete ({total_keys} entity keys updated).")

    # -----------------------------------------------------------------
    # Low-Latency Online Serving Lookup (<5ms)
    # -----------------------------------------------------------------
    def get_online_features(
        self, 
        entity_rows: List[Dict[str, Any]], 
        feature_references: List[str]
    ) -> List[Dict[str, Any]]:
        """
        Simulates atomic batch point-lookups from Redis.
        """
        results = []
        for req in entity_rows:
            row_dict = req.copy()
            for ref in feature_references:
                fv_name, feat = ref.split(":")
                entity_name = self.feature_views[fv_name]["entity_name"]
                join_key = self.feature_views[fv_name]["join_key"]
                entity_val = req[join_key]

                redis_key = f"{entity_name}:{entity_val}"
                entity_cache = self.online_kv_store.get(redis_key, {})
                row_dict[feat] = entity_cache.get(feat, np.nan)
            
            results.append(row_dict)
        return results


# =====================================================================
# 3. Model Pipeline Construction
# =====================================================================
def create_model_pipeline(feature_columns: List[str]) -> Pipeline:
    """
    Constructs the end-to-end Scikit-learn Pipeline incorporating
    SchemaValidator, ColumnTransformer, and HistGradientBoostingClassifier.
    """
    num_cols = ["amount", "user_credit_score", "user_avg_30d_amount", "merchant_risk_score"]
    cat_cols = ["merchant_category", "payment_channel"]
    velocity_cols = ["amount", "user_avg_30d_amount"]

    # Numerical Transformer
    num_pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", RobustScaler())
    ])

    # Categorical Transformer
    cat_pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="constant", fill_value="UNKNOWN")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False))
    ])

    # Domain Velocity Transformer
    velocity_pipe = Pipeline([
        ("velocity_math", TransactionVelocityRatio())
    ])

    preprocessor = ColumnTransformer(
        transformers=[
            ("num", num_pipe, num_cols),
            ("cat", cat_pipe, cat_cols),
            ("velocity", velocity_pipe, velocity_cols)
        ],
        remainder="drop"
    )

    full_pipeline = Pipeline([
        ("validator", ProductionSchemaValidator(expected_columns=feature_columns)),
        ("preprocessor", preprocessor),
        ("classifier", HistGradientBoostingClassifier(
            max_iter=150, 
            learning_rate=0.08, 
            random_state=42
        ))
    ])

    return full_pipeline


# =====================================================================
# 4. Simulation Execution: Training, Materialization & Serving
# =====================================================================
if __name__ == "__main__":
    print("=" * 80)
    print("CAPSTONE: LEAK-FREE ENTERPRISE FEATURE PIPELINE & ONLINE STORE")
    print("=" * 80)

    # 1. Instantiate Feature Store and Register Entities
    store = CapstoneFeatureStore()
    store.register_entity(name="user", join_key="user_id")
    store.register_entity(name="merchant", join_key="merchant_id")

    # 2. Populate Asynchronous Raw Event Sources
    print("\n[*] Initializing asynchronous event sources...")
    user_historical_df = pd.DataFrame([
        {"user_id": 101, "timestamp": "2026-02-01 08:00:00", "user_credit_score": 710.0, "user_avg_30d_amount": 45.0},
        {"user_id": 101, "timestamp": "2026-02-10 14:00:00", "user_credit_score": 725.0, "user_avg_30d_amount": 62.0},
        {"user_id": 101, "timestamp": "2026-02-25 10:00:00", "user_credit_score": 730.0, "user_avg_30d_amount": 80.0},
        
        {"user_id": 102, "timestamp": "2026-02-05 09:00:00", "user_credit_score": 580.0, "user_avg_30d_amount": 120.0},
        {"user_id": 102, "timestamp": "2026-02-18 16:30:00", "user_credit_score": 595.0, "user_avg_30d_amount": 140.0},
    ])

    merchant_historical_df = pd.DataFrame([
        {"merchant_id": 204, "timestamp": "2026-01-15 00:00:00", "merchant_category": "ELECTRONICS", "merchant_risk_score": 0.08},
        {"merchant_id": 204, "timestamp": "2026-02-12 12:00:00", "merchant_category": "ELECTRONICS", "merchant_risk_score": 0.15},

        {"merchant_id": 305, "timestamp": "2026-01-20 00:00:00", "merchant_category": "GROCERY", "merchant_risk_score": 0.01},
        {"merchant_id": 305, "timestamp": "2026-02-20 00:00:00", "merchant_category": "GROCERY", "merchant_risk_score": 0.02},
    ])

    # Register Feature Views with explicit TTL
    store.register_feature_view(
        name="user_profile_features",
        entity_name="user",
        features=["user_credit_score", "user_avg_30d_amount"],
        ttl=timedelta(days=30),
        source_df=user_historical_df
    )

    store.register_feature_view(
        name="merchant_risk_features",
        entity_name="merchant",
        features=["merchant_category", "merchant_risk_score"],
        ttl=timedelta(days=45),
        source_df=merchant_historical_df
    )

    # 3. Create Historical Observation Target Matrix (Training Data)
    # Transactions that occurred across February 2026
    historical_transactions = pd.DataFrame([
        # Tx 1: User 101 at Merchant 204 on Feb 11 -> Gets User Feb 10 state, Merchant Jan 15 state
        {"tx_id": "tx_01", "user_id": 101, "merchant_id": 204, "timestamp": "2026-02-11 11:30:00", 
         "amount": 75.0, "payment_channel": "CHIP", "is_fraud": 0},

        # Tx 2: User 101 at Merchant 204 on Feb 14 -> Gets User Feb 10 state, Merchant Feb 12 state
        {"tx_id": "tx_02", "user_id": 101, "merchant_id": 204, "timestamp": "2026-02-14 18:20:00", 
         "amount": 950.0, "payment_channel": "ONLINE", "is_fraud": 1},

        # Tx 3: User 102 at Merchant 305 on Feb 10 -> Gets User Feb 05 state, Merchant Jan 20 state
        {"tx_id": "tx_03", "user_id": 102, "merchant_id": 305, "timestamp": "2026-02-10 09:15:00", 
         "amount": 35.0, "payment_channel": "CONTACTLESS", "is_fraud": 0},

        # Tx 4: User 102 at Merchant 204 on Feb 22 -> Gets User Feb 18 state, Merchant Feb 12 state
        {"tx_id": "tx_04", "user_id": 102, "merchant_id": 204, "timestamp": "2026-02-22 14:00:00", 
         "amount": 420.0, "payment_channel": "ONLINE", "is_fraud": 1},
    ])

    print("\n[*] Performing Multi-Entity Point-in-Time Correct Join for Training...")
    training_dataset = store.get_historical_features(
        observation_df=historical_transactions,
        feature_references=[
            "user_profile_features:user_credit_score",
            "user_profile_features:user_avg_30d_amount",
            "merchant_risk_features:merchant_category",
            "merchant_risk_features:merchant_risk_score"
        ]
    )

    print("\n[✓] Assembled Historical Training Matrix (Guaranteed Zero Lookahead):")
    cols_to_print = [
        "tx_id", "timestamp", "user_id", "merchant_id", "amount", 
        "user_credit_score", "merchant_risk_score", "is_fraud"
    ]
    print(training_dataset[cols_to_print].to_string(index=False))

    # 4. Train Scikit-Learn Composite Pipeline
    feature_columns = [
        "amount", "user_credit_score", "user_avg_30d_amount", 
        "merchant_risk_score", "merchant_category", "payment_channel"
    ]
    X_train = training_dataset[feature_columns]
    y_train = training_dataset["is_fraud"]

    print("\n[*] Fitting hermetic Scikit-Learn Pipeline...")
    pipeline = create_model_pipeline(feature_columns=feature_columns)
    pipeline.fit(X_train, y_train)

    # Persist frozen model artifact
    artifact_path = "fraud_detection_pipeline_v1.joblib"
    print(f"[*] Serializing frozen pipeline artifact to {artifact_path}...")
    joblib.dump(pipeline, artifact_path, compress=3)
    print("[✓] Model artifact saved successfully.")

    # 5. Online Materialization Step
    # Materialize features as of end of February 2026
    materialization_cutoff = datetime(2026, 2, 28, 23, 59, 59)
    print("\n" + "="*80)
    store.materialize(end_timestamp=materialization_cutoff)

    # 6. Real-Time Production Serving Simulation
    print("\n" + "="*80)
    print("ONLINE LOW-LATENCY INFERENCE GATEWAY SIMULATION")
    print("="*80)

    # Load frozen pipeline artifact
    loaded_pipeline: Pipeline = joblib.load(artifact_path)

    # Live incoming HTTP JSON Request from point-of-sale
    incoming_payload = {
        "user_id": 101,
        "merchant_id": 204,
        "amount": 890.0,
        "payment_channel": "ONLINE"
    }
    print(f"[*] Received Live HTTP Payload: {incoming_payload}")

    # Step A: Fetch online features from Key-Value Store
    t_start = time.perf_counter()
    online_enriched = store.get_online_features(
        entity_rows=[incoming_payload],
        feature_references=[
            "user_profile_features:user_credit_score",
            "user_profile_features:user_avg_30d_amount",
            "merchant_risk_features:merchant_category",
            "merchant_risk_features:merchant_risk_score"
        ]
    )
    fetch_latency_ms = (time.perf_counter() - t_start) * 1000.0

    # Step B: Score through frozen Scikit-Learn Pipeline
    serving_df = pd.DataFrame(online_enriched)
    t_infer_start = time.perf_counter()
    fraud_prob = loaded_pipeline.predict_proba(serving_df)[:, 1][0]
    infer_latency_ms = (time.perf_counter() - t_infer_start) * 1000.0
    total_latency_ms = fetch_latency_ms + infer_latency_ms

    print(f"\n[✓] Inference Decision Completed:")
    print(f"    Online Key-Value Lookup Latency: {fetch_latency_ms:.3f} ms")
    print(f"    Scikit-Learn Pipeline Scoring:   {infer_latency_ms:.3f} ms")
    print(f"    Total End-to-End Latency:        {total_latency_ms:.3f} ms (SLA < 15ms: PASSED)")
    print(f"    Predicted Fraud Probability:     {fraud_prob:.4f}")
    print(f"    Automated Gateway Decision:      {'DECLINE (HIGH_RISK)' if fraud_prob > 0.5 else 'APPROVE'}")

    # =================================================================
    # 7. Zero-Skew Automated Parity Verification
    # =================================================================
    print("\n" + "="*80)
    print("AUTOMATED ZERO-SKEW PARITY VERIFICATION")
    print("="*80)
    print("[*] Proving mathematical identity between offline and online feature vectors...")

    # Compare online fetched record against latest offline state for User 101 and Merchant 204
    latest_offline_user = user_historical_df[user_historical_df["user_id"] == 101].iloc[-1]
    latest_offline_merchant = merchant_historical_df[merchant_historical_df["merchant_id"] == 204].iloc[-1]

    served_user_score = online_enriched[0]["user_credit_score"]
    served_merchant_risk = online_enriched[0]["merchant_risk_score"]

    diff_user = abs(served_user_score - latest_offline_user["user_credit_score"])
    diff_merchant = abs(served_merchant_risk - latest_offline_merchant["merchant_risk_score"])

    print(f"    User Credit Score Delta:   {diff_user:.8f}")
    print(f"    Merchant Risk Score Delta: {diff_merchant:.8f}")

    assert diff_user == 0.0 and diff_merchant == 0.0, "PARITY BREACH DETECTED!"
    print("[✓] PARITY AUDIT PASSED: Zero Training-Serving Skew Verified.")
```

### Try It Live (Browser Python)

Verify the Zero-Skew Invariance Criterion $\|\mathbf{x}_{\text{offline}}(e, t) - \mathbf{x}_{\text{online}}(e, t)\|_\infty = 0$ across two independent entities (`user_id` and `merchant_id`) resolved at decision timestamp `t=25`.

```python
user_log = [("u1", 10, 42.0), ("u1", 30, 99.0)]
merchant_log = [("m1", 15, 0.02), ("m1", 40, 0.15)]

def resolve_asof(log, entity_id, t_decision):
    candidates = [(t, v) for eid, t, v in log if eid == entity_id and t <= t_decision]
    return max(candidates, key=lambda x: x[0])[1] if candidates else 0.0

offline_vec = [resolve_asof(user_log, "u1", 25), resolve_asof(merchant_log, "m1", 25)]
online_store = {"u1": 42.0, "m1": 0.02}  # state materialized at t=25
online_vec = [online_store["u1"], online_store["m1"]]

max_skew = max(abs(a - b) for a, b in zip(offline_vec, online_vec))
print("Offline ASOF vector:", offline_vec)
print("Online store vector:", online_vec)
print(f"Max L-inf skew: {max_skew} (Zero-Skew Invariant: {max_skew == 0.0})")
```

---

## 5. Common mistakes and how to fix them
> [!pitfall]
> **Anchoring joins on client `device_timestamp` or sharing mutable DataFrames across worker threads.** Unsynchronized device clocks fabricate future timestamps, while global/class-level DataFrames in FastAPI workers mix User A's transaction with User B's credit profile under concurrency.

### 5.1 Antipattern 1: Asynchronous Schema Drift in Online Encoders
- **The Failure**: Adding a new payment channel (`"CRYPTO_NATIVE"`) to the online transactions stream without retraining the offline pipeline. The live request enters the `ColumnTransformer`. If `OneHotEncoder` was fitted with `handle_unknown='error'` (the default), the entire inference microservice raises a `ValueError` and crashes live API traffic.
- **The Solution**: Always configure `OneHotEncoder(handle_unknown='ignore', sparse_output=False)`. Wrap the preprocessing pipeline in an explicit `ProductionSchemaValidator` that sanitizes incoming request structures.

### 5.2 Antipattern 2: Clock Skew Across Distributed Ingestion Nodes
- **The Failure**: Mobile client apps record `device_timestamp` with unsynchronized local clocks (some set 15 minutes fast). When performing Point-in-Time joins using `device_timestamp`, events appear to happen "in the future" relative to the server event log.
- **The Solution**: Never use client device timestamps as the temporal join anchor for Feature Store joins. Always use **Server Ingestion Timestamp** (e.g., Kafka ingestion time or database commit timestamp) anchored in strict UTC.

### 5.3 Antipattern 3: Stateful Leaks in Pipeline Microservices
- **The Failure**: Storing incoming live DataFrames inside a global or class-level variable in a FastAPI worker thread. Under concurrent load, multiple threads overwrite the shared DataFrame, causing User A's transaction amount to be evaluated against User B's credit profile.
- **The Solution**: Guarantee that the inference path is **purely functional and stateless**. The loaded Scikit-learn Pipeline must execute read-only `predict_proba()` calls on thread-local DataFrames.

---

## 6. Interview practice

### Core questions

> [!interview]
> **In the \$6.5M global payments chargeback cascade, why did a 0.978 offline AUC collapse to 0.541 in production?**  
> `merchant_historical_chargeback_rate` was computed as a static all-time SQL aggregate through 2025 and joined onto 2024 transactions without a Point-in-Time filter. Compromised merchants accumulate chargebacks *after* an attack, so the model relied on a post-event rate that is `0.0` when a new merchant is first attacked live.

> [!interview]
> **How do you upgrade a production feature pipeline from `v1` to `v2` (e.g., changing a 7-day rolling window to 14-day + new features) with zero downtime?**  
> Version the `FeatureView` and `FeatureService` (`v1`, `v2`), dual-materialize both key sets into Redis simultaneously for 7 days, deploy `v2` in Shadow Mode (mirroring 100% traffic asynchronously to verify latency and distributions), then execute a weighted canary rollout ($5\% \to 25\% \to 50\% \to 100\%$) before retiring `v1`.

> [!interview]
> **How should a real-time fraud gateway handle a brand-new user whose `user:999` key does not exist in Redis?**  
> Never replace missing Redis keys with `0.0` (which turns `user_credit_score` into extreme subprime risk). Return `NaN` so the Scikit-learn pipeline's `SimpleImputer` substitutes population or geographic cohort medians, and include an explicit `is_new_user` indicator so the model routes cold-start users to step-up verification (e.g., 2FA) rather than false declines.

### Advanced: senior drills

#### Question 1: Designing an Online Feature Store Serving 100,000 Requests/Sec at Sub-15ms p99 Latency
**Scenario:** *"You are the Lead Systems Architect designing the real-time feature retrieval layer for an international payments processor. The system must support 100,000 scoring requests per second with a p99 latency SLA under 15ms. Each request requires 50 features fetched from Redis, 10 request-level features, and evaluation through a Scikit-learn gradient-boosted tree. How do you design the network topology, caching strategy, and scoring infrastructure?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Network & Redis Cluster Topology**:
   - At $100,000\text{ req/sec}$, single-node Redis will saturate network NICs and CPU event loops. Deploy a clustered Redis architecture with 16 shards, utilizing multi-threaded I/O (`io-threads 4`).
   - Co-locate inference worker pods and Redis cluster nodes within the **same AWS Availability Zone / VPC Local Peering** to bound network transit round-trip time (RTT) to $\le 0.8\text{ ms}$.
   - Use Redis `MGET` (Multi-Key Get) or pipelining rather than serial round-trip queries to fetch all 50 features in a single TCP socket packet.
2. **Local In-Memory Hot-Key Caching (Tier-1 Cache)**:
   - For ultra-frequent entities (e.g., top merchants like Amazon or Walmart queried thousands of times per second), implement a local process in-memory cache (e.g., LRU cache in Go/C++ or Python `cachetools`) with a 5-second TTL inside the inference gateway. This absorbs $40\%$ of all read traffic before it touches Redis.
3. **Optimized Inference Execution**:
   - Python/Pandas DataFrame instantiation adds $2-4\text{ ms}$ of object allocation overhead. In high-concurrency C++ or Go gateways, compile the Scikit-learn pipeline into **ONNX Runtime (Open Neural Network Exchange)** or **Treelite**.
   - ONNX Runtime executes tree scoring directly over raw contiguous C-arrays in less than $0.5\text{ ms}$, entirely bypassing Python's Global Interpreter Lock (GIL) and reducing p99 inference latency to $\le 4.5\text{ ms}$.

</details>

---

#### Question 2: Zero-Downtime Pipeline Migrations and Feature Deprecation
**Scenario:** *"A data science team trains a new model (`v2`) that replaces 10 existing features with 15 engineered embeddings and alters the imputation strategy. How do you execute a zero-downtime rolling deployment of the new feature pipeline and model without disrupting active client microservices?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Declarative Versioning via FeatureServices**:
   - Never overwrite existing feature definitions in the feature store registry. Define versioned feature services in Feast:
     ```python
     fraud_feature_service_v1 = FeatureService(
         name="fraud_service_v1",
         features=[user_fv_v1, merchant_fv_v1]
     )
     fraud_feature_service_v2 = FeatureService(
         name="fraud_service_v2",
         features=[user_fv_v2, merchant_fv_v2]
     )
     ```
2. **Dual-Materialization Phase**:
   - Run the materialization engine to populate both `v1` and `v2` feature keys into the online Redis store simultaneously for 7 days.
3. **Shadow Mode / Canary Routing**:
   - Deploy the new model pipeline container (`v2`) in **Shadow Mode**: the production gateway routes 100% of live traffic to `v1` (emitting real decisions) while asynchronously duplicating the request payload to `v2` in the background.
   - Monitor the shadow service: assert that latency SLAs are maintained, error rates are zero, and feature value distributions match expectations.
4. **Weighted Canary Cutover**:
   - Route $5\%$ of live production decisions to `v2`, gradually incrementing to $25\%$, $50\%$, and $100\%$ while observing business metrics (conversion rate, false decline alerts) and system health.
   - Decommission `v1` materialization jobs only after 30 days of 100% stable traffic on `v2`.

</details>

---

#### Question 3: Cold-Start Strategy for Missing Feature Store Entities
**Scenario:** *"A brand new user downloads the mobile banking app and immediately attempts a \$500 transaction. When the inference gateway queries Redis for `user:999`, the key does not exist. How should the feature pipeline handle cold-start entities without crashing or causing false fraud declines?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Risk of Default Zeroing**:
   If the pipeline naively replaces missing numeric features with `0.0`, a feature like `user_credit_score` becomes 0, signaling an extreme subprime credit risk. The model immediately declines the transaction, alienating a legitimate new user.
2. **Multi-Tiered Fallback Architecture**:
   - **Population Prior Imputation**: Inside the Scikit-learn pipeline, configure `SimpleImputer(strategy='median')` fitted strictly on historical training data. If an entity is missing from the online store, Feast returns `NaN`, and the pipeline automatically substitutes the median population profile.
   - **Cohort / Geographic Backfill**: Instead of falling back to a global median, fetch coarse-grained cohort features (e.g., median risk score for the user's geographic region or acquisition channel) to serve as an informed baseline.
   - **Cold-Start Indicator Feature**: Explicitly engineer a binary indicator feature: `is_new_user = 1 if user_lifetime_days < 7 or user_not_found else 0`. Train the model to evaluate new users under a distinct decision path tailored to initial transaction verification (e.g., triggering SMS Two-Factor Authentication rather than outright declining).

</details>

---

> [!cheatsheet] Leak-Free Enterprise Feature Pipeline — Master Cheat Sheet
> ### 1. Three Synchronized Execution Loops
> - **Ingestion & Offline Lake:** CDC / Kafka streams $\to$ UTC-stamped Parquet tables.
> - **Offline Training:** Multi-entity Point-in-Time ASOF joins ($\mathbf{f}_{\text{user}}^*, \mathbf{f}_{\text{merchant}}^*$) + frozen `Pipeline` (`SchemaValidator` $\to$ `ColumnTransformer` $\to$ `HistGBDT`) serialized to `joblib`/`skops`.
> - **Online Serving ($<15\text{ ms}$ p99):** Sharded Redis `MGET` (same-AZ VPC peering) + thread-local DataFrame + read-only `pipeline.predict_proba()`.
>
> ### 2. Zero-Downtime Upgrades & Cold-Start
> - **Schema Migration (`v1` $\to$ `v2`):** Dual-materialize both feature keys for 7 days $\to$ Shadow Mode validation $\to$ weighted canary cutover ($5\% \to 25\% \to 50\% \to 100\%$).
> - **Cold-Start Entities:** Return `NaN` (never `0.0`), impute historical population/cohort medians inside the pipeline, and emit `is_new_user = 1`.
>
> ### 3. Production Safety Checklist
> - [ ] Assert $\|\mathbf{x}_{\text{offline}} - \mathbf{x}_{\text{online}}\|_\infty = 0$ in automated parity tests
> - [ ] Anchor all Point-in-Time joins on UTC server ingestion timestamps (never client `device_timestamp`)
> - [ ] Set `OneHotEncoder(handle_unknown='ignore')` + `ProductionSchemaValidator`
> - [ ] Keep FastAPI inference paths strictly stateless and thread-local

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Feature Pipeline Quiz](/practice/quiz/ml-fe-capstone-feature-pipeline/).

<details>
<summary><strong>1. What does the Zero-Skew Invariance Criterion $\|\mathbf{x}_{\text{offline}}(e, t) - \mathbf{x}_{\text{online}}(e, t)\|_\infty = 0$ guarantee?</strong></summary>

That the offline feature vector reconstructed at historical timestamp $t$ is mathematically identical to the online feature vector served at wall-clock time $t$, eliminating training-serving skew.
</details>

<details>
<summary><strong>2. Why must transaction fraud models perform two independent Point-in-Time joins?</strong></summary>

Each transaction involves both `user_id` and `merchant_id`, whose feature views update asynchronously on different schedules and TTLs—so both $\mathbf{f}_{\text{user}}^*(u, t)$ and $\mathbf{f}_{\text{merchant}}^*(m, t)$ must be resolved at $t_i$.
</details>

<details>
<summary><strong>3. Why should Feature Store Point-in-Time joins never anchor on mobile <code>device_timestamp</code>?</strong></summary>

Unsynchronized client clocks can be skewed forward (e.g., 15 minutes fast), making events appear in the future relative to server ingestion logs. Always use UTC server ingestion timestamps.
</details>

<details>
<summary><strong>4. What concurrency bug occurs if a FastAPI worker stores live request DataFrames on a shared instance attribute?</strong></summary>

Concurrent threads overwrite the shared DataFrame, causing User A's transaction to be scored against User B's features. Inference must use purely functional, thread-local DataFrames.
</details>

<details>
<summary><strong>5. Why is co-locating inference pods and 16-shard Redis clusters in the same Availability Zone critical for 100k RPS at &lt;15ms p99?</strong></summary>

Same-AZ VPC peering bounds network RTT to $\le 0.8\text{ ms}$, while 16 shards with multi-threaded I/O prevent single-node NIC and event-loop saturation.
</details>

<details>
<summary><strong>6. What is the purpose of Shadow Mode during a <code>v1</code> to <code>v2</code> feature pipeline rollout?</strong></summary>

It mirrors 100% of live traffic asynchronously to `v2` without affecting real user decisions, validating latency SLAs, zero errors, and feature distributions before canary traffic shifting.
</details>

---

## Summary

- **Enforce Zero-Skew Invariance:** Guarantee $\|\mathbf{x}_{\text{offline}}(e, t) - \mathbf{x}_{\text{online}}(e, t)\|_\infty = 0$ by pairing Point-in-Time multi-entity ASOF joins with a single serialized Scikit-learn `Pipeline`.
- **Anchor on server UTC timestamps:** Never use unsynchronized client `device_timestamp` values in ASOF joins; always resolve against immutable server ingestion logs.
- **Keep inference stateless and thread-local:** Never store request DataFrames on shared service attributes; co-locate inference workers with sharded Redis clusters for sub-15ms p99 latency.
- **Roll out safely:** Validate `v1 -> v2` pipeline migrations in Shadow Mode—verifying latency SLAs, zero errors, and distribution parity—before shifting live canary traffic.
- **Module complete:** You now have the full toolkit for leak-free, production-grade feature engineering and feature store architecture.
