# Module 18: Environment Variables, Shell Startup Files & `tmux`

> **Prerequisites:** [01 · Shell Basics](../01-shell-basics-and-philosophy/README.md), [06 · Process Management](../06-process-management/README.md), [13 · SSH Remote Access](../13-ssh-remote-access/README.md)  
> **Estimated Reading Time:** ~40 minutes  
> **Target Audience:** Backend Engineers, SREs, and Developers managing remote servers & CI/CD

> [!TIP]
> **The Golden Rule of Remote Linux Work:** Never run a long migration, build, or log tail directly inside a raw SSH shell. Always wrap it inside **`tmux`** (or a `systemd` unit), and never assume `~/.bashrc` runs for `cron`, `systemd`, or non-interactive SSH commands!

---

## 1. Architectural Mental Model: Process Environments & Shell Modes

Every Linux process carries its own private **environment block**—a list of `KEY=VALUE` strings stored in kernel-mapped user memory and readable live at **`/proc/<PID>/environ`**.

When Process A `fork()`s Process B, Process B **inherits a copy** of Process A's *exported* environment. Child processes can **never** modify their parent's environment!

### Shell Startup Resolution Tree (Why `~/.bashrc` Often Doesn't Run)

**Step 1: Login Shell Startup (`ssh` / `su -`)**

```mermaid
flowchart TD
    START["Shell Process Starts"] --> LOGIN{"Login Shell?"}
    LOGIN -->|Yes| PROF["Reads /etc/profile -> ~/.bash_profile or ~/.profile"]
    PROF -->|Usually sources| RC["~/.bashrc"]
    LOGIN -->|No| NEXT["Check Interactive Flag (Step 2)"]
```

**Step 2: Non-Login & Non-Interactive Shells**

```mermaid
flowchart TD
    INTER{"Interactive Non-Login?\n(New terminal tab)"} -->|Yes| RC["~/.bashrc"]
    INTER -->|No| NON["Non-Interactive (cron / systemd / ssh cmd)\nSKIPS ~/.bashrc & ~/.profile"]
```

> [!WARNING]
> **Ubuntu's Hidden `~/.bashrc` Guard:** Line 6 of Ubuntu's default `~/.bashrc` says:
> `case $- in *i*) ;; *) return;; esac`
> Even if something manually sources `~/.bashrc`, a **non-interactive shell returns immediately on line 6** and skips every `export PATH=...` you wrote at the bottom!

### Production Internals: `tmux` Server Architecture, `remain-on-exit`, & Scrollback

`tmux` is a **client-server** application, not a wrapper around a single shell:
1. **Detached Daemon:** The first `tmux` command launches a background `tmux` server listening on a Unix socket at `/tmp/tmux-$(id -u)/default`. Your SSH terminal is just a thin **client** attached to that socket.
2. **Surviving Crashes with `remain-on-exit`:** By default, if a command inside a `tmux` pane exits (for example, a migration script crashes with a Python traceback), `tmux` **immediately destroys the pane**—taking the error message with it! Setting `remain-on-exit on` freezes the dead pane on screen (`Pane is dead (status 1)`) so you can read the full traceback before closing it.
3. **Scrollback & Log Search (`Ctrl+b [`):** A standard mouse wheel often scrolls your local terminal buffer instead of `tmux`'s pane buffer. Press **`Ctrl+b [`** to enter **Copy/Scrollback Mode**, then use `PgUp`/`PgDn` or `k`/`j` to scroll, **`?`** to search backward for `ERROR`, and **`q`** to return to live output. Increase `history-limit` from the tiny `2000` default to `50000` in `~/.tmux.conf`.
4. **Where Production Secrets Belong:** Never put `DATABASE_URL` or API keys in `~/.bashrc` or `/etc/environment` (world-readable). Store service secrets in `/etc/app/prod.env` (`chmod 600`, owned by the service user) and load them via `systemd`'s `EnvironmentFile=/etc/app/prod.env`.

### Startup File Precedence Matrix

| File | When Loaded | Typical Use | Safe for Secrets? |
| :--- | :--- | :--- | :--- |
| **`/etc/environment`** | PAM login (system-wide, `KEY=VALUE` only) | Global `HTTP_PROXY` or `LANG` | **No** (world-readable) |
| **`~/.profile` / `~/.bash_profile`** | Interactive login shells (`ssh host`, `su -`) | Adding `~/.local/bin` to `PATH` | **No** (user-only, skipped by `cron`) |
| **`~/.bashrc`** | Interactive non-login shells (usually sourced by `.profile`) | Aliases, prompt (`PS1`), completions | **No** (returns early if non-interactive) |
| **`EnvironmentFile=` (`systemd`)** | Service startup in isolated Cgroup | `DATABASE_URL`, API keys (`chmod 600`) | **Yes** (root/service-user only) |

---

## 2. Production War Story: The Dropped-Wi-Fi Database Migration Outage

**Step 1: Interactive SSH Session Starts Migration**

```mermaid
sequenceDiagram
    actor Eng as Engineer (Laptop)
    participant SSHD as sshd (Remote)
    participant Bash as Login Bash (PID 810)

    Eng->>SSHD: ssh prod-db-01
    SSHD->>Bash: Spawns PTY + Login Bash
    Bash->>Bash: Runs 45-min alembic upgrade head (PID 845)
    Note over Eng,SSHD: Minute 28: Hotel Wi-Fi drops for 10s
```

**Step 2: Wi-Fi Drop Triggers `SIGHUP` Cascade**

```mermaid
sequenceDiagram
    participant SSHD as sshd (Remote)
    participant Bash as Login Bash (PID 810)
    participant Mig as alembic (PID 845)

    SSHD->>Bash: TCP keepalive timeout -> sends SIGHUP
    Bash->>Mig: Kernel forwards SIGHUP to foreground group
    Note over Mig: Migration killed mid-DDL, locks left behind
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
| **`Ctrl+b [`** (then `q` to exit) | Enter `tmux` scrollback & search (`?` / `/`) mode | Inspect stack traces scrolled off the top of a pane |
| **`tmux set-option remain-on-exit on`** | Keep pane open after process exits | Read crash tracebacks instead of losing the pane |
| **`tmux ls` / `tmux attach -t ops`** | List sessions / re-attach to `ops` | Resume exact terminal state after reconnect |
| **`Ctrl+b %` / `Ctrl+b "`** | Split pane vertically / horizontally | Watch `htop` on left, `journalctl -f` on right |

---

## 4. Step-by-Step Live Lab: Terminal Verification

Run these commands in your WSL2/Linux terminal to see kernel environment blocks, shell mode flags (`$-`), and `tmux` crash forensics in action.

### Step 1: Inspect the Kernel Environment Block (`/proc/$$/environ`)
Entries in `/proc/<PID>/environ` are separated by null bytes (`\0`). Translate them to newlines with `tr`:

```bash
$ tr '\0' '\n' < /proc/$$/environ | sort | head -n 8
HOME=/home/ubuntu
LANG=C.UTF-8
LOGNAME=ubuntu
PATH=/home/ubuntu/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/home/ubuntu
SHELL=/bin/bash
TERM=xterm-256color
USER=ubuntu
```
*Interpretation:* To verify whether a running daemon (e.g., `nginx` or `gunicorn`) picked up an updated `EnvironmentFile=`, replace `$$` with its PID: `sudo tr '\0' '\n' < /proc/$(pgrep -n gunicorn)/environ`. Note that `/proc/<PID>/environ` reflects the environment at `execve()` time (process startup).

### Step 2: Observe Interactive vs. Non-Interactive Shell Flags (`$-`)
Compare an interactive shell with a non-interactive command execution:

```bash
$ echo "Interactive flags: $-"
Interactive flags: himBHs

$ bash -c 'echo "Non-interactive flags: $-"; echo "PATH: $PATH"'
Non-interactive flags: hBc
PATH: /usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
```
*Interpretation:* Notice the `i` flag is **present** in `himBHs` and **absent** in `hBc`. Because `i` is missing in `bash -c` (and in `cron` / `ssh host "cmd"`), Ubuntu's `~/.bashrc` guard `case $- in *i*) ;; *) return;; esac` exits immediately!

### Step 3: Verify `tmux` `remain-on-exit` Forensics
Launch a session, enable `remain-on-exit`, and run a command that fails:

```bash
$ tmux new-session -d -s crash-lab
$ tmux set-option -t crash-lab remain-on-exit on
$ tmux respawn-pane -k -t crash-lab "echo 'FATAL: connection refused to db:5432'; exit 1"
$ tmux capture-pane -pt crash-lab
FATAL: connection refused to db:5432

Pane is dead (status 1, Tue Dec  8 10:14:22 2026)
```
*Interpretation:* Even though the process exited with status `1`, `tmux` preserved the error output in the pane. Clean up when done with `tmux kill-session -t crash-lab`.

### Step 4: Verify `systemd` Service Environment Injection
When debugging why a `systemd` unit cannot see an environment variable, inspect both the unit configuration and the live process:

```bash
$ systemctl show nginx.service --property=Environment,EnvironmentFiles
Environment=
EnvironmentFiles=/etc/default/nginx (ignore_errors=yes)
```
*Interpretation:* `systemctl show` tells you exactly which `EnvironmentFile=` paths `systemd` attempted to load before launching the daemon.

---

## 5. Hands-On Exercises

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

### Exercise 4: Configure `tmux` for Production Forensics (`~/.tmux.conf`)
Create a `~/.tmux.conf` that bumps scrollback history to `50000` lines, enables `remain-on-exit on` so failing commands never vanish, and enables mouse scrolling. Reload it in an active `tmux` session and test `Ctrl+b [` search.

<details>
<summary>Show Solution</summary>

Write `~/.tmux.conf`:
```tmux
set -g history-limit 50000
set -g remain-on-exit on
set -g mouse on
```
Reload inside `tmux` with `Ctrl+b :` then `source-file ~/.tmux.conf` (or from shell: `tmux source-file ~/.tmux.conf`). Press `Ctrl+b [` to enter scrollback mode, `?` to search backward, and `q` to exit.

</details>

### Exercise 5 (Architecture): 2-Minute Interview Answer — Env Drift & Secret Leakage
An interviewer asks: *"A developer put `STRIPE_KEY` in `~/.bashrc` on a prod VM. Now the `systemd` worker can't see it, `cron` can't see it, and security flagged it. How do you fix this cleanly?"*

<details>
<summary>Show Solution</summary>

1. **Remove secrets from shell startup files (`~/.bashrc`, `~/.profile`, `/etc/environment`):** Startup files are user-scoped, often world-readable or backed up in dotfiles, and are **never** loaded by `systemd` or `cron` (non-interactive shells).
2. **Use a dedicated `EnvironmentFile=`:** Place `STRIPE_KEY=...` in `/etc/myapp/prod.env` with strict permissions (`sudo chown root:myapp /etc/myapp/prod.env && sudo chmod 640 /etc/myapp/prod.env`).
3. **Wire it into `systemd`:** Reference `EnvironmentFile=/etc/myapp/prod.env` inside the `.service` unit, run `systemctl daemon-reload && systemctl restart myapp`, and verify with `sudo tr '\0' '\n' < /proc/$(pgrep -n myapp)/environ | grep STRIPE_KEY` (or a secret manager like Vault/AWS Secrets Manager in larger fleets).

</details>

---

## 6. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Editing `~/.bashrc` without `source ~/.bashrc`** | Current terminal still has old `$PATH` | Run `source ~/.bashrc` (or open a new shell) |
| **Putting service secrets in `~/.bashrc`** | Missing in `systemd` / `cron`; readable by any user shell script | Use `EnvironmentFile=/etc/app/prod.env` (`chmod 600`) |
| **Forgetting `export` before `PATH=...`** | Subprocesses can't see updated variable | Use `export PATH="$HOME/.local/bin:$PATH"` |
| **Running long jobs in raw SSH** | Wi-Fi drop sends `SIGHUP` and kills job | Always run inside `tmux` |
| **Pane vanishes on script crash in `tmux`** | Can't read the error message after failure | Enable `set -g remain-on-exit on` in `~/.tmux.conf` |

---

## 7. Checkpoint Quiz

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
3. Which `tmux` key sequence enters scrollback/copy mode so you can search historical pane output?
   - A) `Ctrl+b` then `[`
   - B) `Ctrl+b` then `d`
   - C) `Ctrl+b` then `%`
   - D) `Ctrl+z`

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A** · 3. **A**

</details>

**Next:** [19 · Linux Performance & Incident Troubleshooting](../19-linux-performance-and-troubleshooting/README.md)
