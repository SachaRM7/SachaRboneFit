"""Assemble le mannequin : maillage détaillé (hi.obj) et léger (lo.obj), poids, carte des muscles."""
from relief import *
from scipy.spatial import cKDTree
TAILLE,OURLET=1.016,.716
z=np.load(S+"r0.npz"); g0=groupes(z["si"],z["sw"]); v0,f0=z["v"],z["f"]
z1=np.load(S+"r1.npz"); g1=groupes(z1["si"],z1["sw"]); v1,f1=z1["v"],z1["f"]
uv0,uf0=lire(0,"texcoords","texcoord_faces"); uv1,uf1=lire(1,"texcoords","texcoord_faces")
def arete(f): return np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
def lisser(x,f,tours,k=None,a=.6):
    e=arete(f); e=np.concatenate([e,e[:,::-1]]); c=np.bincount(e[:,0],minlength=len(x))[:,None]; X=x.reshape(len(x),-1).copy()
    for _ in range(tours):
        m=np.stack([np.bincount(e[:,0],X[e[:,1],i],len(x)) for i in range(X.shape[1])],1)/np.maximum(c,1); Y=(1-a)*X+a*m
        X=Y if k is None else np.where(k[:,None],Y,X)
    return X.reshape(x.shape)
# 1. volume
N0=normales(v0,f0); h0=lisser(masse(v0,N0,g0),f0,6); p0=v0+N0*h0[:,None]
# Cou : au-dessus de la pomme d'Adam, mâchoire et visage sont ramenés sur une colonne lisse.
def colonne(p):
    q=p.copy(); y=p[:,1]; c=np.array([0,-.012]); r=p[:,[0,2]]-c-np.c_[0*y,.10*np.clip(y-1.49,0,.1)]; c_=1-.10*sm(1.500,1.560,y)-.30*sm(1.560,1.610,y); m=np.hypot(r[:,0]/(.0635*c_),r[:,1]/(.080*c_)); t=sm(1.468,1.498,y)
    e=1+(1/np.maximum(m,.35)-1)*t; q[:,[0,2]]=p[:,[0,2]]-r+r*e[:,None]; return q
kc=(p0[:,1]>1.462)&(np.hypot(p0[:,0],p0[:,2])<.17)&(np.abs(p0[:,0])<.105)&(g0[:,1]<.05)&(p0[:,1]>1.462+.6*np.maximum(np.abs(p0[:,0])-.062,0))
p0=np.where((kc&(np.abs(p0[:,0])<.10))[:,None],colonne(p0),p0); p0=lisser(p0,f0,30,kc)
P0=normales(p0,f0)
# 2. short : le corps lissé, puis écarté
br=g0[:,1]; k=(p0[:,1]>.665)&(p0[:,1]<1.075)&(br<.3)
cs=lisser(p0,f0,70,k); r0,_,_=relief(p0,P0,g0); r0=lisser(np.maximum(r0,0),f0,2); y=p0[:,1]
d=((cs-p0)*P0).sum(1); bas=np.exp(-(p0[:,0]/.05)**2-((y-.875)/.05)**2)*(p0[:,2]>0)
d=np.where(k,np.maximum(d,r0*(y<.80)*sm(.84,.76,y))*(1-bas)+d*bas,0); d=lisser(d,f0,8)
d=np.maximum(d,r0*sm(.76,.73,y))
ecart=.003+.002*sm(.98,.90,y)+.003*sm(.80,.715,y)
a=np.arctan2(p0[:,0],p0[:,2]); ecart=ecart+.0012*np.sin(a*5+y*46)*sm(.98,.9,y)*sm(.715,.8,y)
c0=p0+P0*(d+ecart)[:,None]; C0=normales(c0,f0)
def habiller(p,c,y,br):
    s=sm(TAILLE+.0012,TAILLE-.0012,y)*sm(OURLET-.0012,OURLET+.0012,y)*(br<.3)
    return p*(1-s[:,None])+c*s[:,None], s
# Tête : un ovale lisse remplace le visage. Le cou est conservé et rentre dedans.
def oeuf(q):
    e=lambda c,r:(lambda k0,k1:k0*(k0-1)/np.maximum(k1,1e-9))(np.linalg.norm((q-c)/r,axis=1),np.linalg.norm((q-c)/np.array(r)**2,axis=1))
    a,b=e(np.array([0,1.676,-.012]),[.0662,.074,.082]),e(np.array([0,1.636,.026]),[.0548,.090,.058]); k=.08; h=np.maximum(k-abs(a-b),0)/k
    return np.minimum(a,b)-h*h*k/4
CT=np.array([0,1.655,.008])
def ovale(nu,nv):
    """Sphère ajustée à l'ovale ; toute sa surface lit un coin neutre de la texture."""
    a=np.linspace(0,2*np.pi,nu+1); b=np.linspace(0,np.pi,nv+1); A,B=np.meshgrid(a,b); d=np.stack([np.sin(B)*np.sin(A),np.cos(B),-np.sin(B)*np.cos(A)],-1).reshape(-1,3)
    t=np.full(len(d),.0)
    for _ in range(60): t+=np.maximum(-oeuf(CT+d*t[:,None]),-.01)*.7
    p=CT+d*t[:,None]; uv=np.tile([.25,.975],(len(d),1))
    i=np.arange(nu*nv).reshape(nv,nu); i=(np.arange(nv)[:,None]*(nu+1)+np.arange(nu)).ravel(); f=np.concatenate([np.c_[i,i+1,i+nu+1],np.c_[i+1,i+nu+2,i+nu+1]])
    P=p[f]; ok=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)>1e-9
    return p,f[ok],uv
def courbe(y,Y,V):
    """Courbe sans angle : un angle dans la correction se verrait comme un pli sur la peau."""
    t=np.arange(.6,1.8,.002); v=np.interp(t,Y,V); n=np.arange(-30,31); w=np.exp(-(n/10.)**2); return np.interp(y,t,np.convolve(np.pad(v,30,"edge"),w/w.sum(),"valid"))
def affiner(p,g):
    """Largeurs mesurées sur la vidéo : buste plus étroit, épaules rapprochées et plus basses. Appliqué à la
    fin : les contours des muscles restent dessinés sur le corps d'avant. Même décalage dans squelette.ts."""
    q=p.copy(); y=p[:,1]; b=np.clip(g[:,1],0,1); s=np.sign(p[:,0]); x=np.abs(p[:,0])
    k=courbe(y,[.76,.90,1.05,1.30,1.42,1.50],[0,.045,.045,.070,.091,0])
    q[:,0]=s*(x-(x*k*(1-b)+np.minimum(x,.018)*b)-(1-b)*sm(.0,.06,x)*np.interp(y,[.30,.50,.66,.80,.93],[0,.006,.014,.011,0]))
    # Profil : creux du dos léger et bas, ventre droit, pectoraux plats.
    dos=courbe(y,[.86,.95,1.0,1.05,1.075,1.10,1.15,1.20,1.25,1.30,1.35,1.43],[0,.006,.022,.024,.006,-.012,-.030,-.022,-.018,-.012,-.008,0])
    dev=courbe(y,[.92,1.0,1.05,1.10,1.15,1.20,1.25,1.30,1.38,1.45],[0,.008,.009,.002,-.001,-.002,-.002,.000,-.008,0])
    q[:,2]=p[:,2]+(1-b)*(dos*sm(.045,-.045,p[:,2]-.02)+dev*sm(-.02,.07,p[:,2])); q[:,1]=y-.014*(b+(1-b)*sm(1.36,1.43,y)*sm(.05,.16,x)); return q
def decapiter(p,f): return p,~((p[f][:,:,1]>1.60).any(1))
# 3. version détaillée
V=np.c_[v0,p0,c0,P0,C0]
vh,fh,Vh,gh,yh=diviser(p0,f0,V,g0,y[:,None]); 
nh=Vh[:,9:12]/np.linalg.norm(Vh[:,9:12],axis=1,keepdims=True); base=vh
h,D,_=relief(base,nh,gh); h=lisser(h+orteils(base),fh,3)
yy=base[:,1]; bande=.0012*sm(.982,.9845,yy)-.0012*np.exp(-((yy-.983)/.0016)**2)-.0012*np.exp(-((yy-.7225)/.0016)**2)
nc=Vh[:,12:15]/np.linalg.norm(Vh[:,12:15],axis=1,keepdims=True)
hi,sh=habiller(base+nh*h[:,None],Vh[:,6:9]+nc*bande[:,None],yy,gh[:,1])
# 4. version légère : chaque sommet retrouvé sur la version détaillée d'origine
def proche(q,v,f):
    par=[[] for _ in range(len(v))]
    for i,t in enumerate(f):
        for x in t: par[x].append(i)
    _,nn=cKDTree(v).query(q,k=4); F=np.zeros(len(q),int); B=np.zeros((len(q),3))
    for i in range(len(q)):
        c=np.unique(np.concatenate([par[j] for j in nn[i]])); A,E1,E2=v[f[c,0]],v[f[c,1]]-v[f[c,0]],v[f[c,2]]-v[f[c,0]]; w=q[i]-A
        a11,a12,a22=(E1*E1).sum(1),(E1*E2).sum(1),(E2*E2).sum(1); b1,b2=(w*E1).sum(1),(w*E2).sum(1); de=a11*a22-a12*a12+1e-20
        s=(a22*b1-a12*b2)/de; t=(a11*b2-a12*b1)/de; bc=np.clip(np.c_[1-s-t,s,t],0,1); bc/=bc.sum(1,keepdims=True)
        d=((A+E1*bc[:,1:2]+E2*bc[:,2:3]-q[i])**2).sum(1); j=d.argmin(); F[i]=c[j]; B[i]=bc[j]
    return F,B
F,B=proche(v1,v0,f0); I=lambda X:np.einsum("ij,ijk->ik",B,X[f0[F]])
p1=I(p0); n1=I(P0); n1/=np.linalg.norm(n1,axis=1,keepdims=True); h1,_,_=relief(p1,n1,g1); h1=lisser(h1,f1,1)
o1=orteils(p1); h1=h1+np.where(o1<0,o1*.6,o1)
c1=I(c0); lo,s1=habiller(p1+n1*h1[:,None],c1,p1[:,1],g1[:,1])
hi,lo=affiner(hi,gh),affiner(lo,g1)
hi,kh=decapiter(hi,fh); lo,k1=decapiter(lo,f1); fh=fh[kh]; f1=f1[k1]; uf1=uf1[k1]
op,of,_=ovale(160,100); hi,fh=np.r_[hi,op],np.r_[fh,of+len(hi)]
op,of,ou=ovale(40,26); n1=len(lo); lo,f1=np.r_[lo,op],np.r_[f1,of+n1]; uf1=np.r_[uf1,of+len(uv1)]; uv1=np.r_[uv1,ou]
p1=np.r_[p1,op]; tete=[str(x) for x in np.load(S+"assets/rig.npz")["joint_names"]].index("c_head")
si1=np.r_[z1["si"],np.full((len(op),8),tete)]; sw1=np.r_[z1["sw"],np.tile([1.]+[0]*7,(len(op),1))]
np.savez(S+"corps.npz",hi=hi,fh=fh,lo=lo,f1=f1,uv1=uv1,uf1=uf1,repos1=p1,si=si1,sw=sw1,p0=p0,P0=P0,g0=g0,f0=f0,uv0=uv0,uf0=uf0)
def obj(path,v,f,uv=None,uf=None):
    with open(path,"w") as o:
        o.write("\n".join("v %.6f %.6f %.6f"%tuple(x) for x in v)+"\n")
        if uv is not None: o.write("\n".join("vt %.6f %.6f"%tuple(x) for x in uv)+"\n"); o.write("\n".join("f %d/%d %d/%d %d/%d"%(a[0],b[0],a[1],b[1],a[2],b[2]) for a,b in zip(f+1,uf+1))+"\n")
        else: o.write("\n".join("f %d %d %d"%tuple(x) for x in f+1)+"\n")
obj(S+"hi.obj",hi,fh); obj(S+"lo.obj",lo,f1,uv1,uf1)
print(len(hi),len(lo),lo.min(0),lo.max(0))
