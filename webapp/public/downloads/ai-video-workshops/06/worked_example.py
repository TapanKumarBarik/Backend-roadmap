"""Worked calculation for Multimodal vision language models. Run with Python 3."""
import math
def calculate(v):
    a, b = 0, 100
    return v+b
if __name__ == "__main__":
    for v in [0, 400, 2048]:
        print("Image tokens", v, "=>", round(calculate(v), 4))
