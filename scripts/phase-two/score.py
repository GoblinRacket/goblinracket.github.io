"""Read the research replay. Prices are copper. Outcomes proxy listing prices, not transactions."""
import sys,json,numpy as np
np.set_printoptions(legacy="1.25")
from collections import defaultdict
def load(path):
    data=defaultdict(list)
    for line in open(path):
        k,*r=json.loads(line)
        data[k].append(r)
    return data

def trades(data):
    ids,old,x,h,hit,gain,sale,ask=map(np.asarray,zip(*data['trade']))
    daily,weekly,percent,active,turn,accel,trend,supply,bounce,above,recent,stock=x.T
    print('eligible, hits',np.sum(data['count'],axis=0)[1:])
    def stats(m):
        return [int(m.sum()),len(set(ids[m])),round(100*hit[m].mean(),2),round(np.median(gain[m])/100,3),round(100*sale[m].mean(),2),round(100*np.median(gain[m]/ask[m]),2)]
    print('baseline',stats(old))
    clip=lambda x:np.clip(x,0,1)
    # Maximum component shares sum to 100. Saturate large discounts and velocity.
    factors=np.array([active,clip(turn/.6),clip(bounce/.6),clip(daily/.25),percent,clip(accel/1.5),clip((.35-supply)/.55),clip((trend+.35)/.3)])
    weights=[[30,15,15,10,10,10,5,5],[40,10,20,10,5,5,5,5],[25,10,25,15,10,5,5,5],[20,20,10,20,10,10,5,5]]
    # Also test a less restrictive cutoff for existing high-discount signals.
    for w in weights[:3]:
        score=np.einsum("i,ij->j",w,factors)
        for hi in [70,75,80]:
          for low in [40,45,50,55]:
            mask=(score>=hi)|(old&(score>=low))
            print("blend",w[0],hi,low,stats(mask))
    for j,w in enumerate(weights):
        score=np.einsum('i,ij->j',w,factors)
        for t in range(45,91,5):
            mask=score>=t
            if .65*old.sum()<=mask.sum()<=2.5*old.sum():print('trade',j,t,stats(mask))

def maps(data,mode):
    buy=mode=='buy'
    n=len(data[mode])
    X=np.zeros((n,168,5))
    Y=np.full((n,168),np.nan)
    sold=np.zeros((n,168))
    old=np.zeros((n,3),int)
    ids=np.zeros(n,int)
    for j,(id,baseline,cells,out) in enumerate(data[mode]):
        ids[j]=id
        old[j]=baseline
        c=np.array(cells)
        X[j,c[:,0].astype(int)]=c[:,1:6]
        for i,(p,s) in out.items():Y[j,int(i)]=p;sold[j,int(i)]=int(bool(s))
    ref=np.nanmedian(Y,axis=1)
    idx=np.arange(n)[:,None]
    def test(picks):
        prices=np.median(Y[idx,picks],axis=1)
        return (ref-prices)*(1 if buy else -.95),np.mean(sold[idx,picks],axis=1)
    a,aa=test(old)
    print(mode,'baseline',np.isfinite(a).sum(),round(100*np.mean(a[np.isfinite(a)]>0),2))
    def grade(w):
        score=np.einsum('ijk,k->ij',X,w)
        new=np.argsort(-score,axis=1,kind='stable')[:,:3]
        b,bb=test(new)
        b[score[idx,new].min(axis=1)<=50]=np.nan
        ok=np.isfinite(a+b)
        return [np.isfinite(b).sum(),ok.sum(),*(round(x,2) for x in [np.mean(a[ok]>0)*100,np.mean(b[ok]>0)*100,100*np.mean(bb[ok]-aa[ok]),np.median(b[ok])/100,np.mean(np.clip(b[ok]/ref[ok],-.5,.5))*100])]
    results=[]
    for p in [0,10,20,30,40,50,60,70,80]:
        for act in ([10,20,30] if buy else [20,30,40,50]):
            for hour in [0,10,20,30,40,50,60,70,80]:
                for consist in [0,10,20]:
                    local=100-p-act-hour-consist
                    if 0<=local<=40:
                        w=[p,act,hour,local,consist]
                        r=grade(w)
                        if r[0]>=.95*np.isfinite(a).sum() and (buy or r[4]>=-1):results.append((r[3]-r[2],w,r))
    for r in sorted(results,reverse=True)[:6]:print(r[1],r[2])
if __name__=='__main__':
    data=load(sys.argv[1])
    trades(data)
    for mode in ['buy','sell']:maps(data,mode)
