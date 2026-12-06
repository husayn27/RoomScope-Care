from pathlib import Path
from tempfile import TemporaryDirectory
import runpy
load = runpy.run_path(str(Path(__file__).resolve().parents[1]/'tools/coventry.py'))['load']
with TemporaryDirectory() as tmp:
    directory = Path(tmp)
    (directory/'one.csv').write_text((',' .join(['21']*64)+'\n')*40)
    clip = load(directory,[dict(file='one.csv',columns=list(range(64)),header=False,label=2,participant='p',session='s')])[0]
    assert len(clip['rows'])==8 and clip['rows'][-1]==dict(t=3500,q=[84]*64)
