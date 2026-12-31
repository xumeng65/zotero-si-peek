  // Direct PDF reference hit-testing via Zotero 10's processed page characters.
  // Only explicitly identified supplementary figure/table references are captured,
  // so ordinary figure links, citations, DOI/URL links and drag selections retain
  // Zotero's native behavior.
  var siClickBindings = new Map();
  var siClickTimer;
  var siClickTimerWindow;
  var siClickPageCache = new WeakMap();
  function siClickSpans(chars) {
    let text="", map=[];
    for(let i=0;i<chars.length;i++){
      const ch=chars[i];
      const value=String(ch.u ?? ch.c ?? "").normalize("NFKC").replace(/[‐‑‒–—−]/g,"-");
      text+=value;
      for(let j=0;j<value.length;j++)map.push(i);
      if(ch.paragraphBreakAfter){text+="\0";map.push(-1);}
      else if(ch.spaceAfter || ch.lineBreakAfter){text+=" ";map.push(-1);}
    }
    const spans=[];
    // Allow a panel letter, range and comma/and list, including a wrapped line.
    // Require an explicit Figure/Table and an S prefix (or Supplementary Figure).
    const pattern=/\b(?:(?:supplementary|supplemental|supporting(?:\s+information)?)\s+(?:fig(?:ure)?s?\.?|tables?\.?)\s*(?:s\s*[-.]?\s*)?|(?:fig(?:ure)?s?\.?|tables?\.?)\s*s\s*[-.]?\s*)\d+[a-z]?(?:\s*(?:-|,|\band\b|\bto\b)\s*s?\s*\d+[a-z]?)*/gi;
    let match;
    while((match=pattern.exec(text))){
      const value=match[0], refs=siRefs(value);
      if(!refs.length || !refs.every(r=>r.supplemental))continue;
      // Do not consume any bibliography URL or reference that happens to follow.
      const rects=[];
      for(let j=match.index;j<match.index+value.length;j++){
        const ci=map[j];
        if(ci<0)continue;
        const r=chars[ci]?.rect;
        if(r?.length===4 && r.every(Number.isFinite))rects.push(Array.from(r));
      }
      if(rects.length)spans.push({text:value,refs,rects});
    }
    return spans;
  }
  function siClickHit(spans,x,y) {
    for(const span of spans){
      if(span.rects.some(r=>x>=Math.min(r[0],r[2])-.25 && x<=Math.max(r[0],r[2])+.25 && y>=Math.min(r[1],r[3])-.5 && y<=Math.max(r[1],r[3])+.5))return span;
    }
    return null;
  }
  function siClickAt(view,event,reader) {
    // The PDF view is a content-realm JS object: passing a chrome-realm
    // event/plain object directly hides its fields from pointerEventToPosition.
    const coords={clientX:Number(event.clientX),clientY:Number(event.clientY)};
    if(!Number.isFinite(coords.clientX)||!Number.isFinite(coords.clientY))return null;
    const clone=typeof Components!=="undefined" && reader?._iframeWindow ? Components.utils.cloneInto(coords,reader._iframeWindow):coords;
    const pos=view.pointerEventToPosition(clone);
    if(!pos)return null;
    const page=view._pdfPages?.[pos.pageIndex];
    const chars=page?.chars;
    if(!chars?.length)return null;
    let spans=siClickPageCache.get(chars);
    if(!spans){spans=siClickSpans(chars);siClickPageCache.set(chars,spans);}
    const [x,y]=pos.rects[0];
    const hit=siClickHit(spans,x,y);
    return hit ? {...hit,spot:{pageIndex:pos.pageIndex,x,y}} : null;
  }
  function siClickAnchor(view,event,outerDoc) {
    try {
      const frame=view._iframe || view._iframeWindow?.frameElement;
      const rect=frame?.getBoundingClientRect();
      return {x:event.clientX+(rect?.left||0),y:event.clientY+(rect?.top||0)};
    } catch { return {x:Math.max(0,outerDoc.defaultView.innerWidth*.5),y:80}; }
  }
  function siClickAttach(reader,doc) {
    const current=siClickBindings.get(reader)||new Map();
    siClickBindings.set(reader,current);
    const views=[reader._internalReader?._primaryView,reader._internalReader?._secondaryView].filter(Boolean);
    for(const [view,dispose] of current)if(!views.includes(view)){dispose();current.delete(view);}
    for(const view of views){
      if(current.has(view))continue;
      const target=view._iframe?.contentDocument || view._iframeWindow?.document || view._iframeWindow;
      if(!target || typeof view.pointerEventToPosition!=="function" || typeof view._clearPointerAction!=="function")continue;
      let down=null, mouseDown=null, consumeClickUntil=0;
      const plain=e=>e.button===0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && (e.pointerType===undefined || e.pointerType==="mouse");
      const start=e=>{down=plain(e)?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;};
      const mouseStart=e=>{mouseDown=plain(e)?{x:e.clientX,y:e.clientY}:null;};
      const cancel=()=>{down=null;mouseDown=null;};
      const end=e=>{
        const previous=down; down=null;
        try {
          if(!plain(e) || !previous || previous.id!==e.pointerId || Math.hypot(e.clientX-previous.x,e.clientY-previous.y)>4)return;
          // Leave existing annotations, text drags, and drawing tools alone.
          if(view.action?.triggered || view._dragging || view._textAnnotationFocused?.())return;
          const hit=siClickAt(view,e,reader);
          if(!hit){if(siPeekSessions.get(reader)?.anchored)siPeekSessions.get(reader).close();return;}
          // Clean up native pointer and hover state before suppressing native
          // pointerup navigation to publisher URLs / PDF destinations.
          view._nativeTextSelection?.handlePointerUp?.();
          view._clearPointerAction();
          view._setSelectionRanges?.();
          try {view._overlayPopupDelayer?.close?.(()=>{view._selectedOverlay=null;view._onSetOverlayPopup?.(null);});}catch{}
          view._render?.();
          e.preventDefault();e.stopImmediatePropagation();
          consumeClickUntil=Date.now()+250;
          siPeekOpen(reader,doc,hit.text,siClickAnchor(view,e,doc),hit.spot);
        }catch(error){Zotero.logError(error);}
      };
      const click=e=>{
        const prev=mouseDown;mouseDown=null;
        if(Date.now()<consumeClickUntil&&plain(e)){e.preventDefault();e.stopImmediatePropagation();consumeClickUntil=0;return;}
        if(!plain(e)||!prev||Math.hypot(prev.x-e.clientX,prev.y-e.clientY)>4)return;
        try {
          const hit=siClickAt(view,e,reader);
          if(!hit)return;
          e.preventDefault();e.stopImmediatePropagation();
          siPeekOpen(reader,doc,hit.text,siClickAnchor(view,e,doc),hit.spot);
        }catch(error){Zotero.logError(error);}
      };
      const key=e=>{if(e.key==="Escape" && siPeekSessions.get(reader)?.anchored){e.preventDefault();e.stopPropagation();siPeekSessions.get(reader).close();}};
      target.addEventListener("pointerdown",start,true);
      target.addEventListener("mousedown",mouseStart,true);
      target.addEventListener("pointerup",end,true);
      target.addEventListener("pointercancel",cancel,true);
      target.addEventListener("click",click,true);
      target.addEventListener("keydown",key,true);
      current.set(view,()=>{
        try{target.removeEventListener("pointerdown",start,true);target.removeEventListener("mousedown",mouseStart,true);target.removeEventListener("pointerup",end,true);target.removeEventListener("pointercancel",cancel,true);target.removeEventListener("click",click,true);target.removeEventListener("keydown",key,true);}catch{}
      });
    }
  }
  function siClickDetach(reader){
    const records=siClickBindings.get(reader);
    if(records)for(const dispose of records.values())dispose();
    siClickBindings.delete(reader);
  }
  function siClickStart(){
    const win=Zotero.getMainWindow();
    if(!win)return;
    siClickTimerWindow=win;
    const hydrate=()=>{
      const readers=Array.from(Zotero.Reader._readers||[]);
      for(const reader of [...siClickBindings.keys()])if(!readers.includes(reader))siClickDetach(reader);
      for(const reader of readers) {
        try{
          if(reader.type!=="pdf")continue;
          const doc=reader._iframeWindow?.document;
          if(doc?.getElementById("reader-ui"))siClickAttach(reader,doc);
        }catch(error){Zotero.logError(error);}
      }
    };
    hydrate();
    siClickTimer=win.setInterval(hydrate,800);
  }
  function siClickStop(){
    if(siClickTimer!==undefined){siClickTimerWindow?.clearInterval(siClickTimer);siClickTimer=undefined;}
    for(const reader of [...siClickBindings.keys()])siClickDetach(reader);
    siClickPageCache=new WeakMap();
  }
