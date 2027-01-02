"""Worked calculation for Policy gradients and PPO. Run with Python 3."""
import math
def calculate(v):
    a, b = 2, 0
    return min(v*a,max(0.8,min(1.2,v))*a)
if __name__ == "__main__":
    for v in [0.5, 1.25, 1.5]:
        print("Probability ratio", v, "=>", round(calculate(v), 4))
