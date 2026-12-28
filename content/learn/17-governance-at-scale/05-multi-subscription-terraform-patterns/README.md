# Multi-Subscription Terraform Patterns

<!-- hero: hld -->
**Track 17: Governance at Scale · Lesson 6 of 9** · Prerequisites: Terraform modules, variables, outputs, and remote state backends (`learn/09-terraform-on-azure`), Azure Management Groups and Landing Zones (`learn/17-governance-at-scale/00`–`02`), Azure RBAC / Service Principals (`learn/16-identity-deep-dive`)

> [!sixty]
> 1. **Provider aliasing manages multiple subscriptions from one config.** Declare extra `provider "azurerm"` blocks with `alias` and `subscription_id`, then route resources via `provider = azurerm.<alias>`.
> 2. **Child modules never configure their own `provider` blocks.** Declare `configuration_aliases` in `required_providers` and pass `providers = { ... }` from the root.
> 3. **Keep environments identical in shape and different only in `*.tfvars`.** Reuse one shared module across `envs/dev/` and `envs/prod/` instead of copying HCL.
> 4. **Directory-per-env beats workspace-per-env for production safety.** Separate directories, backends, and state files isolate blast radius structurally and let you RBAC-protect prod state.
> 5. **Aliased providers authenticate independently.** The Terraform runner identity needs RBAC role assignments in *every* subscription targeted by an alias.

> [!TIP]
> **The Golden Rule of Multi-Subscription Terraform:** Isolate blast radius structurally, not mentally — use **directory-per-environment** (`envs/dev/`, `envs/prod/`) with separate remote state backends so a dev `apply` can never touch prod, pass **aliased providers** explicitly into shared modules via `configuration_aliases`, and verify that the executing identity holds RBAC in every targeted subscription.

## Roadmap

Managing one subscription in Terraform is straightforward; scaling Terraform across hub-and-spoke subscriptions and isolated dev/prod environments requires explicit provider routing and structural state separation.

After this lecture you will be able to:
- Configure aliased `azurerm` providers to deploy cross-subscription topologies (such as hub-spoke peering) in one plan.
- Pass aliased providers cleanly into child modules using `configuration_aliases`.
- Contrast workspace-per-env vs. directory-per-env state isolation and choose the right pattern for production.
- Diagnose cross-subscription RBAC failures and `provider`-in-child-module errors.

> [!key]
> Reuse one shared Terraform module across `envs/dev/` and `envs/prod/` directories with separate remote state backends, and route cross-subscription resources via root-level `azurerm` provider aliases.

<!-- play: learn-identity-token-lab -->

---

## Why This Matters

In Track 9 you drove *one* `azurerm` provider against *one* subscription. A real organization's Terraform spans a hierarchy: a hub network in the Connectivity subscription, workloads in per-team application-landing-zone subscriptions, and dev and prod environments that must be *identical in shape but separate in state*. Doing that safely needs three new Terraform skills on top of Track 9: **provider aliasing** (one config, many subscriptions), **module reuse across environments** (the same code, different `.tfvars`), and a deliberate **state-isolation strategy** (workspace-per-env vs. directory-per-env) so a `terraform apply` for dev can never touch prod. This module scales the IaC spine of the curriculum from a single dev subscription to an organizational footprint — and it is the pattern the capstone demands.

---

## 1. Architectural Mental Model: Multi-Subscription Aliasing & Structural State Isolation

Multi-subscription Terraform separates **where code lives** (one shared reusable module), **how environments differ** (explicit `*.tfvars` + separate backend keys per directory), and **which subscription receives each resource** (root-configured provider aliases mapped explicitly into modules):

**Step 1: Structural Isolation & Shared Module**

```mermaid
flowchart TD
    Envs["envs/dev & envs/prod (*.tfvars)"] -->|Calls| SharedMod["modules/environment"]
    Envs -->|Isolated States| States["app-dev.tfstate & app-prod.tfstate"]
```

**Step 2: Root Provider Aliasing Across Subscriptions**

```mermaid
flowchart TD
    DefProv["Default azurerm"] -->|Auths| ConnSub["Connectivity Sub (Hub RG)"]
    AliasProv["azurerm.workload"] -->|Auths| WorkSub["Workload Sub (Spoke RG)"]
```

### Provider aliasing: many subscriptions from one configuration

In Track 9 you configured a single provider:

```hcl
provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}
```

To manage resources in *more than one* subscription from the same config, you declare **aliased providers** — additional `provider` blocks with an `alias` and a different `subscription_id` — then point each resource (or module) at the right one with `provider = azurerm.<alias>`:

```hcl
provider "azurerm" {              # the default/unaliased provider
  features {}
  subscription_id = var.connectivity_subscription_id
}

provider "azurerm" {
  alias           = "workload"
  features {}
  subscription_id = var.workload_subscription_id
}

resource "azurerm_resource_group" "hub" {
  name     = "rg-hub"
  location = "eastus"
  # uses the default provider => connectivity subscription
}

resource "azurerm_resource_group" "app" {
  provider = azurerm.workload             # explicitly the workload subscription
  name     = "rg-app"
  location = "eastus"
}
```

This is the mechanism behind a hub-and-spoke deploy where the hub lives in one subscription and the spoke in another, all in one plan — for example a VNet peering that references resources on *both* sides. Each aliased provider authenticates independently (the identity running Terraform needs rights in *every* targeted subscription — an RBAC point straight from Track 16). Aliasing is the Terraform expression of Module 00's "many subscriptions" reality.

> [!model]
> Think of **directory-per-environment + provider aliasing** like **separate bank vaults for Dev and Prod using one standardized floor plan**: `modules/environment` is the single floor plan, `envs/dev/` and `envs/prod/` are physically separate vaults with their own locks (remote state backends), and `provider` aliases are armored trucks routed to specific subscription branches.

> [!pitfall]
> **Declaring a `provider "azurerm" {}` block inside a child module or sharing one workspace backend for dev and prod.** Putting `provider` inside a child module blocks `for_each`/`count`/`depends_on` on the module, while workspaces make it dangerously easy to apply `prod.tfvars` against `dev` state.

### Passing aliased providers into modules

A module (Track 9 Module 04) that must create resources in a *specific* subscription receives its provider explicitly. The module declares it needs a provider via a `configuration_aliases` entry, and the caller maps a concrete aliased provider into it:

```hcl
# in the child module's terraform{} block:
terraform {
  required_providers {
    azurerm = {
      source                = "hashicorp/azurerm"
      configuration_aliases = [azurerm.target]
    }
  }
}

# in the root, calling it:
module "spoke" {
  source    = "./modules/spoke"
  providers = { azurerm.target = azurerm.workload }   # map concrete -> module's expected alias
}
```

This keeps the Track 9 rule intact — *the module declares provider requirements, the root configures and supplies them* — extended so the root can hand *different subscriptions* to different module instances. A single `spoke` module can thus be instantiated once per team subscription, each pointed at a different provider.

### Module reuse across environments: same code, different inputs

The core DRY win: **dev and prod should be the same Terraform module, differing only by input values**, not copied-and-edited resource blocks. You already built this instinct in Track 9 Module 04 (a reusable network module called with different `.tfvars`). At org scale it becomes the *environment* pattern: one `environment` (or per-component) module, invoked for dev with `dev.tfvars` (smaller SKUs, permissive, cheap) and for prod with `prod.tfvars` (bigger, locked-down, HA) — identical shape, different parameters. The payoff is that a change to the environment's *structure* is written once and both environments inherit it, guaranteeing dev and prod don't drift apart in shape. "Prod is dev with different numbers" is the goal; divergent copy-pasted code is the failure.

### State isolation: workspace-per-env vs. directory-per-env

The single most consequential decision here: **dev and prod must have separate state**, so a dev `apply` can never plan a change to prod. Two established strategies (this builds on the remote-state backend from Track 9 Module 05):

- **Workspace-per-environment** — one config directory, one backend, and Terraform **workspaces** (`terraform workspace new prod`) each holding a *separate state* under the same backend. You switch with `terraform workspace select prod` and typically key variables off `terraform.workspace`. Pros: least code duplication. Cons: it's easy to be in the *wrong* workspace and apply dev changes to prod (the state is separate but the *code and commands look identical*); backend config is shared; and it encourages `count`/conditionals keyed on workspace that get messy.
- **Directory-per-environment** — a separate directory per environment (`envs/dev/`, `envs/prod/`), each with its **own backend config** (its own state file/key) and its own `.tfvars`, both calling the *same shared modules*. Pros: strong isolation (different directory, different backend, different state — hard to cross the streams); prod has its own backend credentials and can be permissioned separately; the diff between environments is explicit in `*.tfvars`. Cons: a little more boilerplate per environment. **This is the pattern most teams and this curriculum prefer** for anything approaching prod, precisely because the isolation is structural, not a mental note about which workspace you're in.

The rule of thumb: **workspaces for ephemeral/near-identical variants; separate directories (and backends) for real, permission-separated environments like prod.** The capstone requires the directory-per-env approach for exactly the isolation reason.

### Separate backends and blast-radius per environment

Following from the above: each real environment should have its **own remote state backend** (or at least its own state *key* and, ideally, its own storage account/container with its own RBAC) — extending Track 9 Module 05's single backend to one-per-environment. Why: state is sensitive and powerful (whoever can write prod state can reshape prod), so prod state should be access-controlled separately from dev, and a corrupted/locked dev state must not be able to affect prod. Combined with directory-per-env, this gives you the property that matters most at scale: **the blast radius of any single `terraform apply` is exactly one environment**, enforced by structure (separate directory, separate backend, separate credentials) rather than by discipline. This is the Terraform-layer version of Module 00's isolation force.

---

## 2. Taxonomic Comparison & Command Reference

### State Isolation Strategy Comparison

| Dimension | Workspace-per-Environment | Directory-per-Environment (`envs/dev`, `envs/prod`) |
|---|---|---|
| **Code & Folder Layout** | Single root directory; logic often branches on `terraform.workspace` | Separate tiny root per environment calling shared `modules/*` |
| **Backend & State File** | Shared backend config; logical state prefix per workspace | Independent backend config, state key, and ideally separate storage account |
| **Access Control (RBAC)** | Same storage RBAC covers all workspaces (dev engineer can read/lock prod state) | Prod backend storage account holds stricter RBAC than dev |
| **Primary Failure Mode** | Applying `prod.tfvars` while accidentally selected on `dev` workspace (or vice versa) | Slightly more boilerplate files across `envs/` folders |
| **Recommended Usage** | Short-lived PR/feature previews | Real dev, staging, and production environments (**Capstone Required**) |

### Multi-Subscription Provider Wiring Comparison

| Mechanism | Where Declared | Purpose | Example |
|---|---|---|---|
| **Default Provider** | Root module `providers.tf` | Handles resources without an explicit `provider` attribute | `provider "azurerm" { features {} subscription_id = var.conn_id }` |
| **Aliased Provider** | Root module `providers.tf` | Targets additional subscriptions within the same plan | `provider "azurerm" { alias = "workload" ... }` |
| **Resource Routing** | Resource block | Routes an individual resource to an aliased subscription | `provider = azurerm.workload` |
| **Module Alias Contract** | Child module `versions.tf` | Declares expected provider slot without hardcoding auth | `configuration_aliases = [azurerm.target]` |
| **Module Provider Map** | Root `module` call | Binds concrete root alias to child module slot | `providers = { azurerm.target = azurerm.workload }` |

### Command Reference

| Command | What it does | Example |
|---|---|---|
| `terraform workspace new` | Creates a new workspace (separate state under the same backend) | `terraform workspace new prod` |
| `terraform workspace select` | Switches the active workspace | `terraform workspace select dev` |
| `terraform workspace list` | Lists workspaces (`*` marks the active one) | `terraform workspace list` |
| `terraform init -backend-config=...` | Initializes with an environment-specific backend (directory-per-env) | see breakdown below |
| `terraform plan -var-file=...` | Plans with an environment's variable file | `terraform plan -var-file=prod.tfvars` |
| `terraform apply -var-file=...` | Applies one environment's config | `terraform apply -var-file=dev.tfvars` |
| `az account list` | Confirms which subscriptions your identity can target (aliasing prep) | `az account list --query "[].{name:name, id:id}" -o table` |

**Flag breakdown — `terraform init -backend-config=backends/prod.hcl -reconfigure` (directory-per-env / partial backend config):**

- `-backend-config=backends/prod.hcl` — supplies the backend settings (storage account, container, **key**) from an environment-specific file instead of hard-coding them in the `terraform{}` block. Each environment points at its own state blob (its own `key`, ideally its own account), giving separate, separately-permissioned state — the Track 9 Module 05 backend, parameterized per environment.
- `-reconfigure` — re-initializes the backend ignoring any previously cached backend settings; used when switching a directory between backends so you don't accidentally inherit dev's backend when initializing prod.

**Flag breakdown — provider aliasing in a resource:** `resource "azurerm_virtual_network" "spoke" { provider = azurerm.workload ... }`

- `provider = azurerm.workload` — binds this resource to the **aliased** provider (a specific subscription), overriding the default provider. Omit it and the resource uses the default (unaliased) provider. This one line is what routes a resource to the right subscription in a multi-sub config.

**Flag breakdown — module provider mapping:** `module "spoke" { providers = { azurerm = azurerm.workload, azurerm.dns = azurerm.connectivity } }`

- `providers = { <module-alias> = <concrete-alias> }` — maps the module's *expected* provider(s) (declared via `configuration_aliases`) to the root's *concrete* aliased providers. This is how one module instance is pointed at one subscription and another instance at a different one.

---

## 3. Production War Story: The Silent Workspace Collision

- **Severity:** SEV-1
- **Detection Time:** 4 minutes (during live apply output inspection)
- **Resolution Time:** 52 minutes (state lock + abort + manual storage replication recovery)
- **Impact:** Production payments storage account SKU downgrade (`GRS` to `LRS`) triggered mid-day, plus temporary deletion of dev/test isolation assumptions across shared state storage.

### What Happened

A platform engineer was validating a retention change for the `dev` landing zone in a repository that used **Terraform workspaces** over a shared `azurerm` remote backend. Their terminal prompt did not show the active Terraform workspace. Two hours earlier they had run a read-only `terraform plan` against the `prod` workspace and forgot to switch back:

**Phase 1: Stale Workspace Targets `prod.tfstate`**

```mermaid
sequenceDiagram
    participant Eng as Platform Engineer
    participant TF as Terraform CLI
    participant Backend as Shared State Backend

    Eng->>TF: Run terraform apply -var-file=dev.tfvars
    TF->>Backend: Read active workspace pointer (still prod)
    Backend-->>TF: Return prod.tfstate (GRS storage, prod tags)
```

**Phase 2: `dev.tfvars` Mutates Production Subscription**

```mermaid
sequenceDiagram
    participant TF as Terraform CLI
    participant Prod as Prod Subscription
    participant Eng as Platform Engineer

    TF->>TF: Compute diff turning prod into dev shape
    TF->>Prod: Modify prod storage SKU & tags
    Prod-->>Eng: Alert fires on prod resource mutation
    Eng->>TF: terraform workspace show -> outputs prod
```

Because both `dev` and `prod` shared identical root `.tf` code, identical commands, and the same backend storage account, nothing structurally prevented `dev.tfvars` from executing against `prod.tfstate`.

### Root Cause Analysis

1. **Invisible active state pointer:** `terraform.workspace` is stateful shell/local-cache context (`.terraform/environment`), invisible in the command `terraform apply -var-file=dev.tfvars`.
2. **Shared backend RBAC:** The engineer's Entra ID identity had write permissions to the single state storage container hosting both `dev` and `prod` state blobs.
3. **Unreviewed destructive plan:** Bypassing plan inspection (`-auto-approve`) masked the classic wrong-state signature (`~` modify and `-/+` replace lines where zero changes or pure `+` additions were expected).

### The Fix & Architectural Hardening

1. **Migrated to Directory-per-Environment:** Split the single root into `envs/dev/` and `envs/prod/`, each calling `../../modules/environment` with its own `backend.hcl` and `*.tfvars`.
2. **Dedicated State Backends & Split RBAC:** Placed `prod.tfstate` in a dedicated production state storage account accessible only to the production CI/CD federated identity (Track 16), never local developer shells.
3. **Plan Artifact Verification Gate:** Configured CI pipelines to inspect `plan.json` and abort automatically if any `dev` branch attempts to reference `prod` subscription IDs or state keys.

---

## 4. Multi-Language Production Implementation

Before running `terraform apply` across multiple subscriptions and environments, mature platform teams run automated **pre-flight governance validators** in CI to verify directory-per-env isolation, unique state backend keys, required `configuration_aliases`, and RBAC coverage across every aliased subscription.

````carousel
```go
package main

import (
	"errors"
	"fmt"
	"strings"
)

type EnvConfig struct {
	Name            string
	BackendAccount  string
	BackendKey      string
	SubscriptionIDs []string
	UsesSharedMod   bool
	ProviderAliases []string
}

// ValidateMultiSubIsolation verifies directory-per-env isolation and alias wiring.
func ValidateMultiSubIsolation(envs []EnvConfig, authorizedSubs map[string]bool) error {
	seenKeys := make(map[string]string)

	for _, env := range envs {
		if !env.UsesSharedMod {
			return fmt.Errorf("env %s must consume the shared module rather than duplicating resources", env.Name)
		}
		stateURI := fmt.Sprintf("%s/%s", env.BackendAccount, env.BackendKey)
		if prevEnv, dup := seenKeys[stateURI]; dup {
			return fmt.Errorf("state collision: %s and %s share backend %s", prevEnv, env.Name, stateURI)
		}
		seenKeys[stateURI] = env.Name

		if env.Name == "prod" && !strings.Contains(env.BackendAccount, "prod") {
			return errors.New("prod environment must use a dedicated prod state storage account")
		}
		if len(env.ProviderAliases) == 0 {
			return fmt.Errorf("env %s missing explicit provider alias mapping", env.Name)
		}
		for _, subID := range env.SubscriptionIDs {
			if !authorizedSubs[subID] {
				return fmt.Errorf("executing identity lacks RBAC in aliased subscription %s", subID)
			}
		}
	}
	return nil
}

func main() {
	envs := []EnvConfig{
		{Name: "dev", BackendAccount: "sttfstatedev", BackendKey: "app-dev.tfstate", SubscriptionIDs: []string{"sub-conn", "sub-dev"}, UsesSharedMod: true, ProviderAliases: []string{"azurerm.workload"}},
		{Name: "prod", BackendAccount: "sttfstateprod", BackendKey: "app-prod.tfstate", SubscriptionIDs: []string{"sub-conn", "sub-prod"}, UsesSharedMod: true, ProviderAliases: []string{"azurerm.workload"}},
	}
	rbac := map[string]bool{"sub-conn": true, "sub-dev": true, "sub-prod": true}
	if err := ValidateMultiSubIsolation(envs, rbac); err != nil {
		panic(err)
	}
	fmt.Println("PASS: directory-per-env state isolation and multi-sub RBAC verified")
}
```
<!-- slide -->
```typescript
interface EnvironmentManifest {
  env: "dev" | "prod";
  directory: string;
  backendStorageAccount: string;
  backendKey: string;
  tfvars: { sku: string; costCenter: string; location: string };
  moduleSource: string;
  providerMappings: Record<string, string>;
}

export function verifyEnvironmentParity(manifests: EnvironmentManifest[]): string[] {
  const errors: string[] = [];
  const stateTargets = new Set<string>();
  const moduleSources = new Set<string>();

  for (const m of manifests) {
    if (!m.directory.startsWith(`envs/${m.env}`)) {
      errors.push(`${m.env}: directory (${m.directory}) violates directory-per-env layout`);
    }
    const stateId = `${m.backendStorageAccount}:${m.backendKey}`;
    if (stateTargets.has(stateId)) {
      errors.push(`${m.env}: backend key collision detected on ${stateId}`);
    }
    stateTargets.add(stateId);
    moduleSources.add(m.moduleSource);

    if (Object.keys(m.providerMappings).length === 0) {
      errors.push(`${m.env}: missing module providers = { ... } alias map`);
    }
    if (m.env === "prod" && m.tfvars.sku === "LRS") {
      errors.push("prod: SKU must be geo-redundant (GRS/ZRS) in prod.tfvars");
    }
  }

  if (moduleSources.size > 1) {
    errors.push(`DRY violation: environments call divergent modules (${[...moduleSources].join(", ")})`);
  }
  return errors;
}
```
<!-- slide -->
```python
from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class PlannedChange:
    address: str
    actions: List[str]
    provider_name: str


def check_plan_safety(expected_env: str, active_state_key: str, changes: List[PlannedChange]) -> None:
    """Reject applies where active state mismatches target env or unexpected replacements appear."""
    if expected_env not in active_state_key:
        raise RuntimeError(
            f"State mismatch guard triggered: targeting '{expected_env}' against backend key '{active_state_key}'"
        )

    destructive = [
        c.address for c in changes if "delete" in c.actions or ("create" in c.actions and "delete" in c.actions)
    ]
    if expected_env == "prod" and destructive:
        raise RuntimeError(
            f"Unexpected replace/destroy (-/+) planned in prod: {destructive}. Confirm you are not mixing dev/prod state."
        )


def verify_alias_rbac(required_aliases: Dict[str, str], granted_subscriptions: set[str]) -> List[str]:
    return [
        f"Missing RBAC in subscription {sub_id} for alias '{alias}'"
        for alias, sub_id in required_aliases.items()
        if sub_id not in granted_subscriptions
    ]


if __name__ == "__main__":
    check_plan_safety(
        expected_env="prod",
        active_state_key="app-prod.tfstate",
        changes=[PlannedChange("module.environment.azurerm_resource_group.this", ["create"], "azurerm.workload")],
    )
    missing = verify_alias_rbac({"default": "sub-conn", "workload": "sub-app-prod"}, {"sub-conn", "sub-app-prod"})
    assert not missing, missing
    print("Multi-subscription plan safety and alias RBAC checks passed.")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public sealed record EnvironmentDeploymentSpec(
    string EnvironmentName,
    string WorkingDirectory,
    string BackendStorageAccount,
    string BackendBlobKey,
    string ModuleSource,
    IReadOnlyDictionary<string, string> AliasedSubscriptions);

public static class MultiSubscriptionGuard
{
    public static IReadOnlyList<string> Validate(
        IEnumerable<EnvironmentDeploymentSpec> specs,
        IReadOnlySet<string> principalAuthorizedSubscriptions)
    {
        var findings = new List<string>();
        var seenBackends = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var moduleSources = new HashSet<string>(StringComparer.Ordinal);

        foreach (var spec in specs)
        {
            var backendKey = $"{spec.BackendStorageAccount}/{spec.BackendBlobKey}";
            if (!seenBackends.Add(backendKey))
                findings.Add($"State isolation breach: duplicate backend {backendKey} on {spec.EnvironmentName}");

            moduleSources.Add(spec.ModuleSource);

            if (!spec.WorkingDirectory.EndsWith($"envs/{spec.EnvironmentName}", StringComparison.OrdinalIgnoreCase))
                findings.Add($"Directory-per-env violation on {spec.EnvironmentName}: {spec.WorkingDirectory}");

            foreach (var (alias, subId) in spec.AliasedSubscriptions)
            {
                if (!principalAuthorizedSubscriptions.Contains(subId))
                    findings.Add($"RBAC missing for alias '{alias}' targeting subscription '{subId}'");
            }
        }

        if (moduleSources.Count > 1)
            findings.Add("DRY violation: dev and prod must reference the identical shared module.");

        return findings;
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

You have **one real subscription**, so you cannot truly apply an aliased provider against a *second* subscription. Every exercise is designed to teach the pattern within that constraint: you'll write and `validate`/`plan` multi-provider and multi-environment configs (which is free and needs no second subscription), use *resource groups* to stand in for separate environments where an apply is required, and the exercises explicitly mark where a real org would point at a second subscription. Reuse Track 9 habits: read every plan's `N to add`.

### 1. (Setup) Confirm your targetable subscriptions

See what aliasing *could* target:

```bash
az account list --query "[].{name:name, id:id}" -o table
export ARM_SUBSCRIPTION_ID="$(az account show --query id -o tsv)"
mkdir -p ~/gov-labs/05 && cd ~/gov-labs/05
```

**Expected Output:**

```text
Name                     Id
-----------------------  ------------------------------------
Pay-As-You-Go-Lab        11111111-2222-3333-4444-555555555555
```

Most learners see one subscription. Note: in a real org you'd have several IDs here, one per landing zone — that's what the aliases below would point at.

### 2. (Terraform) Write a two-provider config and validate it

Create a config with a default and an aliased provider — using your *one* subscription id for both (so it `validate`s), but structured exactly as a real two-subscription setup:

```bash
cat > providers.tf <<'HCL'
terraform {
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
}
variable "connectivity_subscription_id" { type = string }
variable "workload_subscription_id"     { type = string }

provider "azurerm" {
  features {}
  subscription_id = var.connectivity_subscription_id
}
provider "azurerm" {
  alias           = "workload"
  features {}
  subscription_id = var.workload_subscription_id
}
HCL
cat > main.tf <<'HCL'
resource "azurerm_resource_group" "hub" {
  name     = "rg-hub-demo"
  location = "eastus"
}
resource "azurerm_resource_group" "spoke" {
  provider = azurerm.workload
  name     = "rg-spoke-demo"
  location = "eastus"
}
HCL
terraform init
terraform validate
```

**Expected Output:**

```text
Success! The configuration is valid.
```

You've written a genuine multi-subscription structure; the two vars would differ in a real org.

### 3. (Terraform) Plan it (single-sub stand-in) and read the routing

Apply with *both* vars set to your real subscription so it actually runs:

```bash
terraform plan -var "connectivity_subscription_id=$ARM_SUBSCRIPTION_ID" \
               -var "workload_subscription_id=$ARM_SUBSCRIPTION_ID"
```

**Expected Output:**

```text
Plan: 2 to add, 0 to change, 0 to destroy.
```

Expect `Plan: 2 to add` (two RGs). The `spoke` RG is routed through `azurerm.workload`; in a real org, changing `workload_subscription_id` to a *different* id is all it takes to place `rg-spoke-demo` in another subscription. Apply it (`terraform apply -var ... -var ...`), then confirm both RGs exist. Destroy at exercise 9.

### 4. (Terraform) Build one reusable `environment` module

Create a module that represents "an environment" (a tagged RG + a storage account sized by input):

```bash
mkdir -p modules/environment
cat > modules/environment/variables.tf <<'HCL'
variable "env"         { type = string }
variable "location"    { type = string }
variable "sku"         { type = string }   # differs dev vs prod
variable "cost_center" { type = string }
HCL
cat > modules/environment/main.tf <<'HCL'
resource "azurerm_resource_group" "this" {
  name     = "rg-app-${var.env}"
  location = var.location
  tags     = { Environment = var.env, CostCenter = var.cost_center }
}
resource "azurerm_storage_account" "this" {
  name                     = "app${var.env}${substr(md5(var.env),0,6)}"
  resource_group_name      = azurerm_resource_group.this.name
  location                 = azurerm_resource_group.this.location
  account_tier             = "Standard"
  account_replication_type = var.sku
  tags                     = { Environment = var.env, CostCenter = var.cost_center }
}
HCL
cat > modules/environment/versions.tf <<'HCL'
terraform { required_providers { azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" } } }
HCL
```

This one module is the shape of *both* environments — the DRY unit.

### 5. (Terraform) Directory-per-environment layout

Create `envs/dev` and `envs/prod`, each calling the *same* module with different `.tfvars` and its *own* backend key. Model separate state with distinct local state paths (a stand-in for separate remote backends you can't fully provision in a lab):

```bash
mkdir -p envs/dev envs/prod
for E in dev prod; do
cat > envs/$E/main.tf <<HCL
terraform { required_providers { azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" } } }
provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}
variable "subscription_id" { type = string }
variable "env"         { type = string }
variable "location"    { type = string }
variable "sku"         { type = string }
variable "cost_center" { type = string }
module "environment" {
  source      = "../../modules/environment"
  env         = var.env
  location    = var.location
  sku         = var.sku
  cost_center = var.cost_center
}
HCL
done
cat > envs/dev/dev.tfvars  <<'HCL'
env = "dev"
location = "eastus"
sku = "LRS"
cost_center = "CC-DEV-01"
HCL
cat > envs/prod/prod.tfvars <<'HCL'
env = "prod"
location = "eastus"
sku = "GRS"
cost_center = "CC-PROD-01"
HCL
```

Note what differs between environments lives **only** in the `.tfvars` (`sku` LRS to GRS, cost center) — the *structure* is one shared module. In a real org each `envs/<E>/` would also have its own `backend "azurerm"` block pointing at a separate state storage account.

### 6. (Terraform) Apply dev and prove prod is untouched (state isolation)

Initialize and apply *only* dev, then confirm prod's directory has no state and would plan independently:

```bash
cd ~/gov-labs/05/envs/dev
terraform init
terraform apply -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=dev.tfvars
terraform state list                 # dev's resources only
cd ~/gov-labs/05/envs/prod
terraform init
terraform plan -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=prod.tfvars
```

**Expected Output:**

```text
# In envs/dev:
module.environment.azurerm_resource_group.this
module.environment.azurerm_storage_account.this

# In envs/prod:
Plan: 2 to add, 0 to change, 0 to destroy.
```

Expect: dev's `state list` shows only `module.environment.*` for dev; prod's `plan` shows `2 to add` and **references nothing about dev**. The directories have *separate state* — a dev apply structurally cannot alter prod. This is the isolation the capstone wants.

### 7. (Terraform) Contrast with the workspace approach and see its footgun

In a *separate* scratch dir, use workspaces instead and feel why they're riskier for real prod:

```bash
mkdir -p ~/gov-labs/05/ws && cd ~/gov-labs/05/ws
cp ../envs/dev/main.tf .
terraform init
terraform workspace new dev
terraform workspace new prod
terraform workspace list          # note '*' — which one are you in NOW?
```

**Expected Output:**

```text
  default
  dev
* prod
```

The point: the code and commands for dev and prod are **identical**; only the invisible `terraform.workspace` differs. It's genuinely easy to run `terraform apply -var-file=prod.tfvars` while selected on the *dev* workspace (or vice versa) and hit the wrong state. Write down why directory-per-env makes that mistake structurally harder (different directory = different backend/state = a wrong-environment apply requires being in the wrong folder, which is far more visible).

### 8. Diagnose and fix: "my prod apply is about to modify dev's resources"

The classic multi-env accident, reproduced in the workspace dir. Being on the wrong workspace makes Terraform plan changes against the wrong state:

```bash
cd ~/gov-labs/05/ws
terraform workspace select dev
terraform apply -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=../envs/dev/dev.tfvars   # creates dev in THIS state
# Now the mistake: still selected on 'dev', you intend to deploy prod:
terraform workspace show          # says 'dev' — but you THINK you're doing prod
terraform plan -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=../envs/prod/prod.tfvars
```

**Diagnose:** the plan wants to *modify/replace* the dev-created resources to look like prod, because you're applying prod's vars against **dev's state** — `terraform workspace show` reveals you're on `dev`, not `prod`. The tell is a plan full of `~`/`-/+` (change/replace) on resources you expected to be *added* fresh. **Fix:** select the correct workspace (or, better, use the directory-per-env layout where this can't happen):

```bash
terraform workspace select prod
terraform workspace show          # now 'prod' — separate empty state
terraform plan -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=../envs/prod/prod.tfvars   # now '2 to add', clean
```

Lesson: **always confirm `terraform workspace show` before an apply**, and prefer **directory-per-env** for real prod so "wrong environment" means "wrong folder," which you'll notice.

### 9. (Terraform) Clean up all environments

Destroy dev, the workspace lab, and the two-provider demo:

```bash
cd ~/gov-labs/05/envs/dev && terraform destroy -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=dev.tfvars
cd ~/gov-labs/05/ws && terraform workspace select dev && terraform destroy -var "subscription_id=$ARM_SUBSCRIPTION_ID" -var-file=../envs/dev/dev.tfvars
cd ~/gov-labs/05 && terraform destroy -var "connectivity_subscription_id=$ARM_SUBSCRIPTION_ID" -var "workload_subscription_id=$ARM_SUBSCRIPTION_ID"
```

Confirm with `az group list -o table` that `rg-hub-demo`, `rg-spoke-demo`, and `rg-app-dev` are gone. (Prod was never applied — you only planned it.)

### Independent Challenge

No commands given — build it yourself, drawing on this module and Track 9 (modules, variables/outputs, remote state, provider config). Design and stand up (within your single subscription, using resource groups to stand in for separate subscriptions where needed) a **two-environment Terraform structure** for one application, using **directory-per-environment** with a **single shared module** that both dev and prod call. The only differences between environments must live in `*.tfvars` (at minimum: a size/SKU that's smaller in dev, and distinct `Environment`/`CostCenter` tags) — no copied-and-edited resource blocks. Wire in **provider aliasing** structured as though the hub/shared resources live in a *connectivity* subscription and the app lives in a *workload* subscription (both pointed at your one real id, but written so changing one variable would move the app to another subscription). Give each environment its **own backend configuration** (its own state key), apply *dev* only, and prove via `terraform state list` in each directory that a dev apply cannot see or touch prod's state. Finally, write a short paragraph justifying your choice of directory-per-env over workspace-per-env for this app, referencing the specific wrong-environment failure from Exercise 8. Destroy everything and confirm the subscription is clean.

<details>
<summary>Stuck? One hint</summary>

The shape that satisfies every requirement is: `modules/app/` (one shared module with `variables.tf`/`main.tf`/`outputs.tf`, declaring `configuration_aliases` for any provider it needs), and `envs/dev/` + `envs/prod/` each containing a tiny root that declares the default + aliased `azurerm` providers, a `terraform { backend "azurerm" { key = "app-dev.tfstate" } }` (a *different* key per env), a `providers = { ... }` mapping into the module call, and a `<env>.tfvars`. Apply dev with `terraform -chdir=envs/dev apply -var-file=dev.tfvars`; the isolation proof is that `terraform -chdir=envs/prod state list` is empty after a dev apply because it reads a *different* state key. The directory-per-env justification is exactly Exercise 8: with separate directories and backends, deploying the wrong environment requires being in the wrong folder (visible), whereas with workspaces the invisible `terraform.workspace` selection lets a prod-vars apply hit dev state.

</details>

---

## 6. Common Mistakes & Troubleshooting

- **Forgetting the identity needs rights in every targeted subscription.** An aliased provider authenticates independently; the service principal/user running Terraform must have RBAC (Track 16) in *each* subscription an alias points at, or the plan/apply fails for that provider only.
- **Putting a `provider` block (not just `configuration_aliases`) in a child module.** The Track 9 Module 04 rule still holds — child modules declare provider *requirements* (and `configuration_aliases`); the root *configures* and *maps* providers via `providers = { ... }`.
- **Using workspaces for real, permission-separated environments.** Workspaces share a backend and identical code/commands, making wrong-environment applies easy (Exercise 8). Prefer directory-per-env with separate backends for prod.
- **Sharing one state backend across dev and prod.** Whoever can write prod state can reshape prod; give prod its own state (own key, ideally own account/RBAC) so a dev mishap or a broad grant can't reach it.
- **Copy-pasting resource blocks between dev and prod.** They drift apart immediately. Use one shared module and let `*.tfvars` be the *only* difference — "prod is dev with different numbers."
- **Applying without confirming the environment.** Always check `terraform workspace show` (workspaces) or which `envs/<E>/` directory you're in (directory-per-env) before `apply`. Read the plan's change/replace lines: a plan full of `~`/`-/+` where you expected `+` is a wrong-state tell.

---

## 7. Operational Validation Checkpoints

### Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Aliased Provider AuthorizationFailure During Hub-and-Spoke Apply</strong></summary>

**Scenario:** Your multi-subscription `terraform apply` creates the hub resource group in the Connectivity subscription via the default `azurerm` provider, then fails with `AuthorizationFailed` when provisioning the spoke VNet through `provider = azurerm.workload`.

**Diagnosis & Fix:** Each aliased provider block authenticates independently against its own `subscription_id`. Your CI/CD service principal holds `Contributor` on Connectivity but lacks a role assignment on the Workload subscription. Verify with `az role assignment list --assignee <sp-object-id> --subscription <workload-sub-id>` and assign the required scope-specific RBAC role before re-running `terraform apply`.

</details>

<details>
<summary><strong>Checkpoint 2: Unexpected In-Place Replacement Plan (~ / -/+) When Deploying Production</strong></summary>

**Scenario:** You run `terraform plan -var-file=prod.tfvars` expecting `Plan: 12 to add, 0 to change, 0 to destroy` for a fresh production rollout, but Terraform outputs `Plan: 2 to add, 6 to change, 4 to destroy` targeting names ending in `-dev`.

**Diagnosis & Fix:** You are planning `prod.tfvars` against **dev's state**. Either you are in a workspace repo with `dev` still selected (`terraform workspace show`), or you forgot `-reconfigure` after switching `backend-config` in a single root directory. Do **not** apply. Switch to an isolated `envs/prod/` directory with its own `backend "azurerm"` key (`app-prod.tfstate`), run `terraform init -reconfigure`, and verify `Plan: 12 to add` cleanly.

</details>

<details>
<summary><strong>Checkpoint 3: Child Module Blocks for_each With Provider Configuration Error</strong></summary>

**Scenario:** You put a `provider "azurerm" { alias = "spoke" ... }` block directly inside `modules/landing-zone/providers.tf` so you would not have to wire it in the root. When the root tries to instantiate the module across three team subscriptions using `for_each`, Terraform rejects the configuration.

**Diagnosis & Fix:** Child modules must **never** declare `provider` configuration blocks — doing so also prevents `for_each`, `count`, and `depends_on` on the module block and breaks clean state removal. Remove the `provider` block from the child module, declare `configuration_aliases = [azurerm.target]` inside `required_providers` in `modules/landing-zone/versions.tf`, and pass `providers = { azurerm.target = azurerm.team_a }` explicitly from each root environment directory.

</details>

> [!cheatsheet] Multi-Subscription Terraform — Master Cheat Sheet
> ### 1. Root Provider Aliasing & Module Wiring
> - Root: `provider "azurerm" { alias = "workload"; features {}; subscription_id = var.workload_sub_id }`
> - Child `versions.tf`: `configuration_aliases = [azurerm.target]` inside `required_providers.azurerm`
> - Module call: `providers = { azurerm.target = azurerm.workload }`
>
> ### 2. Directory-per-Environment Layout
> - `modules/<app>/`: Shared infrastructure code (zero `provider` blocks).
> - `envs/dev/` & `envs/prod/`: Separate root dirs, `backend "azurerm"` keys, and `*.tfvars`.
>
> ### 3. Multi-Subscription Terraform Checklist
> - [ ] Separate remote state backends and RBAC controls for `dev` and `prod`
> - [ ] Zero `provider` configuration blocks inside child modules
> - [ ] Environment differences expressed strictly in `*.tfvars` (not copied HCL)
> - [ ] Executing SP/UAMI holds RBAC grants in *every* subscription targeted by an alias

---

## Interview questions

> [!interview]
> **Why is directory-per-environment preferred over workspace-per-environment for production Azure Terraform?**  
> Workspaces share a single backend and directory, making it easy to run `prod.tfvars` against `dev` state by forgetting `terraform workspace select`. Directory-per-environment enforces structural isolation with separate folders, separate remote state backends, and independent RBAC on prod state.

> [!interview]
> **How do you pass an aliased `azurerm` provider into a reusable child module in Terraform?**  
> Declare `configuration_aliases = [azurerm.target]` in the child module's `required_providers` block (never a `provider` block inside the child), and pass `providers = { azurerm.target = azurerm.workload }` from the root module call.

> [!interview]
> **A multi-subscription `terraform apply` plans the default subscription's resources fine, then fails with `AuthorizationFailed` only on resources using `azurerm.workload`. Why?**  
> Each aliased `azurerm` provider authenticates independently against its own `subscription_id`. The executing identity lacks an RBAC role assignment in the workload subscription even though it has permissions in the default subscription.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Multi-Subscription Terraform Quiz](/practice/quiz/learn-gov-05-multi-sub-terraform/).

<details>
<summary><strong>1. What is provider aliasing, and how do you route a resource to a non-default subscription?</strong></summary>

Declaring extra `provider "azurerm"` blocks with an `alias` and `subscription_id`, then setting `provider = azurerm.<alias>` on the resource (or `providers = {...}` on a module).
</details>

<details>
<summary><strong>2. How does a child module accept an aliased provider from its caller?</strong></summary>

It declares `configuration_aliases = [azurerm.target]` in `required_providers` (with no `provider` block inside the child), and the caller passes `providers = { azurerm.target = azurerm.workload }`.
</details>

<details>
<summary><strong>3. In "prod is dev with different numbers," what should be the only difference between environments?</strong></summary>

The input values in each environment's `*.tfvars` (SKUs, counts, tags)—never copied or forked resource HCL.
</details>

<details>
<summary><strong>4. Compare workspace-per-env vs. directory-per-env on isolation strength.</strong></summary>

**Workspaces** share one backend and folder (easy to apply to the wrong state); **directories** separate folders, backends, and state RBAC structurally, isolating prod from dev.
</details>

<details>
<summary><strong>5. You run a prod <code>apply</code> and see unexpected replace/destroy lines on existing dev resources. What happened?</strong></summary>

You applied `prod.tfvars` against `dev`'s state (e.g., wrong Terraform workspace selected).
</details>

<details>
<summary><strong>6. Why does the identity running a multi-subscription Terraform config need RBAC in multiple subscriptions?</strong></summary>

Each aliased provider operates against its own `subscription_id`, so the executing SP/UAMI needs role assignments in every targeted subscription.
</details>

---

## Summary

- **Provider aliasing:** Target multiple subscriptions in one plan (e.g., hub-spoke peering) via `alias` and `provider = azurerm.<alias>`.
- **Clean module boundaries:** Declare `configuration_aliases` in child modules and pass providers explicitly from the root.
- **DRY environments:** One shared module + per-environment `*.tfvars` keeps dev and prod structurally identical.
- **Structural state isolation:** Prefer directory-per-environment with separate remote state backends over shared workspaces.

---

### Cumulative Review

Closed-book. Don't reopen modules 00-05 or earlier tracks while attempting these — the point is to find out what actually stuck. These mix this track's first six modules with the baselines from Tracks 9, 11, and 16.

1. Walk a single new team's request "we need dev and prod for our app" from scratch through this track: which management group(s) their subscriptions land under (Modules 01/02), what baseline they inherit (Module 03), how you'd provision the environments repeatably (Module 04 *or* 05), and how you keep the two environments' state isolated (Module 05).
2. You must apply an org baseline of five policies to every current and future subscription, with one legacy resource group legitimately exempt from just the tag rule. Name every object you'd create and the scope of each (Modules 03/01), and explain why the exemption's scope and expiry are what they are.
3. Compare Deployment Stacks (Module 04) and Terraform (Module 05) for provisioning a protected landing zone: what does each give you, and what's the one native guarantee stacks have that Terraform state lacks?
4. Explain "broad high, specific low" (Module 01) and show it operating in *two* different mechanisms from this track — a policy initiative assignment and a management-group hierarchy design.
5. A `Deny` policy inherited from `mg-org` is blocking a legitimate prod deployment. Give two correct remedies (one from Module 03, one about scope placement from Module 01) and say which is more appropriate and why.
6. Your multi-subscription Terraform `apply` fails only for resources routed to the `azurerm.workload` provider, with an authorization error, while the default provider's resources plan fine. Diagnose using Module 05 + Track 16.
7. Describe the directory-per-env layout end to end (directories, shared module, tfvars, backends) and state the exact property it guarantees about the blast radius of one `terraform apply`.
8. Azure Blueprints appears in a design doc you inherited. State its status, and rewrite the doc's three Blueprint-provided capabilities as current mechanisms (Modules 01/03/04).
9. A subscription created last week isn't getting the org baseline initiative. Give the two most likely causes across Modules 02 and 03 and how you'd tell them apart.
10. Tie it together: name the single assignment (and its scope) that would apply an entire security standard to every subscription in the org at once, the mechanism that lets a new subscription inherit it automatically, and the one escape hatch for a legitimate exception — citing the module each comes from.

<details>
<summary>Show answers</summary>

1. Place the team's dev subscription under a non-prod/landing-zone MG and prod under a prod landing-zone MG (Modules 01/02), so each inherits the baseline initiative assigned at the org-root/environment MG (Module 03). Provision each environment repeatably via a versioned Template Spec deployed as a protected Deployment Stack (Module 04) *or* a shared Terraform module called per environment (Module 05). Keep state isolated with directory-per-env + separate backends so a dev apply can't touch prod (Module 05).
2. A custom **initiative** (policy set) bundling the five definitions, created at the org-root MG; one **initiative assignment** at the org-root MG scope (so all current/future subscriptions inherit it, Module 01); and one **exemption** scoped to the single legacy resource group, targeting only the tag member policy by reference id, `Waiver` category, with an `expiresOn`. Narrow scope keeps the rest of the baseline enforced everywhere; the expiry forces re-review so the carve-out can't become permanent.
3. Deployment Stacks give native versioned/managed-as-a-unit provisioning with `denySettings` deletion/drift protection at the control plane; Terraform gives repeatability (state), pruning (plan/destroy), and versioned modules. The one native guarantee stacks have that Terraform lacks: `denySettings` can *prevent* a portal/CLI user with permissions from deleting/modifying a managed resource out of band — Terraform state only detects drift after the fact.
4. Broad universal guardrails go high (org-root MG) so everything inherits them; specific strict rules go low, on just the scope that needs them. In a **policy initiative assignment**: assign the broad baseline at `mg-org`, a stricter exposure policy only at `mg-online`. In **hierarchy design**: put "everyone" rules at the root MG and environment-specific strictness on the Production MG.
5. (a) Create a scoped, documented, time-bound **exemption** for the legitimate prod deployment against that assignment (Module 03). (b) Re-examine whether the `Deny` should have been assigned so high — move it to a lower MG that excludes prod if prod was never meant to be covered (Module 01). The exemption is usually more appropriate when the rule *should* apply org-wide and this is a genuine one-off; re-scoping is right only if the policy was mis-placed to begin with.
6. The identity running Terraform lacks RBAC in the *workload* subscription the `azurerm.workload` alias points at, even though it has rights in the default provider's subscription. Aliased providers authenticate independently (Module 05), so you need a role assignment (Track 16) for that principal in the workload subscription; confirm with `az role assignment list --assignee <sp> --subscription <workload-id>`.
7. `envs/dev/` and `envs/prod/` directories, each a small root calling the *same* `modules/<app>/` shared module, each with its own `*.tfvars` (the only per-env differences) and its own `backend` config (own state key/account). Guarantee: the blast radius of any single `terraform apply` is exactly one environment, enforced structurally (separate directory, backend, state, credentials) rather than by remembering which workspace you're on.
8. Azure Blueprints is **deprecated** (never left preview, retiring July 2026) — don't build new on it. Rewrites: versioned template artifact → **Template Spec** (Module 04); locked deploy-as-one-unit → **Deployment Stack** with `denySettings` (Module 04); bundled policy/RBAC → **policy initiative** (Module 03) + **RBAC at management-group scope** (Module 01), assigned natively.
9. (a) The subscription is in the **wrong management group / branch** (Module 02), so it doesn't inherit the initiative assigned on the intended MG — check its MG placement. (b) Compliance simply **hasn't evaluated yet** (Module 03 / Track 11 Module 05), which takes up to ~30 min for a new scope — wait and re-check. Tell them apart by confirming the subscription's MG parent (`az account management-group` / assignment visibility) versus just waiting for the evaluation cycle.
10. A single **initiative assignment** at the **org-root management-group scope** applies the whole standard at once (Module 03 + Module 01). **Inheritance** down the management-group tree makes every new subscription pick it up automatically (Module 01). The one escape hatch for a legitimate exception is a scoped, time-bound **policy exemption** (Module 03).

</details>

---

## Next

Continue to [06-tagging-strategy-and-resource-organization](../06-tagging-strategy-and-resource-organization/README.md) — you can structure and provision the org; now impose the *metadata* discipline (a real tagging taxonomy) that makes cost allocation and resource organization possible, feeding the cost-management track (21) later.
