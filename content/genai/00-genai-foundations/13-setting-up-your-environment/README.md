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
