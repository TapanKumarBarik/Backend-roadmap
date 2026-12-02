# 18 · Environment Variables, Shell Startup Files & `tmux`

> **Prerequisites:** [01 · Shell Basics](../01-shell-basics-and-philosophy/README.md), [06 · Process Management](../06-process-management/README.md), [13 · SSH Remote Access](../13-ssh-remote-access/README.md)  
> **Reading time:** ~35 minutes  
> **Audience:** Developers debugging `"command not found"` and managing long-running remote SSH work

---

## Why This Matters

Two everyday Linux frustrations waste hours for beginners:
1. **"Works in my terminal, fails in `systemd`/CI/SSH!"** You installed `node` or `uv` into `~/.local/bin`, added it to `~/.bashrc`, and now a non-interactive SSH command (`ssh server "uv --version"`) or `systemd` service says `command not found`!
2. **The Dropped SSH Wi-Fi Disaster:** You start a 40-minute database migration over SSH, your laptop Wi-Fi blips for 3 seconds, SSH closes, and `SIGHUP` **kills your migration halfway through**!

In this module, you will understand **how Linux processes inherit environment variables**, **which shell startup file runs when**, and how **`tmux`** keeps remote sessions alive even when you disconnect.

---

## Concepts

### 1. Shell Variable vs. Exported Environment Variable
- `FOO=bar` creates a **local shell variable**—subprocesses (like `python3`) **cannot** see it.
- `export FOO=bar` marks `FOO` for **inheritance by child processes**.
- To pass a variable to *one command only*: `APP_ENV=prod python3 app.py`.

### 2. Which Startup File Runs When?

```mermaid
flowchart TD
    START["Shell Starts"] --> LOGIN{"Login Shell? (SSH / tty)"}
    LOGIN -->|Yes| PROF["/etc/profile -> ~/.bash_profile or ~/.profile"]
    PROF -->|"Usually sources"| RC["~/.bashrc"]
    LOGIN -->|No| INTER{"Interactive Non-Login? (New terminal tab)"}
    INTER -->|Yes| RC
    INTER -->|No| NON["Non-Interactive (cron / bash script.sh) -> NO startup file!"]
```

> [!WARNING]
> **The `~/.bashrc` Guard:** Ubuntu's default `~/.bashrc` starts with `case $- in *i*) ;; *) return;; esac`—meaning non-interactive shells **return immediately** and skip everything below it! Put `PATH` exports for login/tools in `~/.profile`, and pass service env vars explicitly via `EnvironmentFile=` in `systemd`.

### 3. `tmux`: Persistent Remote Sessions

```mermaid
flowchart LR
    LAP["Laptop SSH (Drops!)"] -. "Disconnects" .-> TMUX["tmux Server on Remote Host (Keeps Running!)"]
    TMUX --> WIN["Window 0: DB Migration"]
    TMUX --> WIN2["Window 1: htop / logs"]
    LAP2["Laptop Reconnects: tmux attach -t ops"] --> TMUX
```

With **`tmux`**, your shell runs inside a background `tmux` server on the remote machine. Closing your laptop lid or losing Wi-Fi simply **detaches** your screen—your processes keep running untouched.

---

## Command Reference

| Command | Purpose |
| :--- | :--- |
| `env` / `printenv PATH` | Print all exported environment variables (or `PATH`) |
| `which -a python3` | Show all matching executables in `$PATH` order |
| `export VAR=value` | Export variable to child processes |
| `tmux new -s ops` | Start a named `tmux` session called `ops` |
| `Ctrl+b d` | Detach from `tmux` (processes keep running!) |
| `tmux ls` | List active `tmux` sessions |
| `tmux attach -t ops` | Re-attach to session `ops` |
| `Ctrl+b %` / `Ctrl+b "` | Split pane vertically / horizontally |

---

## Hands-On Exercises

### Exercise 1: Local vs. Exported Variable
Run `MY_VAR=hello; python3 -c "import os; print(os.getenv('MY_VAR'))"`, then `export MY_VAR=hello` and run it again. Observe the difference.

<details>
<summary>Show Solution</summary>

Without `export`, Python prints `None`. With `export`, Python prints `hello` because child processes only inherit exported environment variables.

</details>

### Exercise 2: Survive an SSH Disconnect with `tmux`
Start a session `tmux new -s demo`, run `sleep 300`, detach with `Ctrl+b d`, verify with `tmux ls`, and reattach with `tmux attach -t demo`.

<details>
<summary>Show Solution</summary>

`tmux ls` shows `demo: 1 windows`, and `tmux attach -t demo` drops you right back into the running `sleep 300` without interrupting it.

</details>

### Exercise 3: Fix `command not found` in Non-Interactive SSH
`ssh user@host "mytool --version"` fails even though `mytool` is in `/usr/local/bin` or `~/.local/bin` in `~/.bashrc`. Why, and how do you fix it?

<details>
<summary>Show Solution</summary>

Non-interactive SSH commands don't run interactive `~/.bashrc` lines. Put binaries in `/usr/local/bin` (system default `PATH`) or invoke the full path `/home/user/.local/bin/mytool`.

</details>

---

## Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Editing `~/.bashrc` without `source ~/.bashrc`** | Current terminal still has old `$PATH` | Run `source ~/.bashrc` (or open a new shell) |
| **Forgetting `export` before `PATH=...`** | Subprocesses can't see updated variable | Use `export PATH="$HOME/.local/bin:$PATH"` |
| **Putting secrets in `~/.bashrc`** | Any script spawned by your user can read them; missing in `systemd` | Use `.env` (`chmod 600`) or `systemd` `EnvironmentFile=` |
| **Running long migrations directly in SSH** | Wi-Fi drop sends `SIGHUP` and aborts job mid-way | Always wrap long remote work inside `tmux` |

---

## Checkpoint Quiz

1. Which key sequence detaches from a `tmux` session without killing your running commands?
   - A) `Ctrl+b` then `d`
   - B) `Ctrl+c`
   - C) `exit`
   - D) `kill -9`
2. Why does `FOO=123` alone not show up inside `python3`?
   - A) It was not `export`ed to the child process environment
   - B) Python ignores all uppercase variables
   - C) Linux requires rebooting after setting variables
   - D) Only `root` can set variables

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Next:** [19 · Linux Performance & Incident Troubleshooting](../19-linux-performance-and-troubleshooting/README.md)
