def correlate(image,kernel,stride=1):
    h,w=len(image),len(image[0]);kh,kw=len(kernel),len(kernel[0])
    if stride<1 or kh>h or kw>w: raise ValueError("invalid shape")
    return [[sum(image[y+r][x+c]*kernel[r][c]
                 for r in range(kh) for c in range(kw))
             for x in range(0,w-kw+1,stride)]
            for y in range(0,h-kh+1,stride)]
image=[[1,2,3],[4,5,6],[7,8,9]]
kernel=[[1,0],[0,-1]]
out=correlate(image,kernel)
assert out==[[-4,-4],[-4,-4]]
print("Cross correlation",out)
