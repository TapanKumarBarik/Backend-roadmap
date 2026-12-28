# Module 13: SSH and Secure Remote Access

<!-- hero: hld -->
**Track 01: Linux · Lesson 14 of 20** · Prerequisites: [03 · File Permissions and Ownership](../03-file-permissions-ownership/README.md), [10 · Networking Basics](../10-networking-basics/README.md)

> [!sixty]
> 1. **Private keys stay local with `0600` permissions; only `.pub` keys go on servers.** OpenSSH aborts immediately if a private key is group- or world-readable, and copying private keys onto servers destroys blast-radius isolation.
> 2. **Default to `Ed25519` keys.** `ssh-keygen -t ed25519` produces fast, compact 256-bit keys that outperform bulky RSA and avoid legacy DSA/ECDSA pitfalls.
> 3. **Use `~/.ssh/config` with `ProxyJump` instead of `ssh -A`.** `ProxyJump` builds an end-to-end encrypted tunnel through a bastion without exposing your `ssh-agent` socket to root on the jump host.
> 4. **Never disable `StrictHostKeyChecking` in production.** `known_hosts` prevents MITM attacks; if a rebuilt server changes IP/key, clean the stale entry with `ssh-keygen -R <host>`.
> 5. **Strip `/etc/ssh/ssh_host_*` from golden VM images.** Cloned host keys across autoscaled instances trigger `REMOTE HOST IDENTIFICATION HAS CHANGED` outages.

## Roadmap

Every cloud deployment, bastion hop, and automated provisioning pipeline relies on SSH—yet one wrong file permission, cloned host key, or `ssh -A` flag can either lock out automation or hand an attacker lateral movement.

After this lecture you will be able to:
- Trace the SSH handshake across host-key verification (`known_hosts`), Curve25519 key exchange, and public-key challenge signing (`authorized_keys`).
- Generate `Ed25519` key pairs and enforce mandatory `~/.ssh` (`0700`) and key (`0600`) permissions.
- Configure `~/.ssh/config` with `ProxyJump` to reach private VPC nodes safely without SSH agent forwarding.
- Prevent golden-image host key collisions and safely recover from `REMOTE HOST IDENTIFICATION HAS CHANGED` errors.

> [!key]
> Secure SSH relies on two asymmetric trust boundaries: `known_hosts` verifies the server's identity to you, and `authorized_keys` verifies your private-key signature to the server.

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** Backend Developers, DevOps Engineers, Cloud Infrastructure Architects.

> [!TIP]
> **The Golden Rule of SSH Engineering:** Never copy private keys to remote servers, and never disable host key verification (`StrictHostKeyChecking=no`) in production environments. Your private key (`id_ed25519`) must remain on your local machine with strict `0600` permissions. Only the **public key** (`id_ed25519.pub`) is installed on remote servers inside `~/.ssh/authorized_keys`. Use SSH config profiles (`~/.ssh/config`) with `ProxyJump` to traverse bastion jump boxes securely without SSH agent forwarding risks.

---

## 1. Architectural Mental Model: Asymmetric Authentication & Handshake

SSH (Secure Shell) utilizes asymmetric cryptography to achieve mutual authentication, encrypt all traffic, and prevent Man-in-the-Middle (MITM) attacks:

**Step 1: Transport Layer & Host Key Verification**

```mermaid
sequenceDiagram
    actor Client as Local (~/.ssh)
    participant KnownHosts as known_hosts
    participant Server as Remote (sshd)

    Client->>Server: TCP Handshake on Port 22
    Server-->>Client: Send ssh_host_ed25519_key.pub
    Client->>KnownHosts: Validate host key fingerprint
    Note over Client: Host authenticity confirmed (MITM protection)
```

**Step 2: Key Exchange & Session Encryption**

```mermaid
sequenceDiagram
    actor Client as Local (~/.ssh)
    participant Server as Remote (sshd)

    Client->>Server: Curve25519 Diffie-Hellman key exchange
    Note over Client,Server: Both derive ephemeral symmetric session key
    Note over Client,Server: Traffic encrypted (ChaCha20 / AES-GCM)
```

**Step 3: Public-Key User Authentication**

```mermaid
sequenceDiagram
    actor Client as Local (~/.ssh)
    participant Server as Remote (sshd)
    participant AuthKeys as authorized_keys

    Client->>Server: Auth as 'asha' with id_ed25519.pub
    Server->>AuthKeys: Lookup public key
    Server-->>Client: Send encrypted random nonce challenge
    Client-->>Server: Sign challenge with private key & return
    Server-->>Client: Verify signature -> Auth accepted (PTY)
```

> [!model]
> Think of SSH like **a diplomatic courier entering a secure embassy**: `known_hosts` is checking the embassy's official seal at the gate (so you know you aren't at a fake building), Diffie-Hellman sets up an encrypted radio channel, and `authorized_keys` is the embassy verifying your signed challenge with your public passport while your private stamp never leaves your hand.

> [!pitfall]
> **Using `ssh -A` (Agent Forwarding) through a shared bastion or baking `/etc/ssh/ssh_host_*` into golden AMIs.** Agent forwarding lets a compromised bastion hijack your SSH agent socket to access other servers, while cloned host keys cause fleet-wide `REMOTE HOST IDENTIFICATION HAS CHANGED` failures when IPs are reused.

---

## 2. Taxonomic Reference: Asymmetric Key Algorithms

| Algorithm | Key Size / Curve | Security Status | Performance | Production Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Ed25519** | 256-bit (Edwards25519 Curve) | **State of the Art** | Extremely fast; compact 68-char keys | **RECOMMENDED STANDARD.** Default for modern infrastructure. |
| **RSA** | 3072 / 4096-bit | Secure (if $\ge 3072$ bits) | Slow key generation; bulky keys | Acceptable only for legacy hardware compatibility. |
| **ECDSA** | 256 / 384 / 521-bit | Controversial NIST curves | Moderate | Avoid where possible (side-channel and RNG risks). |
| **DSA** | 1024-bit | **BROKEN / INSECURE** | Deprecated | **Permanently disabled** in modern OpenSSH releases. |

---

## 3. Systematic Breakdown: The `~/.ssh/config` Automation Engine

Typing long connection strings (`ssh -i ~/.ssh/prod.pem -p 2222 deploy@prod-bastion.internal.net`) is slow and error-prone. Organize all connections in `~/.ssh/config`:

```ini
# Global settings for all hosts
Host *
    ServerAliveInterval 60
    ServerAliveCountMax 3
    AddKeysToAgent yes
    IdentitiesOnly yes

# Production Bastion / Jump Box
Host bastion
    HostName bastion.example.com
    User admin
    Port 22
    IdentityFile ~/.ssh/id_ed25519

# Internal Private Database Node (Traversed via Bastion)
Host db-internal
    HostName 10.0.4.15
    User postgres
    IdentityFile ~/.ssh/id_ed25519
    ProxyJump bastion
```

With this configuration, executing `ssh db-internal` automatically connects to the public bastion, tunnels an encrypted proxy stream, and opens a session directly on the private database server without manual port forwarding!

---

## 4. Production War Story: The Golden Image Cloned Host Key Collision

**Step 1: Golden Image Cloned Host Key**

```mermaid
sequenceDiagram
    actor CI as CD Runner
    participant VM1 as VM 1 (10.0.1.5)
    participant VM2 as VM 2 (10.0.1.6)

    Note over VM1,VM2: Golden AMI baked without deleting /etc/ssh/ssh_host_*
    Note over VM1,VM2: 100 nodes share the EXACT SAME host key
    CI->>VM1: ssh deploy@10.0.1.5 -> Host key cached
    Note over CI: Autoscaler replaces VM1 with VM2 at 10.0.1.5
```

**Step 2: IP Reuse Triggers MITM Abort**

```mermaid
sequenceDiagram
    actor CI as CD Runner
    participant KnownHosts as CI known_hosts
    participant VM2 as VM 2 (10.0.1.5)

    CI->>VM2: ssh deploy@10.0.1.5
    CI->>KnownHosts: Check host key fingerprint
    Note over KnownHosts: Conflict: REMOTE HOST IDENTIFICATION HAS CHANGED
    CI-->>CI: OpenSSH aborts with Fatal Error 255
    Note over CI: SEV-1: Auto-scaling deployments crash
```

### The Incident
During an automatic scaling event on AWS EC2, a cluster of 50 new worker nodes launched. Automated deployment pipelines instantly collapsed across the fleet. Every deployment step aborted with:
`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@`  
`@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @`  
`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@`  
`IT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!`

### The Post-Mortem Data
* **Severity:** SEV-1 (Global Deployment Automation Freeze)
* **Mean Time to Detect (MTTD):** 45 minutes
* **Mean Time to Resolution (MTTR):** 60 minutes

### The Root Cause
A DevOps engineer created a golden virtual machine image (AMI) from a live staging server without purging `/etc/ssh/ssh_host_*` private keys. Every virtual machine provisioned from this image shared the exact same cryptographic host identity. 

When cloud auto-scalers reused IP addresses or when hostnames mapped to multiple dynamic IPs, client SSH agents detected duplicate host keys associated with conflicting network signatures and terminated all connections to prevent Man-in-the-Middle attacks.

### The Fix & Hardening
1. **Purge Host Keys During Golden Image Baking:**
```bash
# In image creation scripts (Packer / cloud-init):
sudo rm -f /etc/ssh/ssh_host_*
```
2. **Generate Unique Keys on First Boot via Cloud-Init:**
```bash
sudo ssh-keygen -A
sudo systemctl restart ssh
```
3. **Deploy SSH Certificate Authorities (SSH CA):** Rather than trusting individual host keys, sign server host keys with a corporate SSH CA public key, configuring clients with `@cert-authority *.example.com`.

---

## 5. Multi-Language Production Code: Programmatic SSH Execution

Backend orchestration engines frequently execute automated tasks over SSH using modern key-based authentication.

### Go (`golang.org/x/crypto/ssh`)
```go
package main

import (
	"bytes"
	"fmt"
	"os"
	"golang.org/x/crypto/ssh"
)

// ExecuteRemoteCommand runs a shell command on a remote host using Ed25519 public key auth.
func ExecuteRemoteCommand(user, addr, privateKeyPath, command string) (string, error) {
	keyBytes, err := os.ReadFile(privateKeyPath)
	if err != nil {
		return "", fmt.Errorf("failed to read private key: %w", err)
	}

	signer, err := ssh.ParsePrivateKey(keyBytes)
	if err != nil {
		return "", fmt.Errorf("failed to parse private key: %w", err)
	}

	config := &ssh.ClientConfig{
		User: user,
		Auth: []ssh.AuthMethod{
			ssh.PublicKeys(signer),
		},
		// In production, enforce ssh.FixedHostKey(trustedKey) rather than InsecureIgnoreHostKey
		HostKeyCallback: ssh.InsecureIgnoreHostKey(),
	}

	client, err := ssh.Dial("tcp", addr, config)
	if err != nil {
		return "", fmt.Errorf("SSH dial failed: %w", err)
	}
	defer client.Close()

	session, err := client.NewSession()
	if err != nil {
		return "", fmt.Errorf("failed to create session: %w", err)
	}
	defer session.Close()

	var stdout, stderr bytes.Buffer
	session.Stdout = &stdout
	session.Stderr = &stderr

	if err := session.Run(command); err != nil {
		return "", fmt.Errorf("command execution failed (%w): %s", err, stderr.String())
	}

	return stdout.String(), nil
}

func main() {
	fmt.Println("🚀 SSH Client runner initialized.")
}
```

### Node.js / TypeScript (`ssh2`)
```typescript
import { Client } from 'ssh2';
import * as fs from 'fs';

interface SSHExecutionResult {
  stdout: string;
  stderr: string;
  code: number;
}

export function executeSSH(
  host: string,
  username: string,
  privateKeyPath: string,
  command: string
): Promise<SSHExecutionResult> {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const privateKey = fs.readFileSync(privateKeyPath);

    conn
      .on('ready', () => {
        conn.exec(command, (err, stream) => {
          if (err) return reject(err);

          let stdout = '';
          let stderr = '';

          stream
            .on('close', (code: number) => {
              conn.end();
              resolve({ stdout, stderr, code });
            })
            .on('data', (data: Buffer) => {
              stdout += data.toString();
            })
            .stderr.on('data', (data: Buffer) => {
              stderr += data.toString();
            });
        });
      })
      .on('error', reject)
      .connect({
        host,
        port: 22,
        username,
        privateKey,
      });
  });
}
```

### Python (`paramiko`)
```python
import paramiko
from typing import Tuple

def run_remote_ssh_command(host: str, user: str, key_path: str, cmd: str) -> Tuple[int, str, str]:
    """
    Connects to remote server using Ed25519 key and executes command.
    """
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    
    try:
        # Load local known_hosts for strict MITM verification
        client.load_system_host_keys()
        key = paramiko.Ed25519Key.from_private_key_file(key_path)

        client.connect(hostname=host, port=22, username=user, pkey=key, timeout=5)
        stdin, stdout, stderr = client.exec_command(cmd)
        
        exit_code = stdout.channel.recv_exit_status()
        return exit_code, stdout.read().decode('utf-8'), stderr.read().decode('utf-8')
    finally:
        client.close()

if __name__ == "__main__":
    print("Python SSH runner ready.")
```

---

## 6. Practical Hands-On Verification CLI Workflows

Follow these workflows in your Ubuntu terminal:

### Workflow 1: Generate an Enterprise Ed25519 Key Pair
```bash
# 1. Create a modern Ed25519 key with a descriptive comment
ssh-keygen -t ed25519 -C "asha@company.com" -f ~/.ssh/id_ed25519

# 2. Verify strict file permissions
ls -l ~/.ssh/id_ed25519*
```
**Expected Output:**
```text
-rw------- 1 asha asha 411 Nov 10 16:15 /home/asha/.ssh/id_ed25519
-rw-r--r-- 1 asha asha  98 Nov 10 16:15 /home/asha/.ssh/id_ed25519.pub
```
*(Notice that the private key has mode `0600` while the public key has mode `0644`).*

### Workflow 2: Enforce Directory Security Permissions
```bash
# Set strict permissions on ~/.ssh
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519
chmod 644 ~/.ssh/id_ed25519.pub
touch ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys
```

### Workflow 3: Inspect Known Hosts Fingerprints
```bash
# Query the cryptographic fingerprint of a remote host without connecting
ssh-keyscan -t ed25519 github.com 2>/dev/null | ssh-keygen -lf -
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The "Host Identification Has Changed" Emergency</strong></summary>

**Scenario:** A cloud server was rebuilt with a new operating system on the same static IP address (`198.51.100.22`). When an engineer runs `ssh admin@198.51.100.22`, the connection is blocked with:
`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@`  
`@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @`  
`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@`  
`Host key verification failed.`

How do you remove the stale host key from `known_hosts` safely without deleting the entire file?

**Answer:**
Execute:
```bash
ssh-keygen -R 198.51.100.22
```
`-R` (Remove) searches `~/.ssh/known_hosts`, finds all matching hashed and plaintext records for `198.51.100.22`, and purges only the offending lines while leaving all other host entries completely intact. On the next connection, OpenSSH prompts the user to verify the new server fingerprint.
</details>

<details>
<summary><strong>Question 2: OpenSSH Key Permission Rejection</strong></summary>

**Scenario:** A developer clones a repository containing deployment keys. They run `ssh -i deploy_key.pem root@server`. OpenSSH immediately fails:
`Permissions 0777 for 'deploy_key.pem' are too open.`  
`It is required that your private key files are NOT accessible by others.`  
`Load key "deploy_key.pem": bad permissions`

Why does OpenSSH enforce this check, and what is the exact fix?

**Answer:**
OpenSSH client source code includes an unbypassable security assertion: **a private key must be protected against all other local users on the workstation**. 

Mode `0777` allows any local account or malicious process on the workstation to read the private key. OpenSSH intentionally terminates rather than risk key exfiltration.

**The Fix:**
```bash
chmod 600 deploy_key.pem
```
</details>

<details>
<summary><strong>Question 3: Bastion Jumps: `ProxyJump` vs. SSH Agent Forwarding</strong></summary>

**Scenario:** An infrastructure architect mandates: "Never use SSH Agent Forwarding (`ssh -A`) when connecting through bastion hosts to private production databases. Always use `ProxyJump`."

What critical security vulnerability does this policy prevent?

**Answer:**
When **SSH Agent Forwarding (`ssh -A`)** is active, the remote bastion host receives an open UNIX domain socket connected back to your local machine's `ssh-agent`. 

If an attacker compromises the bastion host (achieving root privileges), the attacker can hijack your forwarded agent socket in `/tmp/ssh-XXXXXX/agent.PID` to authenticate as you against **any other server in your enterprise infrastructure** for as long as your session is open.

**`ProxyJump` (`-J` or `ProxyJump` directive)** avoids this completely: the client workstation establishes a direct, end-to-end encrypted TLS/SSH tunnel *through* the bastion directly to the database. The bastion acts strictly as a dumb TCP packet proxy; it never sees your credentials or receives an agent socket.
</details>

---

> [!cheatsheet] SSH & Secure Remote Access — Master Cheat Sheet
> ### 1. Key Generation & Permission Hardening
> - `ssh-keygen -t ed25519 -C "user@company.com" -f ~/.ssh/id_ed25519` — generate modern key pair
> - `chmod 700 ~/.ssh && chmod 600 ~/.ssh/id_ed25519 ~/.ssh/authorized_keys` — enforce OpenSSH permissions
> - `chmod 644 ~/.ssh/id_ed25519.pub` — public key permissions
>
> ### 2. Host Key & Bastion Operations
> - `ssh-keygen -R <host-or-ip>` — safely remove a stale entry from `~/.ssh/known_hosts`
> - `ssh-keyscan -t ed25519 <host> | ssh-keygen -lf -` — inspect remote host key fingerprint
> - `ProxyJump bastion` in `~/.ssh/config` (or `ssh -J bastion target`) — safe bastion tunneling
>
> ### 3. Production SSH Checklist
> - [ ] Use `Ed25519` keys; never copy private keys to remote servers
> - [ ] Use `ProxyJump` instead of `ssh -A` (Agent Forwarding)
> - [ ] Remove `/etc/ssh/ssh_host_*` before baking golden VM images (`ssh-keygen -A` on boot)
> - [ ] Keep `StrictHostKeyChecking` enabled; use `ssh-keygen -R` for rebuilt hosts

---

## Interview questions

> [!interview]
> **Why is `ProxyJump` (`-J`) preferred over SSH Agent Forwarding (`ssh -A`) when accessing private servers through a bastion?**  
> `ssh -A` exposes your local `ssh-agent` Unix socket inside `/tmp` on the bastion host. Anyone with root access on that bastion can use your forwarded socket to authenticate as you to other servers. `ProxyJump` tunnels an end-to-end encrypted SSH connection through the bastion as a dumb TCP forwarder, so the bastion never sees your keys or agent socket.

> [!interview]
> **A rebuilt server at `198.51.100.22` triggers `REMOTE HOST IDENTIFICATION HAS CHANGED!`. Why does OpenSSH block the connection and how do you fix it cleanly?**  
> OpenSSH compares the server's host key against `~/.ssh/known_hosts` to detect Man-in-the-Middle attacks. Because the OS rebuild generated a new host key, the fingerprint no longer matches. Remove only the stale entry with `ssh-keygen -R 198.51.100.22` and verify the new fingerprint on reconnect.

> [!interview]
> **Why does OpenSSH refuse a private key with `Permissions 0777 are too open`?**  
> OpenSSH enforces that private keys cannot be read by other local users on the machine. Running `chmod 600 <private_key>` restricts read/write access strictly to the owner.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SSH & Secure Remote Access Quiz](/practice/quiz/learn-linux-13-ssh-remote-access/).

<details>
<summary><strong>1. Which asymmetric key algorithm is the recommended modern default for OpenSSH?</strong></summary>

`Ed25519` (`ssh-keygen -t ed25519`), offering 256-bit security, fast performance, and compact keys.
</details>

<details>
<summary><strong>2. What permissions must `~/.ssh` and `~/.ssh/id_ed25519` have?</strong></summary>

`0700` on `~/.ssh` and `0600` on `~/.ssh/id_ed25519` (and `0600` on `~/.ssh/authorized_keys`).
</details>

<details>
<summary><strong>3. Which file on the remote server stores public keys permitted to log in?</strong></summary>

`~/.ssh/authorized_keys`.
</details>

<details>
<summary><strong>4. What happens if you bake `/etc/ssh/ssh_host_*` into a golden cloud AMI?</strong></summary>

Every VM launched from that image shares the same host identity, causing `REMOTE HOST IDENTIFICATION HAS CHANGED` failures whenever IPs are reused or DNS round-robins across nodes.
</details>

<details>
<summary><strong>5. How do you remove a single stale host key from `~/.ssh/known_hosts`?</strong></summary>

`ssh-keygen -R <hostname-or-ip>`.
</details>

<details>
<summary><strong>6. Which `~/.ssh/config` directive routes an SSH connection through a jump box without agent forwarding?</strong></summary>

`ProxyJump <bastion-host-alias>`.
</details>

---

## Summary

- **Protect private keys locally:** Keep `id_ed25519` at `0600` on your workstation and distribute only `.pub` keys to `authorized_keys`.
- **Prefer `Ed25519` and `~/.ssh/config`:** Standardize on `Ed25519` keys and `ProxyJump` profiles instead of `ssh -A`.
- **Respect `known_hosts`:** Never disable host-key verification; clean rebuilt entries with `ssh-keygen -R` and purge `/etc/ssh/ssh_host_*` from golden images.
- **Automate safely:** In Go, Node.js, and Python SSH clients, load `known_hosts` or fixed host keys rather than ignoring host verification in production.

---

## Next Step

Now that you have mastered secure remote access and SSH key management, proceed to **[14 · Logging and Journald](../14-logging-and-journald/README.md)** to query timelines, filter priority levels, and inspect centralized system logs.
