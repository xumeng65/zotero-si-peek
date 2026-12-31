  // Supplementary context is sourced from the original document, never inferred.
  // Word: bounded consecutive text blocks following a numbered caption.
  // PDF: lazy-render original region up to the next known figure/table.
  function siDocxContinuation(blocks,captionIndex,picked,ref){
    const associated=new Set(picked);
    const paragraphs=[];
    let count=0,truncated=false;
    for(let i=captionIndex+1;i<blocks.length;i++){
      if(associated.has(i))continue;
      const b=blocks[i];
      if(b.type!=="p" || b.images?.length)break;
      const text=String(b.text||"").trim();
      if(!text)continue;
      const other=siRefs(text,true)[0];
      if(other && other.key!==ref.key)break;
      if(paragraphs.length>=30 || count+text.length>30000){truncated=true;break;}
      paragraphs.push(text);
      count+=text.length;
    }
    return {paragraphs,truncated};
  }
  function siPdfTailRect(viewBox, rect, siblings=[],current={},chars=[]) {
    if(!viewBox || !rect || viewBox.length!==4 || rect.length!==4 || ![...viewBox,...rect].every(Number.isFinite))return null;
    const [left,bottom,right,top]=viewBox;
    const figureBottom=Math.max(bottom,Math.min(top,Math.min(rect[1],rect[3])));
    // PDF coordinates increase upward. Look beyond the filtered search hits.
    let stop=bottom, start=figureBottom;
    for(const other of siblings){
      const r=other.rect;
      if(other===current||other.pageIndex!==current.pageIndex||
        !["figure","table"].includes(other.kind)||r?.length!==4||!r.every(Number.isFinite))continue;
      const upper=Math.max(r[1],r[3]);
      if(upper<=figureBottom && upper>stop)stop=Math.min(figureBottom,upper+2);
    }
    // Omit an already displayed caption only if its complete text matches
    // the first text below this crop. Preserve any uncertain extra content.
    const clean=s=>String(s||"").normalize("NFKC").replace(/\s/g,"");
    const caption=clean(current.detectedComment||current.comment);
    if(caption.length>=8 && Array.isArray(chars)){
      let prefix="",low=start;
      for(const ch of chars){
        const r=ch.rect;
        if(!r||!(r[1]>=stop && r[3]<=figureBottom+1))continue;
        prefix+=clean(ch.c);
        if(!caption.startsWith(prefix))break;
        low=Math.min(low,r[1]);
        if(prefix===caption){start=low;break;}
      }
    }
    if(right-left<2 || start-stop<4)return null;
    return [left,stop,right,start];
  }
  async function siPdfTail(analyzer,item,result,signal,siblings){
    const releaseDocument=await analyzer.openPdfDocuments.acquire(signal);
    let pdf,releaseRender;
    try{
      pdf=await analyzer.pdfEngine.open(item,signal);
      const page=await pdf.getPageData(result.pageIndex,signal);
      const rect=siPdfTailRect(page.viewBox,result.rect,siblings,result,page.chars);
      if(!rect)return null;
      releaseRender=await analyzer.pdfRenders.acquire(signal);
      const rendered=await pdf.renderRegions(result.pageIndex,[rect],signal);
      const bytes=rendered.images?.[0];
      if(!bytes?.byteLength)return null;
      return {url:bytesToDataURL(new Uint8Array(bytes),"image/png"),ratio:(rect[3]-rect[1])/(rect[2]-rect[0])};
    }finally{
      releaseRender?.();
      try{await pdf?.close();}finally{releaseDocument();}
    }
  }
