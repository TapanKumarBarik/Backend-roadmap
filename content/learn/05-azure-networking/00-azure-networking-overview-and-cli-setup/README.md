# Azure Networking Overview & CLI Setup

<!-- hero: hld -->
**Track 05: Azure Networking · Lesson 1 of 9** · Prerequisites: Active Azure subscription (`Contributor` or `Network Contributor` role), Azure CLI (`az` >= 2.50), and foundational networking concepts (CIDR, TCP/UDP, DNS, NAT, stateful firewalls)

> [!sixty]
> 1. **Every Azure networking resource lives in one Resource Group inside one Subscription.** Deleting a resource group (`az group delete`) purges every child resource inside it, making it your primary cost-control and cleanup boundary.
> 2. **Most `az network ... create` commands are not idempotent.** Running `create` twice either errors or mutates state unexpectedly; always inspect existing state with `show` and modify with `update`.
> 3. **Pin your subscription before every session.** A `ResourceGroupNotFound` error is most often an unpinned `az account set` pointing at the wrong subscription rather than a deleted resource.
> 4. **Keep each module's resources in a single region.** Cross-region NIC-to-VNet attachments fail, and cross-region traffic adds latency, peering complexity, and egress charges.
> 5. **`az network` ships in the core Azure CLI.** No separate extension is required for VNets, NSGs, Load Balancers, NAT Gateways, or Private DNS; verify anytime with `az network -h`.

## Roadmap

Before you carve subnets, attach NSGs, or deploy Load Balancers, your `az` CLI context must point to the right subscription, resource group, and region. In Azure, a single unpinned CLI session can silently provision billable gateways into a sandbox subscription while leaving staging deployments broken.

After this lesson you will be able to:

- authenticate the Azure CLI and pin your active subscription with `az account set`
- explain the ARM hierarchy across Tenant, Subscription, Resource Group, and Region
- map general networking primitives (CIDR, stateful firewall, L4/L7 LB, SNAT) onto Azure resources
- create, inspect, and cleanly tear down lab resource groups without leaving orphaned billable assets

> [!key] Azure Resource Manager enforces a strict containment hierarchy—Tenant → Subscription → Resource Group → Resource—so verifying `az account show` and keeping each lab in one regional resource group prevents both `ResourceGroupNotFound` errors and orphaned billing.

<!-- play: learn-cidr-route-lab -->

> [!TIP]
> **The Golden Rule of Azure CLI & ARM Networking:** Every Azure networking resource belongs to **one Resource Group** inside **one Subscription**, and most `az network ... create` commands are **not idempotent**. Always verify `az account show` before mutating infrastructure, keep each module's resources inside a single region, and inspect existing state with `show` before running `create` or `update`.

---

## 1. Why This Matters & Architectural Mental Model

Every command in this track runs against your real subscription, so before you create anything you need a working, authenticated `az` CLI pointed at the right subscription in the right region. This module also gives you the mental map — which Azure resource is the implementation of each general-networking concept you already know — so the rest of the track is translation, not relearning.

### The Azure Resource Manager Model

> [!model] Think of an Azure **Subscription** as a billing ledger, a **Resource Group** as a labeled project folder with a single "shred everything inside" button (`az group delete`), and a **Region** as the physical datacenter campus where those networking cables actually plug in.

Everything in Azure is a *resource* (a VNet, a public IP, an NSG), every resource lives in exactly one *resource group*, and every resource group lives in one *subscription*. A resource group is a management and lifecycle boundary: deleting the group deletes everything in it, which is exactly why `az group delete` is your cleanup button throughout this track. Resources also have a *location* (region, e.g. `eastus`); most networking resources are regional, meaning a VNet in `eastus` cannot directly contain a NIC in `westus`.

**Part 1: ARM Control Plane & Scope Hierarchy**

```mermaid
flowchart TD
    CLI["az CLI Context (Subscription)"] -->|"az login"| ARM["ARM Control Plane API"]
    ARM --> Sub["Subscription (Billing + Quota)"]
    Sub --> RG["Resource Group: net-lab-rg"]
    RG --> Region["Region: eastus"]
```

**Part 2: Regional Networking Resources**

```mermaid
flowchart LR
    Region["Region: eastus<br/>(net-lab-rg)"] --> VNet["Virtual Network<br/>(Private Address Space)"]
    Region --> NSG["Network Security Group<br/>(Stateful Firewall)"]
    Region --> LB["Azure Load Balancer<br/>(L4 Distribution)"]
    Region --> NAT["NAT Gateway<br/>(Outbound SNAT)"]
```

### The Azure CLI and the Network Command Group
The `az` CLI groups commands by resource type. Almost everything in this track lives under `az network ...` — for example `az network vnet create`, `az network nsg rule create`, `az network lb probe create`. The `network` command group ships with the CLI core (it is not a separate installed extension the way some preview features are), so if `az` works, `az network` works. You will confirm this in the exercises.

### Regions, Names, and Idempotency
Pick one region and stick with it for a whole module — cross-region wiring adds latency, cost, and failure modes you don't want while learning. Resource names must be unique within their scope (e.g. a VNet name is unique within its resource group; a public DNS name label must be globally unique). Most `az network ... create` commands are **not** idempotent — running create twice usually errors or edits in place, so prefer `create` once then `update`.

---

## 2. Taxonomic Comparison: General Networking Mapped onto Azure

You already know these concepts from track 1. Here is the Azure name for each:

| General concept (track 1) | Azure implementation |
|---|---|
| A private network you carve into subnets | **Virtual Network (VNet)** + **subnets** |
| Stateful firewall / packet filter | **Network Security Group (NSG)** |
| L4 (TCP/UDP) load balancer | **Azure Load Balancer** (Standard SKU) |
| L7 (HTTP) reverse proxy / load balancer | **Application Gateway** |
| Managed authoritative DNS hosting | **Azure DNS** (public zones) / **Private DNS zones** |
| Split-horizon / internal DNS | **Private DNS zone** linked to a VNet |
| Source NAT for outbound internet | **NAT Gateway** (or Load Balancer outbound rules) |
| A routed connection between two networks | **VNet peering** |
| Centralized egress firewall / perimeter | **Azure Firewall** |
| Web Application Firewall (OWASP rules) | **WAF** (on Application Gateway or Front Door) |

Keep this table nearby; the rest of the track fills in the details of each row.

### Scope, Uniqueness, and Mutation Semantics

| Scope Level | Boundary Purpose | Uniqueness Examples | Mutation Behavior |
|---|---|---|---|
| **Tenant / Entra ID** | Identity & authentication plane | User principals, Service Principals | `az login` issues tokens scoped to tenant |
| **Subscription** | Billing, quotas, RBAC ceiling | Resource group names (`net-lab-rg`) | `az account set` switches local CLI pointer |
| **Resource Group** | Lifecycle & batch teardown (`az group delete`) | VNet names (`hub-vnet`), NSG names (`web-nsg`) | Deleting RG permanently purges all child resources |
| **Regional** | Physical Azure region (`eastus`, `westeurope`) | VNet-to-NIC attachment, Standard LB/NAT locality | Cross-region peering works; cross-region NIC attachment fails |
| **Global / Public** | Internet-routable Azure endpoints | Public DNS labels (`<label>.eastus.cloudapp.azure.com`), DNS zones | Collisions fail globally even across different tenants |

---

## 3. Command Reference & Flag Breakdowns

| Command | What it does | Example |
|---|---|---|
| `az login` | Authenticates the CLI to Azure | `az login` |
| `az account show` | Shows the currently active subscription | `az account show --output table` |
| `az account list` | Lists subscriptions you can access | `az account list --output table` |
| `az account set` | Sets the active (default) subscription | `az account set --subscription "My Sub"` |
| `az group create` | Creates a resource group | `az group create --name net-lab-rg --location eastus` |
| `az group list` | Lists resource groups | `az group list --output table` |
| `az group delete` | Deletes a resource group and everything in it | `az group delete --name net-lab-rg --yes --no-wait` |
| `az version` | Shows CLI and extension versions | `az version` |
| `az configure` | Sets CLI defaults (e.g. default group/location) | `az configure --defaults group=net-lab-rg location=eastus` |

Flag breakdown — `az group create --name net-lab-rg --location eastus`:
- `--name` (`-n`): the resource group's name, unique within the subscription.
- `--location` (`-l`): the region metadata for the group; resources inside can technically be elsewhere, but keep them together for simplicity.

Flag breakdown — `az group delete --name net-lab-rg --yes --no-wait`:
- `--name` (`-n`): which group to delete.
- `--yes`: skips the interactive "are you sure?" confirmation.
- `--no-wait`: returns immediately instead of blocking until deletion finishes; the delete continues server-side.

Flag breakdown — `az configure --defaults group=net-lab-rg location=eastus`:
- `--defaults`: stores key=value defaults so you can omit `--resource-group` and `--location` on later commands. Convenient, but be aware later exercises spell out the flags explicitly for clarity.

---

## 4. Production War Story Post-Mortem: Wrong-Subscription Deployment & Orphaned Billing

- **Severity:** SEV-2
- **Detection Time:** 14 days (monthly cloud FinOps budget alert) / 35 minutes active triage
- **Resolution Time:** 20 minutes
- **Impact:** A platform provisioning script ran against a developer sandbox subscription instead of the isolated staging subscription, creating orphaned Standard Public IPs, Load Balancers, and NAT Gateways across two regions and accruing \$1,180 in unmonitored idle charges while leaving staging deployments reporting `ResourceGroupNotFound`.

### What Happened

**Step 1: Unpinned CLI Provisions Wrong Subscription**

```mermaid
sequenceDiagram
    participant Eng as Engineer
    participant CLI as az CLI Context
    participant DevSub as Sandbox Sub

    Eng->>CLI: Run deploy-net.sh (no az account set)
    CLI->>DevSub: az group create net-stage-rg (westus)
    DevSub-->>CLI: 201 Created (wrong subscription)
    CLI->>DevSub: Provision NAT Gateway + Standard PIPs
```

**Step 2: Misdiagnosis & Orphaned Resources**

```mermaid
sequenceDiagram
    participant Eng as Engineer
    participant StageSub as Staging Sub
    participant DevSub as Sandbox Sub

    Eng->>StageSub: Verify net-stage-rg in Portal
    StageSub-->>Eng: ResourceGroupNotFound
    Eng->>StageSub: Manually recreate resources in eastus
    Note over DevSub: Orphaned Sandbox NAT Gateway bills for 14 days
```

### Root Cause Analysis
1. **Unpinned CLI Context:** The engineer switched subscriptions earlier in the day (`az account set`) and never asserted `az account show` inside the provisioning workflow.
2. **Misinterpreted `ResourceGroupNotFound`:** Assuming a transient ARM failure instead of checking `az account list`, the team re-ran creation manually in the target subscription without cleaning up the first subscription.
3. **Zero Post-Session Inventory:** Neither `az resource list` nor `az group delete` was run on the sandbox resource group after troubleshooting.

### The Fix & Architectural Hardening
1. **Explicit Subscription Guards:** Every automation script now pins `--subscription` or fails immediately if `az account show --query id -o tsv` does not match the expected subscription UUID.
2. **Strict Region & Tagging Hygiene:** Configured `az configure --defaults` only for ephemeral local terminals and enforced explicit `--resource-group` and `--location` flags in shared scripts.
3. **Teardown Habit:** Standardized `az resource list -g <rg> --output table` and `az group delete --name <rg> --yes --no-wait` at the close of every lab and sandbox run.

---

## 5. Multi-Language Production Implementation: ARM Subscription & Region Preflight Guardrail

Before provisioning VNets, NSGs, or Load Balancers programmatically, production tooling verifies the active subscription ID, ensures target Resource Groups match the mandated region, and audits existing `Microsoft.Network` assets to catch orphaned billable resources.

````carousel
```go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/Azure/azure-sdk-for-go/sdk/azidentity"
	"github.com/Azure/azure-sdk-for-go/sdk/resourcemanager/resources/armresources"
)

// VerifyPreflight asserts subscription alignment, validates RG region locality,
// and inventories existing Microsoft.Network resources to prevent billing leaks.
func VerifyPreflight(ctx context.Context, expectedSubID, rgName, expectedRegion string) error {
	cred, err := azidentity.NewDefaultAzureCredential(nil)
	if err != nil {
		return fmt.Errorf("azure auth failed: %w", err)
	}

	rgClient, err := armresources.NewResourceGroupsClient(expectedSubID, cred, nil)
	if err != nil {
		return fmt.Errorf("rg client init failed: %w", err)
	}

	rgResp, err := rgClient.Get(ctx, rgName, nil)
	if err != nil {
		return fmt.Errorf("resource group %q missing in subscription %s: %w", rgName, expectedSubID, err)
	}

	actualLoc := strings.ToLower(*rgResp.Location)
	if actualLoc != strings.ToLower(expectedRegion) {
		return fmt.Errorf("region sprawl detected: RG %q is in %s, expected %s", rgName, actualLoc, expectedRegion)
	}

	resClient, err := armresources.NewClient(expectedSubID, cred, nil)
	if err != nil {
		return fmt.Errorf("resource client init failed: %w", err)
	}

	pager := resClient.NewListByResourceGroupPager(rgName, nil)
	networkCount := 0
	for pager.More() {
		page, err := pager.NextPage(ctx)
		if err != nil {
			return fmt.Errorf("listing resources failed: %w", err)
		}
		for _, r := range page.Value {
			if r.Type != nil && strings.HasPrefix(*r.Type, "Microsoft.Network/") {
				networkCount++
				fmt.Printf("LIVE_NET_ASSET: %s (%s) in %s\n", *r.Name, *r.Type, *r.Location)
			}
		}
	}
	fmt.Printf("PREFLIGHT_OK: sub=%s rg=%s region=%s network_assets=%d\n",
		expectedSubID, rgName, actualLoc, networkCount)
	return nil
}

func main() {
	subID := os.Getenv("AZURE_SUBSCRIPTION_ID")
	if subID == "" {
		log.Fatal("AZURE_SUBSCRIPTION_ID must be explicitly pinned")
	}
	if err := VerifyPreflight(context.Background(), subID, "net-lab-rg", "eastus"); err != nil {
		log.Fatal(err)
	}
}
```
<!-- slide -->
```typescript
import { DefaultAzureCredential } from "@azure/identity";
import { ResourceManagementClient } from "@azure/arm-resources";

interface PreflightReport {
  subscriptionId: string;
  resourceGroup: string;
  region: string;
  networkAssets: Array<{ name: string; type: string; location: string }>;
}

export async function runNetworkPreflight(
  expectedSubId: string,
  rgName: string,
  expectedRegion: string
): Promise<PreflightReport> {
  if (!expectedSubId) {
    throw new Error("AZURE_SUBSCRIPTION_ID must be explicitly pinned.");
  }

  const credential = new DefaultAzureCredential();
  const client = new ResourceManagementClient(credential, expectedSubId);

  const rg = await client.resourceGroups.get(rgName);
  const actualRegion = (rg.location ?? "").toLowerCase();
  if (actualRegion !== expectedRegion.toLowerCase()) {
    throw new Error(
      `Region mismatch on ${rgName}: got ${actualRegion}, expected ${expectedRegion}`
    );
  }

  const networkAssets: PreflightReport["networkAssets"] = [];
  for await (const res of client.resources.listByResourceGroup(rgName)) {
    if (res.type?.startsWith("Microsoft.Network/")) {
      networkAssets.push({
        name: res.name ?? "unknown",
        type: res.type,
        location: res.location ?? actualRegion,
      });
    }
  }

  return {
    subscriptionId: expectedSubId,
    resourceGroup: rgName,
    region: actualRegion,
    networkAssets,
  };
}
```
<!-- slide -->
```python
import os
from azure.identity import DefaultAzureCredential
from azure.mgmt.resource import ResourceManagementClient


def verify_arm_preflight(
    expected_sub_id: str, rg_name: str, expected_region: str
) -> dict:
    if not expected_sub_id:
        raise ValueError("AZURE_SUBSCRIPTION_ID must be set explicitly.")

    credential = DefaultAzureCredential()
    client = ResourceManagementClient(credential, expected_sub_id)

    rg = client.resource_groups.get(rg_name)
    actual_region = (rg.location or "").lower()
    if actual_region != expected_region.lower():
        raise RuntimeError(
            f"Region drift on {rg_name}: found {actual_region}, expected {expected_region}"
        )

    network_assets = []
    for res in client.resources.list_by_resource_group(rg_name):
        if res.type and res.type.startswith("Microsoft.Network/"):
            network_assets.append(
                {"name": res.name, "type": res.type, "location": res.location}
            )

    return {
        "subscription_id": expected_sub_id,
        "resource_group": rg_name,
        "region": actual_region,
        "network_assets": network_assets,
    }


if __name__ == "__main__":
    sub_id = os.environ.get("AZURE_SUBSCRIPTION_ID", "")
    report = verify_arm_preflight(sub_id, "net-lab-rg", "eastus")
    print(report)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Azure.Identity;
using Azure.ResourceManager;
using Azure.ResourceManager.Resources;

public static class ArmNetworkPreflight
{
    public static async Task VerifyAsync(
        string expectedSubId, string rgName, string expectedRegion)
    {
        if (string.IsNullOrWhiteSpace(expectedSubId))
            throw new ArgumentException("Subscription ID must be explicitly pinned.");

        var armClient = new ArmClient(new DefaultAzureCredential(), expectedSubId);
        SubscriptionResource sub = await armClient.GetDefaultSubscriptionAsync();

        if (!string.Equals(sub.Data.SubscriptionId, expectedSubId, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException($"Wrong subscription active: {sub.Data.SubscriptionId}");

        ResourceGroupResource rg = await sub.GetResourceGroupAsync(rgName);
        string actualLoc = rg.Data.Location.Name;

        if (!string.Equals(actualLoc, expectedRegion, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException($"Region sprawl: {rgName} in {actualLoc}, expected {expectedRegion}");

        var netAssets = new List<string>();
        await foreach (var res in rg.GetGenericResourcesAsync())
        {
            if (res.Data.ResourceType.Namespace.Equals("Microsoft.Network", StringComparison.OrdinalIgnoreCase))
                netAssets.Add($"{res.Data.Name} ({res.Data.ResourceType})");
        }

        Console.WriteLine($"PREFLIGHT_OK: sub={expectedSubId} rg={rgName} assets={netAssets.Count}");
    }
}
```
````

---

## 6. Practical Hands-On Verification CLI Workflows

Run these steps sequentially in your terminal to validate your CLI setup and ARM lifecycle hygiene.

### Exercise 1–4: Authenticate, Pin Subscription & Verify Network Core
1. **Log in.** Run `az login`. A browser window opens; complete the sign-in. On success the CLI prints a JSON/table list of subscriptions you can reach.
   ```bash
   az login
   az account show --output table
   ```
   **Expected Output:**
   ```text
   Name                 CloudName    SubscriptionId                        State    IsDefault
   -------------------  -----------  ------------------------------------  -------  -----------
   Pay-As-You-Go-Lab    AzureCloud   11111111-2222-3333-4444-555555555555  Enabled  True
   ```
   > Verify: `az account show --output table` prints a subscription with an `IsDefault` of `True`.

2. **Inspect your subscriptions.** Run `az account list --output table`. Note the `Name` and `SubscriptionId` of the one you intend to use for this track.
   ```bash
   az account list --output table
   ```

3. **Set the active subscription.** If the default isn't the one you want:
   ```bash
   az account set --subscription "<your-subscription-name-or-id>"
   ```
   Re-run `az account show --output table` and confirm the name matches.

4. **Confirm the CLI and network commands work.** Run:
   ```bash
   az version
   az network -h
   ```
   `az version` prints `azure-cli` and a version number; `az network -h` prints a long list of subgroups (`vnet`, `nsg`, `public-ip`, `lb`, ...). If those appear, the network command group is available — nothing to install.

### Exercise 5–7: Resource Group Creation, CLI Defaults & Asset Inventory
5. **Create your lab resource group.**
   ```bash
   az group create --name net-lab-rg --location eastus
   az group list --output table
   ```
   **Expected Output:**
   ```text
   Name        Location    Status
   ----------  ----------  ---------
   net-lab-rg  eastus      Succeeded
   ```
   > Verify: `az group list --output table` shows `net-lab-rg` with `Location` `eastus` and `ProvisioningState` `Succeeded`.

6. **Set CLI defaults (optional convenience).**
   ```bash
   az configure --defaults group=net-lab-rg location=eastus
   ```
   Later modules still write out `--resource-group` for clarity, but this saves typing if you experiment on your own.

7. **List everything in the group.** Run:
   ```bash
   az resource list --resource-group net-lab-rg --output table
   ```
   Right now it should be empty (or nearly so). This is the command you'll use throughout the track to see what you've actually created — and what you forgot to delete.

### Exercise 8–9: Diagnose Wrong Subscription & Teardown
8. **Diagnose and fix: wrong subscription.** Simulate a common mistake. Suppose you have two subscriptions and accidentally created `net-lab-rg` in the wrong one. Run `az group show --name net-lab-rg --output table`. If it errors with `"ResourceGroupNotFound"` even though you just created it, the likely cause is that your active subscription changed (or was never the one you created it in). Fix it:
   ```bash
   az account list --output table
   az account set --subscription "<correct-one>"
   az group show --name net-lab-rg --output table
   ```
   The lesson: **"not found" errors in Azure are frequently a wrong-subscription or wrong-resource-group problem, not a missing resource.**

9. **Cleanup.** You can keep `net-lab-rg` for module 01, or delete it now:
   ```bash
   az group delete --name net-lab-rg --yes --no-wait
   ```
   The group in this module holds no billable resources, so keeping it costs nothing. Module 01 assumes you're logged in but creates its own group.

### Independent Challenge
Without copying the exercises above, prove to yourself that you can go from a cold terminal to a ready state entirely from memory: authenticate, select the correct subscription, create a resource group named `challenge-rg` in a region of your choice, confirm it exists and is empty, then delete it. Combine this with nothing prior (this is module 00) but do write down each command before running it. Remember to delete `challenge-rg` at the end so you leave no resources behind.

<details><summary>Stuck? One hint</summary>

The four verbs you need, in order, are `login`, `set` (on `az account`), `create` (on `az group`), and `delete` (on `az group`). Use `--output table` on the `show`/`list` commands to read results at a glance, and `--yes` to avoid the delete confirmation prompt.

</details>

---

## 7. Common Mistakes & Troubleshooting

> [!pitfall] **Assuming `az group delete` or `az network ... create` behaves like Terraform.** `az network ... create` is imperative and generally non-idempotent—re-running it on an existing resource can fail or overwrite settings. Likewise, omitting `--yes --no-wait` on `az group delete` hangs CI pipelines on an interactive prompt and blocks until Azure finishes deprovisioning.

- **Operating in the wrong subscription.** The single most common Azure CLI mistake. Always confirm with `az account show` before creating resources.
- **Region sprawl.** Creating resources in mixed regions makes peering and cost tracking harder. Pick one region per module.
- **Assuming `create` is idempotent.** Re-running a create can error or silently change configuration. When unsure of current state, use `show` first.
- **Forgetting `--yes` / `--no-wait` on delete.** In scripts, a delete without `--yes` blocks on a prompt; without `--no-wait` it blocks until finished.
- **Cost pitfall (habit-forming):** even though nothing here bills, get in the habit *now* of ending every session with `az resource list -g <rg> --output table` to see what's live. In later modules an overlooked resource is real money.

---

## 8. Operational Validation Checkpoints

> [!cheatsheet] Azure Networking & CLI Setup — Master Cheat Sheet
> ### Subscription & Context Verification
> - [ ] `az login` — authenticate CLI session to Entra ID tenant
> - [ ] `az account list --output table` — list all accessible subscriptions
> - [ ] `az account show --output table` — verify active default subscription before mutating resources
> - [ ] `az account set --subscription "<name-or-id>"` — pin the target subscription
> ### Resource Group & Cleanup Hygiene
> - [ ] `az group create -n net-lab-rg -l eastus` — create a single-region lab boundary
> - [ ] `az resource list -g net-lab-rg --output table` — audit every live resource before ending a session
> - [ ] `az group delete -n net-lab-rg --yes --no-wait` — purge all lab resources cleanly without blocking

<details><summary><strong>Operational Checkpoint 1: CI Pipeline Reports ResourceGroupNotFound Mid-Deploy</strong></summary>

**Scenario:** Your deployment runner ran `az group create -n prod-net-rg -l eastus` successfully 5 minutes ago in step 1. Step 2 ran in a fresh shell container or after a runner context change and immediately failed on `az network vnet create -g prod-net-rg ...` with `ResourceGroupNotFound`. What happened and what two commands confirm and fix it?

**Answer:** The CLI session in step 2 is pointing to a different default subscription than step 1. Run `az account show --output table` to inspect the current context, `az account list --output table` to locate the target subscription, and `az account set --subscription "<target-sub-id>"` (or pass `--subscription <id>` explicitly on every command).

</details>

<details><summary><strong>Operational Checkpoint 2: Non-Idempotent Script Re-Run & Region Sprawl</strong></summary>

**Scenario:** An engineer updates a deployment script to add a second region and runs `az network vnet create -g net-lab-rg -n core-vnet -l westus` against an existing `eastus` VNet setup. Why is this problematic in two distinct ways?

**Answer:** First, `az network ... create` commands are generally non-idempotent—re-running `create` on an existing resource can fail or overwrite attributes unexpectedly (`show` + `update` should be used instead). Second, placing networking resources in `westus` while your `net-lab-rg` VNet/LB stack lives in `eastus` introduces cross-region latency, inter-region data transfer charges, and breaks regional attachments like NIC-to-VNet binding.

</details>

<details><summary><strong>Operational Checkpoint 3: Hanging Teardown Script in Automation</strong></summary>

**Scenario:** Your nightly cleanup script executes `az group delete --name sandbox-rg` and hangs indefinitely in CI until the job times out. Which two flags fix both the hang and the synchronous wait?

**Answer:** Add `--yes` (to skip the interactive `Are you sure you want to perform this operation?` prompt) and `--no-wait` (to return control to the CI shell immediately while Azure executes deletion asynchronously on the control plane).

</details>

---

## Interview questions

> [!interview] "How does Azure Resource Manager organize networking resources, and why do teams isolate environments by Subscription or Resource Group?"
> ARM scopes every resource inside exactly one Resource Group, which lives inside one Subscription. A Resource Group is a lifecycle and RBAC boundary—deleting it deletes every child resource—while a Subscription is the billing, quota, and blast-radius boundary.

> [!interview] "A teammate says `az network vnet create` succeeded in CI, but the next step fails with `ResourceGroupNotFound`. What is the first thing you check?"
> Whether both steps ran against the same active subscription (`az account show`). In multi-subscription environments, a fresh shell or runner context can default to a different subscription, causing `show`/`create` calls to look in the wrong ledger.

> [!interview] "How do general networking primitives—private networks, stateful firewalls, L4/L7 load balancers, and SNAT—map to Azure resources?"
> Private networks map to VNets and subnets; stateful firewalls map to Network Security Groups (NSGs); L4 load balancing maps to Azure Load Balancer (Standard SKU); L7 HTTP/TLS reverse proxying maps to Application Gateway; and outbound SNAT maps to NAT Gateway.

## Quiz

1. What is the relationship between a subscription, a resource group, and a resource?
   <details>
   <summary>Show answer</summary>

   **Answer:** A resource belongs to exactly one resource group; a resource group belongs to exactly one subscription. Deleting a resource group deletes all resources in it.
   </details>

2. Which Azure resource is the implementation of "a stateful firewall"? Which is the L7 load balancer?
   <details>
   <summary>Show answer</summary>

   **Answer:** Stateful firewall → **Network Security Group (NSG)**. L7 load balancer → **Application Gateway**.
   </details>

3. Do you need to install a separate CLI extension to run `az network vnet create`? How would you confirm?
   <details>
   <summary>Show answer</summary>

   **Answer:** No — the `network` command group is part of the CLI core. Confirm with `az network -h` (it lists subgroups like `vnet`, `nsg`, `lb`) or run `az network vnet list`.
   </details>

4. What does `az group delete --name X --yes --no-wait` do, flag by flag?
   <details>
   <summary>Show answer</summary>

   **Answer:** `--name X` selects the target resource group; `--yes` skips the interactive confirmation prompt; `--no-wait` returns immediately while deletion continues server-side.
   </details>

5. You run `az group show -n myrg` and get `"ResourceGroupNotFound"` even though you're sure you created it. What's the most likely cause and how do you confirm?
   <details>
   <summary>Show answer</summary>

   **Answer:** Most likely your CLI is pointing to the wrong active subscription. Confirm with `az account show` and `az account list --output table`, then run `az account set` to switch to the right subscription.
   </details>

6. Why does this track tell you to keep all resources in one region per module?
   <details>
   <summary>Show answer</summary>

   **Answer:** Cross-region resources add latency and egress cost, prevent regional attachments like NIC-to-VNet binding across regions, and complicate VNet peering and cleanup tracking.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-aznet-00-overview-cli-setup/)

## Summary

- Every Azure networking resource belongs to one Resource Group inside one Subscription, and `az group delete --yes --no-wait` tears down the entire group cleanly.
- Verify `az account show` before mutating resources, keep each lab in a single region, and inspect state with `show` before running non-idempotent `create` commands.
- The `az network` command group ships in the core Azure CLI and translates general networking primitives directly to VNets, NSGs, Load Balancers, NAT Gateways, Application Gateways, and Azure Firewall.
- End every lab session with `az resource list -g <rg> --output table` so no billable resources are left running overnight.

---

## Sources & Further Reading
- [Microsoft Learn: Azure Resource Manager overview](https://learn.microsoft.com/azure/azure-resource-manager/management/overview)
- [Microsoft Learn: Azure CLI `az network` reference](https://learn.microsoft.com/cli/azure/network)
- [Microsoft Learn: Azure Virtual Network overview](https://learn.microsoft.com/azure/virtual-network/virtual-networks-overview)

## Next
[01 — Virtual networks & subnets](../01-virtual-networks-and-subnets/README.md): carve your first VNet into subnets and see how Azure reserves IPs inside every subnet.
