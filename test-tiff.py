import struct,zlib,tempfile,subprocess,json,pathlib
def chunk(t,b):
    return struct.pack('>I',len(b))+t+b+struct.pack('>I',zlib.crc32(t+b))
with tempfile.TemporaryDirectory() as td:
    d=pathlib.Path(td)
    w,h=243,139
    rgb=bytes((i*i//97+13*i)%256 for i in range(w*h*3))
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+rgb[i:i+w*3] for i in range(0,len(rgb),w*3))))+chunk(b'IEND',b'')
    (d/'in.png').write_bytes(png)
    tests=[]
    for method in ['default','lzw']:
        path=d/(method+'.tif')
        subprocess.run(['sips','-s','format','tiff']+(['-s','formatOptions',method] if method=='lzw' else [])+[str(d/'in.png'),'--out',str(path)],check=True,stdout=subprocess.DEVNULL)
        b=path.read_bytes()
        order='<' if b[:2]==b'II' else '>'
        off=struct.unpack_from(order+'I',b,4)[0]
        tags={struct.unpack_from(order+'H',b,k)[0]:struct.unpack_from(order+'H',b,k+8)[0] for k in range(off+2,off+2+12*struct.unpack_from(order+'H',b,off)[0],12)}
        print(method,tags.get(259),tags.get(277))
        tests.append(list(b))
    def fixture(ch,photo,payload):
        tags={256:2,257:1,258:8,259:32773,262:photo,273:0,277:ch,278:1,279:len(payload),338:2 if ch==4 else 0}
        tags[273]=14+12*len(tags)
        return list(b'MM'+struct.pack('>HIH',42,8,len(tags))+b''.join(struct.pack('>HHIHH',k,3,1,v,0) for k,v in tags.items())+bytes(4)+bytes(payload))
    extra=[(fixture(4,2,[7,1,2,3,128,4,5,6,0]),[1,2,3,128,4,5,6,0]),(fixture(1,0,[255,20]),[235,235,235,255]*2)]
    js='const extra='+json.dumps(extra)+';const samples='+json.dumps(tests)+';\n'+"""
let passed=0;
(async()=>{
  for(const sample of samples){
    const {width,height,data}=await siDecodeTiff(new Uint8Array(sample));
    if(width!==243||height!==139)throw Error('size');
    for(let i=0;i<width*height*3;i++){
      if(data[4*Math.floor(i/3)+i%3]!==((Math.floor(i*i/97)+13*i)%256)||data[4*Math.floor(i/3)+3]!==255)throw Error('pixel '+i);
    }
    passed++;
    try{await siDecodeTiff(new Uint8Array(sample.slice(0,12)));}catch{passed++;}
  }
  for(const [sample,expected] of extra){
    const img=await siDecodeTiff(new Uint8Array(sample));
    if(String(img.data)!==String(expected))throw Error("PackBits");
    passed++;
  }
  print('TIFF checks passed: '+passed);
})().catch(e=>print('FAIL '+e+' '+e.stack));
"""
    (d/'test.js').write_text(js)
    res=subprocess.check_output(['/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc','si-tiff.js',str(d/'test.js')],text=True)
    print(res)
    assert 'TIFF checks passed: 6' in res
