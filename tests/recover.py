"""Offline tests for the one-time recovery queue."""
import os, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import recover as r
import collect

class Repair(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        for mod, name, value in [(r,'ROOT',root),(collect,'ROOT',root),(r,'STATE',root/'state.gz'),(r,'BATCH',root/'batch.gz')]:
            p = patch.object(mod,name,value)
            p.start()
            self.addCleanup(p.stop)
        self.end = int(r.time.time()//3600)
        self.t = self.end*r.HOUR
        self.path = root/r.HOME/'7.gz'
        (root/'versions.json').write_text(r.json.dumps({r.HOME:self.t}))
        r.save(self.path,dict(end=self.end,items={'871':[[50,None],[0,None],[8,0]]}))
        self.d = dict(house=dict(key=r.HOME,snapshot=self.t),item=dict(id=871),
                      series=dict(t=[self.t-i*r.HOUR for i in [720,719,1,0]],
                                  ask=[10,12,40,45],sold=[12,2,5,0],listed=[11,4,6,10]))

    def test_gaps(self):
        src=r.normalize(self.d,r.HOME,871)
        r.save(r.BATCH,dict(start={r.HOME:self.t},pause=0,key=r.HOME,records={'871':{'series':src}}))
        r.merge()
        data = self.path.read_bytes()
        r.merge()
        self.assertEqual(data,self.path.read_bytes())
        a,b,c=r.read(self.path,None)['items']['871']
        self.assertEqual((len(a),a[0],a[1]),(720,12,None))
        self.assertEqual((a[-2:],b[-2:],c[-2:]),([50,45],[0,0],[8,0]))

    def test_wrong_item(self):
        with self.assertRaises(ValueError):
            r.normalize(self.d,r.HOME,1198)

    def test_retry(self):
        with patch.object(r,'candidates',return_value=[871,1198]),patch.object(r,'fetch',side_effect=TimeoutError):
            r.plan()
            r.merge()
        p = r.state()[1]['houses'][r.HOME]
        self.assertEqual(p['871']['status'],'retry')
        self.assertNotIn('1198',p)

if __name__=='__main__':
    unittest.main()
