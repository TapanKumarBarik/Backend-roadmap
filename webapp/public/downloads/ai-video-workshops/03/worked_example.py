"""Worked calculation for Object detection from scratch. Run with Python 3."""
import math
def calculate(v):
    a, b = 0, 0
    return max(0,10-v)/(20-max(0,10-v))
if __name__ == "__main__":
    for v in [0, 4, 14]:
        print("Horizontal offset", v, "=>", round(calculate(v), 4))
