  // Supplementary context is sourced from the original document, never inferred.
  // Word: bounded consecutive text blocks following a numbered caption.
  // PDF: lazy-render original region between the figure and page bottom.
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
  function siPdfTailRect(viewBox, rect) {
    if(!viewBox || !rect || viewBox.length!==4 || rect.length!==4 || ![...viewBox,...rect].every(Number.isFinite))return null;
    const [left,bottom,right,top]=viewBox;
    const figureBottom=Math.max(bottom,Math.min(top,Math.min(rect[1],rect[3])));
    // PDF's canonical coordinates increase upward. The region below the crop
    // is from the PDF lower page boundary up to the figure's lower edge.
    if(right-left<2 || figureBottom-bottom<4)return null;
    return [left,bottom,right,figureBottom];
  }
  async function siPdfTail(analyzer,item,result,signal){
    const releaseDocument=await analyzer.openPdfDocuments.acquire(signal);
    let pdf,releaseRender;
    try{
      pdf=await analyzer.pdfEngine.open(item,signal);
      const page=await pdf.getPageData(result.pageIndex,signal);
      const rect=siPdfTailRect(page.viewBox,result.rect);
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
