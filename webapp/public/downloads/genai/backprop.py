"""Backpropagation by Hand. Run python backprop.py. No extra packages."""
from math import isclose
import json,sys

START=[1.,1.,-1.,1.,2.,2.,-1.]
A=(2,1,3,5)
B=(3,1,6,4)
C=(1,2,5,2)
QUIZ=(1,2,2,4)
NAMES='w u b a c d f'.split()

def trace(params=START,row=A,drop_coffee=False):
    w,u,b,a,c,d,f=params
    x,s,coffee,food=row
    z=w*x+u*s+b
    h=max(0.0,z)
    p,q=a*h+c,d*h+f
    r,k=p-coffee,q-food
    loss=(r*r+k*k)/2
    dh=a*r+d*k
    if drop_coffee:  # optional broken backward pass for the comparison
        dh=d*k
    dz=dh if z>0 else 0.0
    shared=[dz*x,dz*s,dz]
    drinks=[r*h,r]
    kitchen=[k*h,k]
    grad=shared+drinks+kitchen
    return dict(z=z,h=h,p=p,q=q,r=r,k=k,loss=loss,dh=dh,dz=dz,grad=grad)

def step(params,grad,rate=.01):
    return [value-rate*g for value,g in zip(params,grad)]

def numerical(params=START,row=A,eps=1e-5):
    grads=[]
    for i in range(len(params)):
        lo,hi=params.copy(),params.copy()
        lo[i]-=eps
        hi[i]+=eps
        grads.append((trace(hi,row)['loss']-trace(lo,row)['loss'])/(2*eps))
    return grads

def batch(params,rows=(A,B)):
    result=[trace(params,row) for row in rows]
    n=len(rows)
    loss=sum(r['loss'] for r in result)/n
    grad=[sum(g)/n for g in zip(*(r['grad'] for r in result))]
    return loss,grad

def train(steps=200,rate=.01):
    params=START.copy()
    history=[]
    for t in range(steps+1):
        loss,grad=batch(params)
        history.append([t,loss,trace(params,C)['loss']])
        if t<steps:
            params=step(params,grad,rate)
    return history

def verify():
    assert trace()['grad']==[-6,-3,-3,2,1,-4,-2]
    for params in (START,[1,1,-4,1,2,2,-1],[.9,1.6,-.7,1.8,.1,-1.2,.4]):
        for row in [A,B,C,QUIZ]:
            if abs(trace(params,row)['z'])<1e-4:continue
            for actual,expected in zip(trace(params,row)['grad'],numerical(params,row)):
                assert isclose(actual,expected,abs_tol=1e-7)
    assert trace(START,QUIZ)['grad']==[0,0,0,4,2,-2,-1]
    assert batch(START)[1][:3]==[-1.5,-1,-1]
    assert isclose(train()[-1][-1],4.976878532452642)

if __name__=='__main__':
    verify()
    if '--json' in sys.argv:
        print(json.dumps([trace(),numerical(),train()]))
        sys.exit()
    r=trace()
    print('Predictions',r['p'],r['q'],'loss',r['loss'])
    print('Gradients',r['grad'])
    print('Parameter   by hand      numerical      dropped coffee path')
    for name,g,n,bug in zip(NAMES,r['grad'],numerical(),trace(drop_coffee=True)['grad']):
        print(f'{name:8} {g:10.5f} {n:14.5f} {bug:16.5f}')
    for rate in (.01,.05,.1):
        updated=step(START,r['grad'],rate)
        print('Rate',rate,'loss',trace(updated)['loss'])
    print('Step       Mean A/B        Order C')
    for t,l,c in train():
        if t in (0,1,10,50,100,200):print(f'{t:4} {l:15.6f} {c:14.6f}')
    print('Final challenge',trace(START,QUIZ))
