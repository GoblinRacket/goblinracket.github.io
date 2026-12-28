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

    def check_pacing(self, count, seconds):
        def response(url):
            ident=int(url.split('?')[0].split('/')[-1])
            return dict(self.d,item=dict(id=ident))
        with patch.object(r,'candidates',return_value=range(1,31)), patch.object(r,'fetch',side_effect=response), patch.object(r.time,'sleep') as sleep:
            r.plan()
        self.assertEqual(len(r.read(r.BATCH,None)['records']),count)
        self.assertEqual([call.args for call in sleep.call_args_list],[(seconds,)]*(count-1))

    def test_pacing(self):
        self.check_pacing(24,15)

    def test_cooldown_and_fallback(self):
        from urllib.error import HTTPError
        error=HTTPError('test',429,'Limited',{'Retry-After':'7200'},None)
        with patch.object(r,'candidates',return_value=[871,1198]),patch.object(r,'fetch',side_effect=error) as fetch:
            r.plan()
            r.merge()
            r.plan()
            self.assertEqual(fetch.call_count,1)
        resume=r.state()[1]['pause']
        self.assertAlmostEqual(resume-r.time.time(),7200,delta=2)
        with patch.object(r.time,'time',return_value=resume+1):
            self.check_pacing(12,30)

    def test_partial_batch(self):
        with patch.object(r,'candidates',return_value=[871,1198]),patch.object(r,'fetch',return_value=self.d),patch.object(r.time,'monotonic',side_effect=[0,380]):
            r.plan()
        self.assertEqual(list(r.read(r.BATCH,None)['records']),['871'])

    def test_retry(self):
        with patch.object(r,'candidates',return_value=[871,1198]),patch.object(r,'fetch',side_effect=TimeoutError):
            r.plan()
            r.merge()
        p = r.state()[1]['houses'][r.HOME]
        self.assertEqual(p['871']['status'],'retry')
        self.assertNotIn('1198',p)

if __name__=='__main__':
    unittest.main()
