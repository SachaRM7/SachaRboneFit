"""Carte des muscles : R = zone la plus proche, V = distance au bord (128 : le bord, au-delà : dedans)."""
from relief import *
from PIL import Image
ZONES="pectoraux dorsaux haut_dos lombaires epaules deltoide_posterieur biceps triceps avant_bras quadriceps ischios fessiers adducteurs mollets core cou tibial".split()
C=np.load(S+"corps.npz"); p0,P0,g0,f0,uv,uf=(C[k] for k in("p0","P0","g0","f0","uv0","uf0")); T=1024
# position de repos de chaque texel, par échantillonnage dense des triangles
A=np.c_[p0,P0,g0]; buf=np.zeros((T,T,A.shape[1])); plein=np.zeros((T,T),bool)
e1,e2=uv[uf[:,1]]-uv[uf[:,0]],uv[uf[:,2]]-uv[uf[:,0]]; aire=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])*T*T/2; m=np.clip(np.ceil(np.sqrt(aire)*2.2),2,24).astype(int)
for k in np.unique(m):
    t=np.where(m==k)[0]; i,j=np.meshgrid(np.arange(k+1),np.arange(k+1)); ok=i+j<=k; a,b=i[ok]/k,j[ok]/k; w=np.stack([1-a-b,a,b],1)
    q=np.einsum("sk,tkd->tsd",w,uv[uf[t]]).reshape(-1,2); x=np.einsum("sk,tkd->tsd",w,A[f0[t]]).reshape(-1,A.shape[1])
    c=np.clip((q[:,0]*T).astype(int),0,T-1); l=np.clip(((1-q[:,1])*T).astype(int),0,T-1); buf[l,c]=x; plein[l,c]=True
l,c=np.where(plein); X=buf[l,c]; p,n,g=X[:,:3],X[:,3:6],X[:,6:]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
_,D,_=relief(p,n,g); Z=np.full((len(ZONES),len(p)),-1.)
for i,(ca,z,_,_) in enumerate(M):
    if z: Z[ZONES.index(z)]=np.maximum(Z[ZONES.index(z)],D[i]+dict(core=.007,quadriceps=.009,avant_bras=.007,mollets=.007,ischios=.006,haut_dos=.006,epaules=.006,triceps=.006).get(z,.0045))
ax=np.abs(p[:,0]); y=p[:,1]
r=(((ax-.07)/.11)**4+((y-.918)/.07)**4)**.25; Z[ZONES.index("fessiers")]=np.where((p[:,2]<.012)&(g[:,1]<.3),(1-r)*.07,-1)
co=np.where((y>1.45)&(ax<.075)&(g[:,1]<.05),np.minimum(y-1.468,1.57-y),-1); Z[ZONES.index("cou")]=np.maximum(Z[ZONES.index("cou")]*(y>1.45),co*(Z[ZONES.index("haut_dos")]<=0))
b=Z.argmax(0); d=Z.max(0); ici=d>0
# Hors des muscles : zone la plus proche à moins de 3 cm, pour le halo qui se fond dans la peau.
from scipy.spatial import cKDTree
dist,k=cKDTree(p[ici]).query(p[~ici],distance_upper_bound=.03); pres=np.isfinite(dist)
num=np.zeros(len(p)); num[ici]=b[ici]+1; num[~ici]=np.where(pres,(b[ici]+1)[np.minimum(k,ici.sum()-1)],0)
val=np.zeros(len(p)); val[ici]=128+np.clip(d[ici]/.012,0,1)*127; val[~ici]=np.where(pres,128*(1-np.minimum(dist,.03)/.03),0)
im=np.zeros((T,T,2)); im[l,c,0]=num; im[l,c,1]=val
for _ in range(8):
    for dy,dx in((0,1),(1,0),(0,-1),(-1,0)):
        s=np.roll(plein,(dy,dx),(0,1)); m_=s&~plein; im[m_]=np.roll(im,(dy,dx),(0,1))[m_]; plein|=m_
o=np.zeros((T,T,3),np.uint8); o[...,0]=im[...,0]*14; o[...,1]=im[...,1]; Image.fromarray(o).save(S+"muscles.png",optimize=True)
import os; print({z:int(((im[...,0]==i+1)&(im[...,1]>198)).sum()) for i,z in enumerate(ZONES)},os.path.getsize(S+"muscles.png"))
