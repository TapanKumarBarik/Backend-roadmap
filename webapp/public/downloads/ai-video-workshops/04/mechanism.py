def overlap(pred,truth):
    if len(pred)!=len(truth):raise ValueError("shape mismatch")
    p=sum(bool(x) for x in pred);t=sum(bool(x) for x in truth)
    inter=sum(bool(x) and bool(y) for x,y in zip(pred,truth))
    union=p+t-inter
    return (2*inter/(p+t) if p+t else 1.0,
            inter/union if union else 1.0)
dice,iou=overlap([1,1,0,1],[1,0,0,1])
assert dice==0.8 and iou==2/3
print("Dice",dice,"IoU",iou)
