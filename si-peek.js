  // SI Peek local modification for PDF Figure 1.0.9.
  // Reuses upstream resultStore and layoutAnalyzer, never invokes formula OCR.
  function siRefs(value, captionOnly = false) {
    const text = String(value || "").normalize("NFKC").replace(/[‐‑‒–—−]/g, "-");
    const pattern = /\b(?:(supplementary|supplemental|supporting(?:\s+information)?)\s+)?(fig(?:ure)?s?\.?|tables?\.?)\s*((?:s\s*[-.]?\s*)?\d+)(?:\s*([a-z])(?![a-z]))?/gi;
    const result = [];
    const add = (kind, supplemental, n) => {
      n = Number(n);
      if (!Number.isSafeInteger(n) || n < 1) return;
      const key = kind + ":" + (supplemental ? "S" : "") + n;
      if (!result.some(x => x.key === key)) result.push({key, kind, supplemental, n, label: (kind === "figure" ? "Fig. " : "Table ") + (supplemental ? "S" : "") + n});
    };
    let m;
    while ((m = pattern.exec(text))) {
      const prefix = text.slice(0, m.index);
      if (captionOnly && !/^(?:\s|[:*•#]|\[|\])*$/.test(prefix)) break;
      const kind = /^fig/i.test(m[2]) ? "figure" : "table";
      const supplemental = Boolean(m[1] || /^s/i.test(m[3]));
      const n = Number(m[3].replace(/[^0-9]/g, ""));
      add(kind, supplemental, n);
      if (captionOnly) break;
      let end = pattern.lastIndex;
      let previous = n;
      let rest;
      while ((rest = /^(\s*(?:,|;|and\b|to\b|-)\s*)(s\s*[-.]?\s*)?(\d+)(?:[a-z](?![a-z]))?/i.exec(text.slice(end)))) {
        const next = Number(rest[3]);
        if (/[-]|\bto\b/i.test(rest[1]) && next > previous && next - previous <= 25) {
          for (let i = previous + 1; i <= next; i++) add(kind, supplemental || !!rest[2], i);
        } else add(kind, supplemental || !!rest[2], next);
        previous = next; end += rest[0].length;
      }
      pattern.lastIndex = end;
    }
    // Manual toolbar accepts S8, and defaults an unqualified S8 to both kinds.
    if (!captionOnly && !result.length) {
      const bare = /^\s*S\s*[-.]?\s*(\d+)\s*[a-z]?\s*$/i.exec(text);
      if (bare) { add("figure", true, bare[1]); add("table", true, bare[1]); }
    }
    return result;
  }
  function siMatch(entry, refs) {
    const result = entry.result;
    const labels = [...siRefs(result.comment, true), ...siRefs(result.detectedComment, true)];
    if (!labels.length) labels.push(...siRefs(result.tag, true).filter(x=>x.supplemental));
    return refs.some(ref => labels.some(label => {
      if (ref.kind !== label.kind || ref.n !== label.n || result.kind !== ref.kind) return false;
      // Do not silently equate an ordinary Figure 1 with SI Figure S1.
      return ref.supplemental === label.supplemental;
    }));
  }
  function siReferenceOrder(entries,refs){
    return entries.map(entry=>({entry,index:refs.findIndex(ref=>siMatch(entry,[ref]))}))
      .filter(x=>x.index>=0).sort((a,b)=>a.index-b.index).map(x=>x.entry);
  }
  var siPeekSessions = new Map();
  var siPeekToolbar = new Map();
  var siPeekHandlers = [];
  function siPeekStart() {
    const add = (type, callback) => {
      const handler = (event) => { try { callback(event); } catch(error) { Zotero.logError(error); } };
      Zotero.Reader.registerEventListener(type, handler, config.addonID);
      siPeekHandlers.push([type, handler]);
    };
    add("renderTextSelectionPopup", ({reader, doc, params, append}) => {
      if (reader.type !== "pdf") return;
      const selected = String(params?.annotation?.text || "");
      const refs = siRefs(selected);
      if (!refs.length) return;
      const b = doc.createElement("button");
      b.textContent = "SI 图表 · " + refs.slice(0,2).map(x=>x.label).join(", ");
      b.title = "查看同一文献附件中的图表";
      b.style.cssText = "padding:5px 8px;margin:3px;border:1px solid #8a78b5;border-radius:5px;cursor:pointer;background:#7661a8;color:white;font-size:12px;";
      b.addEventListener("click", e => { e.stopPropagation(); siPeekOpen(reader, doc, selected); });
      append(b);
    });
    add("renderSidebarAnnotationHeader",siCaptureSidebar);
    add("renderToolbar", ({reader, doc}) => siPeekAddToolbar(reader, doc));
    // Existing readers may have rendered their toolbar before the extension started.
    const win = Zotero.getMainWindow();
    const hydrate = () => {
      if (!siPeekHandlers.length) return;
      for (const reader of Zotero.Reader._readers || []) {
        try { siPeekAddToolbar(reader, reader._iframeWindow?.document); } catch(error) { Zotero.logError(error); }
      }
    };
    hydrate();
    if (win) win.setTimeout(hydrate, 1500);
    siClickStart();
  }
  function siPeekAddToolbar(reader, doc) {
    if (reader.type !== "pdf" || !doc?.getElementById("reader-ui")) return;
    if (siPeekToolbar.get(reader)?.isConnected) return;
    const b = doc.createElement("button");
    b.id = "si-peek-toolbar";
    b.textContent = "SI";
    b.title = "查找当前文献的正文或 SI 图表 (⌥⇧S)";
    b.style.cssText = "position:fixed;right:12px;top:48px;z-index:90;background:#7661a8;color:white;border:none;border-radius:6px;padding:5px 10px;font:600 12px system-ui;cursor:pointer;box-shadow:0 1px 5px #0003;";
    b.addEventListener("click", () => siPeekOpen(reader, doc, ""));
    const key = e => {
      if (e.altKey && e.shiftKey && e.code === "KeyS" && !e.repeat) {
        e.preventDefault(); e.stopPropagation();
        const view = reader._internalReader?._primaryView;
        let selected = "";
        try { selected = String(e.target?.ownerDocument?.getSelection?.() || view?._iframeWindow?.getSelection?.() || ""); } catch {}
        siPeekOpen(reader, doc, selected);
      }
    };
    const keyDocs = new Set([doc]);
    for (const view of [reader._internalReader?._primaryView, reader._internalReader?._secondaryView]) {
      try { if (view?._iframeDocument) keyDocs.add(view._iframeDocument); } catch {}
    }
    for (const keyDoc of keyDocs) keyDoc.addEventListener("keydown", key, true);
    const cleanup = () => {
      for (const keyDoc of keyDocs) keyDoc.removeEventListener("keydown", key, true);
      siPeekSessions.get(reader)?.close();
      siClickDetach(reader);
      b.remove();
      siPeekToolbar.delete(reader);
    };
    b.siCleanup = cleanup;
    doc.defaultView?.addEventListener("pagehide", cleanup, {once:true});
    doc.body.append(b);
    siPeekToolbar.set(reader, b);
  }
  function siPeekStop() {
    siClickStop();
    siCaptureCleanup();
    siDocxCache.clear();
    for (const [type, handler] of siPeekHandlers) Zotero.Reader.unregisterEventListener(type, handler);
    siPeekHandlers.length = 0;
    for (const session of [...siPeekSessions.values()]) session.close();
    for (const button of [...siPeekToolbar.values()]) button.siCleanup?.();
    siPeekToolbar.clear();
  }
  function siPeekOpen(reader, doc, initial, anchor = null, spot = null) {
    siPeekSessions.get(reader)?.close();
    const {resultStore, layoutAnalyzer} = ensureServices();
    const make = (tag, text, style) => {
      const el = doc.createElement(tag);
      if (text != null) el.textContent = text;
      if (style) el.style.cssText = style;
      return el;
    };
    const pane = make("section", null, "position:fixed;top:80px;right:16px;width:min(640px,calc(100vw - 32px));max-height:calc(100vh - 100px);display:flex;flex-direction:column;overflow:hidden;z-index:2147483000;background:#fff;color:#25232b;border:1px solid #b7afc7;border-radius:12px;box-shadow:0 10px 50px #0006;font:13px/1.45 system-ui;");
    if(anchor){
      const w=doc.defaultView.innerWidth, h=doc.defaultView.innerHeight;
      const width=Math.min(860,Math.max(240,w-32));
      const height=Math.min(h-32,Math.max(220,Math.round(h*.78)));
      const left=anchor.x+width+24<=w ? anchor.x+12 : Math.max(16,anchor.x-width-12);
      const top=Math.max(16,Math.min(anchor.y+14,h-height-16));
      pane.style.width=width+"px"; pane.style.maxHeight=height+"px";
      pane.style.left=Math.max(16,Math.min(left,w-width-16))+"px"; pane.style.top=top+"px"; pane.style.right="auto";
    }
    pane.setAttribute("role", "dialog");
    pane.setAttribute("aria-label","SI 图表预览");
    const head = make("div",null,"padding:12px 14px;display:flex;align-items:center;gap:8px;border-bottom:1px solid #ddd;background:#f5f2fa;");
    const title = make("strong",anchor?(siRefs(initial).map(x=>x.label).join(" · ")||"SI 图表预览"):"SI 图表预览","flex:1;font-size:15px;");
    function button(label, fn) {
      const b=make("button",label,"border:1px solid #bcb4cd;background:#f6f2ff;color:#44366a;border-radius:5px;padding:6px 10px;font:inherit;cursor:pointer;white-space:normal;");
      b.type="button"; b.addEventListener("click", () => { Promise.resolve().then(fn).catch(error => { if (!closed) status.textContent = String(error.message || error); Zotero.logError(error); }); }); return b;
    }
    const closeButton=button("×",()=>close());
    head.append(title, closeButton);
    const form=make("form",null,"display:flex;gap:8px;padding:12px 14px 3px;");
    const input=make("input",null,"padding:7px 9px;border:1px solid #bcb4cd;border-radius:5px;background:white;color:#25232b;font:inherit;width:0;flex:1;");
    input.type="search"; input.placeholder="Fig. S8 / Table S2 / S12";
    const initialRefs=siRefs(initial);
    input.value=initialRefs.map(x=>x.label).join(", ");
    const find=button("查找",()=>search(false)); form.append(input,find);
    form.addEventListener("submit", e=>{e.preventDefault(); void search(false).catch(reportError);});
    const controls=make("div",null,"display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px;");
    const parseButton=button("解析 SI PDF",()=>search(true));
    const allButton=button("浏览已识别图表",()=>browse());
    const cancelButton=button("取消解析",()=>controller?.abort()); cancelButton.hidden=true;
    controls.append(parseButton,allButton,cancelButton);
    const status=make("div","输入图号或从正文中选中图号。","padding:0 14px 10px;color:#554a68;white-space:pre-wrap;");
    const results=make("div",null,"overflow:auto;min-height:0;padding:0 14px 14px;overscroll-behavior:contain;");
    if(anchor){form.style.display="none";controls.style.display="none"; const expand=button("搜索",()=>{form.style.display="flex";controls.style.display="flex";input.focus();});head.insertBefore(expand,closeButton);}
    pane.append(head,form,controls,status,results);
    doc.body.append(pane);
    let closed=false, controller=null, generation=0, busy=false;
    const contextControllers=new Set();
    function cancelContexts(){for(const c of contextControllers)c.abort();contextControllers.clear();}
    function reportError(error) { if (!closed) status.textContent=String(error.message || error); if (!isCancellationError(error)) Zotero.logError(error); }
    function close() {
      if (closed) return;
      closed=true; generation++; controller?.abort(); cancelContexts();
      pane.remove(); doc.removeEventListener("keydown",escape,true); doc.removeEventListener("pointerdown",outside,true);
      if (siPeekSessions.get(reader)?.close===close) siPeekSessions.delete(reader);
    }
    function escape(e) { if (e.key==="Escape" && !closed) {e.stopPropagation();e.preventDefault();close();} }
    function outside(e){if(anchor&&!pane.contains(e.target))close();}
    doc.addEventListener("keydown",escape,true);
    doc.addEventListener("pointerdown",outside,true);
    siPeekSessions.set(reader,{close,anchored:!!anchor});
    function setBusy(value) {
      busy=value; parseButton.disabled=value; allButton.disabled=value; find.disabled=value; input.disabled=value; cancelButton.hidden=!value;
    }
    async function attachments() {
      const current=reader._item;
      const parent=current.parentID ? await Zotero.Items.getAsync(current.parentID) : null;
      const ids=parent ? parent.getAttachments() : [current.id];
      const items=await Zotero.Items.getAsync(ids);
      return [current,...items.filter(item=>item && item.id!==current.id && !item.deleted && (item.isPDFAttachment() || siIsDocx(item)))];
    }
    let readErrors=[];
    async function loadEntries(items) {
      const groups=[];
      const errors=[];
      for (const item of items) {
        try {
          const list=siIsDocx(item) ? await siLoadDocx(item) : await resultStore.list(item);
          groups.push(...list.filter(r=>r.kind==="figure" || r.kind==="table").map(result=>({item,result,siblings:list})));
        } catch(error) { errors.push(item.getDisplayTitle()+": "+String(error.message||error)); Zotero.logError(error); }
      }
      readErrors=errors;
      return groups;
    }
    function readIssue() { return readErrors.length ? "\n附件读取失败："+readErrors.join("\n") : ""; }
    function addContext(card,item,result,token,siblings){
      const word=result.format==="docx";
      const ctx=result.continuation?.paragraphs||[];
      const wrap=make("div",null,"border-top:1px solid #e6e1eb;padding-top:9px;margin-top:9px;");
      const line=make("label",null,"display:flex;align-items:center;gap:10px;font-size:12px;color:#4c4260;");
      const name=make("span","图后内容","white-space:nowrap;font-weight:600;");
      const slider=make("input",null,"flex:1;min-width:70px;accent-color:#7661a8;cursor:pointer;");
      slider.type="range";slider.min="0";slider.max=String(word?Math.max(ctx.length,1):100);slider.step=String(word?1:5);slider.value="0";
      slider.setAttribute("aria-label",word?"显示图注后的额外说明段落":"展开图后内容，最多到同页下一张已识别图表");
      const value=make("span",word?(ctx.length?"0 / "+ctx.length+" 段":"无后续段落"):"0%","flex:0 0 auto;white-space:nowrap;");
      const extra=make("div",null,"white-space:pre-wrap;overflow-wrap:anywhere;margin-top:7px;color:#25232b;");
      extra.style.display="none";
      line.append(name,slider,value);wrap.append(line,extra);card.append(wrap);
      if(word){
        if(!ctx.length){slider.disabled=true;slider.style.cursor="default";}
        slider.addEventListener("input",()=>{
          const n=Number(slider.value);
          value.textContent=n+" / "+ctx.length+" 段";
          extra.replaceChildren();
          extra.style.display=n?"block":"none";
          for(const text of ctx.slice(0,n))extra.append(make("p",text,"margin:0 0 10px;line-height:1.55;"));
          if(n===ctx.length&&result.continuation?.truncated)extra.append(make("p","后续内容较长，更多请查看原附件。","color:#706682;"));
        });
        return;
      }
      let loaded=null,loading=null,clip=null,img=null,failed=false;
      const show=()=>{
        const n=Number(slider.value);value.textContent=n+"%";
        extra.style.display=n?"block":"none";
        if(clip&&img&&loaded){
          // Set a pixel crop based on rendered width and known page-region aspect.
          // Content stays at original proportions; the slider reveals from the top.
          const width=clip.clientWidth||card.clientWidth||300;
          clip.style.maxHeight=Math.max(0,Math.ceil(width*loaded.ratio*n/100))+"px";
        }
      };
      async function load(){
        const n=Number(slider.value);
        show();
        if(!n || loaded || loading || failed)return;
        const ctrl=new doc.defaultView.AbortController();
        contextControllers.add(ctrl);
        extra.textContent="正在加载原 PDF 图下区域…";
        loading=siPdfTail(layoutAnalyzer,item,result,ctrl.signal,siblings);
        try{
          const data=await loading;
          if(closed||token!==generation||ctrl.signal.aborted)return;
          extra.replaceChildren();
          if(!data){value.textContent="无更多说明";slider.disabled=true;extra.style.display="none";failed=true;return;}
          loaded=data;
          clip=make("div",null,"overflow:hidden;width:100%;");
          img=make("img",null,"display:block;width:100%;height:auto;background:white;");
          img.alt="原 PDF 图表下方区域";img.src=data.url;
          clip.append(img);extra.append(clip);
          show();
        } catch(error) {
          if(!ctrl.signal.aborted && !closed && token===generation){extra.textContent="无法读取图下区域："+String(error.message||error);failed=true;Zotero.logError(error);}
        } finally {contextControllers.delete(ctrl);loading=null;}
      }
      slider.addEventListener("input",()=>void load());
    }
    async function showEntries(entries, token) {
      if (closed || token!==generation) return;
      cancelContexts();results.replaceChildren();
      for (const entry of entries) {
        if (closed || token!==generation) return;
        const {item,result}=entry;
        const card=make("div",null,"border:1px solid #ddd6e8;border-radius:8px;padding:10px;margin:0 0 10px;background:#fff;");
        const isWord=result.format==="docx";
        const ref=siRefs(result.comment,true)[0]||siRefs(result.tag,true)[0];
        const label=make("strong",(ref?ref.label+" · ":"")+item.getDisplayTitle()+(isWord?" · Word":(" · p. "+(result.pageLabel || result.pageIndex+1))),"display:block;margin-bottom:6px;overflow-wrap:anywhere;");
        const info=make("div",result.comment || "(未检测到图注)","white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 10px;");
        const source=button(isWord?"打开 Word 附件":"打开原图所在页",()=>isWord?Zotero.getActiveZoteroPane().viewAttachment(item.id):Zotero.Reader.open(item.id,{position:{pageIndex:result.pageIndex,rects:[result.rect]}},{openInBackground:false}));
        const visual=make("div",null,"overflow:auto;max-width:100%;");
        card.append(label,visual,info); addContext(card,item,result,token,entry.siblings); card.append(source); results.append(card);
        if(isWord && result.kind==="table" && result.rows?.length) {
          const table=make("table",null,"border-collapse:collapse;max-width:100%;font:12px/1.45 system-ui;color:#222;");
          const body=make("tbody");
          for(const row of result.rows) {
            const tr=make("tr");
            for(const cell of row) {
              const td=make("td",cell.text,"border:1px solid #aaa;padding:5px 7px;vertical-align:top;white-space:pre-wrap;min-width:25px;");
              if(cell.colspan>1) td.colSpan=cell.colspan;
              tr.append(td);
            }
            body.append(tr);
          }
          table.append(body); visual.append(table);
        }
        const imageParts=isWord ? result.media || [] : [result.imagePath];
        for(const part of imageParts){
          if(closed || token!==generation) return;
          const img=make("img",null,"display:block;width:100%;height:auto;max-height:65vh;object-fit:contain;background:white;margin:4px 0;");
          visual.append(img);
          try {
            const data=isWord ? await siDocxImage(item,part) : await readLocalImageDataURL(part);
            if(closed || token!==generation) return;
            img.addEventListener("error",()=>img.replaceWith(make("p","当前图片格式无法显示，请打开原附件。")),{once:true});
            img.src=data; img.alt=result.comment || "Figure";
            img.addEventListener("click",()=>{
              const expanded=img.style.maxHeight==="none";
              img.style.maxHeight=expanded?"65vh":"none";
              img.style.width=expanded?"100%":"auto";
              img.style.maxWidth=expanded?"100%":"none";
            });
            img.title="点击切换原始大小";
            siCaptureControls({reader,doc,visual,img,item,result,spot,make,button,status});
          } catch(error) {
            img.replaceWith(make("p",isWord?String(error.message||error):"图片缓存不存在，请重新解析附件。"));
            Zotero.logError(error);
          }
        }
      }
    }
    async function browse() {
      if (busy || closed) return;
      const token=++generation;
      status.textContent="正在读取已识别图表…";
      const items=await attachments();
      const entries=await loadEntries(items);
      if (closed || token!==generation) return;
      status.textContent=(entries.length ? "已识别 "+entries.length+" 张图表（前 100 张）" : "暂时没有识别结果，请检查附件和图注，或解析 SI PDF。")+readIssue();
      await showEntries(entries.slice(0,100),token);
    }
    async function search(analyze) {
      if (busy || closed) return;
      const token=++generation;
      const refs=siRefs(input.value);
      if (!refs.length) {status.textContent="请输入 Fig. S8、Table S2 或 Figure 3。"; return;}
      cancelContexts();results.replaceChildren();
      status.textContent="正在查找同条目 PDF / Word 附件…";
      const items=await attachments();
      if (closed || token!==generation) return;
      let found=siReferenceOrder(await loadEntries(items),refs);
      if (closed || token!==generation) return;
      // Direct SI clicks automatically analyze a sibling PDF on the first cache miss.
      // Word files are already read on lookup; never unnecessarily parse the main PDF.
      if(anchor && !analyze && refs.some(ref=>!found.some(entry=>siMatch(entry,[ref]))) && items.some(item=>item.id!==reader._item.id && item.isPDFAttachment())){
        controls.style.display="flex";
        return search(true);
      }
      if (analyze) {
        controls.style.display="flex";
        setBusy(true);
        controller=new doc.defaultView.AbortController();
        const signal=controller.signal;
        // For SI references, prefer sibling attachments; never scan unrelated papers.
        const siblings=items.filter(item=>item.id!==reader._item.id);
        const candidates=((refs.every(r=>r.supplemental) && siblings.some(item=>item.isPDFAttachment())) ? siblings : items).filter(item=>item.isPDFAttachment());
        const errors=[];
        try {
          for (let i=0;i<candidates.length;i++) {
            if (signal.aborted) break;
            const item=candidates[i];
            if (found.some(x=>x.item.id===item.id) && refs.every(ref=>found.some(entry=>siMatch(entry,[ref])))) continue;
            const name=item.getDisplayTitle();
            status.textContent="正在解析 "+(i+1)+"/"+candidates.length+" · "+name;
            try {
              await layoutAnalyzer.analyzeAttachment(item,{update:(_text,value)=>{
                if (!closed && token===generation) status.textContent="正在解析 "+(i+1)+"/"+candidates.length+" · "+name+" · "+Math.round(value)+"%";
              }},{signal,syncAnnotations:false});
            } catch(error) {
              if (signal.aborted || isCancellationError(error)) break;
              errors.push(name+": "+String(error.message||error)); Zotero.logError(error);
            }
          }
          if (closed || token!==generation) return;
          found=siReferenceOrder(await loadEntries(items),refs);
          if (closed || token!==generation) return;
          status.textContent=(signal.aborted?"已取消。":"")+"找到 "+found.length+" 张匹配图表。"+(!found.length?" 图注可能未被正确识别，可浏览已识别图表。":"")+(errors.length?"\n解析失败："+errors.join("\n"):"")+readIssue();
        } finally { controller=null; if (!closed) setBusy(false); }
      } else {
        const wordCount=items.filter(siIsDocx).length;
        const pdfCount=items.filter(item=>item.isPDFAttachment() && item.id!==reader._item.id).length;
        const summary="已检查 "+wordCount+" 个 DOCX、"+pdfCount+" 个附加 PDF（另含正文）。";
        const missing=refs.filter(ref=>!found.some(entry=>siMatch(entry,[ref])));
        status.textContent=(found.length?"找到 "+found.length+" 张匹配图表。":(items.length===1?"未找到匹配图表；请确保 SI PDF 或 DOCX 已添加到同一文献条目。":"未找到匹配图表。若 SI 是 PDF，可点击「解析 SI PDF」；若是 Word，请检查图注编号。"))+" "+summary+(found.length && missing.length?" 未匹配："+missing.map(x=>x.label).join(", "):"")+readIssue();
      }
      if(anchor && !found.length){form.style.display="flex";controls.style.display="flex";}
      await showEntries(found,token);
    }
    if (initialRefs.length) void search(false).catch(reportError); else input.focus();
  }
