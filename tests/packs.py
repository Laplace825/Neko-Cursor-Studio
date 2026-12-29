"""Offline format and import regression tests. No AppKit or installed pet required."""
import hashlib
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import warnings
import zipfile

ROOT = Path(__file__).resolve().parents[1]
# Exercise the app launcher on macOS. Linux CI only needs the portable CLI.
STUDIO = ([ROOT/'scripts/studio'] if sys.platform == 'darwin'
          else [sys.executable, ROOT/'scripts/studio.py'])


def run(*args, reject=False):
    result = subprocess.run([*STUDIO, *args], text=True, capture_output=True)
    assert bool(result.returncode) == reject and 'Traceback' not in result.stderr, (args, result.stderr)
    return result.stdout


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).encode()


def test(tmp):
    first, other, app = tmp/'maple.neko', tmp/'other.neko', tmp/'Test Project'
    art = ROOT/'assets/samples/calico/idle/001.png'
    run('pack', '@calico', '--name', '枫糖', '--author', 'M.', '--id', 'studio/maple',
        '--version','1.2.3','--tag','wave','-o',first)
    sha = hashlib.sha256(first.read_bytes()).hexdigest()
    data = json.loads(run('verify',first,'--sha256',sha,'--json'))
    assert data['name']=='枫糖' and data['license']=='MIT' and data['version']=='1.2.3'
    assert data['minStudioVersion']=='0.5.2'
    with zipfile.ZipFile(first) as package:
        assert package.read('CREDITS.md') == (ROOT/'assets/template/THIRD_PARTY_NOTICES.md').read_bytes()
        for key in ('meow','meowRight','meowTop','meowBottom'):
            assert package.read(key+'/005.png') != package.read(key+'En/005.png')
    assert data['frames']>600 and data['sha256']==sha and data['tags']==['wave']
    run('verify',first,'--sha256','0'*64,reject=True)
    run('new',app,'QA','Still',art)
    run('import',app,first,'--sha256',sha)
    pet = app/'Pets/枫糖'
    assert (pet/'Animations/wave/animation.json').is_file()
    for name in ['contacts.json','LICENSE','CREDITS.md','preview.png','manifest.json']:
        assert (pet/name).is_file()
    run('import',app,first,reject=True)
    run('import',app,first,'--name','../oops',reject=True)
    run('export',app,'枫糖','-o',other)
    assert first.read_bytes()==other.read_bytes()
    run('pack',art,'-o',other,reject=True)
    assert first.read_bytes()==other.read_bytes()
    small=tmp/'Small.neko'
    run('pack',art,'--name','Mia','-o',small)
    run('add',app,'Copy',small)
    assert (app/'Pets/Copy/idle.png').read_bytes()==art.read_bytes()
    run('import',app,small,'--name','Alias')
    with zipfile.ZipFile(small) as package:
        files={n:package.read(n) for n in package.namelist()}
    change=tmp/'Changed.neko'

    def write(overrides=None,meta=None,rehash=True,extra=None):
        contents={**files,**(overrides or {})}
        manifest={**json.loads(contents.pop('manifest.json')),**(meta or {})}
        if rehash:
            manifest['files']={k:hashlib.sha256(v).hexdigest() for k,v in contents.items()}
        contents['manifest.json']=encode(manifest)
        with zipfile.ZipFile(change,'w',compression=zipfile.ZIP_DEFLATED) as z:
            for k,v in contents.items():
                z.writestr(k,v)
            if extra:
                z.writestr(extra,b'x')

    write()
    run('verify',change)
    opts=json.loads(files['settings.json'])
    link=zipfile.ZipInfo('sit.png')
    link.external_attr=(stat.S_IFLNK | 0o777)<<16
    cases=[
        dict(overrides={'settings.json':encode({**opts,'height':48})},rehash=False),
        dict(meta={'minStudioVersion':'999.0.0'}),dict(meta={'formatVersion':2}),
        dict(meta={'name':'../x'}),dict(meta={'id':'../../escape'}),
        dict(overrides={'idle.png':b'not PNG'}),dict(overrides={'run/002.png':files['idle.png']}),
        dict(overrides={'settings.json':encode({**opts,'personality':'shy'})}),
        dict(overrides={'settings.json':encode({**opts,'drag':'carry'})}),
        dict(overrides={'settings.json':encode({**opts,'speed':99})}),
        dict(overrides={'contacts.json':b'{"push":[[0,1]]}'}),
        dict(overrides={'../outside':b'1'}),dict(overrides={'run.sh':b'noop'}),
        dict(overrides={'LICENSE':b'x'*262145}),dict(extra=link),dict(extra='idle.png')]
    before=set((app/'Pets').iterdir())
    for case in cases:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore',UserWarning)
            write(**case)
        run('import',app,change,reject=True)
        assert set((app/'Pets').iterdir())==before
    change.write_bytes(small.read_bytes()[:-8])
    run('verify',change,reject=True)
    print('PASS · reproducibility, integrity, metadata, import, duplicate protection, deflate, PNG, '
          'limits, path restrictions, animations, and',len(cases),'invalid imports')


if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='studio-packs-') as folder:
        test(Path(folder))
