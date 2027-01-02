"""Worked calculation for Contrastive learning and CLIP. Run with Python 3."""
import math
def calculate(v):
    a, b = 0.9, 0.1
    return 1 / (1 + math.exp(-(a-b)/v))
if __name__ == "__main__":
    for v in [0.1, 1, 2]:
        print("Temperature", v, "=>", round(calculate(v), 4))
