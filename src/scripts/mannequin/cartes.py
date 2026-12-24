"""Repères anatomiques : coordonnées d'un point le long d'un bras ou d'une jambe."""
from lib import *
R2=2**-.5; DB=np.array([R2,-R2,0]); DH=np.array([R2,R2,0]); EP=np.array([.198,1.432,-.01])
HA=np.array([.095,.94,0]); GE=np.array([.1,.5,.005]); CH=np.array([.1,.085,0])
def normales(v,f):
    fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); N=np.zeros_like(v)
    for k in range(3): np.add.at(N,f[:,k],fn)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def bras(p):
    q=p-EP; return np.degrees(np.arctan2(q@DH,q[:,2])), q@DB, np.hypot(q@DH,q[:,2])
def jambe(p):
    y=p[:,1]; t=np.clip((.5-y)/.415,0,1); s=np.clip((.94-y)/.44,0,1)
    c=np.where((y>.5)[:,None],HA+s[:,None]*(GE-HA),GE+t[:,None]*(CH-GE)); q=p-c
    return np.degrees(np.arctan2(q[:,0],q[:,2])), y, np.hypot(q[:,0],q[:,2])
def diviser(v,f,*attrs):
    """Coupe chaque triangle en quatre ; les milieux suivent la courbure (tessellation de Phong)."""
    N=normales(v,f); e=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1)
    u,inv=np.unique(e[:,0].astype(np.int64)*len(v)+e[:,1],return_inverse=True); a,b=u//len(v),u%len(v)
    m=(v[a]+v[b])/2; pa=m-N[a]*np.sum((m-v[a])*N[a],1,keepdims=True); pb=m-N[b]*np.sum((m-v[b])*N[b],1,keepdims=True)
    m=.25*m+.75*(pa+pb)/2; n=len(v); t=len(f); A,B,C=inv[:t]+n,inv[t:2*t]+n,inv[2*t:]+n
    F=np.concatenate([np.c_[f[:,0],A,C],np.c_[f[:,1],B,A],np.c_[f[:,2],C,B],np.c_[A,B,C]])
    return (np.concatenate([v,m]),F,*[np.concatenate([q,(q[a]+q[b])/2]) for q in attrs])
def groupes(si,sw):
    n=[str(x) for x in np.load(S+"assets/rig.npz")["joint_names"]]
    g=np.array([1 if any(k in x for k in("uparm","lowarm","wrist","pinky","ring","middle","index","thumb")) else 2 if any(k in x for k in("upleg","lowleg","foot","talo","subt","transv","ball")) else 0 for x in n])
    return np.stack([(sw*(g[si]==k)).sum(1) for k in range(3)],1)
