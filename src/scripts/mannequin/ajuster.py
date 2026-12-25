"""Met le corps MHR dans la pose de repos et aux longueurs d'os de squelette.ts."""
from lib import *
N=lambda v:v/np.linalg.norm(v)
def base(axe,ref):
    y=N(np.array(axe,float)); x=N(np.array(ref,float)-y*np.dot(ref,y)); return np.stack([x,y,np.cross(x,y)],1)
n,P,T,Q,rig=squelette(); I={k:i for i,k in enumerate(n)}
R2=2**-.5; DB=np.array([R2,-R2,0]); Z=np.array([0,0,1.])
EP=np.array([.198,1.432,-.01]); CO=EP+.29*DB; PO=CO+.26*DB
HA=np.array([.095,.94,0]); GE=np.array([.1,.5,.005]); CH=np.array([.1,.085,0]); AV=np.array([.004,-.07,.13])
def aff(ps,Bs,pt,Bt,s):
    A=Bt@np.diag(s)@Bs.T; return np.c_[A,pt-A@ps]
M={}
t=lambda k:T[I[k]]
# tronc
def tronc(k,sx,sz,dz,sy=.964): M[k]=np.c_[np.diag([sx,sy,sz]),[0,.96-.924*sy,dz]]
tronc("root",1.05,1.02,-.004); tronc("c_spine0",1.05,1.02,-.002); tronc("c_spine1",1.03,1.0,.004); tronc("c_spine2",1.05,1.02,.010); tronc("c_spine3",1.09,1.05,.014)
yn=lambda y:.96+(y-.924)*.964
M["c_neck"]=np.c_[np.diag([1.08,1.0,1.06]),[0,yn(T[I["c_neck"]][1])-t("c_neck")[1],.008]]
M["c_head"]=np.c_[np.eye(3)*1.02,[0,yn(t("c_head")[1])-1.02*t("c_head")[1],.0]]
M["l_clavicle"]=np.c_[np.diag([1.1,.98,1.05]),EP-np.diag([1.1,.98,1.05])@t("l_uparm")]
# bras
u,l,w=t("l_uparm"),t("l_lowarm"),t("l_wrist"); g=1.07
fl=N(l-u); pl=(w-l)-fl*np.dot(w-l,fl)          # sens de flexion du coude
main=t("l_middle1")-w; pouce=t("l_index1")-t("l_pinky1")
Bt=base(DB,Z)
M["l_uparm"]=aff(u,base(l-u,pl),EP,Bt,[g,.29/np.linalg.norm(l-u),g])
Bb=base(w-l,-(l-u)+0*pl) # au coude, le plan de flexion : -bras est du cote flechi
Bc=base(w-l,pouce)
sl=[1.05,.26/np.linalg.norm(w-l),1.05]
# avant-bras : raccord progressif entre plan du coude et pouce
def interp(k):
    a=Bb[:,0]*(1-k)+Bc[:,0]*k; return base(w-l,a)
for k,nom in enumerate(["l_lowarm","l_lowarm_twist1_proc","l_lowarm_twist2_proc","l_lowarm_twist3_proc","l_lowarm_twist4_proc"]): M[nom]=aff(l,interp(k/4),CO,Bt,sl)
M["l_wrist_twist"]=aff(w,Bc,PO,Bt,sl); H=1.04
M["l_wrist"]=aff(w,base(main,pouce),PO,Bt,[H,H,H])
# jambes
h,k_,f_,b_=t("l_upleg"),t("l_lowleg"),t("l_foot"),t("l_ball"); av=b_-f_
M["l_upleg"]=aff(h,base(k_-h,av),HA,base(GE-HA,Z),[1.07,np.linalg.norm(GE-HA)/np.linalg.norm(k_-h),1.07])
M["l_lowleg"]=aff(k_,base(f_-k_,av),GE,base(CH-GE,Z),[1.05,np.linalg.norm(CH-GE)/np.linalg.norm(f_-k_),1.05])
piedS=base([0,1,0],[av[0],0,av[2]]); piedT=base([0,1,0],[AV[0],0,AV[2]])
M["l_foot"]=aff(f_,piedS,CH,piedT,[1.0,1.1,1.0])
def source(k):
    while k not in M: k=n[P[I[k]]]
    return M[k]
mir=np.diag([-1,1,1.])
A=np.zeros((len(n),3,4))
for i,k in enumerate(n):
    if k.startswith("r_"):
        q=source("l_"+k[2:]); A[i]=np.c_[mir@q[:,:3]@mir,mir@q[:,3]]
    elif k=="body_world": A[i]=M["root"]
    elif k.startswith("l_") or k.startswith("c_"): A[i]=source(k)
    else: A[i]=M["root"]
def appliquer(v,si,sw):
    W=sw/sw.sum(1,keepdims=True); G=np.einsum("vk,vkij->vij",W,A[si]); return np.einsum("vij,vj->vi",G[:,:,:3],v)+G[:,:,3]
ID={0:-1.0,1:-1.5,2:-2.4}
def corps(lod):
    b,f,si,sw=lire(lod,"base_shape","faces","skin_indices","skin_weights"); sv=lire(lod,"shape_vectors")[0]
    v=b.astype(float)
    for i,c in ID.items(): v=v+c*sv[i]
    return appliquer(v/100,si,sw),f,si,sw,v/100
J=np.array([A[i][:,:3]@T[i]+A[i][:,3] for i in range(len(n))])
if __name__=="__main__":
    for lod in (1,0):
        v,f,si,sw,_=corps(lod); np.savez(S+f"r{lod}.npz",v=v,f=f,si=si,sw=sw,J=J); print(lod,v.min(0).round(3),v.max(0).round(3))
