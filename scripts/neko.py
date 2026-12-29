"""Offline v1 character packages. Only fixed data paths can enter a project."""
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import struct
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
NOTICES = ROOT / 'assets/template/THIRD_PARTY_NOTICES.md'
RULES = json.loads((ROOT / 'assets/pack.json').read_text())
VERSION = (ROOT / 'VERSION').read_text().strip()
MOTIONS = RULES['motions']
SLUG = r'[a-z0-9][a-z0-9_-]{0,47}'
CUSTOM = r'[a-z][a-z0-9_-]{0,39}'
FRAME = r'[0-9]{3}\.png'
EXTRAS = {'preview.png', 'LICENSE', 'CREDITS.md', 'contacts.json'}
META = {'id', 'version', 'name', 'author', 'license', 'species', 'tags', 'minStudioVersion', 'formatVersion'}


def require(test, message):
    if not test:
        raise ValueError('Invalid .neko / 角色包校验失败 · ' + message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(obj):
    return (json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False, indent=2) + '\n').encode()


def parse(data, name):
    try:
        obj = json.loads(data.decode('utf-8'))
    except (UnicodeError, ValueError, RecursionError):
        raise ValueError('Invalid JSON · ' + name) from None
    require(isinstance(obj, dict), name)
    return obj


def version(s):
    require(isinstance(s, str) and re.fullmatch(r'(0|[1-9][0-9]{0,7})(\.(0|[1-9][0-9]{0,7})){2}', s), 'version')
    return tuple(map(int, s.split('.')))


def text(s, limit=80):
    return isinstance(s, str) and 0 < len(s) <= limit and s.strip() == s and not re.search(
        r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]', s)


def number(n, lo, hi):
    return type(n) in (int, float) and lo <= n <= hi


def allowed(name):
    if name in EXTRAS or name in ('manifest.json', 'settings.json'):
        return True
    parts = name.split('/')
    if len(parts) == 1:
        return name.endswith('.png') and name[:-4] in MOTIONS
    if len(parts) == 2:
        return parts[0] in MOTIONS and re.fullmatch(FRAME, parts[1])
    return (len(parts) == 3 and parts[0] == 'Animations' and re.fullmatch(CUSTOM, parts[1])
            and (parts[2] == 'animation.json' or re.fullmatch(FRAME, parts[2])))


def check_size(name, size, total):
    require(allowed(name), 'file path / 非法路径或文件 · ' + name[:120])
    limit = RULES['maxFile' if name.endswith('.png') else 'maxText']
    require(0 < size <= limit and total+size <= RULES['maxBytes'], 'size / 文件过大或为空 · ' + name)
    return total + size


def png(data, name, remaining, preview=False):
    """Bound pixel and scanline budgets before inflating a non-interlaced still PNG."""
    error = 'PNG · ' + name
    require(data.startswith(b'\x89PNG\r\n\x1a\n') and data[8:16] == b'\0\0\0\rIHDR' and len(data) >= 33, error)
    w,h,depth,color,comp,filt,interlace = struct.unpack_from('>IIBBBBB', data, 16)
    channels = {0:1, 2:3, 3:1, 4:2, 6:4}.get(color)
    require(0 < w <= 8192 and 0 < h <= 8192 and w*h <= min(RULES['maxPixels'], remaining)
            and channels and not (comp or filt or interlace)
            and depth in ({1,2,4,8} if color == 3 else {1,2,4,8,16} if color == 0 else {8,16}), error)
    offset, chunks, alpha, palette = 8, [], None, False
    while offset < len(data):
        require(offset+12 <= len(data), error)
        length, kind = struct.unpack_from('>I4s', data, offset)
        end = offset+8+length
        require(end+4 <= len(data) and zlib.crc32(data[offset+4:end]) == struct.unpack_from('>I',data,end)[0], error)
        require(kind not in (b'acTL', b'fcTL', b'fdAT') and (kind != b'IHDR' or offset == 8), error)
        require(kind in (b'IHDR',b'PLTE',b'IDAT',b'IEND') or kind[0]&32, error)
        if kind == b'PLTE':
            require(not palette and not chunks and 0 < length <= 768 and length % 3 == 0, error)
            palette = length // 3
        if kind == b'tRNS':
            require(alpha is None and not chunks and (
                (color == 3 and 0 < length <= palette) or (color in (0,2) and length == 2*channels)), error)
            alpha = data[offset+8:end]
        if kind == b'IDAT':
            chunks.append(data[offset+8:end])
        offset = end+4
        if kind == b'IEND':
            require(length == 0 and offset == len(data), error)
            break
    require(kind == b'IEND' and chunks and (color != 3 or palette), error)
    require(preview or color in (4,6) or alpha, 'transparent PNG / 请使用透明 PNG · ' + name)
    stride = 1+(w*depth*channels+7)//8
    decoder = zlib.decompressobj()
    raw = decoder.decompress(b''.join(chunks), stride*h+1)
    require(decoder.eof and not decoder.unused_data and len(raw) == stride*h and max(raw[::stride]) <= 4, error)
    if color == 3 or (not preview and color in (0,2)):
        # Indexed images may have unused transparent palette entries. Check
        # the pixels actually referenced by each reconstructed scanline.
        if color == 3:
            require(palette <= 1 << depth, error)
            table=(alpha or b'').ljust(palette,b'\xff')
        else:
            key=tuple(struct.unpack('>'+'H'*channels,alpha))
        visible = clear = False
        bpp=max(1,channels*depth//8)
        above=bytes(stride-1)
        for i in range(0,len(raw),stride):
            method=raw[i]
            row=bytearray(raw[i+1:i+stride])
            if method:
                for j,sample in enumerate(row):
                    left=row[j-bpp] if j>=bpp else 0
                    corner=above[j-bpp] if j>=bpp else 0
                    up=above[j]
                    if method==4:
                        a,b,c=abs(up-corner),abs(left-corner),abs(left+up-2*corner)
                        pred=left if a<=b and a<=c else up if b<=c else corner
                    else:
                        pred=(0,left,up,(left+up)//2)[method]
                    row[j]=(sample+pred)&255
            above=row
            if depth<8:
                row=bytes((row[x*depth//8]>>(8-depth-(x*depth)%8))&((1<<depth)-1) for x in range(w))
            if color==3:
                require(max(row)<palette,error)
                if not preview and not (visible and clear):
                    values=row.translate(table.ljust(256,b'\xff'))
                    visible=visible or max(values)>64
                    clear=clear or min(values)<40
            else:
                for pixel in struct.iter_unpack('>'+('H' if depth==16 else 'B')*channels,row):
                    visible=visible or pixel!=key
                    clear=clear or pixel==key
                    if visible and clear:
                        break
                if visible and clear:
                    break
        require(preview or (visible and clear), 'empty or opaque PNG · '+name)
    if not preview and color in (4,6):
        # PNG filters operate independently per byte. Inspect just the high
        # alpha byte, stopping as soon as both visible and clear pixels exist.
        bpp = channels*(depth//8)
        above = bytes(w)
        visible = clear = False
        for i in range(0,len(raw),stride):
            method = raw[i]
            row = raw[i+1+bpp-depth//8:i+stride:bpp]
            if method and (any(row) or (method != 1 and any(above))):
                line = bytearray(w)
                left = corner = 0
                for x,(sample,up) in enumerate(zip(row,above)):
                    if method == 1:
                        predict = left
                    elif method == 2:
                        predict = up
                    elif method == 3:
                        predict = (left+up)//2
                    else:
                        a,b,c = abs(up-corner),abs(left-corner),abs(left+up-2*corner)
                        predict = left if a <= b and a <= c else up if b <= c else corner
                    left = line[x] = (sample+predict) & 255
                    corner = up
                row = line
            visible = visible or max(row)>64
            clear = clear or min(row)<40
            if visible and clear:
                break
            above = row
        require(visible and clear, 'empty or opaque PNG / 图片为空或不透明 · ' + name)
    return (w,h)


def check_options(opts, clips):
    require(set(opts) <= set(RULES['ranges']) | {'drag','prop','facing','personality','basicOnly',
            'customBehavior','furColor','ballColor'} and {'height','anchor','drag','facing'} <= set(opts), 'settings.json')
    require(opts['facing'] in ('left','right','fixed'), 'facing')
    for key, limits in RULES['ranges'].items():
        if key in opts:
            require(number(opts[key], *limits), key)
    for key in ('customBehavior','basicOnly'):
        require(key not in opts or type(opts[key]) is bool, key)
    for key in ('furColor','ballColor'):
        if key in opts:
            require(isinstance(opts[key],str) and re.fullmatch('#[0-9A-Fa-f]{6}',opts[key]), key)
    mood,drag = opts.get('personality','classic'),opts['drag']
    require(isinstance(mood,str) and isinstance(drag,str) and mood in RULES['moods'] and drag in RULES['drags'], 'personality / drag')
    for key in RULES['moods'][mood]+RULES['drags'][drag]:
        require(key in clips, 'missing action / 缺少动作 · ' + key)
    prop = opts.get('prop', {'push':'yarn','yarn':'yarn','carry':'tennis'}.get(drag,'none'))
    require(prop in RULES['props'] and (drag != 'follow' or prop == 'none')
            and (drag not in ('push','carry') or prop != 'none') and (drag != 'yarn' or prop == 'yarn')
            and (not opts.get('basicOnly') or (prop == 'none' and mood == 'classic' and drag in ('pull','follow'))),
            'drag / prop')


def validate(files):
    require(0 < len(files) <= RULES['maxEntries'] and 'manifest.json' in files and 'settings.json' in files,
            'manifest.json / settings.json')
    manifest = parse(files['manifest.json'], 'manifest.json')
    require(set(manifest) == META | {'files'} and type(manifest['formatVersion']) is int
            and manifest['formatVersion'] == RULES['formatVersion'], 'manifest / formatVersion')
    require(version(manifest['minStudioVersion']) <= version(VERSION), 'requires newer Studio / 请升级 Studio')
    version(manifest['version'])
    name = manifest['name']
    require(text(name) and not name.startswith(('.', '-')) and not re.search(r'[/\\:]', name)
            and len(name.encode()) <= 160, 'name')
    require(text(manifest['id'],97) and re.fullmatch(SLUG+'/'+SLUG,manifest['id']), 'id')
    for key in ('author','license','species'):
        require(text(manifest[key]), key)
    tags = manifest['tags']
    require(isinstance(tags,list) and len(tags)<=16 and all(text(t,32) for t in tags), 'tags')
    hashes = manifest['files']
    require(isinstance(hashes,dict) and set(hashes) == set(files)-{'manifest.json'}, 'file list / 文件清单')
    total = 0
    pixels = RULES['maxTotalPixels']
    clips, custom, shapes = {}, {}, {}
    for path, data in files.items():
        total = check_size(path,len(data),total)
        if path == 'manifest.json':
            continue
        require(hashes[path] == digest(data), 'SHA-256 · ' + path)
        if path.startswith('Animations/'):
            custom.setdefault(path.split('/')[1],[])
        if not path.endswith('.png'):
            data.decode('utf-8')
            continue
        w,h = shapes[path] = png(data,path,pixels,path=='preview.png')
        pixels -= w*h
        if path == 'preview.png':
            continue
        if path.startswith('Animations/'):
            custom[path.split('/')[1]].append(path)
        else:
            clips.setdefault(path.split('/')[0].removesuffix('.png'),[]).append(path)
    require('idle' in clips, 'idle / 缺少待机动作')
    for key, paths in clips.items():
        paths.sort()
        require(paths == [key+'.png'] or paths == [f'{key}/{i+1:03}.png' for i in range(len(paths))],
                'frame numbering / 帧序号 · '+key)
    check_options(parse(files['settings.json'],'settings.json'), clips)
    if 'biteFish' in clips:
        require(len(clips['biteFish']) == len(clips.get('carry',[])), 'biteFish / carry')
    if 'contacts.json' in files:
        for key, points in parse(files['contacts.json'],'contacts.json').items():
            require(key in ('push','carry') and key in clips and isinstance(points,list) and len(points)==len(clips[key])
                    and all(isinstance(p,list) and len(p)==2 and all(number(n,-128,128) for n in p) for p in points),
                    'contacts.json')
    triggers = set()
    for key, paths in custom.items():
        prefix = 'Animations/'+key+'/'
        anim = parse(files.get(prefix+'animation.json',b''),prefix+'animation.json')
        trigger = anim.get('trigger')
        require(set(anim) <= {'id','title','english','trigger','duration'} and anim.get('id') == key
                and text(anim.get('title'),48) and ('english' not in anim or text(anim['english']))
                and number(anim.get('duration'),.1,15) and trigger in RULES['triggers']
                and (trigger=='menu' or trigger not in triggers) and 2<=len(paths)<=240
                and sorted(paths) == [prefix+f'{i+1:03}.png' for i in range(len(paths))]
                and all(shapes[p]==shapes[clips['idle'][0]] for p in paths), prefix)
        triggers.add(trigger)
    return manifest


def read_package(path, expected=None):
    path = Path(path).expanduser()
    require(path.suffix.lower()=='.neko' and path.is_file() and not path.is_symlink(), 'expected .neko file')
    with path.open('rb') as handle:
        raw = handle.read(RULES['maxArchive']+1)
    require(22 <= len(raw) <= RULES['maxArchive'], 'archive size / 角色包大小须在 30 MiB 内')
    sha = digest(raw)
    if expected is not None:
        require(sha == expected.lower(), 'archive SHA-256')
    # Check the end record before letting zipfile allocate one object per entry.
    magic,disk,cd,count,n,size,start,comment = struct.unpack_from('<4s4H2IH',raw,len(raw)-22)
    require(magic==b'PK\x05\x06' and disk==cd==comment==0 and count==n and 0<n<=RULES['maxEntries']
            and start+size==len(raw)-22 and size<=n*192, 'ZIP directory')
    files, total, cursor = {}, 0, 0
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as package:
            require(len(package.infolist())==n and package.start_dir==start, 'ZIP count')
            for entry in package.infolist():
                name = entry.filename
                require(name == entry.orig_filename and name not in files and name.isascii()
                        and stat.S_IFMT(entry.external_attr>>16) in (0,stat.S_IFREG) and not entry.external_attr&16
                        and not entry.extra and not entry.comment and entry.flag_bits in (0,0x800)
                        and entry.compress_type in (0,8) and entry.header_offset==cursor, 'ZIP entry / 重复、链接或无效文件')
                total = check_size(name,entry.file_size,total)
                header=struct.unpack_from('<4s5H3I2H',raw,cursor)
                require(header[0]==b'PK\x03\x04' and header[2:4]==(entry.flag_bits,entry.compress_type)
                        and header[6:]==(entry.CRC,entry.compress_size,entry.file_size,len(name),0)
                        and raw[cursor+30:cursor+30+len(name)]==name.encode(), 'ZIP header')
                begin=cursor+30+len(name)
                cursor=begin+entry.compress_size
                require(cursor<=start,'ZIP range')
                data=raw[begin:cursor]
                if entry.compress_type==8:
                    decoder=zlib.decompressobj(-15)
                    data=decoder.decompress(data,entry.file_size+1)
                    require(decoder.eof and not decoder.unused_data,'DEFLATE')
                require(len(data)==entry.file_size and zlib.crc32(data)==entry.CRC,'ZIP CRC · '+name)
                files[name]=data
            require(cursor==start,'ZIP layout')
        return validate(files), files, sha
    except (zipfile.BadZipFile, struct.error, zlib.error, NotImplementedError, OverflowError) as error:
        raise ValueError('Damaged .neko / 角色包已损坏') from error


def unpack(files, folder):
    # Paths are validated fixed names. The destination is a fresh private staging directory.
    for name, data in files.items():
        dst = folder / name
        dst.parent.mkdir(parents=True,exist_ok=True)
        with dst.open('xb') as f:
            f.write(data)


def pack(folder, title, args, built_in=False):
    require(folder.is_dir() and not folder.is_symlink(), 'source directory')
    previous,files,total = {},{},0
    for src in sorted(folder.rglob('*')):
        path=src.relative_to(folder).as_posix()
        require(not src.is_symlink(), 'symbolic link / 不接受链接 · '+path)
        if src.is_dir() or src.name=='.DS_Store' or src.name.startswith('._'):
            continue
        require(src.is_file(), 'file · '+path)
        total=check_size(path,src.stat().st_size,total)
        if path=='manifest.json':
            previous=parse(src.read_bytes(),path)
        else:
            files[path]=src.read_bytes()
        require(len(files)<RULES['maxEntries'],'file count')
    if built_in:
        files.setdefault('LICENSE',(ROOT/'LICENSE').read_bytes())
        files.setdefault('CREDITS.md',NOTICES.read_bytes())
    title = args.name or title
    slug=re.sub('[^a-z0-9_-]+','-',title.lower()).strip('_-')[:48] or digest(title.encode())[:12]
    meta=dict(id='local/'+slug, version='1.0.0', author='Local', species='cat' if built_in else 'unknown',
              license='MIT' if built_in else 'NOASSERTION',tags=[],minStudioVersion='0.5.0',formatVersion=RULES['formatVersion'])
    if files.get('LICENSE') == (ROOT/'LICENSE').read_bytes():
        meta['license']='MIT'
    for key in meta:
        meta[key]=getattr(args,key,None) or previous.get(key,meta[key])
    if any(re.match(r'meow(?:Right|Top|Bottom)?En[./]',path) for path in files):
        meta['minStudioVersion']=max(meta['minStudioVersion'],'0.5.2',key=version)
    meta['name']=title
    if 'preview.png' not in files:
        for key in ('sit.png','sit/001.png','idle.png','idle/001.png'):
            if key in files:
                files['preview.png']=files[key]
                break
    meta['files']={key:digest(data) for key,data in files.items()}
    files['manifest.json']=encode(meta)
    try:
        validate(files)
    except zlib.error as error:
        raise ValueError('PNG / 图片损坏') from error
    # Fixed timestamps, order and permissions make identical sources reproducible.
    buffer=io.BytesIO()
    with zipfile.ZipFile(buffer,'w',allowZip64=False) as archive:
        for name in sorted(files):
            info=zipfile.ZipInfo(name)
            info.external_attr=(stat.S_IFREG | 0o644)<<16
            archive.writestr(info,files[name])
    data=buffer.getvalue()
    require(len(data)<=RULES['maxArchive'],'archive exceeds 30 MiB / 角色包过大')
    out=Path(args.output or (title+'.neko')).expanduser()
    require(out.suffix.lower()=='.neko' and not out.is_symlink(), 'output .neko')
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open('xb') as f:
        f.write(data)
    print(f"Packed / 已打包 · {out} · {meta['id']} {meta['version']} · {len(data):,} bytes\nSHA-256 {digest(data)}")


def configure(sub):
    p=sub.add_parser('pack',aliases=['export'],help='Export one pet from PROJECT PET, an art directory, PNG or @sample')
    p.add_argument('source')
    p.add_argument('pet',nargs='?')
    p.add_argument('-o','--output',help='Destination .neko (must not exist)')
    for key in ('id','name','author','license','species','version'):
        p.add_argument('--'+key)
    p.add_argument('--tag',dest='tags',action='append')
    p=sub.add_parser('verify',help='Verify a .neko without writing files')
    p.add_argument('file')
    p.add_argument('--sha256')
    p.add_argument('--json',action='store_true')
    p=sub.add_parser('import',help='Import a verified .neko into an existing Studio project')
    p.add_argument('project')
    p.add_argument('file')
    p.add_argument('--name')
    p.add_argument('--sha256')


def verify(args):
    manifest,files,sha=read_package(args.file,args.sha256)
    summary={k:v for k,v in manifest.items() if k!='files'}
    summary.update(sha256=sha,frames=sum(path.endswith('.png') and path!='preview.png' for path in files))
    if args.json:
        print(json.dumps(summary,ensure_ascii=False))
    else:
        print(f"Verified / 校验通过 · {summary['name']} · {summary['id']} {summary['version']} · "
              f"{summary['frames']} frames · {summary['author']} · {summary['license']}\nSHA-256 {sha}")
