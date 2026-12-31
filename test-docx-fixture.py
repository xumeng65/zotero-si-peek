"""Construct realistic minimal DOCX OOXML fixture and browser-like XML DOM test."""
from pathlib import Path
import zipfile, base64, json, xml.etree.ElementTree as ET
here=Path(__file__).parent
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
A='http://schemas.openxmlformats.org/drawingml/2006/main'
R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
P='http://schemas.openxmlformats.org/package/2006/relationships'
def para(text): return f'<w:p><w:r><w:t>{text}</w:t></w:r></w:p>'
def image(rid): return f'<w:p><w:r><w:drawing><a:blip r:embed="{rid}"/></w:drawing></w:r></w:p>'
def row(*cells): return '<w:tr>'+''.join('<w:tc>'+para(t)+'</w:tc>' for t in cells)+'</w:tr>'
document=f'<w:document xmlns:w="{W}" xmlns:a="{A}" xmlns:r="{R}"><w:body>'+image('rId1')+para('Fig. S1. SEM image')+para('Table S1. Cycling data')+'<w:tbl>'+row('Sample','Capacity')+row('Zn','120')+'</w:tbl>'+image('rId2')+para('Figure S10. External image')+'</w:body></w:document>'
relationships=f'<Relationships xmlns="{P}"><Relationship Id="rId1" Type="{R}/image" Target="media/image1.png"/><Relationship Id="rId2" Type="{R}/image" Target="https://example.invalid/remote.png" TargetMode="External"/></Relationships>'
png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYF8AAAAASUVORK5CYII=')
with zipfile.ZipFile(here/'test-fixture.docx','w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('word/document.xml',document)
 z.writestr('word/_rels/document.xml.rels',relationships)
 z.writestr('word/media/image1.png',png)
 z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
 z.writestr('_rels/.rels',f'<Relationships xmlns="{P}"><Relationship Id="rId1" Type="{R}/officeDocument" Target="word/document.xml"/></Relationships>')
def serial(el):
 ns,local=el.tag[1:].split('}',1) if el.tag.startswith('{') else ('',el.tag)
 return dict(ns=ns,local=local,attributes=el.attrib,text=''.join(el.itertext()),children=[serial(c) for c in el])
with zipfile.ZipFile(here/'test-fixture.docx') as z:
 docs=[serial(ET.fromstring(z.read(f))) for f in ['word/document.xml','word/_rels/document.xml.rels']]
script='''function wrap(o){const el={localName:o.local,namespaceURI:o.ns,textContent:o.text,children:o.children.map(wrap),getAttribute(k){return o.attributes[k]??null;},getAttributeNS(ns,k){return o.attributes["{"+ns+"}"+k]??null;},getElementsByTagNameNS(ns,k){return this.children.flatMap(c=>[...((ns==="*"||c.namespaceURI===ns)&&c.localName===k?[c]:[]),...c.getElementsByTagNameNS(ns,k)]);}};return el;}
'''
script+='const [doc,rels]='+json.dumps(docs)+' .map(x=>({children:[wrap(x)],getElementsByTagNameNS(ns,k){const el=this.children[0];return [...((ns==="*"||el.namespaceURI===ns)&&el.localName===k?[el]:[]),...el.getElementsByTagNameNS(ns,k)];}}));\n'
script+='''const blocks=siDocxBlocksFromXml(doc,rels);
const results=siDocxEntries(blocks);
docEq(results.map(x=>x.tag),["Fig. S1","Table S1"]);
docEq(results[0].media,["word/media/image1.png"]);
docEq(results[1].rows[1][1].text,"120");
docEq(blocks.some(b=>b.images.includes("https://example.invalid/remote.png")),false);
print("4 OOXML fixture extraction tests passed (XML DOM shim).");
'''
(here/'fixture-test-generated.js').write_text(script)
