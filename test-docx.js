function docEq(a,b){if(JSON.stringify(a)!==JSON.stringify(b)) throw new Error(JSON.stringify(a)+" != "+JSON.stringify(b));}
function p(text="",images=[]){return {type:"p",text,images,rows:[]};}
function tbl(values,text="",images=[]){return {type:"table",text,images,hasTableText:true,rows:values.map(row=>row.map(text=>({text,colspan:1})))};}
const docFixture = [
 p("",["word/media/figure1.png"]),p("Figure S1. SEM"),
 p("Figure S2. Before figure"),p("",["word/media/figure2a.jpg"]),p("",["word/media/figure2b.jpg"]),
 p("Table S1. Electrochemical properties"),tbl([["Sample","Capacity"],["A","120"]]),
 p("",["word/media/figure10.png"]),p("Fig. S10. XRD"),
 tbl([["Sample","Zn"],["B","2"]]),p("Supplementary Table 2. Composition")
];
const parsed=siDocxEntries(docFixture);
docEq(parsed.map(x=>x.tag),["Fig. S1","Fig. S2","Table S1","Fig. S10","Table S2"]);
docEq(parsed[0].media,["word/media/figure1.png"]);
docEq(parsed[1].media,["word/media/figure2a.jpg","word/media/figure2b.jpg"]);
docEq(parsed[2].rows[1][1].text,"120");
docEq(parsed[4].rows[1][1].text,"2");
docEq(parsed.filter(result=>siMatch({result},siRefs("Fig. S1"))).map(x=>x.tag),["Fig. S1"]);
docEq(siDocxPart("word","media/image1.png"),"word/media/image1.png");
docEq(siDocxPart("word","/word/media/image2.jpg"),"word/media/image2.jpg");
docEq(siDocxPart("word","../../evil.png"),null);
docEq(siDocxPart("word","https://evil.example/remote.png"),null);
docEq(siDocxPart("word","../images/test.png"),"images/test.png");
docEq(siDocxEntries([p("Figure S4. no picture")]),[]);
docEq(siDocxEntries([p("Figure S4. first"),p("",["a.png"]),p("Figure S5. second"),p("",["b.png"])]).map(x=>x.media),[["a.png"],["b.png"]]);
docEq(siDocxEntries([p("",["a.png"]),p("Figure S4. first"),p("",["b.png"]),p("Figure S5. second")]).map(x=>x.media),[["a.png"],["b.png"]]);
docEq(siDocxEntries([p("Figure S3. inline",["a.png"])]).map(x=>x.media),[["a.png"]]);
docEq(siDocxEntries([tbl([["Table S3. Caption"],["Data"]],"Table S3. Caption")]).map(x=>x.tag),["Table S3"]);
print("16 DOCX pairing and relationship tests passed.");
