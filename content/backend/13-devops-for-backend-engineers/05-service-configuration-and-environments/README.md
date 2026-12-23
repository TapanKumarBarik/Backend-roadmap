# Module 05: Service Configuration and Environments

<!-- hero: hld -->
**Track 13: DevOps for Backend Engineers · Lesson 6 of 9** · Prerequisites: [00-containerizing-a-backend-app](../00-containerizing-a-backend-app/README.md), [01-the-12-factor-app-in-a-container](../01-the-12-factor-app-in-a-container/README.md), and [Config Management Fundamentals](../../08-observability-and-operational-readiness/02-config-management-fundamentals/README.md)

> [!sixty]
> 1. **One immutable image serves dev, staging, and prod.** Never rebuild per environment; inject all differences at runtime via `ConfigMap`s, secret vaults, and feature flags.
> 2. **Validate config fail-fast on boot and guard against cross-env targeting.** Crash with exit code 1 on missing/invalid settings, and explicitly verify that non-prod `APP_ENV` values never point to a `prod` database URL.
> 3. **Isolate environments by physical/IAM account boundaries, not naming conventions.** A shared Secrets Manager account with broad IAM wildcards lets a staging typo wipe a production database.
> 4. **Wrap credentials in `SecretStr` / `SecretString` types.** Typed secret wrappers automatically redact values to `**********` in logs, crash dumps, and debuggers.
> 5. **Parameterize behavior, never branch on `if APP_ENV == "prod"`.** Environment-name branches leave production code untested in staging; use explicit config flags and retire temporary release toggles within 14 days of 100% rollout.

> [!TIP]
> **Golden Rule of Service Configuration:** An immutable container image must run identically in development, staging, and production without rebuilding. Differences across environments must exist exclusively in injected runtime configuration, secrets must be typed to prevent log leakage and strictly isolated by environment scopes, and feature flags should decouple code deployment from feature release.

## Roadmap

A single copy-pasted secret path or an unvalidated `.env` assumption can connect a staging test runner straight to your production database.

After this lecture you will be able to:
- Classify configuration into static constants, non-sensitive env config, dynamic feature flags, and confidential secrets.
- Implement fail-fast startup config validators (Pydantic `BaseSettings`, Zod, Go, C#) with `SecretStr` log redaction and staging/prod parity guards.
- Enforce physical/account-level secret isolation and least-privilege DB roles so non-prod environments cannot access or truncate prod data.
- Manage feature flag lifecycles (release toggles vs. operational kill-switches) and avoid combinatorial flag debt.

> [!key]
> Environment parity means identical binaries everywhere, fail-fast typed configuration at boot, and cryptographic/account isolation between non-production and production secrets.

---

## Visual Mental Models & Architecture

### The Secure Configuration & Feature Flag Lifecycle

To achieve true dev/prod parity, runtime configuration is externalized from container images. Non-sensitive settings are injected via environment descriptors (ConfigMaps), while sensitive credentials are dynamically pulled from cryptographically isolated secret vaults.

> [!model]
> Think of service configuration like **a universal power adapter with keyed voltage plugs**: the appliance (your container image) is identical everywhere, while each outlet (dev, staging, prod) supplies its own keyed ConfigMap/Vault credentials—and a fuse (fail-fast validator) trips immediately if a 240V prod plug is wired into a staging socket.

> [!pitfall]
> **Sharing one Secrets Manager account across staging and prod, or branching on `if APP_ENV == "prod"`.** Broad cross-env IAM permissions let a staging typo read prod secrets, while `APP_ENV == "prod"` branches guarantee code paths remain untested until they hit real users.

```mermaid
flowchart TD
    Vault["Vault + ConfigMap"] --> Env["Env Injection"]
    Flag["Feature Flags"] -.-> Mem
    Env --> Val["Typed Config Validator"]
    Val -->|Invalid| Crash["Exit 1 (Fail-Fast)"]
    Val -->|Valid| Mem["In-Memory State + Redact"]
```

---

## Systematic Taxonomic Reference Grids

### Configuration Classification & Sensitivity Matrix

| Configuration Tier | Example Parameters | Recommended Storage Engine | Injection Method | Rotation Frequency | Leakage Blast Radius |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Static Code Constants** | Math constants, internal error codes, regexes | Source code repository | Hardcoded in source code | Code commit only | Zero (Non-sensitive) |
| **Non-Sensitive Env Config** | `LOG_LEVEL`, `PORT`, `MAX_POOL_SIZE`, `REGION` | Kubernetes `ConfigMap`, GitOps values | Environment variables (`-e`, `envFrom`) | Per deployment | Low (Operational drift) |
| **Dynamic Feature Flags** | `enable_new_pricing`, `killswitch_v2` | Feature Flag Engine (Unleash, LaunchDarkly) | Redis / gRPC SDK / Polled HTTP | Real-time (Sub-second) | Low (Functional degradation) |
| **Confidential Secrets** | `DATABASE_URL`, API keys, private signing keys | Dedicated Vault (AWS Secrets Manager, Key Vault) | Injected Secrets / CSI Driver | 30 – 90 days | **Extreme** (Data breach / Compromise) |

### Feature Flag Taxonomy Matrix

| Flag Category | Primary Purpose | Typical Lifespan | Dynamism Requirement | Recommended Cleanup SLA |
| :--- | :--- | :--- | :--- | :--- |
| **Release Toggles** | Dark deployment; decouple deploy from release | 1 – 4 weeks | Semi-dynamic (Manual toggle) | Remove immediately upon 100% rollout |
| **Operational Kill-Switches** | Disable degraded non-critical integrations (e.g. recommendations) | Permanent | **Instant Real-Time** (Emergency flip) | Retain permanently; audit annually |
| **Experimentation (A/B)** | Test user conversion variants statistically | 2 – 8 weeks | Dynamic (User cohort hash routing) | Remove when experiment concludes |
| **Permission / Entitlement** | Gate features by customer subscription plan | Permanent | Dynamic per request | Permanent (Domain logic model) |

---

## Production War Stories: Incident Post-Mortem

### SEV-1 Post-Mortem: The Shared Secret Store Database Wiping Disaster

#### Incident Overview
* **Severity:** SEV-1 (Critical Catastrophic Data Loss)
* **Detection Time:** 12 minutes after CI integration test execution
* **Resolution Time:** 6 hours 45 minutes (Restoring point-in-time PostgreSQL backup)
* **Impact:** 850,000 active customer records wiped from production; 4 hours of transaction history lost.

#### What Happened
A multi-tier engineering team maintained separate Kubernetes clusters for staging and production. However, to simplify administrative overhead, both clusters were configured to read secrets from a **single shared AWS Secrets Manager account**. The production database connection string was stored under `/backend/prod/DATABASE_URL` and staging under `/backend/staging/DATABASE_URL`.

An engineer automated an end-to-end integration test suite in the staging CI pipeline. To ensure test isolation, the test suite contained a database fixture that ran:
```python
def cleanup_test_database():
    cursor.execute("TRUNCATE TABLE users, orders, subscriptions CASCADE;")
```

During a CI pipeline configuration update, a copy-paste error occurred in the staging Helm values file:
```yaml
# Staging values.yaml
secrets:
  databaseUrlSecretName: "/backend/prod/DATABASE_URL" # CRITICAL ERROR: Pointed to Prod!
```

Because the staging IAM role had broad read permissions across the entire AWS Secrets Manager account (`secretsmanager:GetSecretValue` on `arn:aws:secretsmanager:*:*:secret:*`), the staging pod successfully acquired the **production database connection string**.

The staging test suite booted against the production database, verified connectivity, and executed the teardown fixture, instantly truncating 850,000 customer accounts.

```mermaid
sequenceDiagram
    autonumber
    participant CI as Staging CI Runner
    participant Vault as Shared Vault
    participant DB as Prod PostgreSQL

    CI->>Vault: GetSecretValue("/backend/prod/DATABASE_URL")
    Note over Vault: Permissive IAM allows cross-env read!
    Vault-->>CI: Returns Prod DB connection string
    CI->>DB: TRUNCATE TABLE users, orders CASCADE
    Note over DB: 850,000 prod records wiped, Prod crashes!
```

#### Root Cause Analysis
1. **Breached Environment Isolation:** Staging had read access to production secrets. Environments must be isolated by **cryptographic and physical account boundaries**, not naming conventions.
2. **Missing Database-Level Access Control:** The production application user had uninhibited DDL permissions (`TRUNCATE`), which should never be granted to standard web application connection pools.
3. **No Fail-Safe Connection Verification:** The test runner had no sanity check to verify that its target database name was not `prod`.

#### The Fix & Architectural Hardening
1. **Multi-Account AWS Architecture:** Isolated staging and production into completely independent AWS accounts with zero cross-account IAM trust relationships. Staging pods physically cannot read production secrets.
2. **Principle of Least Privilege:** Revoked `TRUNCATE` and `DROP` privileges from standard application runtime users.
3. **Environment Sanity Guard:** Added a mandatory boot validator that crashes the application if `APP_ENV != "prod"` but the database host contains `prod.internal`.

---

## Multi-Language Production Code Tabs

The following production implementations illustrate typed configuration parsing, automatic `SecretStr` logging redaction, and runtime feature flag evaluation in Go, Node.js/TypeScript, Python, and C#.

=== "Go"
    ```go
    // Package config demonstrates typed, fail-fast configuration validation
    // with automatic secret redaction and feature flag integration.
    package config

    import (
    	"errors"
    	"fmt"
    	"os"
    	"strings"
    )

    var ErrMissingConfig = errors.New("missing required environment configuration")

    // SecretString wraps sensitive strings to prevent log leakage.
    type SecretString string

    // String redacts the underlying credential when printed or logged.
    func (s SecretString) String() string {
    	return "**********"
    }

    // Expose returns the raw secret value when explicitly needed for API clients.
    func (s SecretString) Expose() string {
    	return string(s)
    }

    type Config struct {
    	AppEnv            string
    	DatabaseURL       SecretString
    	Port              string
    	NewCheckoutToggle bool
    }

    // Load parses and validates environment configuration on boot.
    func Load() (*Config, error) {
    	env := os.Getenv("APP_ENV")
    	if env == "" {
    		env = "dev"
    	}
    	if env != "dev" && env != "staging" && env != "prod" {
    		return nil, fmt.Errorf("invalid APP_ENV: %s", env)
    	}

    	dbURL := os.Getenv("DATABASE_URL")
    	if dbURL == "" {
    		return nil, fmt.Errorf("%w: DATABASE_URL must be provided", ErrMissingConfig)
    	}

    	// Parity guard: Staging must not point to prod
    	if env != "prod" && strings.Contains(dbURL, "prod") {
    		return nil, errors.New("CRITICAL: Non-prod environment configured with production database")
    	}

    	port := os.Getenv("PORT")
    	if port == "" {
    		port = "8080"
    	}

    	return &Config{
    		AppEnv:            env,
    		DatabaseURL:       SecretString(dbURL),
    		Port:              port,
    		NewCheckoutToggle: os.Getenv("FEATURE_NEW_CHECKOUT") == "true",
    	}, nil
    }
    ```

=== "Node.js/TypeScript"
    ```typescript
    // TypeScript Zod Schema with Secret Masking & Fail-Fast Boot
    import { z } from "zod";

    class SecretString {
      constructor(private readonly value: string) {}

      public toString(): string {
        return "**********";
      }

      public expose(): string {
        return this.value;
      }
    }

    const EnvironmentSchema = z.object({
      APP_ENV: z.enum(["dev", "staging", "prod"]).default("dev"),
      PORT: z.coerce.number().default(3000),
      DATABASE_URL: z.string().url().transform((val) => new SecretString(val)),
      FEATURE_NEW_CHECKOUT: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
    }).refine((data) => {
      // Parity Guard: Prevent staging pointing to prod
      if (data.APP_ENV !== "prod" && data.DATABASE_URL.expose().includes("prod")) {
        return false;
      }
      return true;
    }, {
      message: "Security Violation: Non-prod environment cannot target production database",
      path: ["DATABASE_URL"],
    });

    export type Config = z.infer<typeof EnvironmentSchema>;

    export function loadConfig(): Config {
      const result = EnvironmentSchema.safeParse(process.env);
      if (!result.success) {
        console.error("FATAL: Environment configuration validation failed:");
        console.error(JSON.stringify(result.error.format(), null, 2));
        process.exit(1); // Fail fast immediately on boot
      }
      return result.data;
    }
    ```

=== "Python"
    ```python
    """Production Pydantic Settings: Fail-Fast Startup, SecretStr, and Parity Protection."""

    from __future__ import annotations

    from typing import Literal
    from pydantic import PostgresDsn, SecretStr, field_validator, model_validator
    from pydantic_settings import BaseSettings, SettingsConfigDict


    class AppConfig(BaseSettings):
        model_config = SettingsConfigDict(
            env_file=None,  # Do not read .env in production container!
            case_sensitive=True,
            extra="ignore",
        )

        APP_ENV: Literal["dev", "staging", "prod"] = "dev"
        PORT: int = 8000
        DATABASE_URL: PostgresDsn
        STRIPE_API_KEY: SecretStr
        FEATURE_NEW_CHECKOUT: bool = False

        @model_validator(mode="after")
        def verify_environment_isolation(self) -> AppConfig:
            raw_db = self.DATABASE_URL.unicode_string()
            # Enforce hard isolation: staging must never target prod DB
            if self.APP_ENV != "prod" and "prod" in raw_db:
                msg = (
                    "FATAL SECURITY VIOLATION: Non-production environment attempting "
                    "to connect to production database cluster."
                )
                raise ValueError(msg)
            return self


    def load_configuration() -> AppConfig:
        try:
            return AppConfig()
        except Exception as exc:
            import sys

            # Print clear fatal log and terminate immediately (Exit 1)
            sys.stderr.write(f"FATAL: Application boot aborted due to invalid config: {exc}\n")
            sys.exit(1)
    ```

=== "C#"
    ```csharp
    namespace BackendRoadmap.Configuration;

    using System;

    public class SecretString
    {
        private readonly string _value;

        public SecretString(string value) => _value = value;

        public override string ToString() => "**********";

        public string Expose() => _value;
    }

    public class AppSettings
    {
        public string AppEnv { get; set; } = "dev";
        public int Port { get; set; } = 8080;
        public string DatabaseUrl { get; set; } = string.Empty;
        public bool FeatureNewCheckout { get; set; } = false;

        public void Validate()
        {
            if (string.IsNullOrWhiteSpace(DatabaseUrl))
                throw new InvalidOperationException("DATABASE_URL is required.");

            if (AppEnv != "dev" && AppEnv != "staging" && AppEnv != "prod")
                throw new InvalidOperationException($"Invalid APP_ENV: {AppEnv}");

            if (AppEnv != "prod" && DatabaseUrl.Contains("prod", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("CRITICAL: Staging cannot target production database.");
        }
    }
    ```

---

## Practical Hands-On Verification CLI Workflows

### 1. Verifying Fail-Fast Startup on Missing Configuration
```bash
# Test starting container without required DATABASE_URL
docker run --rm -e APP_ENV=prod myapp:git-7f8a1bc
```

**Expected Wire Output (Immediate Fail-Fast Crash):**
```text
FATAL: Application boot aborted due to invalid config: 1 validation error for AppConfig
DATABASE_URL
  Field required [type=missing, input_value={}, input_type=dict]
```

### 2. Verifying Secret Redaction in Application Logs
```bash
# Run with valid credentials and inspect logs
docker run --rm \
  -e APP_ENV=dev \
  -e DATABASE_URL="postgresql://user:secret123@localhost:5432/devdb" \
  -e STRIPE_API_KEY="sk_test_51Hxyz" \
  myapp:git-7f8a1bc python -c "from app.config import load_configuration; cfg = load_configuration(); print('DB URL:', cfg.DATABASE_URL); print('Stripe Key:', cfg.STRIPE_API_KEY)"
```

**Expected Wire Output (Secrets Fully Masked):**
```text
DB URL: postgresql://user:**********@localhost:5432/devdb
Stripe Key: **********
```

---

## Operational Validation Checkpoints (Scenario Quizzes)

### Checkpoint 1: Why `if app_env == "prod"` Branches Are Dangerous
<details>
<summary><strong>Scenario Assessment:</strong> A developer submits a pull request containing: <code>if config.APP_ENV == "prod": enable_fraud_check()</code>. The developer argues: "We don't need fraud checking in dev or staging because it slows down testing." Why does this violate Factor X (Dev/Prod Parity) and how should it be refactored?</summary>

<strong>Answer:</strong>
Branching on `APP_ENV == "prod"` introduces **untested-until-production code paths**:
1. **Broken Parity:** Code executed inside an `if APP_ENV == "prod"` block is physically impossible to test in staging, CI, or local development. Any syntax errors, runtime exceptions, or latency bottlenecks inside `enable_fraud_check()` will only trigger when real production users execute the code.
2. **Hidden Degradation:** If the fraud service has an invalid API key, staging tests will pass 100% green while production immediately collapses with 500 errors.

**Proper Refactoring:**
Parameterize behavior using explicit **feature configuration values**:
```python
# In AppConfig:
ENABLE_FRAUD_CHECKS: bool = True  # Driven by config, not environment name

# In Business Logic:
if config.ENABLE_FRAUD_CHECKS:
    enable_fraud_check()
```
Now, staging can test the real fraud check code path by setting `ENABLE_FRAUD_CHECKS=true`, verifying the actual production behavior before deployment.
</details>

### Checkpoint 2: The Stale Feature Flag Accumulation Trap
<details>
<summary><strong>Scenario Assessment:</strong> A codebase has accumulated 48 active feature flags over two years. Developers frequently encounter bugs where enabling Flag A unexpectedly breaks Flag B due to combinatorial interactions. What lifecycle policy was missing, and how do you remediate stale flags?</summary>

<strong>Answer:</strong>
The team failed to enforce a **Feature Flag Retirement SLA**:
1. Every feature flag introduces an exponential branch factor ($2^N$ test combinations for $N$ flags). 48 flags create trillions of theoretical runtime states that no automated test suite can ever validate.
2. **Flag Remediation Policy:**
   - **Categorize Flags:** Separate **Release Flags** (temporary) from **Operational Kill-Switches** (permanent).
   - **Strict Expiration Dates:** Release flags must have a mandatory ticket created at inception for their removal, with an SLA of **14 days post-100% rollout**.
   - **Contract Phase:** Removing a feature flag is the final "contract" step: delete the `if/else` conditional, make the new code path unconditional, and delete the configuration key from all environments.
</details>

### Checkpoint 3: Why Injecting Secrets via Plain Environment Variables Has Risks
<details>
<summary><strong>Scenario Assessment:</strong> In containerized cloud environments, why is mounting secrets as temporary in-memory files (e.g., <code>/run/secrets/db_password</code>) considered more secure than passing secrets as standard environment variables (<code>-e DB_PASSWORD=...</code>)?</summary>

<strong>Answer:</strong>
While environment variables satisfy Factor III, they have **severe leak paths in modern operating systems and debuggers**:
1. **Child Process Inheritance:** Environment variables are inherited by all child processes spawned by the main application, exposing database credentials to subprocesses or external CLI tools.
2. **Process Inspection Leaks:** On Linux systems, any process running under the same user or root can view environment variables by reading `/proc/<PID>/environ`.
3. **Crash Dump & Diagnostic Leaks:** Debugging tools, APM agents, and error reporting platforms (e.g., Sentry, Datadog) frequently dump all active environment variables during an unhandled exception or core dump, leaking plain text API keys into external web dashboards.
4. **`docker inspect` Exposure:** Anyone with read permissions to the Docker daemon can execute `docker inspect <container>` and view all `-e` parameters in cleartext.

**Mounting via In-Memory Files (`tmpfs`):** Mounting secrets to `/run/secrets/` keeps data in RAM, avoids disk persistence, does not leak into `/proc/environ` or `docker inspect`, and enables automatic, zero-restart secret rotation when the vault updates the secret file.
</details>

---

> [!cheatsheet] Service Configuration & Environments — Master Cheat Sheet
> ### 1. Configuration Tiers
> - **Non-Sensitive Env Config (`LOG_LEVEL`, `PORT`):** Kubernetes `ConfigMap` / `envFrom`.
> - **Confidential Secrets (`DATABASE_URL`, API keys):** Isolated per-account Vault + `tmpfs` `/run/secrets/` mounts; wrap in `SecretStr`.
> - **Feature Flags:** Release toggles (retire within ~14 days) vs. Operational kill-switches (permanent, real-time).
>
> ### 2. Security & Parity Checklist
> - [ ] Disable `.env` file loading in production containers (`env_file=None`)
> - [ ] Validate all required config at boot; crash with `exit 1` on missing/invalid values
> - [ ] Add a parity guard rejecting non-prod `APP_ENV` paired with a `prod` database URL
> - [ ] Separate staging and prod into distinct cloud accounts with zero cross-account IAM secret access

---

## Interview questions

> [!interview]
> **How can a staging CI test suite accidentally wipe a production database, and what three layers prevent it?**  
> If staging and production share a cloud account/vault with wildcard IAM permissions (`GetSecretValue` on `*`), a copy-paste error in staging values can pull `/backend/prod/DATABASE_URL`. Prevent it with: 1) separate cloud accounts per environment, 2) least-privilege DB roles without `TRUNCATE`/`DROP` for app pools, and 3) a boot-time parity guard that crashes if `APP_ENV != "prod"` while `DATABASE_URL` contains `prod`.

> [!interview]
> **Why is `if config.APP_ENV == "prod": enable_fraud_check()` an anti-pattern?**  
> It breaks Factor X (Dev/Prod Parity) by creating code paths that never execute in dev, CI, or staging. Any bug or misconfigured API key stays hidden until production. Parameterize behavior with an explicit boolean config (`ENABLE_FRAUD_CHECKS=true`) so staging tests the exact same code path.

> [!interview]
> **Why is mounting secrets as in-memory `tmpfs` files (`/run/secrets/db_password`) often safer than passing `-e DB_PASSWORD=...`?**  
> Environment variables are inherited by child processes, readable via `/proc/<PID>/environ`, exposed in `docker inspect`, and often dumped into crash reports (Sentry/Datadog). Mounting secrets in `tmpfs` keeps them in RAM only, avoids process/inspect exposure, and supports zero-restart rotation.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Service Configuration & Environments Quiz](/practice/quiz/backend-devops-service-config-envs/).

<details>
<summary><strong>1. Why should a production container image never contain a baked-in <code>.env</code> file?</strong></summary>

Baking `.env` into the image violates Factor III (Config) and image immutability: it leaks credentials into image layers and prevents the same image from running across dev, staging, and prod.
</details>

<details>
<summary><strong>2. What is the purpose of wrapping credentials in <code>SecretStr</code> (Python) or <code>SecretString</code> (Go/TS/C#)?</strong></summary>

It overrides string formatting (`__str__`/`toString()`) to return `**********`, preventing accidental plaintext credential leakage in structured logs and exception tracebacks.
</details>

<details>
<summary><strong>3. What should happen when a containerized service boots with a missing or malformed <code>DATABASE_URL</code>?</strong></summary>

It should fail fast—printing a clear validation error to `stderr` and exiting with status code `1`—so orchestrators halt the rollout immediately instead of serving broken traffic.
</details>

<details>
<summary><strong>4. What is the difference between a Release Toggle and an Operational Kill-Switch?</strong></summary>

A Release Toggle is temporary (1–4 weeks) to decouple deploy from release and must be deleted after 100% rollout; an Operational Kill-Switch is permanent so on-call can instantly disable a degraded non-critical dependency.
</details>

<details>
<summary><strong>5. Why do stale feature flags create exponential testing risk?</strong></summary>

$N$ independent boolean flags create $2^N$ possible runtime code-path combinations; 48 stale flags yield trillions of states that automated tests can never cover.
</details>

<details>
<summary><strong>6. Why should staging and production use separate cloud accounts for Secrets Manager/Vault?</strong></summary>

Naming conventions (`/prod/` vs `/staging/`) are fragile; separate cloud accounts enforce cryptographic and IAM boundaries so staging physically cannot read production secrets.
</details>

---

## Summary & Further Study

- **Immutable Images:** One container image serves dev, staging, and prod; differences exist purely in injected configuration.
- **Fail-Fast Boot:** Missing or invalid configuration must crash the application instantly on startup to halt bad deployments.
- **Secret Hygiene:** Type sensitive credentials as `SecretStr` to prevent logging leaks, and enforce physical account boundaries between staging and prod.
- **Flag Discipline:** Use feature flags to decouple deployment from release, but aggressively retire release flags once stable.

### Further Reading
- [The Twelve-Factor App: Factor III (Config)](https://12factor.net/config)
- [Pydantic Settings Documentation](https://docs.pydantic.dev/latest/concepts/pydantic_settings/)
- [Martin Fowler on Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
