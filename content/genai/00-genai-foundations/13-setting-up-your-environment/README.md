# Setting Up Your GenAI Development Environment

> **Difficulty**: Beginner-Intermediate | **Estimated Time**: 30m | **Hands-On**: Mandatory Setup

> [!TIP]
> **The Golden Rule of GenAI Environment Security:**
> **Never commit an API key to git, and treat a key that was committed as leaked.** A key in a public repository can be found and used by anyone who looks, and deleting it in a later commit does not remove it from the history (Section 3 shows this on a real repository). Keep keys in the environment or in a `.env` file that `.gitignore` lists, scan for them before they are committed, and use a local model through **Ollama** for work that does not need a cloud provider.

---

## 1. Visual Mental Models: The Dual Development Loop

A development environment for this course supports two loops: a **local open-weights** model (no per-token fee, nothing leaves your machine) and a **cloud provider API** (the strongest models, paid per token). The point of the setup is that your code does not care which one it talks to:

**Step 1: Local workstation and open-weights track**

```mermaid
flowchart TD
    Code["App code (Python)"] --> Gate["OpenAI-style client"]
    Env[".env file (ignored by git)"] --> Gate
    Gate -->|"http://localhost:11434/v1"| Ollama["Ollama server on :11434<br/>llama3.2:1b, nomic-embed-text"]
    Ollama --> Hardware["CPU, GPU or Apple silicon"]
```

**Step 2: Cloud provider track**

```mermaid
flowchart TD
    Gate["OpenAI-style client"] -->|"HTTPS, Bearer key"| Cloud["Cloud provider API"]
```

---

## 2. Environment Comparison: Local (Ollama) vs. Cloud APIs

| Feature | Local open-weights (Ollama) | Cloud provider API |
| :--- | :--- | :--- |
| **Money** | No per-token fee; the hardware and the electricity are yours | Paid per token: read the provider's current price page, prices change |
| **Privacy** | The prompt goes to a server on `localhost` and stays on the machine | The prompt is sent to the provider: read its data-retention terms first |
| **Memory needed** | The whole model must fit in RAM or video memory: measured here, `llama3.2:1b` is a 1.3 GB download and `ollama ps` showed 1.5 GB loaded at a 4,096-token context | Nothing on your side; any laptop will do |
| **Model strength** | The models that fit on a laptop are small, and a small model's answers are less reliable (Section 5 shows one) | The strongest models are offered only this way |
| **Context window** | Set by the server, not only by the model: Ollama's default is 4k tokens below 24 GiB of video memory ([Ollama docs](https://docs.ollama.com/context-length)), even when the model supports far more | Set by the provider, see its model page |
| **Best for** | Offline work, tests that must not cost money, private data, learning how things work | The final quality bar, hard tasks, production |

---

## 3. Worked Example: A Key That Was "Deleted" in the Next Commit

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism works. It names no real person, company or date, and the key in it is made up. Every output was produced by running the commands.

**Setup.** A developer puts an API key straight into a script to try something quickly, commits it, and a few minutes later notices and "fixes" it in the next commit by reading the key from an environment variable instead. The repository is public.

```bash
git init -q demo && cd demo
echo 'OPENAI_API_KEY = "sk-fake-not-a-real-key-0000"' > settings.py
git add settings.py && git commit -q -m "add settings"
printf 'import os\nOPENAI_API_KEY = os.environ["OPENAI_API_KEY"]\n' > settings.py
git commit -q -am "read the key from the environment"

git grep -c sk-fake HEAD ; echo "exit status $?"
git log --all -S"sk-fake" --format="%s"
git log -p --all | grep sk-fake
```

**Output of the last three commands** (the earlier ones print nothing):

```text
exit status 1
read the key from the environment
add settings
-OPENAI_API_KEY = "sk-fake-not-a-real-key-0000"
+OPENAI_API_KEY = "sk-fake-not-a-real-key-0000"
```

**Why it happens.** Git stores every commit. The current files (`HEAD`) no longer contain the key, which is the first result: `git grep` finds nothing. But the first commit still does, and `git log -p` prints the line that was added and the line that was removed: two lines, two commits (`git log -S` lists both). Anyone who cloned, forked or fetched the repository in between has the whole history, and deleting the key from the latest files changes none of that.

**What to do about it, in order.** The order matters, because only the first step stops the damage.

1. **Revoke the key at the provider and issue a new one.** [OpenAI's key-safety guide](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) says to rotate a key you believe has leaked, and to update the key in your production applications. Rewriting the git history afterwards is housekeeping; it cannot make a published key private again.
2. **Look at the usage and the bill.** The same guide recommends monitoring usage and setting spend limits with hard enforcement, because an alert on its own does not stop traffic.
3. **Know that providers may be told.** GitHub scans public repositories for secrets and, for partner formats, [notifies the provider so it can act, for example by revoking the credential](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning). That is a safety net, not a plan: it does not cover every key and it does not undo what happened before the notice.

**What would have caught it before the commit.**

1. `.env` listed in `.gitignore`, and the key read from the environment (Section 4).
2. A secret scanner in a pre-commit hook or in CI ([Gitleaks](https://github.com/gitleaks/gitleaks) is one; the lab runs it on exactly this kind of repository and shows that it finds the key in the history while a scan of the current files finds nothing).
3. A separate key per person and per project, with an expiry date and a spending limit, so a leak has a small blast radius.

---

## 4. Runnable Python Example: A Configuration Loader

The program below reads a `.env` file with the `python-dotenv` package, so it needs `pip install python-dotenv` and has no Run button (the browser's Python does not have the package). Run it on your machine; the outputs were produced with Python 3.13.14 and python-dotenv 1.2.4. It chooses local or cloud from one variable, refuses to start in cloud mode without a real-looking key, and never prints the key.

### Python (`env_config.py`)

```python
import os
import sys

from dotenv import load_dotenv

# Read a .env file from the current folder. A variable that is already set in the
# environment wins over the file (override=False is the default).
load_dotenv()


class AIConfig:
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
    OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    MODEL_ENVIRONMENT = os.getenv("MODEL_ENVIRONMENT", "local")  # "local" or "cloud"

    @classmethod
    def validate(cls):
        print(f"Target environment: {cls.MODEL_ENVIRONMENT.upper()}")
        if cls.MODEL_ENVIRONMENT == "cloud":
            if not cls.OPENAI_API_KEY or cls.OPENAI_API_KEY.startswith("sk-your-key-here"):
                print("ERROR: OPENAI_API_KEY is missing or still the placeholder.", file=sys.stderr)
                return 1
            print("Cloud key present (value not printed).")
        else:
            print(f"Local Ollama endpoint: {cls.OLLAMA_BASE_URL}")
        return 0


if __name__ == "__main__":
    sys.exit(AIConfig.validate())
```

**Output:**

```text
$ python env_config.py
Target environment: LOCAL
Local Ollama endpoint: http://localhost:11434
[exit status 0]
$ printf 'MODEL_ENVIRONMENT=cloud\nOPENAI_API_KEY=sk-your-key-here\n' > .env
$ python env_config.py
Target environment: CLOUD
ERROR: OPENAI_API_KEY is missing or still the placeholder.
[exit status 1]
$ printf 'MODEL_ENVIRONMENT=cloud\nOPENAI_API_KEY=not-a-real-key\n' > .env
$ python env_config.py
Target environment: CLOUD
Cloud key present (value not printed).
[exit status 0]
$ MODEL_ENVIRONMENT=local python env_config.py
Target environment: LOCAL
Local Ollama endpoint: http://localhost:11434
[exit status 0]
```

Three things to read in those runs:

- With no `.env` file the defaults apply (`local`, port 11434).
- A placeholder key is caught before any request is made, and the program says so without echoing the value.
- The last run exports `MODEL_ENVIRONMENT=local` in the shell while `.env` still says `cloud`, and the shell wins. That is `python-dotenv`'s documented default (`override=False`: [the README](https://github.com/theskumar/python-dotenv) says it does not override existing environment variables), and it is how a CI job or a colleague can change the target without editing a file.

---

## 5. Practical CLI Workflows: Setting Up Ollama

Install a local model server and talk to it. The commands in Step 1 come from the [Ollama documentation](https://docs.ollama.com/linux) and [download page](https://ollama.com/download); I did not run the installers. To get a server to run the other steps against, I ran Ollama's official Docker image (`ollama --version` printed `ollama version is 0.40.25`) and used the same commands inside it, so the outputs below are real, and the port in the lesson is the default 11434.

### Step 1: Install Ollama

```bash
# Linux and macOS:
curl -fsSL https://ollama.com/install.sh | sh

# Windows (PowerShell):
irm https://ollama.com/install.ps1 | iex
```

(macOS and Windows also have installers on the download page.) Then check that the server answers:

```bash
curl http://localhost:11434/
```

### Step 2: Download a small model and an embedding model

```bash
ollama pull llama3.2:1b          # a 1.3 GB chat model, the size the Ollama library lists for this tag
ollama pull nomic-embed-text     # a 274 MB embedding model
ollama list
```

### Step 3: Send a request through the OpenAI-compatible endpoint

```bash
curl http://localhost:11434/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "llama3.2:1b",
    "messages": [{"role": "user", "content": "Explain what a goroutine is in one sentence."}],
    "temperature": 0
  }' | python -c "import sys,json; print(json.load(sys.stdin)['choices'][0]['message']['content'])"
```

**Output of the three steps:**

```text
$ curl http://localhost:11434/
Ollama is running
$ ollama list
NAME                       ID              SIZE
nomic-embed-text:latest    0a109f422b47    274 MB
llama3.2:1b                baf6a787fdff    1.3 GB
$ curl http://localhost:11434/v1/chat/completions ... | python -c "..."
A goroutine is a lightweight thread in a program that can run concurrently with other threads, allowing for efficient execution of tasks that can be interrupted or resumed at any time.
```

The answer is fluent but loose ("a lightweight thread" is the usual shorthand, while "can be interrupted or resumed at any time" is vague and says nothing about Go's runtime scheduler): a 1.2-billion-parameter model is good for learning the plumbing and for tests that must be free, not for judging answer quality. The other half of the setup, the Python environment, is one command plus an activation, and the activation command depends on the shell: `python -m venv .venv`, then `source .venv/bin/activate` (bash, zsh), `.venv\Scripts\activate.bat` (cmd.exe) or `.venv\Scripts\Activate.ps1` (PowerShell), as [the Python documentation](https://docs.python.org/3/library/venv.html) lists them; then `pip install openai python-dotenv`.

---

## Going deeper: what "OpenAI-compatible" leaves out, and a context window nobody told you about

Checkpoint 1 says the endpoint serves a *subset* of the OpenAI API, and Section 2 says the window is a setting of the server. Both are easy to read past. Step 5 of the lab measures them; here is what it found.

1. **A field can be accepted and ignored.** [The Ollama docs](https://docs.ollama.com/api/openai-compatibility) list request fields such as `n`, `logit_bias` and `tool_choice` as not supported. Asking for three completions (`n=3`) returned one choice and no error. Nothing in the response says "ignored", so a program that relies on `n` must check `len(reply.choices)`.
2. **The context window is a server setting, not a model fact.** `ollama show llama3.2:1b` reports a context length of 131,072, yet `ollama ps` shows `CONTEXT 4096` for the loaded model, which is [the documented default](https://docs.ollama.com/context-length) below 24 GiB of video memory (this run had none, a CPU-only container).
3. **A prompt over the window is cut, not rejected.** The lab repeats the 5-token sentence `The sky is blue. ` and measures `usage.prompt_tokens`: 100 repeats gave 529 tokens, 800 gave 4,029 (5 x 800 + 29 tokens of template wrapper) and 1,000 gave **2,050**, although the prompt held 5,029. The request succeeded. The only signs are the smaller token count and a warning in the server's log: `truncating input prompt limit=2050 prompt=5029 keep=4 new=2050`. Where the line falls: 813 repeats (4,094 tokens) pass whole and 814 (4,099, which is more than 4,096) are cut to 2,050. I did not find out why the reduced size is 2,050 and not 4,096; it is what this version of the server did, so measure yours.
4. **Two ways to widen it.** Through Ollama's own `/api/chat` endpoint, `"options": {"num_ctx": 8192}` made the same 1,000-repeat prompt count as 5,029 tokens, processed whole, where `num_ctx` 4096 gave 2,050. For the whole server the docs name the variable `OLLAMA_CONTEXT_LENGTH` (I did not run that). A bigger window costs memory: `ollama ps` showed 1.5 GB with 4,096 and 1.7 GB with 8,192.
5. **The habit.** Compare `usage.prompt_tokens` with the number you expect (count your own prompt with a tokenizer, as in track 01), and treat a smaller number as an error. A silently shortened prompt is the worst kind of bug in an application: the model answers confidently from a document it only half received.

*The limits.* This is one version of Ollama (0.40.25 in the official Docker image) and one small model on a CPU. Truncation behaviour, defaults and the supported fields change between versions; the measurement tells you what to check, not what your server does.

---

<!-- play: genai-context-cut -->

## Hands-on lab: an environment check, a leaked key in the history, and a silent cut

**Goal.** By the end you will have a virtual environment with two packages, a script that checks the whole setup and fails loudly, a scan that finds a "deleted" key in a repository's history, and measurements of two ways a local server differs from the cloud API.

**Setup.** Python 3.10 or newer, git, and a running Ollama with `llama3.2:1b` pulled (Section 5). Steps 2, 4 and 5 need the network or a local server, so none of this lab has a Run button. The outputs below came from Python 3.13.14, `openai` 3.76.1 and `python-dotenv` 1.2.4, against Ollama 0.40.25 in Docker, which is why the output shows port 11436 (a port I chose for the container); on a normal install the port is 11434 and you do not set `OLLAMA_BASE_URL`. Timings depend on your machine.

### Step 1: A virtual environment and the two packages

```bash
python -m venv .venv
source .venv/bin/activate          # PowerShell: .venv\Scripts\Activate.ps1
pip install openai python-dotenv
```

Nothing is printed that you need to keep; the next step prints the versions it finds.

### Step 2: One script that checks the setup

The script uses only the standard library. It prints `PASS`, `FAIL`, `INFO` or `SKIP` for each check, never prints a key, and exits with status 1 if anything failed, so it can sit in a CI job. The cloud call is **not run**: it needs a key and sends text to a provider, so it only runs if you pass `--cloud`, and this lesson did not run it. The Python threshold is a choice made for this course, not a limit of the packages.

```python
"""env_check.py: is this machine ready for the GenAI track? Standard library only."""
import json
import os
import platform
import subprocess
import sys
import time
import urllib.error
import urllib.request
from importlib import metadata

BASE = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2:1b")
failures = 0


def report(ok, name, detail=""):
    global failures
    failures += 0 if ok else 1
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  ({detail})" if detail else ""))


def call(path, payload=None, timeout=120):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode()


# 1. The interpreter and the packages
report(sys.version_info >= (3, 10), "Python 3.10 or newer", platform.python_version())
for package in ("openai", "python-dotenv"):
    try:
        report(True, f"package {package}", metadata.version(package))
    except metadata.PackageNotFoundError:
        report(False, f"package {package}", "not installed: pip install " + package)

# 2. Secrets: is a key set, and is the file that holds it ignored by git? (the key itself is never printed)
print("INFO  OPENAI_API_KEY is", "set" if os.environ.get("OPENAI_API_KEY") else "not set (fine for local-only work)")
if os.path.exists(".env"):
    ignored = subprocess.run(["git", "check-ignore", "-q", ".env"], capture_output=True).returncode == 0
    report(ignored, ".env is ignored by git", "run: echo .env >> .gitignore" if not ignored else "")
else:
    print("INFO  no .env file in this folder")

# 3. The local server and the model
try:
    report(call("/").strip() == "Ollama is running", "Ollama answers on " + BASE)
    names = [m["id"] for m in json.loads(call("/v1/models"))["data"]]
    report(MODEL in names, f"model {MODEL} is pulled", ", ".join(names))
except (urllib.error.URLError, OSError) as exc:
    report(False, "Ollama answers on " + BASE, str(exc.reason if hasattr(exc, "reason") else exc))
    names = []

# 4. A first local call: this is the real test that the whole path works
if MODEL in names:
    started = time.perf_counter()
    reply = json.loads(call("/v1/chat/completions", {
        "model": MODEL, "temperature": 0, "max_tokens": 40,
        "messages": [{"role": "user", "content": "What is 2 + 2? Answer with just the number."}]}))
    seconds = time.perf_counter() - started
    usage = reply["usage"]
    report(bool(reply["choices"][0]["message"]["content"].strip()), "first local chat call",
           f"{seconds:.1f} s, {usage['prompt_tokens']} prompt + {usage['completion_tokens']} completion tokens")
    print("INFO  the model said:", repr(reply["choices"][0]["message"]["content"]))

# 5. A first cloud call: needs a key and sends your text to a provider, so it only runs when you ask for it
if "--cloud" in sys.argv:
    req = urllib.request.Request("https://api.openai.com/v1/models",
                                 headers={"Authorization": "Bearer " + os.environ.get("OPENAI_API_KEY", "")})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            report(resp.status == 200, "cloud key accepted (GET /v1/models)")
    except urllib.error.HTTPError as exc:
        report(False, "cloud key accepted (GET /v1/models)", f"HTTP {exc.code}")
else:
    print("SKIP  cloud call (needs a key; pass --cloud to run it)")

print(f"{failures} failure(s)")
sys.exit(1 if failures else 0)
```

Run it three times: with `.env` present and not ignored, after ignoring it, and with the server unreachable.

**Output:**

```text
$ python env_check.py        # .env exists but git does not ignore it
PASS  Python 3.10 or newer  (3.13.14)
PASS  package openai  (3.76.1)
PASS  package python-dotenv  (1.2.4)
INFO  OPENAI_API_KEY is not set (fine for local-only work)
FAIL  .env is ignored by git  (run: echo .env >> .gitignore)
PASS  Ollama answers on http://localhost:11436
PASS  model llama3.2:1b is pulled  (nomic-embed-text:latest, llama3.2:1b)
PASS  first local chat call  (8.1 s, 39 prompt + 2 completion tokens)
INFO  the model said: '4'
SKIP  cloud call (needs a key; pass --cloud to run it)
1 failure(s)
[exit status 1]
$ python env_check.py        # after: echo .env >> .gitignore
PASS  Python 3.10 or newer  (3.13.14)
PASS  package openai  (3.76.1)
PASS  package python-dotenv  (1.2.4)
INFO  OPENAI_API_KEY is not set (fine for local-only work)
PASS  .env is ignored by git
PASS  Ollama answers on http://localhost:11436
PASS  model llama3.2:1b is pulled  (nomic-embed-text:latest, llama3.2:1b)
PASS  first local chat call  (7.5 s, 39 prompt + 2 completion tokens)
INFO  the model said: '4'
SKIP  cloud call (needs a key; pass --cloud to run it)
0 failure(s)
[exit status 0]
$ OLLAMA_BASE_URL=http://localhost:11499 python env_check.py    # nothing listens there
PASS  Python 3.10 or newer  (3.13.14)
PASS  package openai  (3.76.1)
PASS  package python-dotenv  (1.2.4)
INFO  OPENAI_API_KEY is not set (fine for local-only work)
PASS  .env is ignored by git
FAIL  Ollama answers on http://localhost:11499  ([WinError 10061] No connection could be made because the target machine actively refused it)
SKIP  cloud call (needs a key; pass --cloud to run it)
1 failure(s)
[exit status 1]
```

The first run fails on exactly one thing, the one that can cost money: `.env` exists and git would commit it. The second passes after one line in `.gitignore`. The third shows the failure message of a server that is not running (the wording of the operating-system error differs between systems) and that the script then skips the chat call.

### Step 3: What the first chat call tells you

The `first local chat call` line is the real test: it proves the server, the model, the endpoint and the JSON shape all work together. It also reports the token counts the server saw (39 prompt tokens for a one-line question, most of them template overhead around the question) and the time (7.5 to 8.1 s here, on a CPU; a call after a pause may also have to load the model into memory).

### Step 4: Find the key that was "deleted"

The program builds an invented key at run time (so no key-shaped text sits in this page), commits it, "fixes" it in the next commit, and then looks for it in the current files and in the history. It never prints a whole key.

```python
"""leak_demo.py: a key committed and then "deleted" is still in the history. Needs git. The key is invented."""
import os
import random
import re
import subprocess
import sys
import tempfile

random.seed(7)
alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
FAKE_KEY = "sk-proj-" + "".join(random.choice(alphabet) for _ in range(24)) + "T3BlbkFJ" + "".join(random.choice(alphabet) for _ in range(24))
PATTERN = re.compile(r"sk-[A-Za-z0-9_-]{20,}")   # a deliberately simple pattern, not a real scanner's rule set


def git(*args):
    return subprocess.run(["git", *args], cwd=repo, capture_output=True, text=True, check=True).stdout


def shown(text):                                   # never print a whole key, even a fake one
    return PATTERN.sub(lambda m: m.group(0)[:10] + "...", text)


repo = tempfile.mkdtemp()
git("init", "-q")
git("config", "user.email", "demo@example.com")
git("config", "user.name", "demo")

with open(os.path.join(repo, "settings.py"), "w") as f:
    f.write(f'OPENAI_API_KEY = "{FAKE_KEY}"\n')
git("add", "settings.py")
git("commit", "-q", "-m", "add settings")

with open(os.path.join(repo, "settings.py"), "w") as f:
    f.write('import os\nOPENAI_API_KEY = os.environ["OPENAI_API_KEY"]\n')
git("commit", "-q", "-am", "read the key from the environment")

now = git("show", "HEAD:settings.py")
print("files at HEAD that match the pattern  :", len(PATTERN.findall(now)))
history = git("log", "-p", "--all")
print("lines in `git log -p` that match      :", len(PATTERN.findall(history)))
print("the line that is still in the history :", shown([l for l in history.splitlines() if PATTERN.search(l)][0]))
print("commits that contain it               :", len(git("log", "--all", "-S", FAKE_KEY[:20], "--oneline").splitlines()))
if "--keep" in sys.argv:
    print(repo)
```

**Output:**

```text
files at HEAD that match the pattern  : 0
lines in `git log -p` that match      : 2
the line that is still in the history : -OPENAI_API_KEY = "sk-proj-uj..."
commits that contain it               : 2
```

Then scan the same repository with Gitleaks (v8.30.1, run from its official Docker image; `--keep` printed the repository's folder, which is mounted below):

```bash
docker run --rm -v /path/to/the/repo:/repo ghcr.io/gitleaks/gitleaks:latest git /repo -v --redact --no-banner --no-color
docker run --rm -v /path/to/the/repo:/repo ghcr.io/gitleaks/gitleaks:latest dir /repo --no-banner --no-color
```

**Output** (the timestamps and the commit, author, date, entropy, line and fingerprint lines are left out):

```text
$ gitleaks git /repo -v --redact
Finding:     OPENAI_API_KEY = "REDACTED"
Secret:      REDACTED
RuleID:      generic-api-key
File:        settings.py
INF 2 commits scanned.
WRN leaks found: 1
$ gitleaks dir /repo
INF no leaks found
```

`git` mode scanned the two commits and found the key; `dir` mode scanned the current files and found nothing. A scan of your working folder alone would have called this repository clean. The rule that matched was the generic one (`generic-api-key`); the made-up key does not have the shape of a real provider's key, and the lab does not claim what the real rules would say about a real key.

### Step 5: Two differences from the cloud API

Save as `compat_probe.py`; it needs `pip install openai`.

```python
"""compat_probe.py: two ways the "OpenAI-compatible" local server differs from the cloud API. Needs: pip install openai"""
import json
import os
import urllib.request

from openai import OpenAI

base = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
client = OpenAI(base_url=base + "/v1/", api_key="ollama")   # the key is required by the SDK and ignored by Ollama
MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2:1b")

# 1. A request field the server does not act on: n=3 asks for three completions.
reply = client.chat.completions.create(model=MODEL, n=3, temperature=0, max_tokens=8,
                                       messages=[{"role": "user", "content": "Name a color."}])
print("asked for n=3, choices returned:", len(reply.choices))

# 2. A prompt that grows past the context window: each repeat of the sentence is about 5 tokens.
print("\nrepeats  prompt_tokens (OpenAI endpoint, default context)")
for repeats in (100, 800, 1000, 3000):
    prompt = "The sky is blue. " * repeats + "\nSay OK."
    reply = client.chat.completions.create(model=MODEL, temperature=0, max_tokens=4,
                                           messages=[{"role": "user", "content": prompt}])
    print(f"{repeats:>7}  {reply.usage.prompt_tokens:>6}")

# 3. The same 1,000-repeat prompt through Ollama's own endpoint, with the context window set per request.
prompt = "The sky is blue. " * 1000 + "\nSay OK."
for num_ctx in (4096, 8192):
    body = json.dumps({"model": MODEL, "stream": False, "messages": [{"role": "user", "content": prompt}],
                       "options": {"num_ctx": num_ctx, "temperature": 0, "num_predict": 4}}).encode()
    req = urllib.request.Request(base + "/api/chat", data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as resp:
        print(f"num_ctx={num_ctx}: prompt_eval_count =", json.load(resp)["prompt_eval_count"])
```

**Output:**

```text
asked for n=3, choices returned: 1

repeats  prompt_tokens (OpenAI endpoint, default context)
    100     529
    800    4029
   1000    2050
   3000    2050
num_ctx=4096: prompt_eval_count = 2050
num_ctx=8192: prompt_eval_count = 5029
```

Four things to read: `n=3` returned one choice; 800 repeats (4,029 tokens) passed whole and 1,000 were cut to 2,050; and the last two lines show the same prompt through Ollama's own endpoint, cut at `num_ctx` 4096 and whole at 8192.

### Change one thing and predict

In Step 5, replace the list `(100, 800, 1000, 3000)` by `(813, 814)`. Each repeat is 5 tokens plus 29 for the wrapper. **Before you run it**, write down the `prompt_tokens` you expect for each, and say which of the two the server cuts.

<details>
<summary>Answer</summary>

```text
813 repeats: 4094 prompt tokens
814 repeats: 2050 prompt tokens
```

813 repeats are 5 x 813 + 29 = 4,094 tokens, which fits in a 4,096-token window, so the prompt is sent whole. 814 repeats would be 5 x 814 + 29 = 4,099 tokens, three more than the window, and the server cut it to 2,050. A prompt that is three tokens too long loses more than half its text, not three tokens' worth.
</details>

### Stretch

Add a check to `env_check.py` that sends a prompt longer than the window and fails if `usage.prompt_tokens` is smaller than your own count of the prompt. Then add a call to `/v1/embeddings` with `nomic-embed-text` and print the length of the vector; compare it with the dimension the model's page in the Ollama library names. No solution is given.

### What you should have noticed

A setup that "works" has many parts that can quietly not work: a key file git would commit, a server that is not running, a field that is ignored, a window smaller than the model's. The habit of the lesson is a script that checks each part and fails loudly, and the habit of Step 5 is to compare what you sent with what the server says it received.

---

## 6. Operational Validation Checkpoints

Confirm your development environment readiness with these scenarios.

<details>
<summary><b>Checkpoint 1: Why is Ollama's OpenAI-compatible endpoint (`/v1`) useful, and where does "no code changes" stop being true?</b></summary>

**Portability.** Ollama serves a subset of the OpenAI REST API at `/v1/chat/completions`, `/v1/embeddings` and `/v1/models`, so the official `openai` SDK works against it by changing the base URL; [the Ollama docs](https://docs.ollama.com/api/openai-compatibility) show `OpenAI(base_url='http://localhost:11434/v1/', api_key='ollama')` and say the key is "required but ignored".

**Where it stops.** The docs say it supports a *subset*, and this lesson's lab measures two differences: asking for `n=3` completions returned one, and a prompt longer than the server's context window was cut without an error. Test the behaviour you rely on against both endpoints before you say the switch needs no changes.
</details>

<details>
<summary><b>Checkpoint 2: What does Gitleaks do, and what is it not?</b></summary>

**Credential scanning.** [Gitleaks](https://github.com/gitleaks/gitleaks) detects secrets such as passwords, API keys and tokens in git repositories and files (MIT licence). Its `git` command scans a repository's history and its `dir` command scans files; run on the example of Section 3 it found the key in the history (`2 commits scanned`, `leaks found: 1`) and found nothing in the current files. Its README shows it as a [pre-commit](https://pre-commit.com) hook (`repo: https://github.com/gitleaks/gitleaks`, `hooks: - id: gitleaks`), which I did not run.

**What it is not.** A scanner finds the key shapes it has rules for; it does not make a leaked key safe. After a leak the steps are in Section 3: revoke, check the usage, then clean up.
</details>

<details>
<summary><b>Checkpoint 3: How much memory does a local model need?</b></summary>

**Rule of thumb, with the arithmetic.** The weights need about parameters x bits per weight / 8 bytes. For 8 billion parameters stored at 4 bits that is 8,000,000,000 x 4 / 8 = 4,000,000,000 bytes, or 4.0 GB, before anything else. On top of that comes the memory for the context (the KV cache) and the runtime. That arithmetic is for a model I did not run.

**Measured, for the model used in this lesson.** `llama3.2:1b` (1.2 billion parameters, a 1.3 GB download) showed up in `ollama ps` as 1.5 GB loaded with a 4,096-token context and 1.7 GB with an 8,192-token context: the larger window cost about 0.2 GB more here. Memory is set by both the model and the window you ask for.
</details>

---

## Key takeaways

- **If a key is committed and deleted in the next commit, is it gone?** No: `git grep` on `HEAD` found nothing (exit status 1) but `git log -S` listed both commits and `git log -p` printed the added and the removed line, so the key is in the history; revoke it first.
- **Which wins, a variable exported in the shell or the same name in `.env`?** The exported one: `python-dotenv` does not override existing environment variables by default (`override=False`), and the lab run with `MODEL_ENVIRONMENT=local` printed LOCAL while `.env` said cloud.
- **What did Gitleaks find on the example repository?** In `git` mode, 2 commits scanned and 1 leak found (rule `generic-api-key`, file `settings.py`); in `dir` mode, no leaks, because the current files are clean.
- **Does a compatible endpoint honour every request field?** No: `n=3` returned 1 choice with no error, and Ollama's docs say it supports a subset of the OpenAI API.
- **What happens to a prompt longer than the server's context window?** It is cut, not rejected: 814 repeats (4,099 tokens) were reduced to 2,050 while 813 repeats (4,094 tokens) passed whole, and the only signs were `usage.prompt_tokens` and a log warning.
- **How much memory does the window cost?** In this run `ollama ps` showed 1.5 GB for `llama3.2:1b` at a 4,096-token context and 1.7 GB at 8,192, on top of a 1.3 GB model download.

## Glossary: terms in one line

- **virtual environment**: a folder with its own Python and packages, made with `python -m venv`, so one project's installs do not touch another's.
- **`.env` file**: a plain file of `NAME=value` lines for settings and secrets, loaded into the environment and kept out of git with `.gitignore`.
- **revoke (rotate) a key**: to cancel a leaked key at the provider and issue a new one, the one step that stops the damage.
- **secret scanner**: a tool such as Gitleaks that looks for key-shaped strings in files and in a repository's whole history.
- **base URL**: the address a client sends requests to; pointing the OpenAI SDK at `http://localhost:11434/v1/` makes it talk to Ollama.
- **context window (server setting)**: the number of tokens the server actually loads for a model, which can be far smaller than the model's trained maximum.

---

## Further Reading & Sources

- [Ollama: OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility) - the supported endpoints, the `openai` SDK example and the "subset" caveat.
- [Ollama: context length](https://docs.ollama.com/context-length) - the default window by video memory and `OLLAMA_CONTEXT_LENGTH`.
- [Ollama: Linux install](https://docs.ollama.com/linux) and [download page](https://ollama.com/download) - the install commands in Section 5.
- [Best practices for API key safety (OpenAI Help Center)](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) - environment variables, rotation, spend limits.
- [About secret scanning (GitHub Docs)](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning) - what GitHub does with leaked partner secrets.
- [Gitleaks (GitHub)](https://github.com/gitleaks/gitleaks) and [python-dotenv (GitHub)](https://github.com/theskumar/python-dotenv) - the scanner and the loader used above.
- [venv: creation of virtual environments (Python docs)](https://docs.python.org/3/library/venv.html) - the activation commands for each shell.

---

## Next

Continue to **[14-capstone-project](../14-capstone-project/README.md)** to put the whole track to work in a feasibility audit: decide whether a GenAI task is worth building, how to check its output by machine, and what it would cost.
