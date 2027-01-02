import math
def normalize(v):
    norm = math.sqrt(sum(x*x for x in v))
    if not norm: raise ValueError("zero vector")
    return [x/norm for x in v]
def similarity(a,b):
    if len(a)!=len(b): raise ValueError("dimension mismatch")
    return sum(x*y for x,y in zip(normalize(a),normalize(b)))
def cross_entropy(row,target,scale=1):
    z=[scale*x for x in row]; m=max(z)
    return math.log(sum(math.exp(x-m) for x in z))+m-z[target]
images=[[1,0],[0,1]]
texts=[[0.9,0.1],[0.1,0.9]]
scores=[[similarity(i,t) for t in texts] for i in images]
loss=sum(cross_entropy(scores[i],i) + cross_entropy([r[i] for r in scores],i)
         for i in range(2))/4
assert scores[0][0]>scores[0][1]
print("Similarity matrix",scores,"symmetric loss",loss)
