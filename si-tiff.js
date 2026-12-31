// Read only the first classic TIFF IFD. Keep strip and output sizes bounded.
async function siDecodeTiff(bytes,win) {
  const bad=()=>{throw Error("TIFF 文件损坏、过大或编码暂不支持");};
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const le=view.getUint16(0)===0x4949;
  const u16=p=>view.getUint16(p,le), u32=p=>view.getUint32(p,le);
  if((!le && u16(0)!==0x4d4d)||u16(2)!==42) bad();
  const start=u32(4),n=u16(start),tags=new Map();
  if(n>1024) bad();
  for(let i=0;i<n;i++){
    const p=start+2+i*12;
    tags.set(u16(p),p);
  }
  function values(id,fallback){
    if(!tags.has(id)) return [fallback];
    const p=tags.get(id),type=u16(p+2),count=u32(p+4);
    const size=type===3?2:type===4?4:0;
    if(!size||!count||count>65536) bad();
    const pos=count*size<=4?p+8:u32(p+8);
    return Array.from({length:count},(_,i)=>(size===2?u16:u32)(pos+i*size));
  }
  const get=(id,d)=>values(id,d)[0];
  const w=get(256),h=get(257),channels=get(277,1),photo=get(262),compression=get(259,1);
  const rows=Math.min(h,get(278,h)),predict=get(317,1),alpha=get(338,0);
  const offsets=values(273),sizes=values(279),bits=values(258,1);
  if(!w||!h||w*h>40000000||!rows||offsets.length!==Math.ceil(h/rows)||sizes.length!==offsets.length||
    get(284,1)!==1||get(274,1)!==1||get(266,1)!==1||get(339,1)!==1||
    ![1,2].includes(predict)||!bits.every(b=>b===8)||
    !(photo===2?[3,4].includes(channels):[0,1].includes(photo)&&[1,2].includes(channels))) bad();
  const ratio=Math.min(1,3000/Math.max(w,h));
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
  const data=new Uint8ClampedArray(width*height*4);
  let y=0,total=0;
  for(let i=0;i<offsets.length;i++){
    const pos=offsets[i],size=sizes[i],first=i*rows,last=Math.min(first+rows,h);
    if(!pos||!size||pos+size>bytes.length||(total+=size)>bytes.length) bad();
    const src=bytes.subarray(pos,pos+size),len=(last-first)*w*channels;
    let raw;
    if(compression===1) raw=src.slice();
    else if(compression===5||compression===32773) raw=siTiffExpand(src,len,compression,bad);
    else if([8,32946].includes(compression)&&win?.DecompressionStream){
      raw=new Uint8Array(len);
      const reader=new win.Blob([src]).stream().pipeThrough(new win.DecompressionStream("deflate")).getReader();
      let at=0;
      try{
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          if(value.length>len-at)bad();
          raw.set(value,at);at+=value.length;
        }
        if(at!==len)bad();
      }finally{await reader.cancel().catch(()=>{});}
    }else bad();
    if(raw.length!==len)bad();
    const stride=w*channels;
    if(predict===2)for(let row=0;row<len;row+=stride)
      for(let j=row+channels;j<row+stride;j++)raw[j]+=raw[j-channels];
    for(;y<height;y++){
      const sy=Math.floor((y+0.5)*h/height);
      if(sy>=last)break;
      for(let x=0;x<width;x++){
        const s=(sy-first)*stride+Math.floor((x+0.5)*w/width)*channels,d=(y*width+x)*4;
        const a=channels%2===0&&alpha?raw[s+channels-1]:255;
        for(let k=0;k<3;k++){
          const v=photo===2?raw[s+k]:photo===0?255-raw[s]:raw[s];
          data[d+k]=alpha===1&&a?v*255/a:v;
        }
        data[d+3]=a;
      }
    }
    if(win && (i%32===31))await new Promise(resolve=>win.setTimeout(resolve,0));
  }
  return {data,width,height};
}
function siTiffExpand(src,len,compression,bad){
  const out=new Uint8Array(len);
  let at=0;
  if(compression===32773){
    for(let p=0;p<src.length&&at<len;){
      const code=src[p++];
      if(code===128)continue;
      const count=code<128?code+1:257-code;
      if(at+count>len||p>=src.length)bad();
      if(code<128){
        if(p+count>src.length)bad();
        out.set(src.subarray(p,p+count),at);p+=count;
      }else out.fill(src[p++],at,at+count);
      at+=count;
    }
  }else{
    // TIFF LZW uses most-significant-bit first packing and early width changes.
    const prefix=new Uint16Array(4096),tail=new Uint8Array(4096),stack=new Uint8Array(4097);
    let bit=0,width=9,next=258,prev=-1,first=0;
    while(at<len){
      if(bit+width>src.length*8)bad();
      const p=bit>>3;
      const code=((src[p]<<16|src[p+1]<<8|src[p+2])>>>(24-width-(bit&7)))&((1<<width)-1);
      bit+=width;
      if(code===256){width=9;next=258;prev=-1;continue;}
      if(code===257||code>next||(prev<0&&code>=256))bad();
      let c=code,top=0;
      if(c===next){stack[top++]=first;c=prev;}
      while(c>=258){stack[top++]=tail[c];c=prefix[c];}
      first=c;stack[top++]=c;
      if(at+top>len)bad();
      while(top)out[at++]=stack[--top];
      if(prev>=0&&next<4096){
        prefix[next]=prev;tail[next++]=first;
        if(width<12&&next===(1<<width)-1)width++;
      }
      prev=code;
    }
  }
  if(at!==len)bad();
  return out;
}
async function siTiffPreview(bytes){
  const win=Zotero.getMainWindow();
  const {width,height,data}=await siDecodeTiff(bytes,win);
  const canvas=win.document.createElementNS("http://www.w3.org/1999/xhtml","canvas");
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,height);
  image.data.set(data);ctx.putImageData(image,0,0);
  return canvas.toDataURL("image/png");
}
