# Module 07: PagedAttention

> **Prerequisites:** [Module 04: KV Cache Memory Math](../04-kv-cache-memory-math/README.md), [Module 05: Naive Batching and Its Waste](../05-naive-batching-and-its-waste/README.md), [Module 06: Continuous Batching](../06-continuous-batching/README.md).  
> **Estimated Reading Time:** 35 minutes  
> **Target Audience:** AI Systems Engineers, Inference Engine Architects, GPU Runtime & Platform Engineers

> [!TIP]
> **Keep sequence order separate from memory placement.** Divide a request's key and value (KV) history into logical blocks. A table tells the attention kernel where each block lives. Two consecutive positions can be far apart in GPU memory and still produce the same attention result.

---

## Video workshop

**Eight cache slots are free. A passenger needs six. Why does the airline chatbot make them wait?** The server has two gaps of four slots each. A request that needs one uninterrupted run must wait. A block allocator can use both gaps immediately.

Start in **Free space** above. Let the train request use separate blocks, then follow it through the [original paper](https://arxiv.org/pdf/2309.06180#page=6). Four positions per block keeps the pictures small. Real engines support different layouts and block sizes.

| Pause at | Try it above | What to look for |
| --- | --- | --- |
| 04:02 | **KV size** · Change 8 KV heads to 4. | The raw cache halves from 8 GiB to 4 GiB for 16 independent 4,096-token histories. |
| 10:04 | **Address** · Find position 9, then change placement. | Its physical address changes. Its offset stays at 1. |
| 12:02 | **Mask test** · Include unused slots. | The answer jumps from 5.5 to 21.25. See why below. |
| 16:06 | **Batching** · Let C start once A finishes. | The same ten useful steps take five rounds instead of eight in this equal-duration model. |
| 20:05 | **Fork** · Disable the private copy. | Transfer overwrites Direct's answer in a shared tail. |
| 30:32 | **Benchmark** · Compare two averages. | The paper gives each request equal weight. Pooling tokens changes the result. |
| 36:40 | **Capacity** · Try 200 requests with sharing on and off. | Distinguish a full cache from wasted tail slots and from a slow scheduler. |

<details>
<summary>Why does the result jump to 21.25?</summary>

All ten real positions have equal scores and values 1 through 10. Their mean is 55 / 10 = 5.5. The allocator reserved twelve slots. If both unused slots contribute a synthetic value of 100, the faulty reader returns 255 / 12 = 21.25. Always pass the valid length and apply the appropriate attention mask. Allocated capacity alone cannot identify the live positions.

</details>

Run `python pagedattention.py` with Python 3.9 or newer. The download tests scattered reads with unequal scores and checks whether two branches can write independently. The **offline labs** include the Python file, all 14 activities, illustrated notes, captions and transcript. The video streams separately.

---

## Why this matters

At an airline ticket desk, requests have unpredictable lengths. A passenger may stop after a short answer or keep asking about transfers. Reserving sixteen positions for a five-token history ties up eleven positions until they are used or released. Reserving smaller pieces makes growth easier to manage.

Two independent decisions shape the response. The **allocator** chooses storage for each history. The **scheduler** chooses which requests make progress this round. A free compute seat helps only if the request also has room to store the next key and value.

## 1. Follow a block table from the kernel to memory

For block size B and zero-based position i, divide i by B. The quotient selects an entry in this sequence's table. The remainder is the offset within that block.

```text
logical block, offset = divmod(i, B)
physical block        = table[logical block]
physical token slot   = physical block × B + offset
```

For table [5, 1, 7] and B = 4, the ten live positions map as follows.

| Logical block | Logical positions | Physical block | Physical token slots |
| --- | --- | --- | --- |
| 0 | 0–3 | 5 | 20–23 |
| 1 | 4–7 | 1 | 4–7 |
| 2 | 8–9 | 7 | 28–29, with 30–31 unused |

Position 9 uses block 2 and offset 1, so its slot is 7 × 4 + 1 = 29. This is a token slot in our model. Actual byte addresses depend on the tensor layout, layer, head and element type.

A paged kernel can load the correct key and value blocks through the table, retain the logical positions and combine partial results using a common softmax normalization. [FlashAttention](../../05-gpus-and-genai-hardware/08-flashattention-and-memory-efficient-kernels/README.md) explains how to update that normalization without storing a full score matrix. Paging and tiling solve different problems and can work together.

### How much fits?

For dense full-history attention on one device, a simple payload estimate is

```text
bytes per position = 2 × layers × KV heads × head width × bytes per element
bytes per block    = positions per block × bytes per position
blocks available   = floor(usable KV bytes / bytes per block)
```

With 32 layers, 8 KV heads, width 128 and two-byte elements, one position needs 128 KiB. Sixteen positions need 2 MiB. A 55 GiB pool holds 28,160 such blocks before any extra overhead. Use actual KV head counts and per-device placement. For mixed attention types, compute the storage for each group separately.

### Forks and later requests

Suppose two candidate answers share six positions. Their first four fill P5. The other two occupy the start of P1. Each branch initially sees the same history.

```mermaid
flowchart LR
    A["Direct"] --> P5["P5 · shared prefix"]
    B["Transfer"] --> P5
    A --> P7["P7 · 4, 5, D"]
    B --> P1["P1 · 4, 5, T"]
```

Before Direct writes D, give it a private copy of the partially filled tail. Redirect only its final entry and release its claim on P1. Transfer now owns P1 alone and can write T. The full block stays shared. If the prompt ended at a block boundary, both branches could start fresh blocks without copying any tail.

This is the paper's **copy-on-write** model. **Automatic prefix caching** in [vLLM V1](https://docs.vllm.ai/en/stable/design/prefix_caching/) concerns repeated leading context. Reuse depends on matching tokens, preceding blocks, compatible request context and whether the cached blocks are still available. Matching a repeated phrase in the middle of a different prompt does not establish those conditions.

## 2. Compare allocation strategies

For a private sequence of length L in a uniform pool, allocate ceil(L / B) blocks. Slack equals the number of slots reserved minus L. The last block can leave at most B − 1 unused positions. Every free block in that pool can serve the next compatible block request, so gaps between free blocks do not matter.

| Strategy for histories of 3, 5 and 9 tokens | Allocated slots | Unused slots | Block table entries |
| --- | --- | --- | --- |
| Fixed 16-slot reservation per request | 48 | 31 | None required |
| B = 2 | 20 | 3 | 10 |
| B = 4 | 24 | 7 | 6 |
| B = 8 | 32 | 15 | 4 |

Smaller blocks improve granularity. Larger blocks reduce table length. Benchmark supported sizes on your actual mix of prompts, outputs and sharing. The bound above assumes allocation on demand, without speculative reservations or a separate cache retention policy.

## 3. Worked incident · Eight candidate patches

Consider a **hypothetical** coding assistant with 320 KiB of KV per position. Eight candidate answers start from the same 4,096-token prompt. Each then processes 60 private positions. Count all devices together and ignore other allocations.

| Memory component | Duplicate prompts, B = 256 | Shared prompt, B = 16 |
| --- | --- | --- |
| Prompt KV | 8 × 1,280 = 10,240 MiB | 1,280 MiB |
| Reserved private blocks | 8 × 256 × 320 KiB = 640 MiB | 8 × 64 × 320 KiB = 160 MiB |
| Unused part of those blocks | 490 MiB | 10 MiB |
| Total allocation | 10,880 MiB | 1,440 MiB |

Most savings come from sharing. To isolate it, keep B = 256 and share only the aligned prompt. That gives 1,280 + 640 = 1,920 MiB. Changing the block size then saves another 480 MiB. The slack row is already included in the reserved blocks.

Before adding hardware, check actual shared block counts, preemptions, input lengths and time to first token under representative load. The table estimates memory. It cannot determine latency or safe concurrency on its own.

---

## 4. Block allocator and copy-on-write simulators

The following Go, TypeScript, Python and C# examples model ownership, growth and tail splitting. They store integers in place of KV tensors. Treat them as single-threaded teaching code. A serving engine also needs failure handling, synchronization and safe release after in-flight reads.

````carousel

```go
package pagedkv

import (
	"errors"
	"fmt"
)

type SequenceTable struct {
	SeqID       string
	TokenLen    int
	BlockTable  []int // logical block index -> physical block ID
}

type PagedKVAllocator struct {
	BlockSize   int
	FreeList    []int
	RefCounts   []int
	BlockTokens [][]int // simulated token contents per physical block
	Sequences   map[string]*SequenceTable
}

func NewPagedKVAllocator(numPhysBlocks, blockSize int) (*PagedKVAllocator, error) {
	if numPhysBlocks <= 0 || blockSize <= 0 {
		return nil, errors.New("numPhysBlocks and blockSize must be positive")
	}
	free := make([]int, numPhysBlocks)
	for i := 0; i < numPhysBlocks; i++ {
		free[i] = i
	}
	return &PagedKVAllocator{
		BlockSize:   blockSize,
		FreeList:    free,
		RefCounts:   make([]int, numPhysBlocks),
		BlockTokens: make([][]int, numPhysBlocks),
		Sequences:   make(map[string]*SequenceTable),
	}, nil
}

func (a *PagedKVAllocator) allocBlock() (int, error) {
	if len(a.FreeList) == 0 {
		return -1, errors.New("KV OOM: no free physical blocks available")
	}
	blk := a.FreeList[0]
	a.FreeList = a.FreeList[1:]
	a.RefCounts[blk] = 1
	a.BlockTokens[blk] = nil
	return blk, nil
}

func (a *PagedKVAllocator) AllocatePrompt(seqID string, promptTokens []int) error {
	if len(promptTokens) == 0 {
		return errors.New("prompt cannot be empty")
	}
	var table []int
	for i := 0; i < len(promptTokens); i += a.BlockSize {
		end := i + a.BlockSize
		if end > len(promptTokens) {
			end = len(promptTokens)
		}
		blk, err := a.allocBlock()
		if err != nil {
			// Rollback partially allocated blocks on OOM
			for _, b := range table {
				a.decref(b)
			}
			return err
		}
		a.BlockTokens[blk] = append([]int(nil), promptTokens[i:end]...)
		table = append(table, blk)
	}
	a.Sequences[seqID] = &SequenceTable{SeqID: seqID, TokenLen: len(promptTokens), BlockTable: table}
	return nil
}

func (a *PagedKVAllocator) Fork(srcID, dstID string) error {
	src, ok := a.Sequences[srcID]
	if !ok {
		return fmt.Errorf("source sequence %q not found", srcID)
	}
	copiedTable := make([]int, len(src.BlockTable))
	copy(copiedTable, src.BlockTable)
	for _, blk := range copiedTable {
		a.RefCounts[blk]++
	}
	a.Sequences[dstID] = &SequenceTable{SeqID: dstID, TokenLen: src.TokenLen, BlockTable: copiedTable}
	return nil
}

func (a *PagedKVAllocator) AppendToken(seqID string, tokenID int) error {
	seq, ok := a.Sequences[seqID]
	if !ok {
		return fmt.Errorf("sequence %q not found", seqID)
	}
	if seq.TokenLen%a.BlockSize == 0 {
		blk, err := a.allocBlock()
		if err != nil {
			return err
		}
		a.BlockTokens[blk] = []int{tokenID}
		seq.BlockTable = append(seq.BlockTable, blk)
	} else {
		tailIdx := len(seq.BlockTable) - 1
		tailBlk := seq.BlockTable[tailIdx]
		if a.RefCounts[tailBlk] > 1 {
			// Copy-on-Write strictly on shared partially-filled tail block
			newBlk, err := a.allocBlock()
			if err != nil {
				return err
			}
			a.BlockTokens[newBlk] = append(append([]int(nil), a.BlockTokens[tailBlk]...), tokenID)
			a.decref(tailBlk)
			seq.BlockTable[tailIdx] = newBlk
		} else {
			a.BlockTokens[tailBlk] = append(a.BlockTokens[tailBlk], tokenID)
		}
	}
	seq.TokenLen++
	return nil
}

func (a *PagedKVAllocator) decref(blk int) {
	a.RefCounts[blk]--
	if a.RefCounts[blk] == 0 {
		a.BlockTokens[blk] = nil
		a.FreeList = append(a.FreeList, blk)
	}
}

func (a *PagedKVAllocator) FreeSequence(seqID string) {
	if seq, ok := a.Sequences[seqID]; ok {
		for _, blk := range seq.BlockTable {
			a.decref(blk)
		}
		delete(a.Sequences, seqID)
	}
}
```

<!-- slide -->

```typescript
export interface SequenceMapping {
  tokenLen: number;
  blockTable: number[];
}

export class PagedKVAllocator {
  private readonly freeBlocks: number[];
  private readonly refCounts: number[];
  private readonly blockTokens: number[][];
  private readonly sequences = new Map<string, SequenceMapping>();

  constructor(
    numPhysicalBlocks: number,
    public readonly blockSize = 16,
  ) {
    if (numPhysicalBlocks <= 0 || blockSize <= 0) {
      throw new RangeError("numPhysicalBlocks and blockSize must be strictly positive");
    }
    this.freeBlocks = Array.from({ length: numPhysicalBlocks }, (_, i) => i);
    this.refCounts = new Array(numPhysicalBlocks).fill(0);
    this.blockTokens = Array.from({ length: numPhysicalBlocks }, () => []);
  }

  private allocBlock(): number {
    const blk = this.freeBlocks.shift();
    if (blk === undefined) {
      throw new Error("KV OOM: physical block pool exhausted");
    }
    this.refCounts[blk] = 1;
    this.blockTokens[blk] = [];
    return blk;
  }

  private decref(blk: number): void {
    this.refCounts[blk] -= 1;
    if (this.refCounts[blk] === 0) {
      this.blockTokens[blk] = [];
      this.freeBlocks.push(blk);
    }
  }

  allocatePrompt(seqId: string, promptTokens: readonly number[]): void {
    if (promptTokens.length === 0) throw new RangeError("Prompt cannot be empty");
    const table: number[] = [];
    try {
      for (let i = 0; i < promptTokens.length; i += this.blockSize) {
        const blk = this.allocBlock();
        this.blockTokens[blk] = promptTokens.slice(i, i + this.blockSize);
        table.push(blk);
      }
      this.sequences.set(seqId, { tokenLen: promptTokens.length, blockTable: table });
    } catch (err) {
      table.forEach((b) => this.decref(b));
      throw err;
    }
  }

  forkSequence(srcId: string, dstId: string): void {
    const src = this.sequences.get(srcId);
    if (!src) throw new Error(`Unknown sequence ${srcId}`);
    for (const blk of src.blockTable) {
      this.refCounts[blk] += 1;
    }
    this.sequences.set(dstId, { tokenLen: src.tokenLen, blockTable: [...src.blockTable] });
  }

  appendToken(seqId: string, tokenId: number): void {
    const seq = this.sequences.get(seqId);
    if (!seq) throw new Error(`Unknown sequence ${seqId}`);
    if (seq.tokenLen % this.blockSize === 0) {
      const newBlk = this.allocBlock();
      this.blockTokens[newBlk] = [tokenId];
      seq.blockTable.push(newBlk);
    } else {
      const tailBlk = seq.blockTable[seq.blockTable.length - 1];
      if (this.refCounts[tailBlk] > 1) {
        const newBlk = this.allocBlock();
        this.blockTokens[newBlk] = [...this.blockTokens[tailBlk], tokenId];
        this.decref(tailBlk);
        seq.blockTable[seq.blockTable.length - 1] = newBlk;
      } else {
        this.blockTokens[tailBlk].push(tokenId);
      }
    }
    seq.tokenLen += 1;
  }

  freeSequence(seqId: string): void {
    const seq = this.sequences.get(seqId);
    if (!seq) return;
    seq.blockTable.forEach((b) => this.decref(b));
    this.sequences.delete(seqId);
  }

  usedBlockCount(): number {
    return this.refCounts.filter((rc) => rc > 0).length;
  }
}
```

<!-- slide -->

```python
"""
paged_kv_allocator.py
PagedAttention logical-to-physical block allocator with zero-copy CoW forking.
"""
from collections import deque
from dataclasses import dataclass, field


@dataclass
class SequenceEntry:
    token_len: int
    block_table: list[int] = field(default_factory=list)


class PagedKVAllocator:
    def __init__(self, num_physical_blocks: int, block_size: int = 16):
        if num_physical_blocks <= 0 or block_size <= 0:
            raise ValueError("num_physical_blocks and block_size must be positive")
        self.block_size = block_size
        self.free_blocks: deque[int] = deque(range(num_physical_blocks))
        self.ref_counts: list[int] = [0] * num_physical_blocks
        self.block_tokens: list[list[int]] = [[] for _ in range(num_physical_blocks)]
        self.sequences: dict[str, SequenceEntry] = {}

    def _alloc_block(self) -> int:
        if not self.free_blocks:
            raise MemoryError("KV OOM: physical block pool exhausted")
        blk = self.free_blocks.popleft()
        self.ref_counts[blk] = 1
        self.block_tokens[blk] = []
        return blk

    def _decref(self, blk: int) -> None:
        self.ref_counts[blk] -= 1
        if self.ref_counts[blk] == 0:
            self.block_tokens[blk] = []
            self.free_blocks.append(blk)

    def allocate_prompt(self, seq_id: str, prompt_tokens: list[int]) -> None:
        if not prompt_tokens:
            raise ValueError("prompt_tokens cannot be empty")
        table: list[int] = []
        try:
            for i in range(0, len(prompt_tokens), self.block_size):
                blk = self._alloc_block()
                self.block_tokens[blk] = list(prompt_tokens[i : i + self.block_size])
                table.append(blk)
            self.sequences[seq_id] = SequenceEntry(token_len=len(prompt_tokens), block_table=table)
        except MemoryError:
            for blk in table:
                self._decref(blk)
            raise

    def fork(self, src_id: str, dst_id: str) -> None:
        src = self.sequences[src_id]
        for blk in src.block_table:
            self.ref_counts[blk] += 1
        self.sequences[dst_id] = SequenceEntry(token_len=src.token_len, block_table=list(src.block_table))

    def append_token(self, seq_id: str, token_id: int) -> None:
        seq = self.sequences[seq_id]
        if seq.token_len % self.block_size == 0:
            new_blk = self._alloc_block()
            self.block_tokens[new_blk] = [token_id]
            seq.block_table.append(new_blk)
        else:
            tail_blk = seq.block_table[-1]
            if self.ref_counts[tail_blk] > 1:
                # CoW ONLY on the shared partially-filled tail block
                new_blk = self._alloc_block()
                self.block_tokens[new_blk] = list(self.block_tokens[tail_blk]) + [token_id]
                self._decref(tail_blk)
                seq.block_table[-1] = new_blk
            else:
                self.block_tokens[tail_blk].append(token_id)
        seq.token_len += 1

    def free_sequence(self, seq_id: str) -> None:
        seq = self.sequences.pop(seq_id, None)
        if seq:
            for blk in seq.block_table:
                self._decref(blk)

    def used_blocks(self) -> int:
        return sum(1 for rc in self.ref_counts if rc > 0)
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

namespace GenAI.Inference.PagedAttention;

public sealed class PagedKVAllocator
{
    private sealed class SeqEntry
    {
        public int TokenLen { get; set; }
        public List<int> BlockTable { get; } = new();
    }

    public int BlockSize { get; }
    private readonly Queue<int> _freeBlocks;
    private readonly int[] _refCounts;
    private readonly List<int>[] _blockTokens;
    private readonly Dictionary<string, SeqEntry> _sequences = new();

    public PagedKVAllocator(int numPhysicalBlocks, int blockSize = 16)
    {
        if (numPhysicalBlocks <= 0 || blockSize <= 0)
            throw new ArgumentOutOfRangeException(nameof(numPhysicalBlocks), "Pool and block sizes must be positive.");
        BlockSize = blockSize;
        _freeBlocks = new Queue<int>(Enumerable.Range(0, numPhysicalBlocks));
        _refCounts = new int[numPhysicalBlocks];
        _blockTokens = Enumerable.Range(0, numPhysicalBlocks).Select(_ => new List<int>()).ToArray();
    }

    private int AllocBlock()
    {
        if (_freeBlocks.Count == 0)
            throw new InvalidOperationException("KV OOM: physical block pool exhausted.");
        int blk = _freeBlocks.Dequeue();
        _refCounts[blk] = 1;
        _blockTokens[blk].Clear();
        return blk;
    }

    private void Decref(int blk)
    {
        _refCounts[blk]--;
        if (_refCounts[blk] == 0)
        {
            _blockTokens[blk].Clear();
            _freeBlocks.Enqueue(blk);
        }
    }

    public void AllocatePrompt(string seqId, IReadOnlyList<int> promptTokens)
    {
        if (promptTokens.Count == 0) throw new ArgumentException("Prompt cannot be empty.");
        var entry = new SeqEntry { TokenLen = promptTokens.Count };
        try
        {
            for (int i = 0; i < promptTokens.Count; i += BlockSize)
            {
                int blk = AllocBlock();
                int count = Math.Min(BlockSize, promptTokens.Count - i);
                for (int j = 0; j < count; j++) _blockTokens[blk].Add(promptTokens[i + j]);
                entry.BlockTable.Add(blk);
            }
            _sequences[seqId] = entry;
        }
        catch
        {
            foreach (int blk in entry.BlockTable) Decref(blk);
            throw;
        }
    }

    public void Fork(string srcId, string dstId)
    {
        var src = _sequences[srcId];
        var dst = new SeqEntry { TokenLen = src.TokenLen };
        foreach (int blk in src.BlockTable)
        {
            _refCounts[blk]++;
            dst.BlockTable.Add(blk);
        }
        _sequences[dstId] = dst;
    }

    public void AppendToken(string seqId, int tokenId)
    {
        var seq = _sequences[seqId];
        if (seq.TokenLen % BlockSize == 0)
        {
            int newBlk = AllocBlock();
            _blockTokens[newBlk].Add(tokenId);
            seq.BlockTable.Add(newBlk);
        }
        else
        {
            int tailBlk = seq.BlockTable[^1];
            if (_refCounts[tailBlk] > 1)
            {
                int newBlk = AllocBlock();
                _blockTokens[newBlk].AddRange(_blockTokens[tailBlk]);
                _blockTokens[newBlk].Add(tokenId);
                Decref(tailBlk);
                seq.BlockTable[^1] = newBlk;
            }
            else
            {
                _blockTokens[tailBlk].Add(tokenId);
            }
        }
        seq.TokenLen++;
    }

    public void FreeSequence(string seqId)
    {
        if (_sequences.Remove(seqId, out var seq))
        {
            foreach (int blk in seq.BlockTable) Decref(blk);
        }
    }

    public int UsedBlocks => _refCounts.Count(rc => rc > 0);
}
```

````

---

## 5. Practical Hands-On Verification CLI Workflows

Run these deterministic Python 3.13 verification scripts offline—no GPU hardware or external dependencies required.

### Workflow 1: Measure Contiguous vs. PagedAttention Fragmentation Across Block Sizes

Sweep `block_size` across `8, 16, 32, 64, 128` against contiguous `max_model_len = 4096` reservation over `16` illustrative variable-length sequences (`6,583` live tokens):

```bash
python -c '
import math
lengths = [45, 130, 512, 89, 1020, 310, 67, 740, 195, 410, 1520, 28, 330, 615, 92, 480]
max_model_len = 4096
live = sum(lengths)
contig_alloc = len(lengths) * max_model_len
print(f"Live tokens across {len(lengths)} sequences: {live:,}")
print(f"Contiguous Static (L_max={max_model_len}): alloc={contig_alloc:,} | waste={100*(contig_alloc-live)/contig_alloc:5.2f}%")
for blk_sz in [8, 16, 32, 64, 128]:
    alloc = sum(math.ceil(l / blk_sz) * blk_sz for l in lengths)
    internal_frag = alloc - live
    pct_waste = 100.0 * internal_frag / alloc
    total_blocks = alloc // blk_sz
    print(f"PagedAttention block_size={blk_sz:>3} | blocks={total_blocks:>4} | alloc={alloc:>5} | tail_waste={internal_frag:>4} tok ({pct_waste:5.2f}%)")
'
```

**Expected Output:**

```text
Live tokens across 16 sequences: 6,583
Contiguous Static (L_max=4096): alloc=65,536 | waste=89.96%
PagedAttention block_size=  8 | blocks= 830 | alloc= 6640 | tail_waste=  57 tok ( 0.86%)
PagedAttention block_size= 16 | blocks= 418 | alloc= 6688 | tail_waste= 105 tok ( 1.57%)
PagedAttention block_size= 32 | blocks= 213 | alloc= 6816 | tail_waste= 233 tok ( 3.42%)
PagedAttention block_size= 64 | blocks= 111 | alloc= 7104 | tail_waste= 521 tok ( 7.33%)
PagedAttention block_size=128 | blocks=  58 | alloc= 7424 | tail_waste= 841 tok (11.33%)
```

Observe how `block_size = 16` shrinks KV allocation from **`65,536` slots (`89.96%` waste) down to `6,688` slots (`1.57%` tail waste)**—within this uniform block pool.

### Workflow 2: Trace Copy-on-Write (`CoW`) Block Tables During `n=4` Parallel Sampling

Simulate a `10`-token prompt (`block_size = 4` -> blocks `0`, `1`, and partial tail block `2` holding `[109, 110]`) forked across `4` parallel completions (`beam_0..beam_3`), then execute `1` decode step per beam:

```bash
python -c '
class PagedKVPool:
    def __init__(self, num_phys_blocks, block_size=4):
        self.block_size = block_size
        self.free_blocks = list(range(num_phys_blocks))
        self.ref_count = {b: 0 for b in range(num_phys_blocks)}
        self.block_tokens = {b: [] for b in range(num_phys_blocks)}
        self.sequences = {}

    def allocate_prompt(self, seq_id, prompt_tokens):
        table = []
        for i in range(0, len(prompt_tokens), self.block_size):
            chunk = prompt_tokens[i:i + self.block_size]
            blk = self.free_blocks.pop(0)
            self.ref_count[blk] = 1
            self.block_tokens[blk] = list(chunk)
            table.append(blk)
        self.sequences[seq_id] = {"len": len(prompt_tokens), "table": table}

    def fork_sequence(self, src_id, dst_id):
        src = self.sequences[src_id]
        for blk in src["table"]:
            self.ref_count[blk] += 1
        self.sequences[dst_id] = {"len": src["len"], "table": list(src["table"])}

    def append_token(self, seq_id, token_id):
        seq = self.sequences[seq_id]
        table = seq["table"]
        if seq["len"] % self.block_size == 0:
            new_blk = self.free_blocks.pop(0)
            self.ref_count[new_blk] = 1
            self.block_tokens[new_blk] = [token_id]
            table.append(new_blk)
        else:
            tail_blk = table[-1]
            if self.ref_count[tail_blk] > 1:
                new_blk = self.free_blocks.pop(0)
                self.ref_count[new_blk] = 1
                self.block_tokens[new_blk] = list(self.block_tokens[tail_blk]) + [token_id]
                self.ref_count[tail_blk] -= 1
                table[-1] = new_blk
            else:
                self.block_tokens[tail_blk].append(token_id)
        seq["len"] += 1

    def used_blocks(self):
        return sum(1 for rc in self.ref_count.values() if rc > 0)

pool = PagedKVPool(num_phys_blocks=32, block_size=4)
prompt = [101, 102, 103, 104, 105, 106, 107, 108, 109, 110]
pool.allocate_prompt("beam_0", prompt)
for i in range(1, 4):
    pool.fork_sequence("beam_0", f"beam_{i}")

init_rc = [pool.ref_count[b] for b in pool.sequences["beam_0"]["table"]]
print(f"After 4x CoW fork (10-tok prompt): used_blocks={pool.used_blocks()} (vs 12 naive) | ref_counts={init_rc}")
for i in range(4):
    pool.append_token(f"beam_{i}", 900 + i)
print(f"After 1 decode step across 4 beams: used_blocks={pool.used_blocks()} (vs 12 naive)")
for i in range(4):
    tbl = pool.sequences[f"beam_{i}"]["table"]
    print(f"  beam_{i} block_table={tbl} | tail_tokens={pool.block_tokens[tbl[-1]]}")
'
```

**Expected Output:**

```text
After 4x CoW fork (10-tok prompt): used_blocks=3 (vs 12 naive) | ref_counts=[4, 4, 4]
After 1 decode step across 4 beams: used_blocks=6 (vs 12 naive)
  beam_0 block_table=[0, 1, 3] | tail_tokens=[109, 110, 900]
  beam_1 block_table=[0, 1, 4] | tail_tokens=[109, 110, 901]
  beam_2 block_table=[0, 1, 5] | tail_tokens=[109, 110, 902]
  beam_3 block_table=[0, 1, 2] | tail_tokens=[109, 110, 903]
```

Look closely at `beam_3`: when `beam_0..2` forked their tail blocks (`3, 4, 5`), `ref_count[2]` decremented down to `1`, allowing `beam_3` to write token `903` **directly into block `2` in-place**, while blocks `0` and `1` stay shared across all `4` beams (`6` physical blocks vs `12`!).

### Workflow 3: Compute GPU Block Arena Capacity & Automatic Prefix Caching Savings

Model total physical blocks on an `80 GiB H100` (`Llama-3-8B FP16`, `55.0 GiB` KV headroom) and measure VRAM savings when `100` concurrent users share a `2,048`-token system prompt under Automatic Prefix Caching (APC):

```bash
python -c '
kv_pool_gib = 55.0
block_size = 16
b_tok_8b = 131072
block_bytes = block_size * b_tok_8b
total_gpu_blocks = int((kv_pool_gib * (1024**3)) // block_bytes)
sys_prompt_tok = 2048
user_tok = 256
shared_blocks = sys_prompt_tok // block_size
unique_blocks = (user_tok + block_size - 1) // block_size
naive_blocks = 100 * (shared_blocks + unique_blocks)
apc_blocks = shared_blocks + 100 * unique_blocks
print(f"80 GiB H100 (Llama-3-8B FP16): block_bytes={block_bytes/(1024**2):.2f} MiB | total_gpu_blocks={total_gpu_blocks:,}")
print(f"100 users x (2048 sys + 256 user): without_APC={naive_blocks:,} blocks ({100*naive_blocks/total_gpu_blocks:5.1f}% KV) | with_APC={apc_blocks:,} blocks ({100*apc_blocks/total_gpu_blocks:5.1f}% KV)")
'
```

**Expected Output:**

```text
80 GiB H100 (Llama-3-8B FP16): block_bytes=2.00 MiB | total_gpu_blocks=28,160
100 users x (2048 sys + 256 user): without_APC=14,400 blocks ( 51.1% KV) | with_APC=1,728 blocks (  6.1% KV)
```

### Hands-On Exercises

1. **Test Exact Block-Boundary Alignment (`len = 12`):** Change `prompt` in Workflow 2 from `10` tokens to `12` tokens (`[101..112]`, an exact multiple of `block_size = 4`). Verify that `beam_0..beam_3` allocate fresh tail blocks `[3, 4, 5, 6]` with **zero CoW copying needed** because the previous tail block is already full and read-only!
2. **Trace Block Freeing & Reuse:** Extend Workflow 2 by freeing `beam_0`, `beam_1`, and `beam_2` after `append_token`. Check `pool.ref_count[0]` (`4 -> 1`), confirm blocks `0` and `1` stay alive for `beam_3`, and confirm freeing `beam_3` finally returns `0` and `1` to `free_blocks` (`used_blocks() == 0`).
3. **Separate prefix eligibility from actual hits.** In **Prefix**, compare ten matching positions with and without resident blocks. Then compare twelve matches. Use the [V1 prefix caching design](https://docs.vllm.ai/en/stable/design/prefix_caching/) to identify other inputs that could affect reuse.

### Independent challenge

A RAG service sends 1,800 static tokens and 500 variable tokens per request. A timestamp at zero-based position 14 changes on every request. With 16-token blocks, why might even the long static section fail to hit? Would moving the timestamp after the static tokens guarantee a 95% hit rate?

<details>
<summary>Check the denominator</summary>

A change inside the first block changes the prefix context for every following block. Where meaning permits, move the variable field after the common instructions and compare actual token IDs. At most 112 complete blocks of those 1,800 positions now qualify, or 1,792 tokens. Even if they are all resident, 1,792 / 2,300 is about 77.9% of the whole prompt. Report what you divide by and how the serving engine counts cache queries.

</details>

## 6. Troubleshooting under load

| Symptom | Check first | Try next |
| --- | --- | --- |
| A short request waits despite unused positions | Are those slots in another sequence's private tail? | Count allocatable blocks in the compatible pool. |
| A branch changes after a sibling writes | Compare the two tables before and after the write. | Check copy-on-write ordering and ownership counts. |
| Memory pressure persists after cancellation | Inspect active references, cached but evictable blocks and work still in flight. | Trace completion, cancellation and failed admission separately. |
| First tokens are slow | Separate queueing time, prompt computation and delivery. | Compare warm and cold prefixes under the same load. |
| Streams pause during a long prompt | Check decode gaps, the token budget and preemptions. | Compare prompt chunk sizes under the same traffic. |

In the [vLLM optimization guide](https://docs.vllm.ai/en/stable/configuration/optimization/), the V1 scheduler with chunked prefill prioritizes decode work and can use remaining tokens for prompt chunks. A token budget limits scheduled work. The KV pool limits stored history. Track both.

## 7. Operational checkpoints and interview practice

<details>
<summary>How much slack does a 500-position history have with 16-slot blocks?</summary>

It needs 32 blocks, so 512 − 500 = 12 slots are unused. The worst case is 15. A mean of 7.5 assumes uniformly distributed remainders across a population. It does not predict the slack of this request.

</details>

<details>
<summary>Four branches share 36 positions. How many blocks after one more write each?</summary>

With B = 16 the first two blocks are full and the third holds four positions. Under tail copy-on-write the first three writers need private tails and the last writer can use the original. Two full blocks and four tails give six physical blocks, compared with twelve if each branch had an independent copy.

</details>

<details>
<summary>What does a faster throughput curve mean for a passenger?</summary>

Compare systems at the same latency target in [Figure 12](https://arxiv.org/pdf/2309.06180#page=11). A higher sustainable request rate does not promise a proportional drop in response time. In **Latency**, the first token takes 400 ms. Four arrivals span only three subsequent gaps, averaging 66.67 ms. Track both, including tail percentiles and errors.

</details>

<details>
<summary>How would you test a new paged kernel?</summary>

Hold the logical inputs constant and shuffle physical placement. Compare outputs against a contiguous reference with unequal scores. Test a partial last block, exact boundaries, a single live position, and deliberately distinctive unused values. Check the address translation separately because a permutation of whole key-value pairs can leave an unmasked weighted sum unchanged.

</details>

## Further reading

- [Kwon et al., Efficient Memory Management for Large Language Model Serving with PagedAttention](https://arxiv.org/abs/2309.06180) covers block tables, sharing and the original experiments.
- [Figure 16](https://arxiv.org/pdf/2309.06180#page=12) compares one-shot and five-shot translation prefixes. Compare the workloads before applying the results to a different service.
- [FlashAttention and memory-efficient kernels](../../05-gpus-and-genai-hardware/08-flashattention-and-memory-efficient-kernels/README.md) shows how a kernel can combine tiles using a common normalization.

## Next

Continue the video series with [RAG from scratch](../../09-retrieval-augmented-generation/00-why-rag-exists/README.md). Which retrieved passages belong in a passenger's prompt, and which instructions can stay fixed?

For the serving track, continue to [Module 08 · Getting started with vLLM](../08-vllm-getting-started/README.md).
