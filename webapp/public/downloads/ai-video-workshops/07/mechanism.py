def td_update(value,reward,next_value,gamma,rate,terminated=False):
    target=reward if terminated else reward+gamma*next_value
    return value+rate*(target-value)
def returns(rewards,gamma):
    g=0;out=[]
    for r in reversed(rewards):
        g=r+gamma*g;out.append(g)
    return list(reversed(out))
assert abs(returns([2,0,5],0.9)[0]-6.05)<1e-9
print("Updated value",td_update(3,1,4,0.9,0.1))
