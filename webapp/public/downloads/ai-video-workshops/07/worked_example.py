"""Worked calculation for Reinforcement learning from scratch. Run with Python 3."""
import math
def calculate(v):
    a, b = 2, 0
    return a+v*b+v*v*5
if __name__ == "__main__":
    for v in [0, 0.9, 1]:
        print("Discount", v, "=>", round(calculate(v), 4))
