"""Relief musculaire : distance au contour de chaque muscle, transformée en volume."""
from cartes import *
from muscles import M
def spline(P,k=6):
    P=np.array(P,float); n=len(P); t=np.linspace(0,1,k,endpoint=False)[:,None]; r=[]
    for i in range(n):
        a,b,c,d=P[i-1],P[i],P[(i+1)%n],P[(i+2)%n]
        r.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    return np.concatenate(r)
def sdf(q,P):
    """Distance signée au contour, positive à l'intérieur."""
    d=np.full(len(q),1e9); dans=np.zeros(len(q),bool)
    for a,b in zip(P,np.roll(P,-1,0)):
        e=b-a; w=q-a; t=np.clip((w@e)/(e@e+1e-18),0,1); d=np.minimum(d,((w-t[:,None]*e)**2).sum(1))
        c=(a[1]>q[:,1])!=(b[1]>q[:,1]); dans^=c&(q[:,0]<(b[0]-a[0])*(q[:,1]-a[1])/(b[1]-a[1]+1e-18)+a[0])
    return np.where(dans,1,-1)*np.sqrt(d)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def cartes(v,N,g):
    """Coordonnées de chaque sommet dans chaque carte, et validité, côté gauche (miroir)."""
    m=v*[1,1,1]; s=np.where(v[:,0]<0,-1,1.); m=v.copy(); m[:,0]*=s; n=N.copy(); n[:,0]*=s
    br,ja=g[:,1],g[:,2]; tr=1-sm(.35,.75,br)
    C={}
    C["F"]=(m[:,:2],tr*sm(-.05,.3,n[:,2]),1.0)
    C["B"]=(m[:,:2],tr*sm(-.05,.3,-n[:,2]),1.0)
    a=np.degrees(np.arctan2(m[:,0]/.155,m[:,2]/.115)); C["T"]=(np.c_[a,m[:,1]],tr*sm(1.345,1.315,m[:,1]+.0*a),.0023)
    a,u,r=bras(m); C["A"]=(np.c_[np.where(a<-90,a+360,a),u],sm(.15,.5,br)*(m[:,0]>0),.00085)
    a,y,r=jambe(m); R=np.where(y>.5,.0013,.00095); C["L"]=(np.c_[np.where(a<-90,a+360,a),y],(1-br>.9)*sm(.86,.80,y),R)
    return C
def masse(v,N,g):
    """Volume d'ensemble d'un athlète, avant le dessin : bosses et creux larges (gaussiennes)."""
    C=cartes(v,N,g); h=np.zeros(len(v))
    def b(c,x,y,sx,sy,H,tours=(0,)):
        q,ok,_=C[c]
        for t in tours: h[:]+=ok*H*np.exp(-((q[:,0]+t-x)/sx)**2-((q[:,1]-y)/sy)**2)
    b("B",.13,1.30,.06,.09,.014); b("B",.09,1.42,.07,.05,.007); b("T",95,1.32,28,.06,.012); b("F",.09,1.38,.07,.05,.007); b("B",.085,1.488,.045,.022,.017); b("F",.085,1.488,.045,.022,.010)
    b("T",92,1.125,30,.05,-.014); b("T",60,1.10,30,.05,-.004); b("F",0,1.10,.08,.07,-.007)
    b("A",85,.05,60,.07,.013); b("A",-15,.20,50,.07,.006); b("A",190,.17,60,.08,.009); b("A",60,.36,90,.06,.005); b("A",-70,.36,60,.06,.004)
    b("L",50,.66,60,.13,.008); b("L",-30,.57,30,.05,.004); b("L",190,.38,60,.07,.009); b("L",190,.68,60,.10,.006)
    # Silhouette de la vidéo : hanches étroites, jambes fines, épaules moins larges.
    y=v[:,1]; bras=np.clip(g[:,1],0,1); cote=np.abs(N[:,0])
    fin=np.interp(y,[.05,.12,.22,.30,.40,.48,.60,.66,.72,.88,.98,1.10,1.30,1.42],[0,.002,.0065,.0105,.010,.0075,.0145,.0140,.0105,.007,.005,.003,.002,0])
    hanche=.013*np.exp(-((y-.90)/.10)**2)*cote+.006*np.exp(-((y-1.08)/.08)**2)*cote
    return h*.6-(fin+hanche)*(1-bras)-.0045*bras*np.exp(-((np.abs(v[:,0])-.27)/.10)**2)
def orteils(v):
    """Le modèle a des pieds lisses : on sépare les orteils et on marque tendons et ongles."""
    x,y,z=np.abs(v[:,0]),v[:,1],v[:,2]; h=np.zeros(len(v)); k=(y<.09)&(z>.02)
    haut=sm(.0,.012,y)
    for x0,x1,z0 in ((.096,.0985,.142),(.1125,.1165,.142),(.1265,.1325,.136),(.139,.147,.128)):
        t=np.clip((z-z0)/.05,0,1); d=np.abs(x-(x0+(x1-x0)*t)); h-=k*.0065*np.exp(-(d/.0028)**2)*sm(z0-.004,z0+.014,z)*(.35+.65*haut)
    # pli des articulations et tendons du cou-de-pied
    for a,b in ((.082,.089),(.097,.105),(.103,.119),(.108,.132),(.112,.144)):
        t=np.clip((z-.03)/.1,0,1); d=np.abs(x-(a+(b-a)*t)); h+=k*.0016*np.exp(-(d/.0032)**2)*sm(.03,.06,z)*sm(.15,.12,z)*sm(.02,.035,y)
    return h
# Athlète naturel, comme dans la vidéo de référence : relief lisible mais doux.
FORCE=dict(F=.5,B=.62,T=.28,A=.55,L=.62)
def relief(v,N,g,gain=1.0):
    C=cartes(v,N,g); n=len(v); h=np.zeros(n); D=np.full((len(M),n),-1.,np.float32); creux=np.zeros(n); stries=np.zeros(n); dmax=np.zeros(n)
    for i,(c,z,H,P) in enumerate(M):
        q,ok,R=C[c]; P=spline(P)
        if c in "FB": tours=[0]
        else: tours=[-360,0,360] if P[:,0].min()<-84 or P[:,0].max()>264 else [0]
        d=np.full(n,-1.); k=ok>.01
        Rm=R if np.isscalar(R) else (np.where(P[:,1].mean()>.5,.0013,.00095))
        for t in tours:
            e=np.c_[(q[k,0]+t)*(Rm if c not in "FB" else 1),q[k,1]]; pe=P*[Rm if c not in "FB" else 1,1]
            d[k]=np.maximum(d[k],sdf(e,pe))
        w=max(d.max()*.8,.004); x=np.clip(d/w,0,1)
        # Fibres : de fines stries dans la longueur du muscle, qui ondulent un peu.
        a=(P-P.mean(0))*[Rm if c not in "FB" else 1,1]; w_,V_=np.linalg.eigh(a.T@a); m_=(q[:,:2]-P.mean(0))*[Rm if c not in "FB" else 1,1]; u_,v_=m_@V_[:,0],m_@V_[:,1]
        fib=(.00008 if z=="pectoraux" else .00020)*np.sin(2*np.pi*(u_/.0105+.45*np.sin(v_*38+i)+.25*np.sin(v_*91+2*i)))*np.clip(d/.006,0,1)*ok
        stries=np.where(d>dmax,fib,stries); dmax=np.maximum(dmax,d)
        h=np.maximum(h,ok*H*FORCE[c]*{"core":.55,"pectoraux":.9}.get(z,1)*(1-(1-x)**2.3)*(d>0)); D[i]=np.where(ok>.3,np.minimum(d,(ok-.3)*.03),-1)
        creux=np.maximum(creux,ok*np.exp(-(d/.0035)**2))
    return gain*(h+stries-.0010*creux*(h<.003)),D,creux
