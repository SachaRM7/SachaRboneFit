"""Lecture du modèle MHR (Meta, Apache 2.0) et cinématique de sa pose de repos."""
import numpy as np, struct, json
import os
S=os.environ["MANNEQUIN_TRAVAIL"].rstrip("/")+"/"  # dossier de travail, hors du dépôt
def lire(l,*k):
    z=np.load(S+f"assets/lod{l}.npz",allow_pickle=False); return [z[x] for x in k]
def qmul(a,b):
    x1,y1,z1,w1=a; x2,y2,z2,w2=b
    return np.array([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2])
def qrot(q,v):
    u=q[:3]; t=2*np.cross(u,v); return v+q[3]*t+np.cross(u,t)
def squelette():
    r=np.load(S+"assets/rig.npz"); n=[str(x) for x in r["joint_names"]]; P=r["joint_parents"]; o=r["joint_offsets"]; q=r["joint_prerotations"]
    T=[None]*len(n); Q=[None]*len(n)
    for i in range(len(n)):
        p=P[i]
        if p<0: T[i]=o[i].astype(float); Q[i]=q[i].astype(float)
        else: T[i]=T[p]+qrot(Q[p],o[i]); Q[i]=qmul(Q[p],q[i])
    return n,P,np.array(T)/100,Q,r
