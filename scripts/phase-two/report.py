import json,sys,numpy as np
from collections import defaultdict
rng=np.random.default_rng(171)
data=defaultdict(list)
for line in open(sys.argv[1]):
    k,*row=json.loads(line)
    data[k].append(row)
def ci(delta):
    return np.round(100*np.percentile(delta,[2.5,97.5]),2)
counts=np.sum(data['count'],axis=0)
print('eligible',counts[1:],100*counts[2]/counts[1])
ids,a,b,h,hit,gain,active,price=map(np.asarray,zip(*data['trade']))
for mask in [a,b]:
    print('Buy',mask.sum(),len(set(ids[mask])),hit[mask].sum(),round(100*hit[mask].mean(),2),'median copper/return%',round(np.median(gain[mask]),2),round(np.median(gain[mask]/price[mask])*100,2))
ix=np.unique(ids,return_inverse=True)[1]
g=np.column_stack([np.bincount(ix,weights=y) for y in (a,a*hit,b,b*hit)])
u=g[rng.integers(len(g),size=(4000,len(g)))].sum(1)
print('Buy CI pp',ci(u[:,3]/u[:,2]-u[:,1]/u[:,0]))
for k in ['buy','sell']:
    rows=data[k]
    print(k,'available',*[sum(x[j] is not None for x in rows) for j in [1,2]])
    paired=[x for x in rows if x[1] and x[2]]
    v=np.array([x[1:3] for x in paired])
    gain=v[:,:,0]
    hits=(gain>0).astype(float)
    print('paired',len(v),'wins',hits.sum(0),'rates',np.round(hits.mean(0)*100,2),'ties',(gain==0).sum(0),'losses',(gain<0).sum(0),'median copper',np.median(gain,axis=0),'activity',np.round(v[:,:,1].mean(0)*100,2))
    delta=hits[:,1]-hits[:,0]
    print('CI pp',ci(delta[rng.integers(len(v),size=(4000,len(v)))].mean(1)))
    print('lotus',[x for x in rows if x[0]==13468])
