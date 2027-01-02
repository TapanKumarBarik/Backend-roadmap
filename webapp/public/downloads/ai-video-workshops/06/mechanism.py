def crop_to_image(point,origin,scale=1):
    if scale<=0:raise ValueError("positive scale required")
    return tuple(x/scale+o for x,o in zip(point,origin))
def chart_answer(values,labels):
    if not values or len(values)!=len(labels):raise ValueError("invalid chart")
    k=max(range(len(values)),key=values.__getitem__)
    return labels[k],values[k]
assert crop_to_image((10,20),(100,200))==(110,220)
print(chart_answer([12,18,15],["Q1","Q2","Q3"]))
