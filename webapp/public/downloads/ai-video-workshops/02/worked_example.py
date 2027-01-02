"""Worked calculation for Convolutional neural networks from scratch. Run with Python 3."""
import math
def calculate(v):
    a, b = 32, 1
    return math.floor((a+2*b-3)/v)+1
if __name__ == "__main__":
    for v in [1, 1, 4]:
        print("Stride", v, "=>", round(calculate(v), 4))
