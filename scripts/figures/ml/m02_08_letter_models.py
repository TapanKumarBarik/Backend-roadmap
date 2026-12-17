"""Writes webapp/src/lib/play/ml/letterModels.js: the letter models of the text lab of Module 02.08, fitted exactly as in the lesson's language program
(first 60% of four public-domain books from Project Gutenberg, 27 symbols, add-one smoothing). Needs network access. Run once:

    python scripts/figures/ml/m02_08_letter_models.py
"""
import re
import unicodedata
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BOOKS = {"English": (11, "Alice's Adventures in Wonderland"), "German": (22367, "Die Verwandlung"),
         "French": (800, "Le tour du monde en quatre-vingts jours"), "Spanish": (2000, "Don Quijote")}
SYMBOLS = " abcdefghijklmnopqrstuvwxyz"


def load(book_id):
    raw = urllib.request.urlopen(f"https://www.gutenberg.org/cache/epub/{book_id}/pg{book_id}.txt").read().decode("utf-8")
    body = raw.split("*** START OF", 1)[1].split("\n", 1)[1].split("*** END OF", 1)[0]
    folded = "".join(c for c in unicodedata.normalize("NFKD", body.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]+", " ", folded).strip()


lines = ["// Letter models (probability of each of the 27 symbols: a space, then a to z) fitted on the first 60% of four Project Gutenberg books.",
         "// Written by scripts/figures/ml/m02_08_letter_models.py: do not edit by hand.",
         f"export const SYMBOLS = {SYMBOLS!r};", "export const LETTER_MODELS = {"]
for name, (book_id, title) in BOOKS.items():
    text = load(book_id)
    train = text[: int(0.6 * len(text))]
    counts = Counter(train)
    total = len(train) + len(SYMBOLS)
    probs = [(counts[s] + 1) / total for s in SYMBOLS]
    lines.append(f"  // {title} (Gutenberg #{book_id}), {len(train):,} characters")
    lines.append(f"  {name}: [{', '.join(f'{p:.6f}' for p in probs)}],")
lines.append("};")
(ROOT / "webapp/src/lib/play/ml/letterModels.js").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
print("wrote letterModels.js")
