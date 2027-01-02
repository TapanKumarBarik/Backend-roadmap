"""Worked calculation for RLHF and DPO explained. Run with Python 3."""
import math
def calculate(v):
    a, b = 1, 0
    return math.log1p(math.exp(-v*a))
if __name__ == "__main__":
    for v in [0.01, 0.1, 1]:
        print("Beta", v, "=>", round(calculate(v), 4))
