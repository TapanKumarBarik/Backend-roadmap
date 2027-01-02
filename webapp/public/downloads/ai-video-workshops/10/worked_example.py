"""Worked calculation for Diffusion Transformers explained. Run with Python 3."""
import math
def calculate(v):
    a, b = 0, 0
    return (64/(2**v))**2
if __name__ == "__main__":
    for v in [0, 1, 6]:
        print("Patch width exponent", v, "=>", round(calculate(v), 4))
