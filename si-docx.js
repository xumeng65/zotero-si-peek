  // Local OOXML parser. Word XML and embedded media are read directly from
  // the ZIP; no Office automation, extraction to disk, or network access.
  var siDocxCache = new Map();
  function siIsDocx(item) {
    try {
      return !!item?.isFileAttachment?.() && (
        item.attachmentContentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        /\.docx$/i.test(item.attachmentFilename || item.getDisplayTitle() || "")
      );
    } catch { return false; }
  }
  function siDocxPart(base, target) {
    if (!target || /[\\?#]|^[a-z][a-z0-9+.-]*:/i.test(target)) return null;
    const path = target.startsWith("/") ? target.slice(1) : base+"/"+target;
    const parts = [];
    for (const p of path.split("/")) {
      if (!p || p === ".") continue;
      if (p === "..") { if (!parts.length) return null; parts.pop(); }
      else parts.push(p);
    }
    return parts.join("/");
  }
  function siDocxZip(path, callback) {
    const zip = Components.classes["@mozilla.org/libjar/zip-reader;1"].createInstance(Components.interfaces.nsIZipReader);
    zip.open(Zotero.File.pathToFile(path));
    try { return callback(zip); } finally { zip.close(); }
  }
  function siDocxBytes(zip, name, limit = 48*1024*1024) {
    if (!zip.hasEntry(name)) throw new Error("DOCX 缺少文件：" + name);
    const size = Number(zip.getEntry(name).realSize);
    if (!Number.isSafeInteger(size) || size < 0 || size > limit) throw new Error("DOCX 内部文件过大：" + name);
    const stream = Components.classes["@mozilla.org/binaryinputstream;1"].createInstance(Components.interfaces.nsIBinaryInputStream);
    stream.setInputStream(zip.getInputStream(name));
    try {
      const out = new Uint8Array(size);
      let offset = 0;
      while (offset < size) {
        const chunk = stream.readByteArray(Math.min(256*1024,size-offset));
        if (!chunk.length) throw new Error("DOCX 文件读取不完整");
        out.set(chunk, offset); offset += chunk.length;
      }
      return out;
    } finally { stream.close(); }
  }
  function siDocxXml(zip, name) {
    const text = new TextDecoder("utf-8").decode(siDocxBytes(zip,name,32*1024*1024));
    // Reject DTDs and custom entities rather than processing external resources.
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("DOCX XML 包含不支持的实体声明");
    const xml = new window.DOMParser().parseFromString(text,"application/xml");
    if (xml.documentElement?.localName==="parsererror" || xml.getElementsByTagNameNS("*","parsererror").length) throw new Error("DOCX XML 无法解析：" + name);
    return xml;
  }
  function siDocxChildren(node, name) {
    return Array.from(node?.children || []).filter(x=>!name || x.localName===name);
  }
  function siDocxDesc(node,name) {
    return Array.from(node?.getElementsByTagNameNS("*",name) || []);
  }
  function siDocxText(node) {
    return siDocxDesc(node,"t").filter(t=>/wordprocessingml/.test(t.namespaceURI||"")).map(t=>t.textContent).join("").trim();
  }
  function siDocxAttr(node, name) {
    return node.getAttributeNS?.("http://schemas.openxmlformats.org/officeDocument/2006/relationships",name) ||
      node.getAttributeNS?.("http://purl.oclc.org/ooxml/officeDocument/relationships",name) ||
      node.getAttribute?.("r:"+name) || "";
  }
  function siDocxImages(node, rels) {
    const ids = [...siDocxDesc(node,"blip").map(el=>siDocxAttr(el,"embed")), ...siDocxDesc(node,"imagedata").map(el=>siDocxAttr(el,"id"))];
    return [...new Set(ids.map(id=>rels.get(id)).filter(Boolean))];
  }
  function siDocxBlocksFromXml(xml, relationships) {
    const rels = new Map();
    for (const rel of siDocxDesc(relationships,"Relationship")) {
      if ((rel.getAttribute("TargetMode")||"").toLowerCase()==="external") continue;
      if (!/\/image$/i.test(rel.getAttribute("Type")||"")) continue;
      const part=siDocxPart("word",rel.getAttribute("Target"));
      if (part) rels.set(rel.getAttribute("Id"),part);
    }
    const blocks=[];
    const paragraphs = (node) => {
      const all=siDocxDesc(node,"p");
      return all.map(siDocxText).filter(Boolean);
    };
    const rowData = (node) => siDocxChildren(node,"tr").map(row=>siDocxChildren(row,"tc").map(cell=>{
      const props=siDocxChildren(cell,"tcPr")[0];
      const spanNode=siDocxChildren(props,"gridSpan")[0];
      const span=Number(spanNode?.getAttribute("w:val") || spanNode?.getAttribute("val") || 1);
      return {text:paragraphs(cell).join("\n"), colspan:Number.isInteger(span) && span>0 && span<100 ? span : 1};
    })).filter(row=>row.length);
    function visit(node) {
      for (const el of siDocxChildren(node)) {
        if (el.localName==="p") {
          const text=siDocxText(el);
          const images=siDocxImages(el,rels);
          if (text || images.length) blocks.push({type:"p",text,images,rows:[]});
        } else if (el.localName==="tbl") {
          const rows=rowData(el), images=siDocxImages(el,rels);
          const texts=rows.flat().map(cell=>cell.text).filter(Boolean);
          const caption=texts.find(t=>siRefs(t,true).length) || "";
          blocks.push({type:"table",text:caption,images,rows,hasTableText:texts.some(t=>!siRefs(t,true).length)});
        } else if (["sdt","sdtContent","customXml","ins"].includes(el.localName)) visit(el);
      }
    }
    const body=siDocxDesc(xml,"body")[0];
    if (!body) throw new Error("DOCX 无正文内容");
    visit(body);
    return blocks;
  }
  function siDocxEntries(blocks) {
    // Pair single/multi-panel figures and actual Word tables with neighboring
    // numbered captions. An object already assigned to one caption is not
    // silently reused for another.
    const captions=blocks.map((block,index)=>({block,index,ref:siRefs(block.text,true)[0]})).filter(x=>x.ref);
    const used={figure:new Set(),table:new Set()};
    const found=[];
    function usable(i,kind) {
      const b=blocks[i];
      return !!b && !used[kind].has(i) && (kind==="figure" ? b.images?.length : b.type==="table" && b.rows?.length && b.hasTableText);
    }
    function seek(index, direction, kind) {
      for(let step=1; step<=5;step++){
        const i=index+direction*step, b=blocks[i];
        if(!b) break;
        if(siRefs(b.text,true).length) break; // don't cross another caption
        if(usable(i,kind)) return {i,step};
        if(b.type==="table" || (b.text||"").length>180) break;
      }
      return null;
    }
    for(const {block,index,ref} of captions) {
      const kind=ref.kind;
      let hit=usable(index,kind)?{i:index,step:0}:null;
      const before=seek(index,-1,kind), after=seek(index,1,kind);
      if(!hit) {
        // Figures usually precede captions; tables normally follow captions.
        const preferred=kind==="figure"?before:after, alternate=kind==="figure"?after:before;
        hit=preferred && alternate ? (preferred.step<=alternate.step?preferred:alternate) : preferred || alternate;
      }
      if(!hit) continue;
      const picked=[hit.i]; used[kind].add(hit.i);
      if(kind==="figure"){
        // Include adjacent image-only paragraphs on the same side of the caption.
        const direction=hit.i<index?-1:1;
        for(let i=hit.i+direction; hit.i!==index && Math.abs(i-hit.i)<=5; i+=direction){
          const b=blocks[i];
          if(!usable(i,kind) || b.text || b.type!=="p") break;
          if(direction===1 && captions.some(c=>c.ref.kind===kind && c.index>index && c.index<=i+1)) break;
          picked.push(i); used[kind].add(i);
        }
      }
      picked.sort((a,b)=>a-b);
      const media=[...new Set(picked.flatMap(i=>blocks[i].images||[]))];
      const continuation=siDocxContinuation(blocks,index,picked,ref);
      found.push({kind,comment:block.text,tag:ref.label,format:"docx",blockIndex:index,media,rows:kind==="table"?blocks[hit.i].rows:[],continuation});
    }
    return found;
  }
  async function siLoadDocx(item) {
    const path=await item.getFilePathAsync();
    if(!path) throw new Error("Word 附件尚未下载到本机，请先打开或同步文件");
    const info=await IOUtils.stat(path);
    const cacheKey=path+":"+info.size+":"+info.lastModified;
    const prior=siDocxCache.get(item.id);
    if(prior?.key===cacheKey) return prior.entries;
    const entries=siDocxZip(path, zip=>{
      const xml=siDocxXml(zip,"word/document.xml");
      const rels=zip.hasEntry("word/_rels/document.xml.rels")?siDocxXml(zip,"word/_rels/document.xml.rels"):null;
      return siDocxEntries(siDocxBlocksFromXml(xml,rels));
    });
    siDocxCache.set(item.id,{key:cacheKey,entries});
    if(siDocxCache.size>64) siDocxCache.delete(siDocxCache.keys().next().value);
    return entries;
  }
  async function siDocxImage(item, part) {
    const path=await item.getFilePathAsync();
    if(!path) throw new Error("Word 附件尚未下载");
    const ext=part.split(".").pop().toLowerCase();
    const mime=({png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",bmp:"image/bmp",avif:"image/avif"})[ext];
    if(/^(tif|tiff)$/.test(ext)){
      if(!Zotero.isMac)throw new Error("TIFF 预览目前仅支持 macOS");
      const bytes=siDocxZip(path,zip=>siDocxBytes(zip,part));
      const dir=await IOUtils.createUniqueDirectory(PathUtils.tempDir,"si-peek-tiff");
      try{
        const input=PathUtils.join(dir,"original.tiff"),output=PathUtils.join(dir,"preview.png");
        await IOUtils.write(input,bytes);
        // Fixed executable and controlled temporary filenames; no shell or network.
        await Zotero.Utilities.Internal.exec("/usr/bin/sips",["-s","format","png","--resampleHeightWidthMax","3000",input,"--out",output]);
        return bytesToDataURL(await IOUtils.read(output),"image/png");
      }finally{await IOUtils.remove(dir,{recursive:true,ignoreAbsent:true}).catch(Zotero.logError);}
    }
    // Intentionally exclude SVG/EMF/WMF: untrusted SVG or native
    // vector formats should not be rendered through this privileged reader.
    if(!mime) throw new Error("该内嵌图像格式暂不支持："+ext.toUpperCase());
    return siDocxZip(path,zip=>bytesToDataURL(siDocxBytes(zip,part),mime));
  }
