# The Hugging Face Ecosystem

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Hugging Face Hub:**
> **A model name like `org/model` is a moving pointer, not a file.** It resolves to a commit, the commit lists files, and the files are cached on your disk by content. Three habits follow: pin the commit (or at least record it) when results must be reproducible, download only the files your loader needs, and read the code before you pass `trust_remote_code=True`. None of this needs a GPU, and each is a failure you can see happen in the programs below.

---

After this lesson you can say what happens, step by step, when `from_pretrained("org/model")` runs; read the on-disk cache and explain `blobs`, `refs` and `snapshots`; pin a model to a commit and show that a branch name moved while a commit did not; find how much of a repository your loader really needs before downloading it; explain what a gated repository and a `trust_remote_code` repository are, with the real error each one gives; and use `hf cache ls`, offline mode and `scan_cache_dir` to keep a machine from filling up. The numbers and outputs are from a run on this machine on 2026-12-26 against the live Hub, and the documents quoted were opened the same day.

## 1. The question this lesson answers

Lesson 12 inspected open-weight releases through a few API calls. The ecosystem that serves them is bigger: the Hub (a Git-based host for model, dataset and demo repositories), `huggingface_hub` (the download and cache library), `transformers` (model code and the `Auto` classes), `safetensors` (the file format) and the `hf` command line. Most tutorials show one line, `AutoModelForCausalLM.from_pretrained("name")`, and leave out what it does. This lesson answers four practical questions. What does that line fetch, and where does it put it? Why can the same line give a different model next week? What can it cost in disk, and how do you avoid it? And what can it run on your machine that you did not write?

---

## 2. Visual Mental Models

### What one `from_pretrained` call does

```mermaid
flowchart TD
    A["from_pretrained with org/model"] --> B["Resolve the revision: main becomes a commit id"]
    B --> C["List the files of that commit"]
    C --> D["Download the files the cache does not hold"]
    D --> E["Build config, tokenizer and model objects"]
```

The first step is the one people miss. `main` is a branch name. Asking for it makes one request to the Hub to learn which commit `main` points to today, and every later step uses that commit. If the publisher pushes a new commit tomorrow, the same call tomorrow resolves to a different commit and may fetch different files.

### The cache: names point to commits, commits point to blobs

```mermaid
flowchart TD
    R["refs/main holds a commit id"] --> S["snapshots/commit id/ lists file names"]
    S --> B["blobs/ hold the file contents, named by hash"]
    S2["snapshots/older commit id/"] --> B
```

On a system that can create symlinks, each file name inside a snapshot is a link to a blob, and two commits that contain an identical file share one blob: updating a model's tokenizer does not re-download its weights. Section 4 builds this logic in a short program so you can watch it work. On this machine (Windows without developer mode) the library cannot create symlinks, copies the files into each snapshot, and leaves `blobs/` empty; the documentation calls this a degraded cache and says a file may then be downloaded several times when several revisions are fetched. Section 5 shows both the layout and the effect of that on this machine.

---

## 3. Worked Example: Why the Same Name Gave Two Different Files

> [!NOTE]
> **A constructed scenario, not a real incident.** The two developers, the CI job and the week between their runs are made up. The commits, byte counts and file sizes are real and come from the programs in Section 5.

**Setup.** Two developers use `Qwen/Qwen2.5-0.5B-Instruct`. One of them fetched it earlier, and the other fetches it today. Both write `from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")` with no `revision`, so both ask for `main`. Today `main` resolves to commit `7ae557604adf67be50417f59c2c2f167def9a775`. The repository has 10 commits in its history (listed by the Hub API), the newest from 2024-09-25. Two of them, `a338b55d` and `a8b602d9`, are a day apart (2024-09-18 and 2024-09-19), and the second one's title is "Upload ./tokenizer_config.json with huggingface_hub". The file really did change: at `a338b55d` it is 7,308 bytes and at `a8b602d9` it is 7,305 bytes, and their SHA-256 hashes differ (`5214600ee45c...` against `5b5d4f65d0ac...`). Someone who downloaded the model between those two commits has a tokenizer configuration three bytes different from the one `main` serves today.

**What did that do?** For these particular files, probably nothing visible: both versions have the same 14 keys and both contain a `chat_template`. That is the point. The change was small, and no error told anyone. A byte-level difference in a tokenizer or chat-template file is the kind that moves outputs for one family of prompts. The only reliable defence is to know which commit you ran: record it, or pin it with `revision="..."`, and then a result can be reproduced and a difference can be traced.

**The disk side.** The Llama 3.1 8B Instruct repository that Lesson 12 used holds 29.9 GiB in 17 files. 15.0 GiB of that is the `model-0000x-of-00004.safetensors` shards a `transformers` loader reads; the other 14.96 GiB is `original/consolidated.00.pth`, the same weights in Meta's original layout. A tool that fetches "the whole repository" downloads twice what the loader needs, so a full-repository download is a decision (`allow_patterns`, `ignore_patterns`) and not a default. The arithmetic is 15.0 divided by 29.9: half.

**The point of the example.** A model name is three things you can change independently: the repository, the revision and the set of files. Everything in this lesson is a way to make each of the three explicit.

---

## 4. Runnable Python Example: A Content-Addressed Cache in Miniature

The program below uses only the standard library, so the Run button works. It is a toy Hub of three commits and a cache that behaves like the real one: files are stored once by the hash of their content (the blobs), each commit has a snapshot that maps file names to hashes, a ref maps a name like `main` to a commit, and downloading a commit fetches only the blobs it has not seen. The "files" are generated bytes; only their sizes and hashes matter. The numbers printed are the toy's, and they are not Hub measurements. Section 5 runs the real library against the real Hub.

```python
import hashlib

# A toy Hub: each commit maps file names to file contents (bytes are generated, only sizes and hashes matter)
def blob(label, size): return (label.encode() * size)[:size]
HUB = {
    "c1": {"config.json": blob("cfg-v1", 600), "tokenizer.json": blob("tok-v1", 9_000), "model-1.safetensors": blob("w1-v1", 40_000), "model-2.safetensors": blob("w2-v1", 40_000)},
    "c2": {"config.json": blob("cfg-v1", 600), "tokenizer.json": blob("tok-v2", 9_100), "model-1.safetensors": blob("w1-v1", 40_000), "model-2.safetensors": blob("w2-v1", 40_000)},
    "c3": {"config.json": blob("cfg-v1", 600), "tokenizer.json": blob("tok-v2", 9_100), "model-1.safetensors": blob("w1-v1", 40_000), "model-2.safetensors": blob("w2-v3", 40_000)},
    "c4": {"config.json": blob("cfg-v2", 700), "tokenizer.json": blob("tok-v2", 9_100), "model-1.safetensors": blob("w1-v1", 40_000), "model-2.safetensors": blob("w2-v3", 40_000)},
}
branches = {"main": "c2"}                       # the publisher's moving name

class Cache:
    def __init__(self): self.blobs, self.snapshots, self.refs, self.fetched = {}, {}, {}, 0
    def download(self, rev):
        commit = branches.get(rev, rev)         # a branch name is resolved on the server, a commit id is used as is
        files = {}
        for name, data in HUB[commit].items():
            h = hashlib.sha256(data).hexdigest()
            if h not in self.blobs:             # only unseen content crosses the network
                self.blobs[h] = data; self.fetched += len(data)
            files[name] = h
        self.snapshots[commit] = files; self.refs[rev] = commit
        return commit
    def disk(self): return sum(len(b) for b in self.blobs.values())
    def prune(self, keep):
        for c in [c for c in self.snapshots if c not in keep]: del self.snapshots[c]
        used = {h for files in self.snapshots.values() for h in files.values()}
        freed = sum(len(b) for h, b in self.blobs.items() if h not in used)
        self.blobs = {h: b for h, b in self.blobs.items() if h in used}
        return freed

cache = Cache()
def step(msg, rev):
    before = cache.fetched; commit = cache.download(rev)
    print(f"{msg:<46} -> {commit}, fetched {cache.fetched - before:>6,} bytes, disk {cache.disk():>7,} bytes, snapshots {sorted(cache.snapshots)}")
step("download 'main' (main is c2 today)", "main")
step("download 'main' again", "main")
branches["main"] = "c3"                          # the publisher pushes a new commit
step("download 'main' after the publisher pushed", "main")
step("download the pinned commit c2", "c2")
print("same weights file in c2 and c3?", cache.snapshots["c2"]["model-1.safetensors"] == cache.snapshots["c3"]["model-1.safetensors"])
print("refs:", cache.refs)
freed = cache.prune(keep={"c3"})
print(f"prune everything except c3 frees {freed:,} bytes; disk now {cache.disk():,}")
```

**Output:**

```text
download 'main' (main is c2 today)             -> c2, fetched 89,700 bytes, disk  89,700 bytes, snapshots ['c2']
download 'main' again                          -> c2, fetched      0 bytes, disk  89,700 bytes, snapshots ['c2']
download 'main' after the publisher pushed     -> c3, fetched 40,000 bytes, disk 129,700 bytes, snapshots ['c2', 'c3']
download the pinned commit c2                  -> c2, fetched      0 bytes, disk 129,700 bytes, snapshots ['c2', 'c3']
same weights file in c2 and c3? True
refs: {'main': 'c3', 'c2': 'c2'}
prune everything except c3 frees 40,000 bytes; disk now 89,700
```

Reading it. **First download.** The 89,700 bytes of commit `c2` all cross the network, and the snapshot and the blobs hold the same bytes. **Second download.** Asking for `main` again fetches 0 bytes: the ref resolves to a commit already in the cache. **After the publisher pushes `c3`.** The same call, `download("main")`, now fetches 40,000 bytes and stores a second snapshot: the new commit changed only the second weight shard, so the config, the tokenizer and the first shard are the same blobs and are not fetched again. Disk is 129,700 bytes, not 89,700 + 89,700, which is the sharing the real cache is designed for. **Pinned commit.** Asking for `c2` by id fetches nothing and gives back the old files: a commit id does not move. **Prune.** Removing every snapshot except `c3` frees only the one blob that no remaining snapshot refers to (40,000 bytes), and leaves the 49,700 bytes that `c3` still needs. That is how `hf cache prune` and `hf cache rm` can free space without breaking a revision you keep. On a machine without symlinks the real library cannot share blobs across revisions this way, which Section 5 measures.

---

## 5. Practical CLI Workflows: Watch the Real Library Do It

These ran on 2026-12-26 with Python 3.13, `huggingface_hub` 2.8.0, `transformers` 5.27.1 and `torch` 2.16.0 (CPU build), against the live Hub, from a machine with no Hub token. They need network access, so they are plain blocks. The cache was redirected with `cache_dir="demo_cache"` so that the demo does not touch the machine's real cache. I set `HF_HUB_DISABLE_SYMLINKS_WARNING=1` so the library's symlink warning does not clutter the output.

### Step 1: the cache layout on disk

```python
import os, huggingface_hub
from huggingface_hub import hf_hub_download, snapshot_download, scan_cache_dir
print("huggingface_hub", huggingface_hub.__version__)
cache = "demo_cache"
repo = "Qwen/Qwen2.5-0.5B-Instruct"
for f in ("config.json", "generation_config.json", "tokenizer_config.json"):
    hf_hub_download(repo, f, cache_dir=cache)
root = os.path.join(cache, "models--Qwen--Qwen2.5-0.5B-Instruct")
for dirpath, dirs, files in os.walk(root):
    depth = dirpath[len(root):].count(os.sep)
    shown = os.path.basename(dirpath) if depth else os.path.basename(root)
    print("  " * depth + shown + "/")
    for f in sorted(files):
        p = os.path.join(dirpath, f)
        print("  " * (depth + 1) + f"{f if len(f) < 45 else f[:12] + '...'}  ({os.path.getsize(p):,} bytes{', symlink' if os.path.islink(p) else ''})")
print("refs/main contains:", open(os.path.join(root, "refs", "main")).read())
info = scan_cache_dir(cache)
for r in info.repos:
    print(f"{r.repo_id}: {r.size_on_disk:,} bytes, {r.nb_files} files, revisions {[rev.commit_hash[:8] for rev in r.revisions]}")
```

**Output:**

```text
huggingface_hub 2.8.0
models--Qwen--Qwen2.5-0.5B-Instruct/
  blobs/
  refs/
    main  (40 bytes)
  snapshots/
    7ae557604adf67be50417f59c2c2f167def9a775/
      config.json  (659 bytes)
      generation_config.json  (242 bytes)
      tokenizer_config.json  (7,305 bytes)
refs/main contains: 7ae557604adf67be50417f59c2c2f167def9a775
Qwen/Qwen2.5-0.5B-Instruct: 8,206 bytes, 3 files, revisions ['7ae55760']
```

`refs/main` is 40 bytes: a commit id in text. The snapshot directory is named by that commit and holds the three files. `blobs/` is empty and the files are not symlinks, which is the degraded mode: this machine cannot create symlinks without developer mode or administrator rights. The same thing is true of this machine's real cache; for example the `models--gpt2` folder in `~/.cache/huggingface/hub` has an empty `blobs` directory and its files directly in `snapshots/607a30d7.../`. The library's documentation describes the normal layout (a `blobs` folder of files named by hash, `snapshots` holding symlinks to them) and the degraded one in the same words.

### Step 2: a branch moves, a commit does not

```python
import hashlib, json
from huggingface_hub import HfApi, hf_hub_download
api = HfApi()
repo = "Qwen/Qwen2.5-0.5B-Instruct"
commits = api.list_repo_commits(repo)
by_prefix = {c.commit_id[:8]: c.commit_id for c in commits}
print("main is", commits[0].commit_id)
for label, rev in (("main (a moving name)", "main"), ("a8b602d9 (a commit)", by_prefix["a8b602d9"]), ("a338b55d (the commit before it)", by_prefix["a338b55d"])):
    path = hf_hub_download(repo, "tokenizer_config.json", revision=rev, cache_dir="demo_cache")
    raw = open(path, "rb").read()
    cfg = json.loads(raw)
    print(f"{label:<34}{len(raw):>7,} bytes  sha256 {hashlib.sha256(raw).hexdigest()[:12]}  keys {len(cfg)}  chat_template {'chat_template' in cfg}")
```

**Output:**

```text
main is 7ae557604adf67be50417f59c2c2f167def9a775
main (a moving name)                7,305 bytes  sha256 5b5d4f65d0ac  keys 14  chat_template True
a8b602d9 (a commit)                 7,305 bytes  sha256 5b5d4f65d0ac  keys 14  chat_template True
a338b55d (the commit before it)     7,308 bytes  sha256 5214600ee45c  keys 14  chat_template True
```

`main` and the commit `a8b602d9` serve the same file (same size, same hash). The commit before it, `a338b55d`, is 7,308 bytes with a different hash. Passing `revision=` a full commit id selects exactly that state. In code that is `from_pretrained(repo, revision="a8b602d9dafd3a75d382e62757d83d89fca3be54")`; the Transformers documentation recommends the same for models with custom code, "to avoid loading model code that may have changed".

### Step 3: a gated repository, and how much of a repository you need

```python
from huggingface_hub import HfApi, hf_hub_download
from huggingface_hub.errors import GatedRepoError, HfHubHTTPError
api = HfApi()
# 1. A gated repository, asked for anonymously (no token on this machine)
try:
    hf_hub_download("meta-llama/Llama-3.1-8B-Instruct", "config.json", cache_dir="demo_cache", token=False)
except Exception as e:
    print("gated repo:", type(e).__name__, "-", str(e).split("\n")[-1])
# 2. What is in a repository, and how much of it a loader needs
info = api.model_info("NousResearch/Meta-Llama-3.1-8B-Instruct", files_metadata=True)
total = sum(s.size or 0 for s in info.siblings)
print(f"\n{info.id}: {len(info.siblings)} files, {total / 2**30:.1f} GiB in the repository")
for s in sorted(info.siblings, key=lambda s: -(s.size or 0))[:7]:
    print(f"  {(s.size or 0) / 2**30:7.2f} GiB  {s.rfilename}")
need = sum(s.size or 0 for s in info.siblings if not s.rfilename.startswith("original/"))
print(f"without the original/ folder: {need / 2**30:.1f} GiB ({100 * need / total:.0f}% of the repository)")
# 3. Parameter counts straight from the Hub's safetensors metadata
meta = api.get_safetensors_metadata("Qwen/Qwen2.5-7B-Instruct")
print("\nQwen2.5-7B-Instruct safetensors metadata:", dict(meta.parameter_count), "in", len(meta.files_metadata), "files")
```

**Output:**

```text
gated repo: GatedRepoError - 401 Client Error. (Request ID: Root=1-6b2f3da2-575f6cd0045347c64bdd30a4;d44ea1e9-7c1b-44d0-a437-25f2f00b156a)

NousResearch/Meta-Llama-3.1-8B-Instruct: 17 files, 29.9 GiB in the repository
    14.96 GiB  original/consolidated.00.pth
     4.66 GiB  model-00002-of-00004.safetensors
     4.63 GiB  model-00001-of-00004.safetensors
     4.58 GiB  model-00003-of-00004.safetensors
     1.09 GiB  model-00004-of-00004.safetensors
     0.01 GiB  tokenizer.json
     0.00 GiB  original/tokenizer.model
without the original/ folder: 15.0 GiB (50% of the repository)

Qwen2.5-7B-Instruct safetensors metadata: {'BF16': 7615616512} in 4 files
```

The official `meta-llama/Llama-3.1-8B-Instruct` is gated: an anonymous request for its `config.json` is refused with a `GatedRepoError` (HTTP 401) that says you must have access and be authenticated. In a container the usual fix is to pass a token through the `HF_TOKEN` environment variable at run time (the documentation says it overrides any token stored on the machine), not to bake one into an image. The second block lists the largest files of the ungated mirror: four safetensors shards of 4.63, 4.66, 4.58 and 1.09 GiB, and a 14.96 GiB `original/consolidated.00.pth`. Without the `original/` folder the repository is 15.0 GiB, 50% of the 29.9 GiB. The third block reads the parameter count from the Hub's own safetensors metadata, 7,615,616,512 in bf16, the same number Lesson 12 found by reading file headers.

### Step 4: a repository that wants to run its own code

```python
import json, transformers
from huggingface_hub import HfApi, hf_hub_download
print("transformers", transformers.__version__)
repo = "Qwen/Qwen-7B"
cfg = json.load(open(hf_hub_download(repo, "config.json", cache_dir="demo_cache")))
print("auto_map in config.json:", json.dumps(cfg.get("auto_map")))
files = HfApi().model_info(repo, files_metadata=True).siblings
print("python files in the repository:", {f.rfilename: f.size for f in files if f.rfilename.endswith(".py")})
try:
    transformers.AutoModelForCausalLM.from_pretrained(repo, cache_dir="demo_cache")
except Exception as e:
    print("without trust_remote_code:", type(e).__name__, "-", str(e).split("\n")[0][:230])
```

**Output:**

```text
transformers 5.27.1
auto_map in config.json: {"AutoConfig": "configuration_qwen.QWenConfig", "AutoModelForCausalLM": "modeling_qwen.QWenLMHeadModel"}
python files in the repository: {'configuration_qwen.py': 2345, 'cpp_kernels.py': 1924, 'modeling_qwen.py': 55563, 'qwen_generation_utils.py': 14604, 'tokenization_qwen.py': 9618}
without trust_remote_code: ValueError - The repository Qwen/Qwen-7B contains custom code which must be executed to correctly load the model. You can inspect the repository content at https://hf.co/Qwen/Qwen-7B .
```

`Qwen/Qwen-7B` (an earlier Qwen repository, not the Qwen2.5 family of Lesson 12) keeps its model code in the repository: `config.json` has an `auto_map` that points `AutoModelForCausalLM` at `modeling_qwen.QWenLMHeadModel`, and the repository holds five Python files, 84,054 bytes in all. `transformers` refuses to load it by default and says so: "contains custom code which must be executed to correctly load the model". Passing `trust_remote_code=True` would import and run those files on your machine, with your permissions, before any weight is read. The Transformers documentation says to take extra care, notes that the Hub scans repositories for malware, and still advises that you "avoid inadvertently executing malicious code" and load from a specific revision so the code cannot change under you. What you can do at no risk is read the files first. I did, without running them. `modeling_qwen.py` imports `einops`, `flash_attn` and `transformers_stream_generator`, none of which comes with `transformers` itself, and `cpp_kernels.py` calls `subprocess.check_output` to run `nvcc -V` and then builds a C++ and CUDA extension with `torch.utils.cpp_extension` into a `build` folder beside the file. I looked only at the import lists and the first 40 lines of `cpp_kernels.py` and did not audit all 84 KB, so I am not vouching for the repository. It looked like ordinary engineering for a model with custom kernels, and it shows what "runs your code" means in practice: a subprocess and a compiler on your machine. Compare this with the Qwen2.5 family, whose classes are already inside `transformers` and need no remote code, as the next step shows.

### Step 5: the Auto classes, and offline mode

```python
import os, sys, torch, transformers
from transformers import AutoConfig, AutoTokenizer, AutoModelForCausalLM
print("offline mode:", os.environ.get("HF_HUB_OFFLINE", "0"), "| transformers", transformers.__version__)
for repo in sys.argv[1:]:
    try:
        cfg = AutoConfig.from_pretrained(repo)
        tok = AutoTokenizer.from_pretrained(repo)
        model = AutoModelForCausalLM.from_pretrained(repo, dtype=torch.bfloat16)
    except Exception as e:
        print(f"{repo}: {type(e).__name__} - {str(e).splitlines()[0][:150]}"); continue
    ids = tok("Open weights are", return_tensors="pt")
    out = model.generate(**ids, max_new_tokens=8, do_sample=False, pad_token_id=tok.eos_token_id)
    print(f"{repo}: config {type(cfg).__name__}, tokenizer {type(tok).__name__}, model {type(model).__name__}, {sum(p.numel() for p in model.parameters()):,} parameters")
    print("  greedy:", repr(tok.decode(out[0])))
```

Run once with network access and once with `HF_HUB_OFFLINE=1`, the second time with one repository the cache holds and one it does not:

```text
offline mode: 0 | transformers 5.27.1
Qwen/Qwen2.5-0.5B-Instruct: config Qwen2Config, tokenizer Qwen2Tokenizer, model Qwen2ForCausalLM, 494,032,768 parameters
  greedy: 'Open weights are a type of weighted least squares method for'
```

```text
offline mode: 1 | transformers 5.27.1
Qwen/Qwen2.5-0.5B-Instruct: config Qwen2Config, tokenizer Qwen2Tokenizer, model Qwen2ForCausalLM, 494,032,768 parameters
  greedy: 'Open weights are a type of weighted least squares method for'
HuggingFaceTB/SmolLM2-135M-Instruct: OSError - We couldn't connect to 'https://huggingface.co' to load the files, and couldn't find them in the cached files.
```

`AutoConfig` read `config.json`, found `model_type: qwen2`, and the library mapped that to `Qwen2Config`, `Qwen2Tokenizer` and `Qwen2ForCausalLM`, classes that ship inside `transformers`: nothing from the repository ran. The offline run answered identically without a network, because every file was already cached, and failed cleanly for a repository that was not: "We couldn't connect to 'https://huggingface.co' to load the files, and couldn't find them in the cached files." The documentation for `HF_HUB_OFFLINE` says no HTTP calls are made in this mode and that it also speeds up loading, because even with a cached file `hf_hub_download` otherwise asks the Hub whether a newer version exists. The greedy continuation, "Open weights are a type of weighted least squares method for", is a 0.5B model completing a prefix; it is shown to prove the load worked and not as an answer to anything.

### Step 6: look at what is on disk

```bash
hf cache ls --cache-dir demo_cache
hf cache ls --revisions --cache-dir demo_cache
```

```text
id	size	last_accessed	last_modified	refs
model/Qwen/Qwen-7B	911.0	2 minutes ago	3 minutes ago	['main']
model/Qwen/Qwen2.5-0.5B-Instruct	22.8K	4 minutes ago	4 minutes ago	['main']

Found 2 repo(s) for a total of 4 revision(s) and 23.7K on disk.
```

```text
id	revision	size	last_modified	refs
model/Qwen/Qwen-7B	ef3c5c9c57b252f3149c1408daf4d649ec8b6c85	911.0	3 minutes ago	['main']
model/Qwen/Qwen2.5-0.5B-Instruct	7ae557604adf67be50417f59c2c2f167def9a775	8.2K	6 minutes ago	['main']
model/Qwen/Qwen2.5-0.5B-Instruct	a338b55dd21219a5f4da42bc11a9313d1a27d4cc	7.3K	4 minutes ago	[]
model/Qwen/Qwen2.5-0.5B-Instruct	a8b602d9dafd3a75d382e62757d83d89fca3be54	7.3K	4 minutes ago	[]

Found 2 repo(s) for a total of 4 revision(s) and 23.7K on disk.
```

Three revisions of the Qwen2.5 0.5B repository are cached (`7ae55760`, `a338b55d` and `a8b602d9`), and the size column adds 8.2K, 7.3K and 7.3K to 22.8K even though two of those revisions hold the same `tokenizer_config.json` that `main` has: in this degraded mode each snapshot keeps its own copy. With symlinks the second copy would cost nothing. For a 7B model with a few hundred MB of tokenizer and config files that is minor, but for weights it is not: the documentation says explicitly that without symlinks "a single file might be downloaded several times if multiple revisions of the same repo are downloaded". On Linux or on Windows with developer mode, the same two commands would show blobs shared between revisions. Cleaning is `hf cache rm model/Qwen/Qwen-7B` for a repository or `hf cache prune` for revisions no branch or tag refers to, both with a `--dry-run` that reports what would be freed.

---

## 6. Going Deeper: Formats, Metadata and Trust

**Formats on the Hub.** `from_pretrained` prefers safetensors when they exist; the Transformers documentation says the pickle-based PyTorch format "is known to be insecure" and calls safetensors "more secure and faster to load". Lesson 12 ran the demonstration: a pickle file executed a line of code at load time. A repository may hold several formats side by side: the ungated Llama mirror holds both the safetensors shards and Meta's original `.pth`, and the cost of ignoring that is the 14.96 GiB in Step 3. GGUF (the format used by `llama.cpp`, track 04 and Lesson 15) and ONNX repositories exist for other runtimes. The format you download is chosen by the loader you will use, and `ignore_patterns` is how you stop fetching the rest.

**Model cards are data.** The `README.md` of a repository starts with YAML metadata that the Hub parses: the `license`, the `base_model` (which lets the Hub show that `Qwen2.5-0.5B-Instruct` is a fine-tune of `Qwen2.5-0.5B`, as its tags `base_model:Qwen/Qwen2.5-0.5B` and `base_model:finetune:Qwen/Qwen2.5-0.5B` show), the language, the `library_name` and `pipeline_tag`. `HfApi().model_info(...)` returns it as `card_data`, which is how Lesson 12 read licences without opening any page. The model card's prose is the publisher's description, and the numbers in it (benchmarks, context length) are the publisher's claims: the shipped `config.json` is what the loader obeys, and Lesson 12 showed a card promising 128K tokens beside a config set to 32,768.

**The Auto classes are a lookup, not a model.** `AutoConfig.from_pretrained` reads `model_type` from `config.json`, and `transformers` has a registry from that string to a config class, a tokenizer class and one model class per task (`AutoModelForCausalLM`, `AutoModelForSequenceClassification` and so on). The same checkpoint can be opened with a different head by choosing a different `Auto` class; a barebones `AutoModel` gives hidden states and `AutoModelForCausalLM` adds the language-modelling head. If `config.json` carries an `auto_map`, the registry is bypassed and the repository's own classes are used, which is what `trust_remote_code` gates.

**Loading memory.** The Transformers documentation says loading a large model can need memory for two copies of the weights (a randomly initialised model and the pretrained weights), and that `from_pretrained` reduces this with fast initialisation, sharded checkpoints and Accelerate's Big Model Inference, which builds the model skeleton on the `meta` device and places weights directly on devices. `device_map="auto"` fills the fastest device first and then offloads to CPU memory and disk. Sharding is why the 72B model of Lesson 12 is 37 files: no single file has to be loaded or downloaded whole. The `dtype` argument sets the loading precision; by default the library uses the value in `config.json` (Lesson 12's configs say `bfloat16`) and not float32.

**Revisions beyond `main`.** A revision can be a branch, a tag or a commit id, and Hub pull requests have their own refs (`refs/pr/1`, as the documentation's `hf cache ls` example shows). The documentation also describes `resolve_revision`, which resolves a name once so that a library that downloads many files in a row cannot land on two different commits if the repository is updated in between. That race is real: each separate call that says `revision="main"` resolves again.

**Trust, honestly.** Three different things can go wrong with a download, and they need different defences. The file format (pickle) is handled by preferring safetensors. The code in the repository (`trust_remote_code`) is handled by reading it and pinning the commit. The content of the weights, that is, whether a model has been fine-tuned to behave badly, is not handled by either: no file format and no code review tells you what a model will say, and that is why this course evaluates models on your own prompts (Lesson 14, and the evaluation harness tracks). Treat a hub repository like a package from a registry: check the publisher, read the licence and the card, pin the version, and test it.

**Where this goes next.** Lesson 14 uses what you can now fetch and size to study models under 4B parameters. Lesson 15 takes quantised GGUF files to laptops and phones. Lesson 17 puts a hosted API and a local model behind one interface.

---

## 7. Hands-On Lab: Pin It, Size It, Clean It

**Goal.** By the end you will have watched a cache share blobs, pinned a commit and shown a branch moving, measured how much of a repository a loader needs, seen the two refusals (gated, remote code), and listed and cleaned a cache.

**Setup.** A virtual environment with `huggingface_hub` and `transformers`; network access to huggingface.co; no token; a few hundred KB of disk. Use `cache_dir="demo_cache"` so you can delete the folder at the end.

### Step 1: the toy cache

Run the program of Section 4. Before reading the output, predict how many bytes the third `download("main")` fetches and what the disk total is.

### Change one thing and predict

Add a fourth commit `c4` that is identical to `c3` except `config.json` is `blob("cfg-v2", 700)`, set `branches["main"] = "c4"` after the pinned-commit step, and call `step("download 'main' after the commit that edits config", "main")`. **Predict** the bytes fetched, the disk total afterwards, and what `prune(keep={"c3"})` frees.

<details>
<summary>Answer</summary>

Only the changed blob is fetched: `config.json` at 700 bytes, so disk grows from 129,700 to 130,400 bytes. Pruning everything except `c3` removes the second shard of `c2` (40,000 bytes) and the 700-byte config that only `c4` used, so it frees 40,700 bytes and leaves 89,700. The run:

```text
download 'main' (main is c2 today)             -> c2, fetched 89,700 bytes, disk  89,700 bytes, snapshots ['c2']
download 'main' again                          -> c2, fetched      0 bytes, disk  89,700 bytes, snapshots ['c2']
download 'main' after the publisher pushed     -> c3, fetched 40,000 bytes, disk 129,700 bytes, snapshots ['c2', 'c3']
download the pinned commit c2                  -> c2, fetched      0 bytes, disk 129,700 bytes, snapshots ['c2', 'c3']
same weights file in c2 and c3? True
refs: {'main': 'c3', 'c2': 'c2'}
download 'main' after the commit that edits config -> c4, fetched    700 bytes, disk 130,400 bytes, snapshots ['c2', 'c3', 'c4']
prune everything except c3 frees 40,700 bytes; disk now 89,700
```

The line with `-> c4` shows `fetched 700 bytes, disk 130,400 bytes`, and the last line shows 40,700 freed and 89,700 remaining. A one-file change costs one file, not one repository, which is the reason to keep tokenizer and weights as separate files.
</details>

### Step 2: pin a real commit

Run Section 5, step 2 for a repository you use. Pick a file other than `tokenizer_config.json` and find two commits where it differs (the commit list is `HfApi().list_repo_commits(repo)`). Report the sizes and the first 12 characters of each hash.

### Step 3: measure before you download

Run Section 5, step 3 on a repository you are considering. How many GiB does it hold, and how many does your loader need? If the answer is not close to the same number, which `ignore_patterns` would you pass to `snapshot_download`?

### Step 4: read before you trust

Run Section 5, step 4 on `Qwen/Qwen-7B`, then open `modeling_qwen.py` in the browser at the repository's file page. Without running anything, find three `import` lines for packages that are not in the standard library, `torch` or `transformers`, and say what `cpp_kernels.py` does at import time. Would you pass `trust_remote_code=True` for this repository, and what would you pin first?

### Stretch

Write a script that, for a list of repositories, prints the commit that `main` resolves to, the licence tag, whether it is gated, and the total size without the `original/` folder, and run it twice on different days to see whether any `main` moved. No solution is given.

### What you should have noticed

A model name resolves to a commit, and the commit is the thing to record. The cache shares unchanged files only where symlinks work. Half of a repository can be a second copy of the weights you do not need. Two refusals (a gated repository and remote code) are the library asking you for a decision, and each is cheap to inspect before you answer. Reading `Qwen/Qwen-7B`'s files showed imports of `einops`, `flash_attn` and `transformers_stream_generator`, and a file that shells out to `nvcc` and compiles an extension at import.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The same code gives different answers on two machines.</b></summary>

**Situation.** Two machines run the same script and the same prompt at temperature 0, and the outputs differ by a word. The script calls `from_pretrained("org/model")` with no revision.

**Question.** What do you check first?

**Answer.** Which commit each machine resolved: look at `refs/main` in each cache (`cat .../refs/main`) or `hf cache ls --revisions`. If they differ, the publisher moved `main`, as the two tokenizer-config versions in Section 5, step 2, show on a small scale. Then compare `generation_config.json` and `tokenizer_config.json` byte for byte (a hash is enough), and the library versions. A pass is the same commit and the same hashes on both machines; a fail is two commits. Fix it by pinning `revision` to a commit id in code.
</details>

<details>
<summary><b>Checkpoint 2: The training node ran out of disk during a download.</b></summary>

**Situation.** A node with 100 GiB free fails while downloading a 70B-class repository, or a 7B-class repository on a small root volume.

**Question.** What do you check, and what do you change?

**Answer.** First what the repository really contains: list files with sizes (Section 5, step 3) and compare with what the loader reads. For the Llama mirror in this lesson half of the repository was a second copy of the weights. Then pass `ignore_patterns` or `allow_patterns` to `snapshot_download`, point `HF_HUB_CACHE` at a volume with room, and clean old revisions with `hf cache ls --revisions` and `hf cache prune --dry-run`. If the node cannot create symlinks, expect multiple revisions to be stored in full (Step 6). A pass is a download whose size matches the arithmetic; a fail is a download that is twice the weights.
</details>

<details>
<summary><b>Checkpoint 3: A container cannot reach the Hub, or a gated model fails.</b></summary>

**Situation.** A service image starts in an environment with no outbound network, or its first start fails with a 401 on a gated model.

**Question.** What do you do about each, and what must not go into the image?

**Answer.** No network: download the pinned revision during the build or onto a mounted volume, start with `HF_HUB_OFFLINE=1` so the loader never tries the network (Section 5, step 5 shows the success and the clean error). Gated model: accept the terms on the Hub with the account that owns the token, pass the token at run time as `HF_TOKEN`, and never copy a token into the image or a file in the repository. A pass is a start-up that loads from the cache with no network; a fail is a start-up that waits on a timeout, or an image whose layers contain a credential. Check what an image contains with the same discipline you apply to any other secret.
</details>

---

## Key takeaways

- **What does `from_pretrained("org/model")` do first?** It resolves the revision: `main` is a branch name, and one request turns it into a commit id that the later steps use, so the same line can load different files on different days.
- **Why is a model name not enough to reproduce a result?** The Qwen2.5 0.5B Instruct repository has 10 commits, and its `tokenizer_config.json` was 7,308 bytes at one commit and 7,305 at the next with different hashes; only a commit id (`revision=`) selects one.
- **How does the cache avoid re-downloading?** Files are stored once by content hash in `blobs`, each commit's `snapshot` maps names to blobs and `refs/main` maps a branch to a commit; the toy fetched 0 bytes for a repeat and 40,000 of 89,700 for a commit that changed one shard.
- **What happens without symlinks?** The cache is degraded: `blobs` stays empty and each revision keeps full copies, as on this Windows machine where three Qwen revisions took 22.8K, with two of them holding the same `tokenizer_config.json` that symlinks would have stored once.
- **How much of a repository does a loader need?** Often half: the ungated Llama 3.1 8B repository is 29.9 GiB, of which 15.0 GiB is the safetensors shards and 14.96 GiB an `original/` copy.
- **What does a gated repository do?** An anonymous request fails with `GatedRepoError` (401); the fix is an accepted licence and a token passed at run time as `HF_TOKEN`, never in an image.
- **What does `trust_remote_code=True` run?** The repository's own Python files named by `auto_map` (five files, 84,054 bytes for `Qwen/Qwen-7B`) with your permissions, so read them and pin the revision first; the Qwen2 family needs none because its classes ship in `transformers`.
- **How do you run with no network?** Set `HF_HUB_OFFLINE=1`: cached repositories load identically and uncached ones fail with a clear message instead of a timeout.

## Glossary: terms in one line

- **Hub**: the Hugging Face host for model, dataset and demo repositories, which are Git repositories with large-file storage.
- **revision**: a branch name, tag or commit id that selects a state of a repository; only a commit id never moves.
- **commit id**: the 40-character hash of one state of a repository.
- **blob**: a cached file stored under the hash of its content, shared by every snapshot that contains it.
- **snapshot**: the folder for one commit in the cache, mapping file names to blobs.
- **ref**: a file in the cache that records which commit a branch name pointed to.
- **gated repository**: a repository whose files need an accepted agreement and an authenticated account.
- **auto_map**: an entry in `config.json` that points the Auto classes at Python files inside the repository.
- **trust_remote_code**: the flag that allows `transformers` to import and run those files.
- **offline mode**: `HF_HUB_OFFLINE=1`, which stops all network calls and serves only what is cached.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26).

- [Understand caching (huggingface_hub documentation)](https://huggingface.co/docs/huggingface_hub/guides/manage-cache) - blobs, refs, snapshots, `.no_exist`, the no-symlink limitation, `hf cache ls`, `rm` and `prune`, resolving a revision once.
- [Environment variables (huggingface_hub documentation)](https://huggingface.co/docs/huggingface_hub/package_reference/environment_variables) - `HF_HOME`, `HF_HUB_CACHE`, `HF_HUB_OFFLINE`, `HF_TOKEN`, `HF_HUB_DISABLE_SYMLINKS_WARNING`.
- [Loading models (Transformers documentation)](https://huggingface.co/docs/transformers/en/models) - Auto classes, sharded checkpoints, Big Model Inference, `dtype`, custom models and `trust_remote_code`, loading a custom model at a pinned revision.
- Repositories used in the programs: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), [Qwen/Qwen2.5-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct), [Qwen/Qwen-7B](https://huggingface.co/Qwen/Qwen-7B) (config and file list only, never executed), [NousResearch/Meta-Llama-3.1-8B-Instruct](https://huggingface.co/NousResearch/Meta-Llama-3.1-8B-Instruct) and the gated [meta-llama/Llama-3.1-8B-Instruct](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct).
- [safetensors documentation](https://huggingface.co/docs/safetensors) - the file format whose header Lesson 12 read.

---

## Next

Continue to **[14-small-language-models](../14-small-language-models/README.md)** to use what you can now fetch, size and pin to study models of a few billion parameters or fewer, and to see where they hold up and where they do not.
