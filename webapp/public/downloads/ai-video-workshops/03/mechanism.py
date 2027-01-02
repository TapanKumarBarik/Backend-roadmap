def iou(a,b):
    def area(r):return max(0,r[2]-r[0])*max(0,r[3]-r[1])
    inter=area([max(a[0],b[0]),max(a[1],b[1]),
                min(a[2],b[2]),min(a[3],b[3])])
    union=area(a)+area(b)-inter
    return inter/union if union else 0.0
def nms(boxes,threshold):
    # Each item is (score, class, xyxy).
    pending=sorted(boxes,reverse=True);keep=[]
    while pending:
        best=pending.pop(0);keep.append(best)
        pending=[b for b in pending if b[1]!=best[1] or iou(b[2],best[2])<=threshold]
    return keep
assert abs(iou((0,0,10,10),(4,0,14,10))-60/140)<1e-9
print(nms([(0.9,"box",(0,0,10,10)),(0.8,"box",(1,0,11,10))],0.5))
