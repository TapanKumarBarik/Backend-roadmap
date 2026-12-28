"""Run python neural.py for the two-sensor experiments. Only Python 3 is needed."""
from math import exp, log1p
import sys, json

rows = [(0,0,0), (0,1,1), (1,0,1), (1,1,0)]

def forward(w,v,c,x,y):
    h = [max(0,a*x+b*y+d) for a,b,d in w]
    z = c + sum(t*u for t,u in zip(h,v))
    return h,z,1/(1+exp(-z))

def bce(z,target):
    return max(0,z)-target*z+log1p(exp(-abs(z)))

def fit(steps=600,rate=.2,seed=7,dead=False):
    state=seed
    def rand():
        nonlocal state
        state=(1664525*state+1013904223)&0xffffffff
        return state/2147483648-1
    w=[[rand(),rand(),-3 if dead else .1] for _ in range(4)]
    v=[rand() for _ in w]
    c=0
    history=[]
    for t in range(steps+1):
        dw=[[0.,0.,0.] for _ in w]
        dv=[0.]*len(w)
        dc=loss=0.
        probs=[]
        for x,y,target in rows:
            h,z,p=forward(w,v,c,x,y)
            probs.append(p)
            loss+=bce(z,target)/len(rows)
            e=(p-target)/len(rows)
            dc+=e
            for j in range(len(w)):
                dv[j]+=e*h[j]
                g=e*v[j] if h[j]>0 else 0
                dw[j][0]+=g*x
                dw[j][1]+=g*y
                dw[j][2]+=g
        history.append(dict(t=t,w=w,v=v,c=c,loss=loss,probs=probs))
        if t==steps:break
        w=[[u-rate*g for u,g in zip(row,dr)] for row,dr in zip(w,dw)]
        v=[u-rate*g for u,g in zip(v,dv)]
        c-=rate*dc
    return history

def predict(model,x,y):
    return forward(model['w'],model['v'],model['c'],x,y)[2]

def gradient_check():
    def run(weight):
        return forward([[weight,-1,0],[-1,1,0]],[6,6],-3,.8,.2)
    eps=.0001
    analytic=(run(1)[2]-1)*6*.8
    numeric=(bce(run(1+eps)[1],1)-bce(run(1-eps)[1],1))/(2*eps)
    assert abs(analytic-numeric)<1e-6
    return analytic,numeric

def one_step():
    w=[.2,-.3,-.2]
    x=[1,0,1]
    score=lambda a:sum(u*v for u,v in zip(a,x))
    e=1/(1+exp(-score(w)))-1
    new=[u-.2*e*v for u,v in zip(w,x)]
    return w,bce(score(w),1),new,bce(score(new),1)

if __name__=='__main__':
    runs=[fit(),fit(seed=1),fit(dead=True)]
    if '--json' in sys.argv:
        print(json.dumps([r[-1] for r in runs]))
    else:
        print('One update (parameters, loss, new parameters, new loss)',one_step())
        print('Gradient (analytic, numerical)',gradient_check())
        for label,r in zip(('Seed 7','Seed 1','Closed gates'),runs):
            print(label,'  step     loss    probabilities (00, 01, 10, 11)')
            for t in [0,1,10,100,300,600]:
                print(f"{t:5}  {r[t]['loss']:.6f}",*[round(p,4) for p in r[t]['probs']])
            print('Center',predict(r[-1],.5,.5))
