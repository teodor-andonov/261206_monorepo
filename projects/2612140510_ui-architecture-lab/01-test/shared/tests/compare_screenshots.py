"""Compare actual Chromium screenshots using a dependency-free PNG decoder."""
import json, struct, sys, zlib
from pathlib import Path

def png(path):
    data=path.read_bytes()
    if data[:8] != b'\x89PNG\r\n\x1a\n': raise ValueError(path)
    pos, compressed=8, bytearray()
    while pos<len(data):
        length=struct.unpack_from('>I',data,pos)[0]
        kind, chunk=data[pos+4:pos+8],data[pos+8:pos+8+length]
        if kind==b'IHDR':
            width,height,depth,color,_,_,interlace=struct.unpack('>IIBBBBB',chunk)
            if depth!=8 or color not in (2,6) or interlace: raise ValueError('Unsupported screenshot format')
            channels=3 if color==2 else 4
        if kind==b'IDAT': compressed.extend(chunk)
        pos+=length+12
    raw=zlib.decompress(compressed)
    stride=width*channels
    rows=[]
    previous=bytearray(stride)
    for y in range(height):
        mode=raw[y*(stride+1)]
        row=bytearray(raw[y*(stride+1)+1:(y+1)*(stride+1)])
        for i in range(stride):
            a=row[i-channels] if i>=channels else 0
            b=previous[i]
            c=previous[i-channels] if i>=channels else 0
            if mode==1: correction=a
            elif mode==2: correction=b
            elif mode==3: correction=(a+b)//2
            elif mode==4:
                p=a+b-c; pa,pb,pc=abs(p-a),abs(p-b),abs(p-c)
                correction=a if pa<=pb and pa<=pc else b if pb<=pc else c
            elif mode==0: correction=0
            else: raise ValueError('Unsupported filter')
            row[i]=(row[i]+correction)&255
        previous=row
        rows.append(row)
    return width,height,channels,b''.join(rows)

root=Path(sys.argv[1])
result=[]
for variant in sys.argv[2:] or ['C']:
    for name in ('button-light-800','ide-light-800','ide-dark-390'):
        a=png(root/'A'/(name+'.png')); c=png(root/variant/(name+'.png'))
        if a[:3]!=c[:3]: raise ValueError('Screenshot dimensions differ: '+variant+' '+name)
        w,h,ch=a[:3]
        differences=sum(a[3][i:i+ch]!=c[3][i:i+ch] for i in range(0,len(a[3]),ch))
        result.append({'variant':variant,'example':name,'width':w,'height':h,'different_pixels':differences,'percentage':round(100*differences/(w*h),4)})
print(json.dumps(result,indent=2))
(root/('pixel-comparison-'+('-'.join(sys.argv[2:]) or 'C')+'.json')).write_text(json.dumps(result,indent=2)+'\n')
# A difference is evidence to investigate; document material deviations.
