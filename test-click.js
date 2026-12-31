(()=>{
function clickEq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(JSON.stringify(a)+" != "+JSON.stringify(b));}
function charsFor(text){return Array.from(text).map((u,i)=>({u,rect:[i*5,0,i*5+5,9]}));}
function keys(text){return siClickSpans(charsFor(text)).map(s=>s.refs.map(x=>x.key));}
clickEq(keys("Figure S22 (Supporting Information)."),[["figure:S22"]]);
clickEq(keys("Figure S23a, Supporting Information"),[["figure:S23"]]);
clickEq(keys("Figures S13–S14, Supporting Information"),[["figure:S13","figure:S14"]]);
clickEq(keys("Figures S15–S17; Table S2"),[["figure:S15","figure:S16","figure:S17"],["table:S2"]]);
clickEq(keys("Figure 2a; Figure 1c; [23]"),[]);
clickEq(keys("Supplementary Table 2"),[["table:S2"]]);
clickEq(keys("Figure S1 and S3"),[["figure:S1","figure:S3"]]);
clickEq(keys("Figure S10; Figure S1"),[["figure:S10"],["figure:S1"]]);
clickEq(keys("No reference here; S12 alone"),[]);
const wrappedChars=charsFor("FigureS24");wrappedChars[5].lineBreakAfter=true;
clickEq(siClickSpans(wrappedChars).map(s=>s.refs.map(x=>x.key)),[["figure:S24"]]);
const broken=charsFor("FigureS24");broken[5].paragraphBreakAfter=true;
clickEq(siClickSpans(broken),[]);
const phrase="plain Figure S22 ending";
const spans=siClickSpans(charsFor(phrase));
clickEq(siClickHit(spans,phrase.indexOf("S22")*5+2,4).refs[0].key,"figure:S22");
clickEq(siClickHit(spans,1,4),null);
clickEq(siClickHit(spans,phrase.indexOf("ending")*5+3,4),null);
clickEq(siClickHit(spans,phrase.indexOf("S22")*5+2,40),null);
print("15 PDF character-position / direct click tests passed.");

})();
(()=>{
 const callbacks=new Map(),target={addEventListener(k,f){callbacks.set(k,f);},removeEventListener(k){callbacks.delete(k);}};
 const chars=Array.from("Figure S22").map((u,i)=>({u,rect:[i*5,0,(i+1)*5,9]}));
 let opened=0,cleaned=0,consumed=0;
 const old=siPeekOpen;
 siPeekOpen=(_r,_d,text,anchor)=>{if(!text.includes("S22")||anchor.x!==55)throw new Error("wrong preview");opened++;};
 const view={_iframeWindow:target,_iframe:{getBoundingClientRect(){return {left:15,top:10};}},_pdfPages:[{chars}],pointerEventToPosition(e){return {pageIndex:0,rects:[[e.clientX,e.clientY,e.clientX,e.clientY]]};},_clearPointerAction(){cleaned++;},_setSelectionRanges(){},_render(){}};
 const reader={_internalReader:{_primaryView:view}};
 siClickAttach(reader,{});
 function event(x){return {button:0,pointerId:1,pointerType:"mouse",clientX:x,clientY:4,preventDefault(){},stopImmediatePropagation(){consumed++;}};}
 callbacks.get("pointerdown")(event(40));callbacks.get("pointerup")(event(40));
 if(opened!==1||cleaned!==1||consumed!==1)throw new Error("click was not intercepted");
 callbacks.get("pointerdown")(event(20));callbacks.get("pointerup")(event(40));
 if(opened!==1)throw new Error("drag was intercepted");
 siClickDetach(reader);
 if(callbacks.size!==0)throw new Error("listener cleanup failed");
 siPeekOpen=old;
 print("3 mock event lifecycle tests passed.");
})();
