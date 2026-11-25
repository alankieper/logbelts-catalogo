import json, math, sys
d=json.load(open(sys.argv[1]))
COS=math.cos(math.radians(-38))
TOL=0.035
def dp(pts,tol):
    if len(pts)<3: return pts
    keep=[False]*len(pts); keep[0]=keep[-1]=True
    st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop(); ax,ay=pts[a]; bx,by=pts[b]; dx,dy=bx-ax,by-ay; L=math.hypot(dx,dy) or 1e-12
        mi,md=-1,0
        for i in range(a+1,b):
            px,py=pts[i]; dd=abs(dy*(px-ax)-dx*(py-ay))/L
            if dd>md: md,mi=dd,i
        if md>tol: keep[mi]=True; st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
def area(r):
    return abs(sum(r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1] for i in range(len(r)-1)))/2
provs=[]
for f in d['features']:
    nom=f['properties']['nam']
    if nom.startswith('Tierra del Fuego'): nom='Tierra del Fuego'
    if nom.startswith('Ciudad Aut'): nom='CABA'
    rings=[]
    for poly in f['geometry']['coordinates']:
        outer=poly[0]
        r=[(x*COS,y) for x,y in outer]
        cx=sum(p[0] for p in outer)/len(outer); cy=sum(p[1] for p in outer)/len(outer)
        if cy<-56 or cx>-53.4: continue
        a=area(r)
        if nom!='CABA' and a<0.01: continue
        t=TOL if nom!='CABA' else 0.004
        h=len(r)//2
        s=dp(r[:h+1],t)[:-1]+dp(r[h:],t)
        if len(s)>=4: rings.append(s)
    provs.append((nom,rings))
allp=[p for _,rs in provs for r in rs for p in r]
minx=min(p[0] for p in allp); maxx=max(p[0] for p in allp); miny=min(p[1] for p in allp); maxy=max(p[1] for p in allp)
H=600; W=round(H*(maxx-minx)/(maxy-miny))
def pr(p): return ((p[0]-minx)/(maxx-minx)*W, (maxy-p[1])/(maxy-miny)*H)
out=[]
n=0
for nom,rs in sorted(provs):
    dpath=' '.join('M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in map(pr,r))+' Z' for r in rs)
    n+=sum(len(r) for r in rs)
    out.append({'nombre':nom,'d':dpath})
print(json.dumps({'W':W,'H':H,'minx':minx,'maxx':maxx,'miny':miny,'maxy':maxy,'cos':COS,'provincias':out},ensure_ascii=False))
print(n, W, H, file=sys.stderr)
