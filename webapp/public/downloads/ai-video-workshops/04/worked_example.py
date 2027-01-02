"""Worked calculation for Image segmentation and U-Net. Run with Python 3."""
import math
def calculate(v):
    a, b = 40, 60
    return 2*v/(a+b)
if __name__ == "__main__":
    for v in [0, 30, 40]:
        print("Intersection", v, "=>", round(calculate(v), 4))
