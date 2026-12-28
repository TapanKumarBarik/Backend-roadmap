# Module 15: Security Basics — Sudo, Firewalls, and Hardening

<!-- hero: hld -->
**Track 01: Linux · Lesson 16 of 20** · Prerequisites: [04 · Users and Groups](../04-users-and-groups/README.md), [10 · Networking Basics](../10-networking-basics/README.md)

> [!sixty]
> 1. **Never edit `/etc/sudoers` directly—always use `visudo`.** `visudo` locks and syntax-checks before saving; a single typo in `/etc/sudoers` breaks `sudo` for every administrator and can require a rescue-disk mount.
> 2. **Use `/etc/sudoers.d/` drop-in files with mode `0440`.** Keep `/etc/sudoers` untouched and place scoped rules in `/etc/sudoers.d/<name>` (no dots or `~` in filenames) validated via `visudo -cf`.
> 3. **Scope `NOPASSWD` to exact binary paths, never `ALL`.** Granting `NOPASSWD: ALL` lets any compromised script or CI runner escalate straight to `sudo bash`.
> 4. **Allow SSH (`22/tcp`) *before* running `ufw enable`.** Enabling `ufw default deny incoming` first immediately severs your active SSH session and locks out the host.
> 5. **Enforce least-privilege non-root execution in application code.** Check `os.Geteuid() == 0` / `process.getuid() === 0` at startup so daemons refuse to run as `root`.

## Roadmap

A single misconfigured `sudoers` line or firewall command can either lock every engineer out of a production VM or hand an attacker unrestricted root access.

After this lecture you will be able to:
- Design a Linux defense-in-depth baseline across UFW/Netfilter, `sshd`, service accounts, and `/etc/sudoers.d/`.
- Author and syntax-validate least-privilege `sudoers` drop-in rules using `visudo -f` and `visudo -c`.
- Configure UFW default-deny ingress policies safely without severing active SSH sessions.
- Enforce non-root runtime assertions in Go, Node.js, and Python services.

> [!key]
> Host security rests on fail-safe administration: validate every `sudoers` change with `visudo` before writing, and open your management port (`22/tcp`) before enabling a default-deny firewall.

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** Backend Developers, DevOps Engineers, Cloud Security Architects.

> [!TIP]
> **The Golden Rule of Linux Host Hardening:** **Never edit `/etc/sudoers` directly with a standard text editor**—always use **`sudo visudo`** (or `visudo -f /etc/sudoers.d/<file>`). `visudo` locks the file against concurrent edits and parses syntax before saving; a single typo in `/etc/sudoers` will immediately lock all administrators out of root access. When configuring host firewalls (UFW), **always allow SSH (`ufw allow 22/tcp` or your custom port) before enabling the firewall (`ufw enable`)**.

---

## 1. Architectural Mental Model: Linux Defense-in-Depth

Securing a production Linux host requires establishing multiple concentric defensive boundaries from the external network adapter down to the kernel execution layer:

**Step 1: Network Firewall Layer (Netfilter / UFW)**

```mermaid
flowchart TD
    External["Public Internet / VPC"] --> UFW["UFW (Default: Deny incoming)"]
    UFW --> PortCheck{"Port 22 or 443 allowed?"}
    PortCheck -->|No| Dropped["Drop Packet Silently"]
    PortCheck -->|Yes| Next["Forward to sshd"]
```

**Step 2: SSH Gateway Hardening (`sshd`)**

```mermaid
flowchart TD
    In["Allowed Port 22 Traffic"] --> SSHConfig["sshd (No password, No root)"]
    SSHConfig --> KeyCheck{"Valid Ed25519 key?"}
    KeyCheck -->|No| AuthFail["Auth Denied (journald)"]
    KeyCheck -->|Yes| Next["Authenticated Session"]
```

**Step 3: Process Identity & Sudoers Boundary**

```mermaid
flowchart TD
    Auth["Authenticated Session"] --> ServiceAcct["Service Accounts (UID > 0, nologin)"]
    ServiceAcct --> Sudoers["/etc/sudoers.d/ (Least-privilege via visudo)"]
```

> [!model]
> Think of Linux host hardening like **a bank vault's airlock**: UFW at the outer gate drops every uninvited packet before `sshd` even sees it, `sshd` checks your Ed25519 key at the inner door, and `visudo` issues a single-purpose keycard that only opens one specific cabinet—never the master vault.

> [!pitfall]
> **Running `sudo nano /etc/sudoers` or `sudo ufw enable` before `sudo ufw allow 22/tcp`.** Both mistakes cause instant self-lockouts: a syntax error in `/etc/sudoers` disables `sudo` for all users, and enabling default-deny UFW without an SSH rule drops your active terminal connection on the spot.

---

## 2. Systematic Breakdown: Hardening `/etc/sudoers` with `visudo`

The `sudoers` file defines who can run which commands as which user on which machine.

### Sudoers Syntax Anatomy
```text
asha    ALL=(root)    NOPASSWD: /usr/bin/systemctl restart nginx
 │       │     │         │                     │
 │       │     │         │                     └── 5. Allowed Absolute Command Path
 │       │     │         └──────────────────────── 4. Bypass Password Prompt
 │       │     └────────────────────────────────── 3. Run As User
 │       └──────────────────────────────────────── 2. Target Host (ALL = any machine)
 └──────────────────────────────────────────────── 1. Authorized User or %Group
```

### Best Practices for Privilege Delegation
1. **Never grant `ALL=(ALL:ALL) ALL` to automated service accounts:** Specify the exact binary paths needed (e.g. `/usr/bin/docker`, `/usr/bin/systemctl`).
2. **Always use drop-in files:** Do not pollute the main `/etc/sudoers` file. Place isolated configurations in `/etc/sudoers.d/<service-name>`:
   ```bash
   sudo visudo -f /etc/sudoers.d/deploy-service
   ```
3. **Drop-in File Rules:** Files in `/etc/sudoers.d/` must **not** end in `~` or contain `.` (e.g. name it `deploy-service`, not `deploy-service.conf`), and must have mode `0440`.

---

## 3. Systematic Reference: UFW (Uncomplicated Firewall)

UFW acts as an intuitive userspace frontend to the Linux kernel's underlying `netfilter` / `iptables` packet filtering architecture:

| Operation | Command Syntax | Production Security Rationale |
| :--- | :--- | :--- |
| **Set Ingress Default** | `sudo ufw default deny incoming` | Drops all unsolicited incoming packets by default. |
| **Set Egress Default** | `sudo ufw default allow outgoing` | Permits outbound API calls, package updates, and DNS. |
| **Allow SSH Before Enabling** | `sudo ufw allow 22/tcp` | **MANDATORY PRE-REQUISITE** to avoid locking yourself out! |
| **Allow Web Traffic** | `sudo ufw allow 80/tcp && sudo ufw allow 443/tcp` | Permits HTTP and HTTPS public traffic. |
| **Restrict by Subnet** | `sudo ufw allow from 10.0.0.0/16 to any port 5432 proto tcp` | Restricts PostgreSQL access strictly to private VPC CIDR. |
| **Inspect Rules Numbered** | `sudo ufw status numbered` | Displays active rules with numeric IDs for clean deletion. |
| **Delete Specific Rule** | `sudo ufw delete <rule_number>` | Removes an obsolete rule by its numbered index. |
| **Enable Firewall** | `sudo ufw enable` | Activates kernel packet filtering rules in RAM and persists on boot. |

---

## 4. Production War Story: The Direct `/etc/sudoers` Syntax Error Lockout

**Step 1: Direct Edit Corrupts `/etc/sudoers`**

```mermaid
sequenceDiagram
    actor Admin as SRE Admin
    participant Nano as nano /etc/sudoers
    participant File as /etc/sudoers

    Note over Admin,File: Admin edits /etc/sudoers directly without visudo
    Admin->>Nano: Type rule with trailing colon typo
    Nano->>File: Write corrupted syntax to disk
```

**Step 2: `sudo` Failsafe Locks Out All Admins**

```mermaid
sequenceDiagram
    actor Admin as SRE Admin
    participant Sudo as sudo (PAM)
    participant File as /etc/sudoers

    Admin->>Sudo: Run sudo systemctl restart nginx
    Sudo->>File: Parse /etc/sudoers
    Note over Sudo: Fatal syntax error on line 32
    Sudo-->>Admin: parse error, no valid sudoers sources found
    Note over Admin: Root password disabled -> SEV-1 rescue mount required
```

### The Incident
An on-call engineer attempted to grant temporary deployment permissions to a CI/CD automation user. Instead of running `visudo`, the engineer executed:
```bash
sudo nano /etc/sudoers
```
The engineer introduced a typographical error on line 32 (an accidental trailing colon). Upon saving and exiting, the engineer attempted to verify with `sudo -l`. The terminal returned:
`>>> /etc/sudoers: syntax error near line 32 <<<`  
`sudo: parse error in /etc/sudoers near line 32`  
`sudo: no valid sudoers sources found, quitting`

Because root password authentication was disabled on the cloud VM, **every user on the machine was permanently locked out of administrative access**.

### The Post-Mortem Data
* **Severity:** SEV-1 (Complete Loss of Administrative Access)
* **Mean Time to Detect (MTTD):** 5 minutes
* **Mean Time to Resolution (MTTR):** 90 minutes (VM stopped, OS disk detached, mounted to a rescue VM, syntax fixed, and reattached)

### The Root Cause
Directly editing `/etc/sudoers` bypasses syntax validation. When `sudo` encounters an invalid token, it refuses to execute as a failsafe to prevent privilege escalation vulnerabilities.

### The Fix & Hardening
1. **MANDATORY USE OF `visudo`:**
`visudo` creates a temporary shadow copy (`/etc/sudoers.tmp`). It checks syntax before committing changes to disk. If a syntax error is present, it warns the operator and refuses to save:
```text
>>> /etc/sudoers: syntax error near line 32 <<<
What now? [x=exit, e=edit, d=diff]
```
2. **Automated Verification in CI/CD:**
If templating sudoers rules with Ansible or Terraform, always run:
```bash
visudo -c -f /path/to/generated_file
```
3. **Use Isolated Drop-ins:** Never edit `/etc/sudoers`. Always place files in `/etc/sudoers.d/` using `sudo visudo -f /etc/sudoers.d/<file>`.

---

## 5. Multi-Language Production Code: Verifying Execution Privileges

Backend services and CLI utilities must check that they are executing under appropriate least-privilege credentials before attempting operations.

### Go
```go
package main

import (
	"fmt"
	"os"
)

// AssertNonRoot ensures that the service is running under an unprivileged user identity.
func AssertNonRoot() error {
	euid := os.Geteuid()
	if euid == 0 {
		return fmt.Errorf("SECURITY RISK: Service cannot be run as root (EUID=0)")
	}
	fmt.Printf("✅ Least-privilege assertion verified: Running as UID %d\n", euid)
	return nil
}

func main() {
	if err := AssertNonRoot(); err != nil {
		fmt.Fprintf(os.Stderr, "FATAL: %v\n", err)
		os.Exit(1)
	}
}
```

### Node.js / TypeScript
````carousel
```typescript
/**
 * Asserts that the current process is not executing with root privileges.
 */
export function enforceLeastPrivilege(): void {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    console.error('❌ FATAL SECURITY VIOLATION: Refusing to start server as root (UID 0)!');
    process.exit(1);
  }
  console.log('✅ Verified: Process is executing in unprivileged userland.');
}

enforceLeastPrivilege();
```

<!-- slide -->

### Python
```python
import os
import sys

def audit_runtime_security():
    """
    Terminates execution if executed as superuser.
    """
    if os.geteuid() == 0:
        sys.stderr.write("❌ FATAL: Application daemon must NOT be executed as root.\n")
        sys.exit(1)
    print(f"✅ Runtime security check passed: EUID={os.geteuid()}")

if __name__ == "__main__":
    audit_runtime_security()
```
````

---

## 6. Practical Hands-On Verification CLI Workflows

Follow these workflows in your Ubuntu terminal:

### Workflow 1: Audit Your Active Sudo Privileges
```bash
# List all commands permitted for your user without entering interactive edit mode
sudo -l
```

### Workflow 2: Create a Scoped Sudoers Drop-In File with `visudo`
```bash
# 1. Safely author a drop-in rule for an automated log scraper
sudo visudo -f /etc/sudoers.d/log-scraper

# 2. Add this line inside the editor:
# %sudo ALL=(root) NOPASSWD: /usr/bin/journalctl

# 3. Validate the syntax of all sudoers configurations
sudo visudo -c

# 4. Clean up test file
sudo rm -f /etc/sudoers.d/log-scraper
```
**Expected Output:**
```text
/etc/sudoers: parsed OK
/etc/sudoers.d/log-scraper: parsed OK
```

### Workflow 3: Configure UFW Defensive Baseline Safely
```bash
# 1. Set default policies
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 2. Explicitly allow SSH FIRST
sudo ufw allow 22/tcp

# 3. Allow web traffic
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 4. Check status without enabling (simulation)
sudo ufw status verbose
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The SSH Lockout via UFW Default Deny</strong></summary>

**Scenario:** A junior administrator provisions a new cloud server and executes:
```bash
sudo ufw default deny incoming
sudo ufw enable
```
The active SSH terminal freezes immediately. When attempting to open a new SSH session, the connection times out. 

What went wrong, and how must UFW be initialized?

**Answer:**
`sudo ufw default deny incoming` sets the firewall's default policy to **drop every incoming packet on all network interfaces**. 

Because the administrator ran `sudo ufw enable` **before** adding an explicit rule for the SSH port (`22/tcp`), the Linux kernel's netfilter immediately began dropping all incoming TCP packets destined for port 22, severing the administrator's active session and blocking all future access.

**The Fix:** Always allow SSH before enabling the firewall:
```bash
sudo ufw allow 22/tcp
sudo ufw enable
```
</details>

<details>
<summary><strong>Question 2: What is the Vulnerability of `NOPASSWD: ALL`?</strong></summary>

**Scenario:** To make a CI/CD runner script work without prompting for a password, an engineer adds this line to `/etc/sudoers.d/ci-runner`:
`ci-runner ALL=(ALL) NOPASSWD: ALL`
A security auditor flags this configuration as a critical vulnerability.

Why is `NOPASSWD: ALL` hazardous even on an internal build machine?

**Answer:**
`NOPASSWD: ALL` completely dissolves the privilege boundary between the `ci-runner` user and `root`. 

If an attacker compromises the CI/CD pipeline (e.g. via a malicious dependency in a pull request or an unverified build script), the attacker can execute `sudo su -` or `sudo bash` without entering any password, gaining unrestricted root control over the operating system, kernel modules, network adapters, and host secrets.

**The Fix:** Scope `NOPASSWD` strictly to the exact, immutable binary paths required:
```text
ci-runner ALL=(root) NOPASSWD: /usr/bin/docker, /usr/bin/systemctl restart app
```
</details>

<details>
<summary><strong>Question 3: Why `visudo -c` is Mandatory in Infrastructure-as-Code</strong></summary>

**Scenario:** An automated Ansible playbook deploys a templated `/etc/sudoers.d/app` file across 400 bare-metal servers. A template syntax error corrupts the file on all 400 servers simultaneously. 

What Ansible directive or pre-commit command prevents deploying an invalid sudoers drop-in?

**Answer:**
Use the `validate` directive in Ansible's `template` or `copy` module:
```yaml
- name: Deploy sudoers drop-in safely
  ansible.builtin.template:
    src: app-sudoers.j2
    dest: /etc/sudoers.d/app
    mode: '0440'
    validate: '/usr/sbin/visudo -cf %s'
```
Ansible writes the file to a temporary location first and runs `visudo -cf <temp_file>`. If `visudo` detects a syntax error, Ansible aborts the task immediately without overwriting the destination file, preventing multi-server lockouts.
</details>

---

> [!cheatsheet] Linux Security, Sudo & UFW — Master Cheat Sheet
> ### 1. Sudoers & Privilege Auditing
> - `sudo -l` — list permitted `sudo` commands for the current user
> - `sudo visudo -f /etc/sudoers.d/<name>` — safely create/edit a drop-in rule (mode `0440`, no `.` or `~`)
> - `sudo visudo -c` — syntax-check `/etc/sudoers` and all `/etc/sudoers.d/*` files
>
> ### 2. UFW Firewall Baseline
> - `sudo ufw default deny incoming` && `sudo ufw default allow outgoing`
> - `sudo ufw allow 22/tcp` — **always run before `ufw enable`**
> - `sudo ufw allow from 10.0.0.0/16 to any port 5432 proto tcp` — restrict DB port to VPC CIDR
> - `sudo ufw status numbered` / `sudo ufw delete <num>` — inspect and remove rules
>
> ### 3. Host Hardening Checklist
> - [ ] Never edit `/etc/sudoers` directly; use `visudo` or `visudo -cf` in CI/Ansible
> - [ ] Never grant `NOPASSWD: ALL`; scope to exact immutable binary paths
> - [ ] Allow SSH (`22/tcp` or custom port) before enabling UFW
> - [ ] Assert `EUID != 0` in application startup code

---

## Interview questions

> [!interview]
> **Why must you always use `visudo` instead of `nano` or `vim` to edit `/etc/sudoers`?**  
> `visudo` locks the file against concurrent edits and parses the syntax on a temporary copy before committing. Because `sudo` refuses to run if `/etc/sudoers` contains any syntax error—and cloud VMs disable root password login—a single typo via `nano` locks out every administrator until you detach and repair the disk on a rescue VM.

> [!interview]
> **A teammate runs `sudo ufw default deny incoming && sudo ufw enable` over SSH and immediately loses access. What happened?**  
> UFW's default-deny incoming policy blocks port 22 as soon as `ufw enable` activates Netfilter rules. You must always run `sudo ufw allow 22/tcp` (or your custom SSH port) *before* running `sudo ufw enable`.

> [!interview]
> **Why is `ci-runner ALL=(ALL) NOPASSWD: ALL` considered a critical vulnerability even on an internal build server?**  
> `NOPASSWD: ALL` removes any privilege boundary between `ci-runner` and `root`. Any compromised build step or dependency can run `sudo bash` without a password and take full control of the host. Scope `NOPASSWD` strictly to exact, immutable binary paths.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Security Basics, Sudo & Firewalls Quiz](/practice/quiz/learn-linux-15-security-sudo-firewall/).

<details>
<summary><strong>1. Which command syntax-checks `/etc/sudoers` and `/etc/sudoers.d/` files without editing them?</strong></summary>

`sudo visudo -c` (or `visudo -cf <file>` for a specific file).
</details>

<details>
<summary><strong>2. What file permissions and naming rules apply to drop-in files in `/etc/sudoers.d/`?</strong></summary>

Mode `0440` (`r--r-----`), and filenames must not contain a dot (`.`) or end with `~`.
</details>

<details>
<summary><strong>3. Which UFW rule must you add *before* `sudo ufw enable` when configuring a remote server?</strong></summary>

`sudo ufw allow 22/tcp` (or your configured SSH port).
</details>

<details>
<summary><strong>4. How do you allow PostgreSQL (`5432/tcp`) only from a private VPC subnet `10.0.0.0/16` in UFW?</strong></summary>

`sudo ufw allow from 10.0.0.0/16 to any port 5432 proto tcp`.
</details>

<details>
<summary><strong>5. Which command lists the `sudo` privileges granted to your current user?</strong></summary>

`sudo -l`.
</details>

<details>
<summary><strong>6. What happens if `sudo` encounters a syntax error in `/etc/sudoers`?</strong></summary>

`sudo` aborts with `parse error` / `no valid sudoers sources found` as a security failsafe, blocking all `sudo` invocations until fixed.
</details>

---

## Summary

- **Validate before committing:** Always use `visudo` (or `visudo -cf` in Ansible/Terraform) so syntax errors never lock out root access.
- **Enforce least privilege:** Scope `/etc/sudoers.d/` rules to exact binary paths and assert non-root execution (`EUID != 0`) inside services.
- **Default-deny firewalling:** Set `ufw default deny incoming`, allow SSH first, restrict internal ports by VPC CIDR, and then enable UFW.
- **Layer defenses:** Combine network firewalling (UFW), key-only `sshd`, unprivileged service accounts, and scoped `sudoers`.

---

## Next Step

Now that you have mastered Linux host security, sudo delegation, and firewall baselines, proceed to **[16 · Capstone Project: Log Watchdog](../16-capstone-project/README.md)** to synthesize all 16 modules into a production-grade automated monitoring daemon.
