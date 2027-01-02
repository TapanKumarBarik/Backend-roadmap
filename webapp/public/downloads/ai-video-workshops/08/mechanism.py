def surrogate(ratio,advantage,epsilon=0.2):
    clipped=max(1-epsilon,min(1+epsilon,ratio))
    return min(ratio*advantage,clipped*advantage)
assert abs(surrogate(1.25,2)-2.4)<1e-9
assert surrogate(1.25,-2)==-2.5
for advantage in (2,-2):
    print("Advantage",advantage,"objective",surrogate(1.25,advantage))
