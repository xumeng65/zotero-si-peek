(()=>{
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify(a)+" != "+JSON.stringify(b));};
const para=(text="",images=[])=>({type:"p",text,images});
const table={type:"table",text:"",images:[],rows:[[{text:"data"}]],hasTableText:true};
const ref=siRefs("Figure S2",true)[0];
const get=(blocks,index=1,picked=[0])=>siDocxContinuation(blocks,index,picked,ref);
eq(get([para("",["a.png"]),para("Figure S2. Title"),para("Additional description."),para(""),para("Figure S2 shows three stages."),para("Figure S3. Next caption"),para("Not included.")]),{paragraphs:["Additional description.","Figure S2 shows three stages."],truncated:false});
eq(get([para("",["a.png"]),para("Figure S2. Title"),para("Note."),para("",["b.png"]),para("Other figure.")]).paragraphs,["Note."]);
eq(get([para("",["a.png"]),para("Figure S2. Title"),table,para("Other table.")]).paragraphs,[]);
eq(get([para("Table S2. Title"),table,para("Additional table note."),para("Table S3. Next.")],0,[1]).paragraphs,["Additional table note."]);
eq(get([para("",["a.png"]),para("Figure S2. Title")]).paragraphs,[]);
eq(get([para("",["a.png"]),para("Figure S2. Title"),...Array.from({length:31},(_,i)=>para("Note "+i))]).truncated,true);
eq(siDocxEntries([para("",["a.png"]),para("Figure S2. Title"),para("Note: check the axis.")])[0].continuation.paragraphs,["Note: check the axis."]);
eq(siPdfTailRect([0,0,600,800],[100,350,500,600]),[0,0,600,350]);
eq(siPdfTailRect([10,20,610,820],[120,370,480,620]),[10,20,610,370]);
eq(siPdfTailRect([0,0,600,800],[100,2,500,600]),null);
eq(siPdfTailRect([0,0,600,800],[100,350,500,NaN]),null);
print("11 continuation parsing and PDF crop tests passed.");
})();
