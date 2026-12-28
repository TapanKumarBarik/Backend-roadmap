# Variables, Outputs & Data Sources

<!-- hero: hld -->
**Track 09: Terraform on Azure · Lesson 4 of 9** · Prerequisites: Terraform resource blocks, implicit dependencies, and `azurerm` provider version pinning (Lessons 1–3)

> [!sixty]
> 1. **Variables without a `default` are required.** In CI/CD, always pass `-input=false` so missing variables fail fast instead of hanging the runner on an interactive prompt.
> 2. **Variable precedence runs `-var` > `-var-file` > `terraform.tfvars` / `*.auto.tfvars` > `TF_VAR_*` > `default`.** Auto-loaded `.tfvars` files silently override `TF_VAR_*` environment variables.
> 3. **`locals` are internal expressions; `variable`s are caller inputs.** Use `locals` for derived naming prefixes and merged tag maps that callers should not override directly.
> 4. **`data` blocks are read-only (`<=` in plans) and never owned by Terraform.** They query pre-existing Azure resources (such as shared VNets) and are never modified or destroyed by `terraform destroy`.
> 5. **`sensitive = true` hides terminal stdout only.** Sensitive variable and output values are still stored in plaintext inside `terraform.tfstate`, so state itself must live in an encrypted, access-controlled backend.

> [!TIP]
> **The Golden Rule of Variables, Outputs & Data Sources:** Use `variable` blocks for caller-supplied inputs, `locals` for derived internal expressions, and `data` blocks strictly for read-only lookups of pre-existing Azure resources you do not own—and never forget that `sensitive = true` hides console output only while `terraform.tfstate` still holds values in plaintext.

## Roadmap

Hardcoding region names, CIDR blocks, and resource names inside resource blocks makes it impossible to reuse one configuration across dev, staging, and prod or integrate with shared infrastructure managed by other teams.

After this lesson you will be able to:
- Parameterize configurations using typed `variable` blocks with `validation` rules and explain Terraform's 5-tier variable precedence order.
- Standardize internal naming and tagging expressions with `locals` without exposing them as caller inputs.
- Query pre-existing Azure resources read-only with `data` blocks (`<=` in plan output) without taking lifecycle ownership.
- Export computed attributes via `output` blocks (`terraform output -raw` / `-json`) and understand the limits of `sensitive = true`.

> [!key]
> Separate caller inputs (`var.*`), internal derivations (`local.*`), external read-only lookups (`data.*`), and exported results (`output`).

<!-- play: learn-tf-state-lab -->

---

## Why This Matters

Everything you've written so far hard-codes names, regions, and CIDR ranges directly in resource blocks. That doesn't scale: you can't reuse a config for dev *and* prod, you can't cleanly hand off a value like a cluster's FQDN to whoever needs it, and you can't reference the resources other teams already built. Variables, outputs, locals, and data sources fix all four — they're what turn a one-off script into reusable, composable infrastructure code, and they're prerequisites for writing modules (module 04).

---

## 1. Architectural Mental Model: Data Flow In (`var.` / `data.`), Computation (`local.`), and Export (`output`)

Every Terraform configuration forms a clean pipeline: caller parameters enter through `variable` validation gates, pre-existing Azure resources are queried read-only via `data`, internal naming/tagging expressions are standardized in `locals`, and created resource attributes flow back out via `output` blocks:

**Part 1: Variable Precedence & Validation Gate**

```mermaid
flowchart TD
    CLI["1. -var CLI Flag (highest)"] --> VarFile["2. -var-file (dev.tfvars / prod.tfvars)"]
    VarFile --> AutoVars["3. terraform.tfvars / *.auto.tfvars"]
    AutoVars --> EnvVars["4. TF_VAR_name Env Vars"]
    EnvVars --> Defaults["5. variable default -> Validation Gate"]
```

**Part 2: Data Sources, Locals, Resources & Outputs**

```mermaid
flowchart TD
    VarEval["Validated Inputs<br/>(var.environment, var.location)"] --> Locals["locals<br/>(name_prefix, common_tags)"]
    Locals -->|Derived names & tags| Resources["Managed resource Blocks<br/>(create, update, destroy)"]
    DataSrc["data.azurerm_resource_group<br/>(read-only lookup)"] -->|Existing RG attributes| Resources
    Resources -->|Computed IDs & FQDNs| Outputs["output Blocks<br/>(terraform output -raw / -json)"]
```

### Core Concepts

#### Input Variables
A `variable` block declares a parameter your config accepts, so callers can change behavior without editing resource blocks:

```hcl
variable "location" {
  type        = string
  default     = "eastus"
  description = "Azure region for all resources"
}
```

You reference it as `var.location`. Key fields:

- `type` — `string`, `number`, `bool`, or complex types (`list(string)`, `map(string)`, `object({...})`). Terraform enforces the type.
- `default` — makes the variable optional. **No default = required**; if the caller doesn't supply it, Terraform prompts (interactively) or errors (in automation).
- `description` — documents it (shows up in errors and tooling).
- `sensitive = true` — redacts the value from plan/apply output (use for anything secret; note it's still stored in state).
- `validation { ... }` — a custom rule (e.g. "must be one of these regions") that rejects bad input at plan time.

#### How Variable Values Get Supplied
Terraform resolves a variable's value from the first source that provides it, in this precedence (highest wins):

1. `-var` on the command line: `terraform apply -var="location=westus"`.
2. `-var-file`: `terraform apply -var-file=prod.tfvars`.
3. **Automatically loaded** `terraform.tfvars` and `*.auto.tfvars` files.
4. Environment variables named `TF_VAR_<name>` (e.g. `TF_VAR_location`).
5. The `default` in the `variable` block.

The everyday pattern: declare variables with sensible defaults, and put per-environment overrides in a `dev.tfvars` / `prod.tfvars` file you pass with `-var-file`. **Never put secrets in a `.tfvars` file you commit** — use `TF_VAR_` env vars or a secrets manager for those.

#### Locals: Named Expressions, Not Inputs
A `locals` block names a computed value used in multiple places. Unlike a variable, a local is *not* an input — the caller can't override it; it's internal DRY-ing:

```hcl
locals {
  name_prefix = "${var.project}-${var.environment}"
  common_tags = {
    environment = var.environment
    managed_by  = "terraform"
    project     = var.project
  }
}
```

Reference them as `local.name_prefix`, `local.common_tags`. Use variables for things a caller should control; use locals for values you *derive* from variables (or from resource attributes) and want to reuse.

#### Output Values
An `output` block surfaces a value after apply — on the terminal, and (more importantly) for other configurations/modules to consume:

```hcl
output "resource_group_name" {
  value       = azurerm_resource_group.main.name
  description = "The name of the created resource group"
}
```

Outputs are how a module hands results back to its caller (module 04) and how you programmatically grab a value (`terraform output -raw resource_group_name`) to feed into a script or a `kubectl` command. Mark an output `sensitive = true` to keep it out of console logs.

#### Data Sources: Referencing What You Didn't Create
A `resource` block *creates and manages* something. A **`data` block** *reads* something that already exists — whether another team made it, you made it in the portal, or another Terraform config owns it:

```hcl
data "azurerm_resource_group" "existing" {
  name = "rg-shared-networking"
}
```

You reference its attributes as `data.azurerm_resource_group.existing.location`. Terraform does not manage or destroy a data source — it only queries it during refresh. This is the clean way to deploy *into* a shared VNet another team owns without taking ownership of it: read it with a `data` block, reference its ID, and let the other team's Terraform keep managing it. In a plan, data sources show as `<=` (read).

#### Variable Validation
A `validation` block catches bad input before any API call:

```hcl
variable "environment" {
  type = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging, or prod."
  }
}
```

This turns a class of runtime failures (typo'd environment name → wrongly named resources) into an immediate, readable plan-time error.

> [!model]
> Think of a Terraform configuration as a **typed function**: `variable` blocks are its validated parameters, `data` blocks are read-only external lookups, `locals` are private helper constants, `resource` blocks are the side effects, and `output` blocks are the return values.

> [!pitfall]
> **Assuming `sensitive = true` encrypts or omits secrets from state.** Marking a variable or output `sensitive = true` only redacts CLI logs; `terraform.tfstate` still stores the raw plaintext value, making remote encrypted state and strict RBAC mandatory.

---

## 2. Taxonomic Comparison: Precedence, Scoping & Lifecycle Ownership

| Precedence Rank | Variable Source | Auto-Loaded? | Secret-Safe in Git? | Ideal Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **1 (Highest)** | `-var="key=val"` CLI flag | Explicit | N/A (command line) | Quick one-off manual overrides |
| **2** | `-var-file=env.tfvars` | Explicit | No (plaintext file) | Environment-specific non-secret settings |
| **3** | `terraform.tfvars` / `*.auto.tfvars` | **Yes** | No (plaintext file) | Repo-wide defaults without passing flags |
| **4** | `TF_VAR_<name>` environment variable | **Yes** | **Yes** (memory/CI secret store) | Passwords, tokens, CI/CD injected credentials |
| **5 (Lowest)** | `default = ...` inside `variable` | **Yes** | No (committed `.tf`) | Safe development fallback values |

| Construct | Direction | Overridable by Caller? | Supports `validation`? | Supports `sensitive`? |
| :--- | :--- | :--- | :--- | :--- |
| **`variable`** | External Input (`var.<name>`) | **Yes** | **Yes** | **Yes** |
| **`locals`** | Internal Expression (`local.<name>`) | No | No | Inherited from expressions |
| **`output`** | Exported Result (`module.<x>.<name>`) | No | `precondition` | **Yes** |

| Block Type | Plan Symbol | Lifecycle Ownership | Behavior When Target Missing in Azure | Behavior on `terraform destroy` |
| :--- | :--- | :--- | :--- | :--- |
| **`resource`** | `+` / `~` / `-/+` / `-` | Owned by this state | Creates the resource | Destroys the resource |
| **`data`** | `<=` | External (read-only) | Fails refresh (`not found`) | Untouched (never destroyed) |

---

## 3. Command Reference & Flag Breakdown

| Command | What it does | Example |
|---|---|---|
| `terraform plan -var` | Sets one variable inline | `terraform plan -var="location=westus"` |
| `terraform apply -var-file` | Loads variables from a file | `terraform apply -var-file=prod.tfvars` |
| `terraform output` | Prints all output values | `terraform output` |
| `terraform output <name>` | Prints one output | `terraform output resource_group_name` |
| `terraform output -raw <name>` | Prints one output with no quotes/formatting (for scripts) | `terraform output -raw kube_config` |
| `terraform output -json` | Prints all outputs as JSON | `terraform output -json` |
| `terraform console` | Interactive expression evaluator (test `local.`/`var.` expressions) | `terraform console` |
| `terraform plan -var-file` | Plans with a var file | `terraform plan -var-file=dev.tfvars` |

**Flag breakdown — `terraform apply -var-file=prod.tfvars`:**
- `-var-file=<file>` — loads variable assignments from the named file. Pass it explicitly for files not auto-loaded (anything not named `terraform.tfvars` or `*.auto.tfvars`). This is how you keep dev and prod values in separate, reviewable files.

**Flag breakdown — `terraform output -raw <name>`:**
- `-raw` — prints the value with no surrounding quotes or HCL formatting, so it's safe to embed directly in a shell command, e.g. `az aks get-credentials -g "$(terraform output -raw rg_name)" ...`. Only works for string/number outputs.

---

## 4. Production War Story Post-Mortem: Hung CI Pipeline & Plaintext `.tfvars` Secret Leak

| Field | Incident Details |
| :--- | :--- |
| **Severity** | SEV-1 (Deployment Pipeline Freeze & Production Secret Exposure) |
| **Detection Time** | 45 minutes (CI/CD job hit build-agent timeout waiting on stdin prompt) |
| **Resolution Time** | 2 hours 10 minutes (secret rotation, Git history purge, CI pipeline hardening) |
| **Impact** | Production deployment queue stalled for 45 minutes; database admin password exposed in committed `prod.tfvars` and unencrypted state |

### What Happened
A developer added a new required `variable "sql_admin_password"` with `sensitive = true` and no `default` to `variables.tf`, then merged the pull request without updating the CI workflow's `-var-file` or environment variables. When the main deployment pipeline ran `terraform plan` without `-input=false`, Terraform stalled waiting interactively for stdin input until the 45-minute runner timeout killed the job. To unblock the hotfix quickly, a teammate put the password inside `prod.tfvars` and pushed it to Git, assuming `sensitive = true` kept secrets safe.

**Part 1: Missing Required Variable Hangs CI**

```mermaid
sequenceDiagram
    participant Git as Git Repository
    participant CI as CI Runner
    participant TF as Terraform CLI

    Note over Git: PR adds sql_admin_password without default
    Git->>CI: Triggers production terraform plan
    CI->>TF: Runs terraform plan without -input=false
    TF-->>CI: Prompts stdin and hangs 45m until timeout
```

**Part 2: Plaintext Secret Commit Triggers Alert**

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant Git as Git Repository

    Note over Dev,Git: Teammate puts password in prod.tfvars (sensitive=true only redacts CLI logs)
    Dev->>Git: Pushes plaintext secret in prod.tfvars
    Git-->>Dev: Secret scanner triggers SEV-1 Credential Exposure
```

### Root Cause Analysis
1. **Interactive Mode Enabled in CI:** Omitting `-input=false` caused Terraform to block indefinitely on missing required variables instead of failing immediately.
2. **Misconception Around `sensitive = true`:** `sensitive = true` redacts terminal logs only; values inside committed `.tfvars` files and `terraform.tfstate` remain plaintext.
3. **Lack of Input Validation & Pre-Commit Secret Hygiene:** No `validation` rules or secret hooks prevented plaintext credential commits in `*.tfvars`.

### The Fix & Architectural Hardening
1. Added `-input=false` to all automated `terraform plan` and `terraform apply` invocations so missing variables fail within 1 second.
2. Rotated the exposed database credential, removed `prod.tfvars` secrets from Git, and injected secrets exclusively via `TF_VAR_*` backed by Azure Key Vault / CI OIDC secrets.
3. Enforced `.gitignore` patterns for `*.secret.tfvars` and added `validation` blocks on environment/region variables to catch typos prior to ARM calls.

---

## 5. Multi-Language Production Implementation

Production deployment wrappers read `terraform output -json` programmatically (instead of brittle text parsing) while checking `sensitive` output flags and scanning `.tfvars` files for accidental plaintext credentials before executing `terraform plan -input=false`.

````carousel
**Go — Typed `terraform output -json` Consumer & `.tfvars` Secret Guard**
```go
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"regexp"
)

type tfOutputEntry struct {
	Sensitive bool `json:"sensitive"`
	Value     any  `json:"value"`
}

func verifyAndReadOutputs(workDir string, varFile string) error {
	rawVars, err := os.ReadFile(varFile)
	if err != nil {
		return err
	}
	secretKey := regexp.MustCompile(`(?i)(password|secret|token|connection_string)\s*=`)
	if secretKey.Match(rawVars) {
		return fmt.Errorf("plaintext secret pattern detected in %s; use TF_VAR_ env vars", varFile)
	}

	planCmd := exec.Command("terraform", "-chdir="+workDir, "plan", "-input=false", "-var-file="+varFile)
	if out, err := planCmd.CombinedOutput(); err != nil {
		return fmt.Errorf("non-interactive plan failed: %s", string(out))
	}

	outBytes, err := exec.Command("terraform", "-chdir="+workDir, "output", "-json").Output()
	if err != nil {
		return err
	}
	var outputs map[string]tfOutputEntry
	if err := json.Unmarshal(outBytes, &outputs); err != nil {
		return err
	}
	for k, v := range outputs {
		if v.Sensitive {
			fmt.Printf("Output %s: [REDACTED sensitive]\n", k)
		} else {
			fmt.Printf("Output %s: %v\n", k, v.Value)
		}
	}
	return nil
}

func main() {
	if err := verifyAndReadOutputs(".", "dev.tfvars"); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
```
<!-- slide -->
**TypeScript — Typed `terraform output -json` Consumer & `.tfvars` Secret Guard**
```typescript
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface TerraformOutputItem<T = unknown> {
  sensitive: boolean;
  type: unknown;
  value: T;
}

function inspectOutputsAndVarFile(workDir: string, varFile: string): void {
  const tfvars = readFileSync(varFile, "utf8");
  if (/(password|secret|token|api_key)\s*=/i.test(tfvars)) {
    throw new Error(
      `Refusing to use ${varFile}: plaintext secret keys belong in TF_VAR_* env vars.`
    );
  }

  execFileSync(
    "terraform",
    [`-chdir=${workDir}`, "plan", "-input=false", `-var-file=${varFile}`],
    { stdio: "inherit" }
  );

  const rawJson = execFileSync(
    "terraform",
    [`-chdir=${workDir}`, "output", "-json"],
    { encoding: "utf8" }
  );
  const outputs: Record<string, TerraformOutputItem> = JSON.parse(rawJson);

  for (const [name, entry] of Object.entries(outputs)) {
    const display = entry.sensitive ? "<sensitive>" : JSON.stringify(entry.value);
    console.log(`${name} = ${display}`);
  }
}

inspectOutputsAndVarFile(".", "dev.tfvars");
```
<!-- slide -->
**Python — Typed `terraform output -json` Consumer & `.tfvars` Secret Guard**
```python
import json
import re
import subprocess
from pathlib import Path


def run_non_interactive_and_read_outputs(work_dir: Path, var_file: Path) -> dict:
    tfvars_text = var_file.read_text(encoding="utf-8")
    if re.search(r"(password|secret|token|client_secret)\s*=", tfvars_text, re.IGNORECASE):
        raise ValueError(
            f"Plaintext secret found in {var_file}; inject via TF_VAR_* environment variables."
        )

    subprocess.run(
        [
            "terraform",
            f"-chdir={work_dir}",
            "plan",
            "-input=false",
            f"-var-file={var_file}",
        ],
        check=True,
    )

    raw = subprocess.check_output(
        ["terraform", f"-chdir={work_dir}", "output", "-json"], text=True
    )
    parsed = json.loads(raw)
    return {
        k: ("<redacted>" if v.get("sensitive") else v.get("value"))
        for k, v in parsed.items()
    }


if __name__ == "__main__":
    print(run_non_interactive_and_read_outputs(Path("."), Path("dev.tfvars")))
```
<!-- slide -->
**C# — Typed `terraform output -json` Consumer & `.tfvars` Secret Guard**
```csharp
using System;
using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;

public static class TerraformOutputReader
{
    public static void Main()
    {
        string varFile = "dev.tfvars";
        string tfvars = File.ReadAllText(varFile);
        if (Regex.IsMatch(tfvars, @"(password|secret|token|client_secret)\s*=", RegexOptions.IgnoreCase))
            throw new InvalidDataException($"Plaintext credential detected in {varFile}; use TF_VAR_* instead.");

        var planPsi = new ProcessStartInfo("terraform", $"plan -input=false -var-file={varFile}")
        {
            UseShellExecute = false
        };
        using var planProc = Process.Start(planPsi) ?? throw new InvalidOperationException("Cannot start terraform");
        planProc.WaitForExit();
        if (planProc.ExitCode != 0) Environment.Exit(planProc.ExitCode);

        var outPsi = new ProcessStartInfo("terraform", "output -json")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        using var outProc = Process.Start(outPsi)!;
        string json = outProc.StandardOutput.ReadToEnd();
        outProc.WaitForExit();

        using var doc = JsonDocument.Parse(json);
        foreach (var prop in doc.RootElement.EnumerateObject())
        {
            bool isSensitive = prop.Value.GetProperty("sensitive").GetBoolean();
            string val = isSensitive ? "<sensitive>" : prop.Value.GetProperty("value").ToString();
            Console.WriteLine($"{prop.Name} = {val}");
        }
    }
}
```
````

---

## 6. Practical Hands-On Verification CLI Workflows

Free resources again (RG + VNet + subnet). Destroy at the end.

1. **Set up with variables.** New directory:
   ```bash
   mkdir -p ~/tf-labs/03-variables && cd ~/tf-labs/03-variables
   export ARM_SUBSCRIPTION_ID="$(az account show --query id -o tsv)"
   ```
   Create `variables.tf`:
   ```hcl
   variable "project" {
     type        = string
     description = "Short project slug used in resource names"
     default     = "tflab"
   }

   variable "location" {
     type        = string
     description = "Azure region"
     default     = "eastus"
   }

   variable "environment" {
     type        = string
     description = "Deployment environment"
     validation {
       condition     = contains(["dev", "staging", "prod"], var.environment)
       error_message = "environment must be dev, staging, or prod."
     }
   }
   ```
   Note `environment` has **no default** — it's required.

2. **Add locals and resources that use them.** Create `main.tf` with the provider skeleton, then:
   ```hcl
   locals {
     name_prefix = "${var.project}-${var.environment}"
     common_tags = {
       environment = var.environment
       managed_by  = "terraform"
     }
   }

   resource "azurerm_resource_group" "main" {
     name     = "rg-${local.name_prefix}"
     location = var.location
     tags     = local.common_tags
   }

   resource "azurerm_virtual_network" "hub" {
     name                = "${local.name_prefix}-vnet"
     resource_group_name = azurerm_resource_group.main.name
     location            = azurerm_resource_group.main.location
     address_space       = ["10.0.0.0/16"]
     tags                = local.common_tags
   }
   ```

3. **Watch validation reject bad input.** Try an invalid environment:
   ```bash
   terraform init
   terraform plan -var="environment=production"
   ```

   **Expected Output:**
   ```text
   │ Error: Invalid value for variable
   │
   │   on variables.tf line 13:
   │   13: variable "environment" {
   │     ├────────────────
   │     │ var.environment is "production"
   │
   │ environment must be dev, staging, or prod.
   ```
   > Verify: it fails immediately with your custom message (`environment must be dev, staging, or prod.`) — no Azure call made. Now run `terraform plan -var="environment=dev"` and confirm it plans `2 to add`, with names like `rg-tflab-dev`.

4. **Use a tfvars file instead of `-var`.** Create `dev.tfvars`:
   ```hcl
   environment = "dev"
   location    = "eastus"
   ```
   Then:
   ```bash
   terraform apply -var-file=dev.tfvars
   ```

   **Expected Output:**
   ```text
   Apply complete! Resources: 2 added, 0 changed, 0 destroyed.
   ```
   > Verify: resources are created with `-dev` in their names. Confirm with `az group show -n rg-tflab-dev -o table`.

5. **Add outputs.** Create `outputs.tf`:
   ```hcl
   output "resource_group_name" {
     value       = azurerm_resource_group.main.name
     description = "Name of the created resource group"
   }

   output "vnet_id" {
     value       = azurerm_virtual_network.hub.id
     description = "Full Azure resource ID of the VNet"
   }
   ```
   Run `terraform apply -var-file=dev.tfvars` again, then:
   ```bash
   terraform output
   terraform output -raw resource_group_name
   ```

   **Expected Output:**
   ```text
   resource_group_name = "rg-tflab-dev"
   vnet_id = "/subscriptions/.../resourceGroups/rg-tflab-dev/providers/Microsoft.Network/virtualNetworks/tflab-dev-vnet"

   rg-tflab-dev
   ```
   > Verify: `terraform output` lists both; `-raw` prints just the group name with no quotes — the form you'd pipe into another command.

6. **Reference an output from a real command.** Prove outputs are useful for scripting:
   ```bash
   az group show -n "$(terraform output -raw resource_group_name)" -o table
   ```
   > Verify: it shows your resource group, fetched by feeding Terraform's output straight into `az`.

7. **Add a data source for an existing resource.** First, create something *outside* Terraform with `az` to read back:
   ```bash
   az group create -n rg-preexisting-lab -l eastus
   ```
   Add to `main.tf`:
   ```hcl
   data "azurerm_resource_group" "external" {
     name = "rg-preexisting-lab"
   }

   output "external_rg_location" {
     value = data.azurerm_resource_group.external.location
   }
   ```
   Run `terraform plan -var-file=dev.tfvars`.

   **Expected Output:**
   ```text
   data.azurerm_resource_group.external: Reading...
   data.azurerm_resource_group.external: Read complete after 0s

   Changes to Outputs:
     + external_rg_location = "eastus"
   ```
   > Verify: the data source shows as a read (`<=`), *not* a create, and the plan adds only the new output — Terraform reads `rg-preexisting-lab` but does **not** try to create or manage it. Apply, then `terraform output external_rg_location` prints `eastus`.

8. **Diagnose and fix: a data source that doesn't exist.** Point the data source at a non-existent group:
   ```hcl
   data "azurerm_resource_group" "external" {
     name = "rg-does-not-exist-xyz"
   }
   ```
   Run `terraform plan -var-file=dev.tfvars`.

   **Expected Output:**
   ```text
   │ Error: Resource Group "rg-does-not-exist-xyz" was not found
   ```
   > Verify: it errors during refresh with something like `Resource group "rg-does-not-exist-xyz" was not found`. A data source must reference something that *actually exists* — unlike a resource, Terraform won't create it. Fix by pointing it back at `rg-preexisting-lab`.

9. **Experiment in the console.** Test expressions without applying:
   ```bash
   terraform console -var-file=dev.tfvars
   ```
   At the prompt type `local.name_prefix` and `local.common_tags`, then `exit`.

   **Expected Output:**
   ```text
   > local.name_prefix
   "tflab-dev"
   > local.common_tags
   {
     "environment" = "dev"
     "managed_by" = "terraform"
   }
   ```
   > Verify: it evaluates them to `tflab-dev` and the tag map — a fast way to debug expressions before they hit a resource.

10. **Clean up both groups.** The data-source group isn't managed by Terraform, so `destroy` won't remove it — delete it separately:
    ```bash
    terraform destroy -var-file=dev.tfvars
    az group delete -n rg-preexisting-lab --yes --no-wait
    ```
    > Verify: `terraform destroy` removes only the resources it manages (the `-dev` group and its VNet), and leaves `rg-preexisting-lab` untouched — which is exactly why you delete that one by hand. Confirm both are gone with `az group list -o table`.

### Independent Challenge
Without copying the exercises, write a configuration that is fully parameterized for **two environments**: it should build a resource group and a VNet whose names, region, and address space all come from variables, with a `dev.tfvars` and a `prod.tfvars` that put dev in one region with `10.0.0.0/16` and prod in another region with `10.1.0.0/16`. Deploy *both* (they must not collide — different names), then use outputs to print each VNet's ID, and finally destroy both. As a stretch, add a data source that reads the *dev* resource group from within the prod config to prove one config can reference another's output. This builds on this module's variables/outputs/data-sources and track 5's non-overlapping-address-space discipline.

<details><summary>Stuck? One hint</summary>

To run two environments from one config directory without them clobbering each other's state, either use two separate directories each with its own `.tfvars`, or use `terraform workspace new prod` / `terraform workspace select dev` so each environment gets its own state file. The simplest, clearest approach for learning is two directories. Make sure every resource name derives from `var.environment` so `dev` and `prod` names never collide.

</details>

---

## 7. Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: After a colleague adds a required variable with no default, your GitHub Actions job hangs until timeout during `terraform plan`. Why, and how do you fix the runner command?</strong></summary>

Without `-input=false`, Terraform pauses waiting on interactive stdin to collect any required variable lacking a default value. Pass `-input=false` on every CI `plan`/`apply` invocation so missing variables fail immediately, and supply the value via `-var-file` or `TF_VAR_<name>`.

</details>

<details><summary><strong>Checkpoint 2: You exported `export TF_VAR_location="westus"`, yet `terraform plan` still targets `eastus` defined inside `terraform.tfvars`. Which precedence rule explains this?</strong></summary>

`terraform.tfvars` and `*.auto.tfvars` sit at precedence rank 3, which outranks `TF_VAR_<name>` environment variables (rank 4). To override `terraform.tfvars` on the command line, pass `-var="location=westus"` (rank 1) or `-var-file` (rank 2).

</details>

<details><summary><strong>Checkpoint 3: A security reviewer flags a database admin password variable even though `sensitive = true` is set on both `variable` and `output`. What vulnerability remains?</strong></summary>

`sensitive = true` masks terminal stdout logs only; Terraform still persists the secret in plaintext inside `terraform.tfstate`. You must secure the state backend itself (remote encrypted Azure Storage with restricted RBAC, covered in Module 05) and never commit local state or secret `.tfvars` files.

</details>

---

## Common Mistakes & Troubleshooting

- **Putting secrets in a committed `.tfvars` file.** `.tfvars` files are plaintext and often committed. Use `TF_VAR_<name>` env vars or a secrets manager for anything sensitive, and `.gitignore` any `*.tfvars` holding secrets.
- **Expecting a data source to create the resource.** `data` blocks only *read*. If the target doesn't exist, refresh fails — data sources are for things that already exist, `resource` blocks are for things you own.
- **Confusing variables and locals.** Variables are caller-supplied inputs (overridable); locals are internally-derived values (not overridable). If a caller should control it, it's a variable.
- **Forgetting a required variable in automation.** A variable with no `default` prompts interactively — which *hangs* a CI job. Supply every required variable via `-var-file`/`TF_VAR_` in automation.
- **Marking something `sensitive` and thinking it's now safe in state.** `sensitive = true` only redacts console output; the value is still stored in plaintext in state. Protect state itself (module 05).
- **Cost pitfall:** `terraform destroy` only removes resources Terraform *manages* — anything you created with `az` (like the data-source group here) survives and keeps billing if it's a paid resource. Track out-of-band resources yourself and delete them explicitly.

---

> [!cheatsheet] Variables, Outputs & Data Sources — Master Cheat Sheet
> ### 1. Variable Precedence (Highest to Lowest)
> - `-var="key=val"` — Highest precedence CLI flag override
> - `-var-file=prod.tfvars` — Explicit environment variable file
> - `terraform.tfvars` / `*.auto.tfvars` — Automatically loaded by Terraform
> - `TF_VAR_<name>` — Environment variable fallback (useful for secrets)
> - `default = ...` — Lowest precedence fallback inside `variable` block
>
> ### 2. Inspecting Outputs & Validating
> - `terraform plan -input=false -var-file=dev.tfvars` — Fail fast in CI if any required variable is missing
> - `terraform output -raw <name>` — Print unquoted scalar output for shell scripts (`az`, `kubectl`)
> - `terraform output -json` — Export all outputs as structured JSON
>
> ### 3. Parameterization & Security Checklist
> - [ ] Add `type`, `description`, and `validation` blocks to public input variables
> - [ ] Use `locals` for derived names/tags instead of repeating expressions
> - [ ] Keep secrets out of committed `.tfvars` files; pass via `TF_VAR_*` or secret managers
> - [ ] Treat `terraform.tfstate` as sensitive even when `sensitive = true` is set

---

## Interview questions

> [!interview]
> **What is the difference between a `variable`, a `local`, and a `data` source in Terraform?**  
> A `variable` is a caller-supplied input parameter that can be overridden via `.tfvars`, `TF_VAR_*`, or `-var`. A `local` is an internally computed expression that callers cannot override. A `data` source performs a read-only query (`<=`) against an existing external resource that Terraform does not create or destroy.

> [!interview]
> **Why does `terraform.tfvars` override `export TF_VAR_location="westus"`?**  
> Terraform evaluates variable sources in strict precedence order: `-var` > `-var-file` > auto-loaded `terraform.tfvars` / `*.auto.tfvars` > `TF_VAR_*` environment variables > `default`. Because `terraform.tfvars` sits at rank 3 and `TF_VAR_*` sits at rank 4, the file wins unless overridden with `-var` or `-var-file`.

> [!interview]
> **If `sensitive = true` is set on a database password variable and output, is the password safe from exposure?**  
> No. `sensitive = true` only redacts terminal output during `plan`, `apply`, and `output`. Terraform still records the secret in plaintext inside `terraform.tfstate`, so the state backend itself must be encrypted at rest and locked down with least-privilege RBAC.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Variables, Outputs & Data Sources Quiz](/practice/quiz/learn-tf-03-variables-outputs-data/).

<details>
<summary><strong>1. What makes a variable required versus optional?</strong></summary>

A variable is required if it has no `default` argument. Without a default or supplied value, Terraform prompts interactively (or fails immediately if `-input=false` is set).
</details>

<details>
<summary><strong>2. Rank these value sources from highest to lowest precedence: <code>default</code>, <code>-var</code>, <code>terraform.tfvars</code>, <code>TF_VAR_</code>.</strong></summary>

`-var` flag > `terraform.tfvars` (auto-loaded) > `TF_VAR_` environment variable > `default`.
</details>

<details>
<summary><strong>3. What is the difference between a <code>variable</code> and a <code>local</code>?</strong></summary>

A `variable` is an overridable caller input; a `local` is an internally computed value used to keep expressions DRY that callers cannot override.
</details>

<details>
<summary><strong>4. What is the fundamental difference between a <code>resource</code> block and a <code>data</code> block?</strong></summary>

A `resource` block creates, updates, and destroys infrastructure (Terraform owns its lifecycle); a `data` block only reads an existing external resource (`<=`) without managing or destroying it.
</details>

<details>
<summary><strong>5. What does <code>sensitive = true</code> protect, and what does it NOT protect?</strong></summary>

It redacts the value from `plan`/`apply`/`output` console logs, but it does NOT encrypt or remove the value from `terraform.tfstate`, which still stores it in plaintext.
</details>

<details>
<summary><strong>6. <code>terraform destroy</code> finishes cleanly, yet a resource you created earlier with <code>az</code> and referenced via <code>data</code> still exists and bills. Why?</strong></summary>

`terraform destroy` only deletes resources managed in Terraform's state. Resources queried read-only via `data` blocks are owned externally and must be deleted separately.
</details>

---

## Summary

- **Typed inputs & precedence:** Use `variable` blocks with `type` and `validation` rules, and pass `-input=false` in CI so missing required variables fail fast.
- **Internal derivations:** Use `locals` for repeated naming conventions and merged tags rather than duplicating expressions across resources.
- **Read-only external lookups:** Use `data` blocks (`<=`) to reference shared Azure resources owned by other teams without taking lifecycle ownership.
- **Safe outputs:** Export values via `output` blocks (`-raw` / `-json`), and remember `sensitive = true` masks stdout only—always protect `terraform.tfstate`.
- **Next:** Move to [04 — Modules & Code Organization](../04-modules-and-code-organization/README.md) to package reusable infrastructure behind clean module interfaces.

---

## Sources & Further Reading

- HashiCorp Terraform Language: [Input Variables & Validation](https://developer.hashicorp.com/terraform/language/values/variables)
- HashiCorp Terraform Language: [Local Values & Outputs](https://developer.hashicorp.com/terraform/language/values/outputs)
- HashiCorp Terraform Language: [Data Sources](https://developer.hashicorp.com/terraform/language/data-sources)

---

## Next
[04 — Modules & code organization](../04-modules-and-code-organization/README.md): package a reusable chunk of infrastructure with its own inputs and outputs, and stop copy-pasting the same resource blocks between projects.
