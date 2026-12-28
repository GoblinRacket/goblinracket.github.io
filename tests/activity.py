import sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import collect as c
with tempfile.TemporaryDirectory() as tmp:
    c.ROOT=Path(tmp)
    path=c.ROOT/'us-2-113'/'activity.gz'
    c.save(path,[[1,1,2,None],[2999,9,9,None]])
    t=c.HOUR*3000
    d=dict(t=t,house=dict(key='us-2-113',hours=24,sold=9),
           f=['lastSoldP','lastSoldT'],items=[dict(id=1,s=[],v=[5,4],o=[20,t])])
    c.activity(d)
    assert c.read(path,[])==[[2999,9,9,None],[3000,80,4,None]]
    d['t']+=c.HOUR
    c.activity(d)
    assert c.read(path,[])[-1]==[3001,None,4,None]
    d['house']['hours']=23
    d['t']+=c.HOUR
    c.activity(d)
    assert c.read(path,[])[-1][0]==3001
