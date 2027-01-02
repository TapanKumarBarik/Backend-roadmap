import math
def dpo_loss(chosen,rejected,ref_chosen,ref_rejected,beta=0.1):
    z=beta*((chosen-ref_chosen)-(rejected-ref_rejected))
    return max(-z,0)+math.log1p(math.exp(-abs(z)))
loss=dpo_loss(-2,-4,-3,-4)
assert 0.64<loss<0.65
print("DPO loss",loss)
