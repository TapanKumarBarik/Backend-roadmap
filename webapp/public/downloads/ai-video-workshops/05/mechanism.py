def transform(point,scale,pad=(0,0)):
    if scale<=0:raise ValueError("positive scale required")
    return tuple(scale*x+p for x,p in zip(point,pad))
def restore(point,scale,pad=(0,0)):
    if scale<=0:raise ValueError("positive scale required")
    return tuple((x-p)/scale for x,p in zip(point,pad))
p=(100,50)
q=transform(p,2.5,(0,20))
assert restore(q,2.5,(0,20))==p
print("Original",p,"Model coordinates",q)
