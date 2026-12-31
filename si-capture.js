// SI Peek: explicit, local-only screenshot storage. Zotero's PDF crop cache
// must not be used for images that do not exist on the cited PDF page.
const siShotNodes=new Set();
function siCaptureCleanup(){
  for(const n of siShotNodes)n.remove();
  siShotNodes.clear();
}
function siShotRect(box,w,h,a,b){
  if(![box.left,box.top,box.width,box.height,w,h,a.x,a.y,b.x,b.y].every(Number.isFinite)
    || Math.min(box.width,box.height,w,h)<=0)return null;
  const scale=Math.min(box.width/w,box.height/h);
  const ox=box.left+(box.width-w*scale)/2,oy=box.top+(box.height-h*scale)/2;
  const x1=Math.max(0,Math.floor((Math.min(a.x,b.x)-ox)/scale));
  const y1=Math.max(0,Math.floor((Math.min(a.y,b.y)-oy)/scale));
  const x2=Math.min(w,Math.ceil((Math.max(a.x,b.x)-ox)/scale));
  const y2=Math.min(h,Math.ceil((Math.max(a.y,b.y)-oy)/scale));
  if(x2-x1<2||y2-y1<2)return null;
  return [x1,y1,x2-x1,y2-y1];
}
function siShotPath(item,key){
  if(!Number.isSafeInteger(item.libraryID)||item.libraryID<0||
    ![item.key,key].every(k=>typeof k==="string"&&/^[A-Z0-9]{8}$/.test(k)))throw Error("无效的附件或批注标识");
  return PathUtils.join(Zotero.DataDirectory.dir,"si-peek-shots",String(item.libraryID),item.key,key+".png");
}
function siShotBytes(url){
  const prefix="data:image/png;base64,";
  if(!url.startsWith(prefix))throw Error("截图生成失败，请缩小选区");
  const raw=Zotero.getMainWindow().atob(url.slice(prefix.length));
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}
function siShotCopy(url){
  const C=Components.classes,I=Components.interfaces;
  const image=C["@mozilla.org/image/tools;1"].getService(I.imgITools).decodeImageFromArrayBuffer(siShotBytes(url).buffer,"image/png");
  const t=C["@mozilla.org/widget/transferable;1"].createInstance(I.nsITransferable);
  t.init(null);
  t.addDataFlavor("application/x-moz-nativeimage");
  t.setTransferData("application/x-moz-nativeimage",image);
  C["@mozilla.org/widget/clipboard;1"].getService(I.nsIClipboard).setData(t,null,I.nsIClipboard.kGlobalClipboard);
}
function siShotPosition(reader,spot){
  const view=reader._internalReader?._primaryView;
  const pageIndex=spot?.pageIndex??view?._getVisiblePageIndex?.()??reader._internalReader?._state?.primaryViewStats?.pageIndex;
  if(!Number.isInteger(pageIndex)||pageIndex<0)throw Error("无法定位正文页，请直接点击正文 SI 图号");
  const page=view?._pdfPages?.[pageIndex];
  const rect=page?.chars?.find(c=>c.rect?.length===4)?.rect;
  const x=spot?.x??rect?.[0],y=spot?.y??rect?.[1];
  if(![x,y].every(Number.isFinite))throw Error("无法定位正文引用，请直接点击 SI 图号");
  const left=Math.max(0,Math.round(x)-26),bottom=Math.max(0,Math.round(y)-10);
  return {pageIndex,rects:[[left,bottom,left+20,bottom+20]]};
}
async function siShotSave(reader,spot,url,caption){
  const item=reader._item;
  if(!item?.isPDFAttachment()||!item.isEditable()||reader._internalReader?._state?.readOnly)throw Error("正文附件不可编辑，可改用复制截图");
  const position=siShotPosition(reader,spot);
  const key=Zotero.Utilities.generateObjectKey(),path=siShotPath(item,key);
  const [x,y]=position.rects[0];
  const note={key,type:"note",position,color:"#a28ae5",comment:caption,
    tags:[{name:"SI Peek"}],pageLabel:String(reader._internalReader?._state?.pageLabels?.[position.pageIndex]||position.pageIndex+1),
    sortIndex:getSortIndex(position.pageIndex,x,1000-y)};
  await IOUtils.makeDirectory(PathUtils.parent(path),{createAncestors:true,ignoreExisting:true});
  await IOUtils.write(path,siShotBytes(url),{noOverwrite:true});
  let saved;
  try{saved=await Zotero.Annotations.saveFromJSON(item,note);}
  catch(err){await IOUtils.remove(path,{ignoreAbsent:true}).catch(()=>{});throw err;}
  try{
    await reader.setAnnotations([saved]);
    reader._internalReader.toggleSidebar(true);
    reader._internalReader.setSidebarView("annotations");
  }catch(err){Zotero.logError(err);}
  return saved;
}
function siShotDrag(annotation,attachmentItemID,url,w,h){
  const width=Math.min(300,w*.6),height=width*h/w;
  const [x,y]=annotation.position.rects[0];
  return {id:annotation.id,type:"image",attachmentItemID,image:url,
    position:{pageIndex:annotation.position.pageIndex,rects:[[x,y,x+width,y+height]]},
    comment:annotation.comment||"",color:annotation.color,pageLabel:annotation.pageLabel,
    tags:[],sortIndex:annotation.sortIndex};
}
function siCaptureSidebar({reader,doc,params,append}){
  const a=params?.annotation;
  if(a?.type!=="note"||!a.tags?.some(t=>t.name==="SI Peek"))return;
  const marker=doc.createElement("span");marker.textContent="SI";
  append(marker);
  const header=marker.closest("header");
  if(!header)return;
  const preview=header.parentElement;
  for(const n of siShotNodes)if(n.isConnected&&n.parentElement===preview&&n.dataset.shot===a.id){
    n.siAnnotation=a;return;
  }
  for(const n of siShotNodes)if(!n.isConnected||n.parentElement===preview){n.remove();siShotNodes.delete(n);}
  const node=doc.createElement("div");
  node.dataset.shot=a.id;node.siAnnotation=a;
  for(const type of ["pointerdown","mousedown","mouseup","pointerup","click"])node.addEventListener(type,e=>e.stopPropagation());
  node.style.cssText="margin:5px 8px;font-size:12px;overflow:hidden";
  node.textContent="正在读取 SI 截图…";
  header.after(node);siShotNodes.add(node);
  (async()=>{
    const path=siShotPath(reader._item,a.id);
    if(!await IOUtils.exists(path)){node.textContent="本机没有此 SI 截图";return;}
    const url=bytesToDataURL(await IOUtils.read(path),"image/png");
    if(!node.isConnected||!siShotNodes.has(node))return;
    const image=doc.createElement("img");image.src=url;image.draggable=false;
    const handle=doc.createElement("div");handle.draggable=true;handle.style.cssText="cursor:grab;user-select:none";
    handle.append(image);
    image.style.cssText="display:block;width:100%;height:auto;pointer-events:none;";
    image.title="拖入 Zotero 笔记 · 单击复制截图";
    handle.title=image.title;handle.draggable=false;
    // Keep pointer capture across the PDF iframe. Only accept a drop inside
    // the same visible note editor that was open at pointerdown.
    let drag=null;
    const currentEditor=()=>reader._window?.ZoteroContextPane?.activeEditor?.getCurrentInstance();
    handle.addEventListener("pointerdown",e=>{
      if(e.button!==0||!e.isPrimary)return;
      e.stopPropagation();e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.screenX,y:e.screenY,editor:currentEditor()};
    });
    handle.addEventListener("pointermove",e=>{
      if(drag?.id!==e.pointerId)return;
      if(Math.hypot(e.screenX-drag.x,e.screenY-drag.y)>5){
        handle.style.opacity=".6";handle.style.cursor="grabbing";
        insert.textContent="拖至右侧已打开的笔记";
      }
    });
    const finish=()=>{drag=null;handle.style.opacity="1";handle.style.cursor="grab";};
    handle.addEventListener("pointercancel",finish);
    handle.addEventListener("lostpointercapture",finish);
    handle.addEventListener("pointerup",e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const start=drag;finish();e.stopPropagation();
      if(Math.hypot(e.screenX-start.x,e.screenY-start.y)<=5){
        try{siShotCopy(url);insert.textContent="已复制 · 插入当前笔记";}catch{insert.textContent="复制失败 · 插入当前笔记";}
        return;
      }
      const editor=currentEditor(),win=editor?._iframeWindow;
      if(!win||editor!==start.editor){insert.textContent="请先打开右侧笔记";return;}
      const x=e.screenX-win.mozInnerScreenX,y=e.screenY-win.mozInnerScreenY;
      if(x>=0&&x<win.innerWidth&&y>40&&y<win.innerHeight&&win.document.visibilityState==="visible"){
        void addShot(editor);
      }else insert.textContent="插入当前笔记";
    });
    const insert=doc.createElement("button");insert.type="button";
    insert.textContent="插入当前笔记";insert.style.cssText="display:block;padding:4px 7px;margin:5px 0;background:#f4efff;color:#503481;border-radius:4px;cursor:pointer";
    insert.addEventListener("click",e=>{e.stopPropagation();void addShot(currentEditor());});
    async function addShot(editor){
      if(insert.disabled)return;
      try{

        if(!editor){insert.textContent="请先打开右侧笔记";return;}
        if(!image.naturalWidth)await image.decode();
        insert.disabled=true;
        const data=siShotDrag(node.siAnnotation,reader._item.id,url,image.naturalWidth,image.naturalHeight);
        editor.focus();await editor.insertAnnotations([data]);
        insert.textContent="已插入当前笔记";
      }catch(err){insert.textContent="插入失败，请复制后粘贴";Zotero.logError(err);}
      finally{insert.disabled=false;}
    }
    node.replaceChildren(handle,insert);
  })().catch(err=>{node.textContent="无法读取 SI 截图";Zotero.logError(err);});
}
function siCaptureControls({reader,doc,visual,img,item,result,spot,make,button,status}){
  const frame=make("div",null,"position:relative;display:block;margin:4px 0;");
  img.replaceWith(frame);img.style.margin="0";frame.append(img);
  const bar=make("div",null,"display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0");
  frame.before(bar);
  const overlay=make("div",null,"position:absolute;inset:0;touch-action:none;cursor:crosshair;user-select:none;overflow:hidden;display:none;");
  const outline=make("div",null,"pointer-events:none;position:absolute;outline:2px solid #6950ce;background:#9077fc22;box-shadow:0 0 0 9999px #1113;display:none");
  frame.append(overlay);overlay.append(outline);
  let active=false,start=null,pointer=null,area=null,busy=false;
  function reset(){
    start=null;pointer=null;area=null;outline.style.display="none";
    copy.disabled=save.disabled=true;
  }
  function display(on){
    active=on;reset();
    overlay.style.display=on?"block":"none";
    toggle.textContent=on?"取消框选":"框选截图";
    copy.style.display=save.style.display=on?"inline-block":"none";
    status.textContent=on?"拖动框选图片。保存后可在正文左栏评论，拖动缩略图可插入笔记。":"已退出框选";
  }
  const toggle=button("框选截图",()=>{if(!busy)display(!active);});
  const copy=button("复制截图",()=>capture(false));
  const save=button("保存到正文左栏",()=>capture(true));
  save.title="新增正文便签批注，截图保存在本机 Zotero 数据目录，不随批注同步。";
  copy.style.display=save.style.display="none";
  bar.append(toggle,copy,save);
  img.addEventListener("click",()=>{frame.style.width=img.style.maxHeight==="none"?"max-content":"100%";});
  function draw(e){
    const b=overlay.getBoundingClientRect();
    const x=Math.max(b.left,Math.min(e.clientX,b.right)),y=Math.max(b.top,Math.min(e.clientY,b.bottom));
    Object.assign(outline.style,{display:"block",left:Math.min(start.x,x)-b.left+"px",top:Math.min(start.y,y)-b.top+"px",width:Math.abs(start.x-x)+"px",height:Math.abs(start.y-y)+"px"});
    area=siShotRect(img.getBoundingClientRect(),img.naturalWidth,img.naturalHeight,start,{x,y});
  }
  overlay.addEventListener("pointerdown",e=>{
    if(busy||!active||e.button!==0||pointer!==null)return;
    e.preventDefault();e.stopPropagation();reset();
    overlay.setPointerCapture(e.pointerId);pointer=e.pointerId;start={x:e.clientX,y:e.clientY};
  });
  overlay.addEventListener("pointermove",e=>{if(start&&pointer===e.pointerId)draw(e);});
  overlay.addEventListener("pointerup",e=>{
    if(!start||pointer!==e.pointerId)return;
    draw(e);start=null;pointer=null;
    copy.disabled=save.disabled=!area;
    status.textContent=area?"选区 "+area[2]+" × "+area[3]+" px · 可重新框选":"请在图片内重新框选";
  });
  overlay.addEventListener("pointercancel",reset);
  overlay.addEventListener("lostpointercapture",()=>{if(start)reset();});
  async function capture(persist){
    if(!area||busy)return;
    busy=true;toggle.disabled=copy.disabled=save.disabled=true;
    try{
      const [x,y,w,h]=area;
      if(w*h>24000000||Math.max(w,h)>16000)throw Error("选区过大，请缩小后再试");
      const canvas=doc.createElement("canvas");canvas.width=w;canvas.height=h;
      canvas.getContext("2d").drawImage(img,x,y,w,h,0,0,w,h);
      const url=canvas.toDataURL("image/png");
      if(persist){
        const label=result.tag||siRefs(result.comment||"",true)[0]?.label||"SI";
        await siShotSave(reader,spot,url,label+" · "+item.getDisplayTitle()+(result.format==="docx"?"":" · p. "+(result.pageLabel||result.pageIndex+1)));
        display(false);status.textContent="已保存正文便签。截图仅存本机，拖动左栏缩略图可插入笔记。";
      }else{siShotCopy(url);status.textContent="截图已复制";}
    }finally{busy=false;toggle.disabled=false;copy.disabled=save.disabled=!area;}
  }
}
