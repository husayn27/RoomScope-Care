from pathlib import Path
import runpy
compare = runpy.run_path(str(Path(__file__).resolve().parents[1]/'tools/reference-vitals.py'))['compare']
rows = [dict(stationTimes=[None,None,1000+i*1000],vitals=dict(sample=i,heartRaw=80+i*4,heartRawAge=300),gating={'heart':{'state':'normal'}}) for i in range(2)]
ref = [dict(utc_ms=750+i*1000,heart='80',breath='') for i in range(2)]
stats = compare(dict(rows=rows+rows,protocol='Chair'),ref,50,0)[0]
assert stats['n']==2 and stats['mae']==2 and stats['limits'][0]<0
