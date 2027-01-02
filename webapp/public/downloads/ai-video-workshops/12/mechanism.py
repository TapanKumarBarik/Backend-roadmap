"""A tiny Vision Transformer forward pass. Requires NumPy.

Weights are random and untrained. The logits illustrate shapes, not predictions.
Images use HWC layout and patches are flattened in row-major HWC order.
"""
import numpy as np

def patchify(image, p):
    h, w, c = image.shape
    if p < 1 or h % p or w % p:
        raise ValueError("Image height and width must be divisible by patch size")
    return image.reshape(h//p,p,w//p,p,c).transpose(0,2,1,3,4).reshape(-1,p*p*c)

def norm(x):
    return (x-x.mean(axis=-1,keepdims=True))/np.sqrt(x.var(axis=-1,keepdims=True)+1e-6)

def softmax(x):
    e=np.exp(x-x.max(axis=-1,keepdims=True))
    return e/e.sum(axis=-1,keepdims=True)

def forward(image, p=2, width=8, heads=2, classes=3, layers=2, seed=7):
    if width % heads:
        raise ValueError("Model width must be divisible by the number of heads")
    rng=np.random.default_rng(seed)
    def weight(a,b):
        return rng.normal(0,1/np.sqrt(a),size=(a,b))
    patches=patchify(image,p)
    tokens=patches @ weight(patches.shape[1],width)
    tokens=np.concatenate([rng.normal(0,.02,(1,width)),tokens],axis=0)
    tokens+=rng.normal(0,.02,tokens.shape)
    shapes={"patches":patches.shape,"tokens":tokens.shape}
    n=len(tokens);d=width//heads
    for _ in range(layers):
        u=norm(tokens)
        q,k,v=[(u @ weight(width,width)).reshape(n,heads,d).transpose(1,0,2)
               for _ in range(3)]
        attention=softmax(q @ k.transpose(0,2,1)/np.sqrt(d))
        mixed=(attention @ v).transpose(1,0,2).reshape(n,width)
        tokens=tokens+mixed @ weight(width,width)
        u=norm(tokens) @ weight(width,2*width)
        # Tanh approximation to GELU.
        u=.5*u*(1+np.tanh(np.sqrt(2/np.pi)*(u+.044715*u**3)))
        tokens=tokens+u @ weight(2*width,width)
    logits=norm(tokens)[0] @ weight(width,classes)
    return logits,attention,shapes

if __name__=="__main__":
    image=np.arange(1,17,dtype=float).reshape(4,4,1)/16
    patches=patchify(image,2)
    assert np.allclose(patches[0]*16,[1,2,5,6])
    logits,attention,shapes=forward(image)
    assert logits.shape==(3,) and attention.shape==(2,5,5)
    assert np.allclose(attention.sum(axis=-1),1)
    print("Patch vectors before projection:",(patches*16).astype(int),sep="\n")
    print("Shapes:",shapes)
    print("Last layer, head 0, class attention:",attention[0,0].round(3))
    print("Untrained logits:",logits.round(3))
