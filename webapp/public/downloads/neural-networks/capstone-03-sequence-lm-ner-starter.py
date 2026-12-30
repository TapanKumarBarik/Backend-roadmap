"""Capstone 03 Starter: Character-Level LM & BiLSTM-CRF Sequence Tagger.

Build two sequence systems in PyTorch:
  1. CharAutoregressiveLM with Truncated BPTT (.detach() + clip_grad_norm_)
     and Temperature / Top-k / Top-p (Nucleus) sampling.
  2. BiLSTMCRF with log-space forward partition loss and O(T * K^2) Viterbi
     decoding enforcing valid BIO transitions.

Dependencies:
    - numpy (required)
    - torch (required)

Compute:
    CPU-only for smoke tests and small-corpus training.

Run:
    python capstone-03-sequence-lm-ner-starter.py
"""

from __future__ import annotations

import math
from typing import Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn

SEED = 42
BIO_TAGS = ["O", "B-PER", "I-PER", "B-ORG", "I-ORG"]
TAG_TO_ID: Dict[str, int] = {tag: idx for idx, tag in enumerate(BIO_TAGS)}


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


class CharAutoregressiveLM(nn.Module):
    """Multi-layer LSTM character language model."""

    def __init__(self, vocab_size: int, emb_dim: int = 32, hidden_dim: int = 64) -> None:
        super().__init__()
        self.emb = nn.Embedding(vocab_size, emb_dim)
        self.lstm = nn.LSTM(emb_dim, hidden_dim, batch_first=True)
        self.head = nn.Linear(hidden_dim, vocab_size)

    def forward(
        self, x: torch.Tensor, state: Tuple[torch.Tensor, torch.Tensor] | None = None
    ) -> Tuple[torch.Tensor, Tuple[torch.Tensor, torch.Tensor]]:
        out, next_state = self.lstm(self.emb(x), state)
        return self.head(out), next_state


def sample_next_token(
    logits: torch.Tensor,
    temperature: float = 0.8,
    top_k: int = 0,
    top_p: float = 0.9,
) -> int:
    """Apply temperature scaling, optional Top-k, and Top-p nucleus filtering."""
    # TODO: Implement temperature, Top-k, and Top-p nucleus truncation.
    scaled = logits / max(temperature, 1e-5)
    if top_k > 0:
        k = min(top_k, scaled.size(-1))
        thresh = torch.topk(scaled, k).values[-1]
        scaled = torch.where(scaled < thresh, torch.full_like(scaled, -float("inf")), scaled)

    probs = torch.softmax(scaled, dim=-1)
    if 0.0 < top_p < 1.0:
        sorted_probs, sorted_idx = torch.sort(probs, descending=True)
        cum = torch.cumsum(sorted_probs, dim=-1)
        remove = cum - sorted_probs >= top_p
        sorted_probs = torch.where(remove, torch.zeros_like(sorted_probs), sorted_probs)
        sorted_probs = sorted_probs / sorted_probs.sum()
        chosen = int(torch.multinomial(sorted_probs, 1).item())
        return int(sorted_idx[chosen].item())
    return int(torch.multinomial(probs, 1).item())


class BiLSTMCRF(nn.Module):
    """BiLSTM emission encoder paired with a BIO-constrained transition matrix."""

    def __init__(self, vocab_size: int, num_tags: int, emb_dim: int = 32, hidden_dim: int = 32) -> None:
        super().__init__()
        self.num_tags = num_tags
        self.emb = nn.Embedding(vocab_size, emb_dim)
        self.bilstm = nn.LSTM(emb_dim, hidden_dim, bidirectional=True, batch_first=True)
        self.emit = nn.Linear(hidden_dim * 2, num_tags)
        self.transitions = nn.Parameter(torch.zeros(num_tags, num_tags))
        self.start_scores = nn.Parameter(torch.zeros(num_tags))
        self._apply_bio_constraints()

    def _apply_bio_constraints(self) -> None:
        """Mask structurally illegal BIO transitions to -1e4."""
        with torch.no_grad():
            self.start_scores[TAG_TO_ID["I-PER"]] = -1e4
            self.start_scores[TAG_TO_ID["I-ORG"]] = -1e4
            # O -> I-* and cross-type B/I jumps are illegal.
            for src in ("O", "B-ORG", "I-ORG"):
                self.transitions[TAG_TO_ID[src], TAG_TO_ID["I-PER"]] = -1e4
            for src in ("O", "B-PER", "I-PER"):
                self.transitions[TAG_TO_ID[src], TAG_TO_ID["I-ORG"]] = -1e4

    def forward_emissions(self, tokens: torch.Tensor) -> torch.Tensor:
        h, _ = self.bilstm(self.emb(tokens))
        return self.emit(h)

    def viterbi_decode(self, emissions: torch.Tensor) -> List[int]:
        """Decode highest-scoring valid BIO sequence for a single sentence (T, K)."""
        # TODO: Complete full log-space CRF forward partition training loss as well.
        T, K = emissions.shape
        viterbi = self.start_scores + emissions[0]
        backpointers: List[torch.Tensor] = []

        for t in range(1, T):
            scores_t = viterbi.unsqueeze(1) + self.transitions
            best_prev_scores, best_prev_ids = scores_t.max(dim=0)
            viterbi = best_prev_scores + emissions[t]
            backpointers.append(best_prev_ids)

        best_last = int(torch.argmax(viterbi).item())
        path = [best_last]
        for bp in reversed(backpointers):
            best_last = int(bp[best_last].item())
            path.append(best_last)
        path.reverse()
        return path


def count_illegal_bio_transitions(tag_ids: List[int]) -> int:
    """Count illegal BIO transitions in a predicted tag sequence."""
    illegal = 0
    for idx, tid in enumerate(tag_ids):
        tag = BIO_TAGS[tid]
        if idx == 0 and tag.startswith("I-"):
            illegal += 1
        elif idx > 0 and tag.startswith("I-"):
            prev_tag = BIO_TAGS[tag_ids[idx - 1]]
            ent = tag[2:]
            if prev_tag not in (f"B-{ent}", f"I-{ent}"):
                illegal += 1
    return illegal


def main() -> None:
    set_seed(SEED)
    corpus = "neural networks learn structure from sequence data. " * 12
    chars = sorted(set(corpus))
    c2i = {c: i for i, c in enumerate(chars)}
    ids = torch.tensor([c2i[c] for c in corpus], dtype=torch.long)

    # 1. Char-LM smoke test with Truncated BPTT + Perplexity check
    lm = CharAutoregressiveLM(vocab_size=len(chars))
    opt = torch.optim.AdamW(lm.parameters(), lr=3e-3)
    ce = nn.CrossEntropyLoss()
    state = None
    chunk = 32
    last_loss = 0.0
    for start in range(0, len(ids) - chunk - 1, chunk):
        xb = ids[start : start + chunk].unsqueeze(0)
        yb = ids[start + 1 : start + chunk + 1].unsqueeze(0)
        if state is not None:
            state = tuple(s.detach() for s in state)
        opt.zero_grad()
        logits, state = lm(xb, state)
        loss = ce(logits.view(-1, len(chars)), yb.view(-1))
        loss.backward()
        torch.nn.utils.clip_grad_norm_(lm.parameters(), 1.0)
        opt.step()
        last_loss = float(loss.item())

    ppl = math.exp(last_loss)
    next_tok = sample_next_token(logits[0, -1].detach(), temperature=0.8, top_p=0.9)
    assert math.isfinite(ppl) and ppl > 1.0
    assert 0 <= next_tok < len(chars)

    # 2. BiLSTM-CRF Viterbi BIO grammar check
    tagger = BiLSTMCRF(vocab_size=50, num_tags=len(BIO_TAGS))
    sample_tokens = torch.randint(0, 50, (1, 10))
    with torch.inference_mode():
        emissions = tagger.forward_emissions(sample_tokens)[0]
        path = tagger.viterbi_decode(emissions)
    illegal = count_illegal_bio_transitions(path)
    assert illegal == 0, f"Found {illegal} illegal BIO transitions: {[BIO_TAGS[i] for i in path]}"
    print(f"[PASS] Char-LM PPL={ppl:.2f}, next_char={chars[next_tok]!r}, Viterbi illegal BIO={illegal}")


if __name__ == "__main__":
    main()
