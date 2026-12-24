"""Écrit mannequin.bin, la carte des muscles et le filaire."""
from relief import *
from PIL import Image
ZONES="pectoraux dorsaux haut_dos lombaires epaules deltoide_posterieur biceps triceps avant_bras quadriceps ischios fessiers adducteurs mollets core cou tibial".split()
C=np.load(S+"corps.npz")
OS="bassin lombes thorax cou tete".split()
DO="index majeur annulaire auriculaire pouce".split()
for c in "GD": OS+=[x+c for x in "clav epaule bras coude avant poignet main".split()]+[f"{d}{k}{c}" for d in DO for k in (1,2,3)]+[x+c for x in "fesse cuisse genou tibia pied orteils".split()]
K={k:i for i,k in enumerate(OS)}
def carte_os():
    n=[str(x) for x in np.load(S+"assets/rig.npz")["joint_names"]]; R=np.zeros((len(n),len(OS)))
    T=dict(index="index",middle="majeur",ring="annulaire",pinky="auriculaire",thumb="pouce")
    for i,k in enumerate(n):
        c="G" if k.startswith("l_") else "D"; b=k[2:]; p=lambda x,w=1.: R.__setitem__((i,K[x]),R[i,K[x]]+w)
        if k in("body_world","root","c_spine0"): p("bassin")
        elif k=="c_spine1": p("lombes")
        elif k in("c_spine2","c_spine3"): p("thorax")
        elif k.startswith("c_neck"): p("cou")
        elif k.startswith("c_") or "eye" in k: p("tete")
        elif b=="clavicle": p("clav"+c)
        elif b.startswith("uparm"):
            t=int(b[11])/4 if "twist" in b else 1; p("bras"+c,t); p("epaule"+c,1-t)
        elif b.startswith("lowarm") or b=="wrist_twist":
            t=int(b[12])/5 if "lowarm_twist" in b else (1 if b=="wrist_twist" else 0); u=min(1,t/.8); p("poignet"+c,u); p("avant"+c,1-u)
        elif b in("wrist","pinky0","thumb0"): p("main"+c)
        elif any(b.startswith(x) for x in T):
            x=next(x for x in T if b.startswith(x)); m=b[len(x):]; p(f"{T[x]}{3 if 'null' in m else m}{c}")
        elif b.startswith("upleg"): p("cuisse"+c)
        elif b.startswith("lowleg"): p("tibia"+c)
        elif b=="ball": p("orteils"+c)
        else: p("pied"+c)
    return R
def poids(si,sw):
    R=carte_os(); W=np.einsum("vk,vkj->vj",sw/sw.sum(1,keepdims=True),R[si])
    # Aux articulations, une part du poids suit un os à mi-angle : le pli garde son volume.
    for c in "GD":
        for a,b,m,f in (("bras","avant","coude",1.2),("cuisse","tibia","genou",1.2),("bassin","cuisse","fesse",1.1)):
            A,B=K[a if a=="bassin" else a+c],K[b+c]; x=np.minimum(W[:,A],W[:,B])*f*.5; W[:,A]-=x; W[:,B]-=x; W[:,K[m+c]]+=2*x
    o=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,o,1); w/=w.sum(1,keepdims=True); q=np.round(w*255).astype(int); q[:,0]+=255-q.sum(1); return o,q
def octa(n):
    n=n/np.abs(n).sum(1,keepdims=True); x,y=n[:,0].copy(),n[:,1].copy(); k=n[:,2]<0
    X=np.where(k,(1-np.abs(y))*np.where(x<0,-1,1),x); Y=np.where(k,(1-np.abs(x))*np.where(y<0,-1,1),y); return np.c_[X,Y]
lo,f1,uv,uf,repos=C["lo"],C["f1"],C["uv1"],C["uf1"],C["repos1"]; N=normales(lo,f1); si,sw=C["si"],C["sw"]
cle=f1.astype(np.int64)*len(uv)+uf; u,inv=np.unique(cle.ravel(),return_inverse=True); vi,ti=u//len(uv),u%len(uv); F=inv.reshape(-1,3)
O,Wq=poids(si,sw)
# Filaire : grille de Blender (voxels de 19 mm) ; chaque nœud suit le sommet le plus proche.
from scipy.spatial import cKDTree
j=json.load(open(S+"grille.json")); gv=np.array(j["v"]).reshape(-1,3); us=np.unique(f1); _,k=cKDTree(lo[us]).query(gv); k=us[k]
fin=np.isin(O[k][:,0],[i for i,n in enumerate(OS) if n[:-1]in("main","pied","orteils") or n[-2].isdigit()])
gv=np.where(fin[:,None],lo[k]+N[k]*.0015,gv+N[k]*.001)  # doigts et orteils : trop fins pour la grille, on les plaque
g=dict(v=gv,n=N[k],o=O[k],w=Wq[k],a=np.array(j["a"]))
def bloc(p,n,t,o,w,rep):
    b=np.zeros(len(p),dtype=[("p","<i2",3),("n","<i2",2),("u","<u2",2),("o","u1",4),("w","u1",4),("y","<i2")]); b["p"]=np.round(p*16000); b["n"]=np.round(octa(n)*32767); b["u"]=np.round(np.clip(t,0,1)*65535); b["o"]=o; b["w"]=w; b["y"]=np.round(rep*16000); return b
B=[bloc(lo[vi],N[vi],uv[ti],O[vi],Wq[vi],repos[vi,1]),bloc(g["v"],g["n"],np.zeros((len(g["v"]),2)),g["o"],g["w"],g["v"][:,1])]
# Pas de fil tendu d'un membre à l'autre : ses deux bouts doivent suivre en partie les mêmes os.
dense=np.zeros((len(gv),len(OS))); np.put_along_axis(dense,g["o"],g["w"]/255,1); a=g["a"].reshape(-1,2)
a=a[np.minimum(dense[a[:,0]],dense[a[:,1]]).sum(1)>.4].ravel(); A=a+len(vi); assert len(vi)+len(g["v"])<65536; assert B[0].itemsize==24
with open(S+"mannequin.bin","wb") as h:
    h.write(struct.pack("<4I",len(vi)+len(g["v"]),F.size,A.size,len(OS))); [h.write(b.tobytes()) for b in B]; h.write(F.astype("<u2").tobytes()); h.write(A.astype("<u2").tobytes())
print("sommets",len(vi),"triangles",len(F),"aretes",len(A),"octets",16+24*(len(vi)+len(g["v"]))+2*(F.size+A.size))

relief_=Image.open(S+"normale.png").convert("RGB"); relief_.paste((128,128,255),(480,20,544,84)); relief_.save(S+"relief.webp",quality=93,method=6)
o_=Image.open(S+"ao.png").convert("L"); o_.paste(255,(240,10,272,42)); o_.convert("RGB").save(S+"ombre.webp",quality=80,method=6)
import shutil
for n in ("mannequin.bin","relief.webp","ombre.webp","muscles.png"): shutil.copy(S+n,"public/models/exercises-3d/"+n); print(n,os.path.getsize(S+n))
