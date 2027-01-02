def patchify(grid,p):
    h=len(grid);w=len(grid[0])
    if p<1 or h%p or w%p:raise ValueError("patch must divide grid")
    return [[grid[y+r][x+c] for r in range(p) for c in range(p)]
            for y in range(0,h,p) for x in range(0,w,p)]
grid=[[y*4+x for x in range(4)] for y in range(4)]
patches=patchify(grid,2)
assert patches[0]==[0,1,4,5] and len(patches)==4
print("Row-major patches",patches,"attention pairs",len(patches)**2)
