# Module 18: Environment Variables, Shell Startup Files & `tmux`

> **Prerequisites:** [01 · Shell Basics](../01-shell-basics-and-philosophy/README.md), [06 · Process Management](../06-process-management/README.md), [13 · SSH Remote Access](../13-ssh-remote-access/README.md)  
> **Estimated Reading Time:** ~35 minutes  
> **Target Audience:** Backend Engineers, SREs, and Developers managing remote servers & CI/CD

> [!TIP]
> **The Golden Rule of Remote Linux Work:** Never run a long migration, build, or log tail directly inside a raw SSH shell. Always wrap it inside **`tmux`** (or a `systemd` unit), and never assume `~/.bashrc` runs for `cron`, `systemd`, or non-interactive SSH commands!

---

## 1. Architectural Mental Model: Process Environments & Shell Modes

Every Linux process carries its own private **environment block**—a list of `KEY=VALUE` strings stored in kernel-mapped user memory and readable live at **`/proc/<PID>/environ`**.

When Process A `fork()`s Process B, Process B **inherits a copy** of Process A's *exported* environment. Child processes can **never** modify their parent's environment!

### Shell Startup Resolution Tree (Why `~/.bashrc` Often Doesn't Run)

```mermaid
flowchart TD
    START["Shell Process Starts"] --> LOGIN{"Login Shell?\n(SSH interactive / su -)"}
    LOGIN -->|Yes| PROF["Reads /etc/profile -> ~/.bash_profile or ~/.profile"]
    PROF -->|"Usually sources"| RC["~/.bashrc"]
    LOGIN -->|No| INTER{"Interactive Non-Login?\n(New terminal tab)"}
    INTER -->|Yes| RC
    INTER -->|No| NON["Non-Interactive\n(cron / systemd / ssh host cmd)\nSKIPS ~/.bashrc & ~/.profile!"]
```

> [!WARNING]
> **Ubuntu's Hidden `~/.bashrc` Guard:** Line 6 of Ubuntu's default `~/.bashrc` says:
> `case $- in *i*) ;; *) return;; esac`
> Even if something manually sources `~/.bashrc`, a **non-interactive shell returns immediately on line 6** and skips every `export PATH=...` you wrote at the bottom!

---

## 2. Production War Story: The Dropped-Wi-Fi Database Migration Outage

```mermaid
sequenceDiagram
    actor Eng as Engineer (Laptop SSH)
    participant SSHD as sshd (Remote Host)
    participant Bash as Login Bash (PID 810)
    participant Mig as alembic upgrade head (PID 845)

    Eng->>SSHD: ssh prod-db-01
    SSHD->>Bash: Spawns PTY + Bash
    Bash->>Mig: Runs 45-min schema migration
    Note over Eng,SSHD: At minute 28, hotel Wi-Fi drops for 10 seconds!
    SSHD->>Bash: TCP keepalive timeout -> sends SIGHUP to session leader!
    Bash->>Mig: Kernel forwards SIGHUP to foreground process group
    Mig-->>DB: Migration killed mid-DDL! Locks & partial state left behind!
```

### The Incident
An engineer SSHed directly into a staging-to-prod bastion host and ran a 45-minute `alembic` database migration without `tmux` or `nohup`. At minute 28, their laptop Wi-Fi dropped.

### The Post-Mortem Data
- **Severity:** SEV-2 (2-hour maintenance window overrun & manual lock cleanup)
- **Root Cause:** When an SSH pseudo-terminal (PTY) disconnects, `sshd` sends **`SIGHUP` (Hangup)** to the shell's foreground process group, killing the running migration mid-flight.
- **Fix:** Standardized **`tmux`** for all interactive ops tasks (`tmux new -s migrate`). Because the `tmux` server runs as a detached daemon under `systemd` user slice, an SSH drop simply detaches the client—the migration continues uninterrupted, and `tmux attach -t migrate` reconnects cleanly.

---

## 3. Systematic Reference: Environment, `/proc`, & `tmux`

| Command | Purpose | Production Use Case |
| :--- | :--- | :--- |
| **`env` / `printenv PATH`** | Print exported env vars (or specific var) | Verify `DATABASE_URL` or `PATH` before launching app |
| **`tr '\0' '\n' < /proc/<PID>/environ`** | Inspect live env vars of a *running* process | Confirm whether a `systemd` service actually picked up `.env`! |
| **`export VAR=value`** | Export variable to child processes | Make `PATH` or `APP_ENV` visible to Python/Node |
| **`APP_ENV=prod python3 app.py`** | One-shot inline env var for a single command | Avoid polluting current shell session |
| **`tmux new -s ops`** | Create named persistent session `ops` | Wrap migrations, builds, and live log tailing |
| **`Ctrl+b d`** | Detach from `tmux` (processes keep running!) | Safely close laptop or switch networks |
| **`tmux ls` / `tmux attach -t ops`** | List sessions / re-attach to `ops` | Resume exact terminal state after reconnect |
| **`Ctrl+b %` / `Ctrl+b "`** | Split pane vertically / horizontally | Watch `htop` on left, `journalctl -f` on right |

---

## 4. Hands-On Exercises

### Exercise 1: Local Shell Variable vs. Exported Environment
Run `MY_VAR=hello; python3 -c "import os; print(os.getenv('MY_VAR'))"`, then `export MY_VAR=hello` and run it again. Also inspect your current shell's `/proc/$$/environ`.

<details>
<summary>Show Solution</summary>

Without `export`, Python prints `None`. With `export`, Python prints `hello`, and `tr '\0' '\n' < /proc/$$/environ | grep MY_VAR` confirms `MY_VAR=hello` is now in the process's kernel environment block.

</details>

### Exercise 2: Survive an SSH Disconnect with `tmux`
Start `tmux new -s demo`, run `ping 127.0.0.1`, detach with `Ctrl+b d`, confirm it is still running via `pgrep -a ping` and `tmux ls`, then re-attach with `tmux attach -t demo`.

<details>
<summary>Show Solution</summary>

`pgrep -a ping` shows the `ping` PID is still alive after detaching, and `tmux attach -t demo` brings you back to the live scrolling output.

</details>

### Exercise 3: Debug `command not found` in Non-Interactive SSH
`ssh user@host "uv --version"` fails with `uv: command not found`, even though `uv --version` works when you SSH in interactively. Explain why and provide two fixes.

<details>
<summary>Show Solution</summary>

Non-interactive SSH (`ssh host "cmd"`) does not run `~/.profile` or `~/.bashrc`, so `~/.local/bin` is not in `$PATH`. Fix by either invoking the full path (`/home/user/.local/bin/uv --version`) or symlinking `uv` into `/usr/local/bin/uv` (which is in the system default `PATH`).

</details>

---

## 5. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Editing `~/.bashrc` without `source ~/.bashrc`** | Current terminal still has old `$PATH` | Run `source ~/.bashrc` (or open a new shell) |
| **Putting service secrets in `~/.bashrc`** | Missing in `systemd` / `cron`; readable by any user shell script | Use `EnvironmentFile=/etc/app/prod.env` (`chmod 600`) |
| **Forgetting `export` before `PATH=...`** | Subprocesses can't see updated variable | Use `export PATH="$HOME/.local/bin:$PATH"` |
| **Running long jobs in raw SSH** | Wi-Fi drop sends `SIGHUP` and kills job | Always run inside `tmux` |

---

## 6. Checkpoint Quiz

1. How can you inspect the exact environment variables of an already-running process with PID `4201`?
   - A) `sudo tr '\0' '\n' < /proc/4201/environ`
   - B) `cat ~/.bashrc`
   - C) `env` (shows only your *own* shell's env, not PID 4201!)
   - D) `ps aux`
2. Which key sequence detaches from a `tmux` session without terminating running processes?
   - A) `Ctrl+b` then `d`
   - B) `Ctrl+c`
   - C) `exit`
   - D) `Ctrl+d`

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Next:** [19 · Linux Performance & Incident Troubleshooting](../19-linux-performance-and-troubleshooting/README.md)
