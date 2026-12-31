#!/usr/bin/env python3
"""Local patch for the user's installed PDF Figure 1.0.9 (AGPL-3.0-or-later)."""
from pathlib import Path
import argparse, json, zipfile, shutil
parser=argparse.ArgumentParser()
parser.add_argument('original',type=Path)
parser.add_argument('output',type=Path)
args=parser.parse_args()
patch=Path(__file__).with_name('si-peek.js').read_text()+"\n"+Path(__file__).with_name('si-docx.js').read_text()+"\n"+Path(__file__).with_name('si-click.js').read_text()+"\n"+Path(__file__).with_name('si-context.js').read_text()
patch+="\n"+Path(__file__).with_name('si-capture.js').read_text()
patch+="\n"+Path(__file__).with_name("si-tiff.js").read_text()
script='chrome/content/scripts/zoterofigure.js'
def once(source,old,new):
    assert source.count(old)==1, "Upstream anchor changed: "+old[:80]
    return source.replace(old,new,1)
with zipfile.ZipFile(args.original) as original:
    manifest=json.loads(original.read("manifest.json"))
    assert manifest["version"]=="1.0.9", "Only PDF Figure 1.0.9 supported"
    assert manifest["applications"]["zotero"]["id"]=="zoterofigure@polygon.org"
    manifest["version"]="1.0.10.7"
    manifest["name"]="PDF Figure + SI Peek"
    manifest["description"]="PDF Figure 1.0.9 with local PDF and DOCX supplementary figure and table preview"
    # Retain same ID/chrome namespace/cache so original functionality is preserved.
    # Zotero 10 requires update_url in every extension manifest. Preserve upstream URL.
    assert manifest["applications"]["zotero"]["update_url"].startswith("https://")
    source=original.read(script).decode()
    source=once(source,"  // src/hooks.ts\n",patch+"\n  // src/hooks.ts\n")
    source=once(source,"    batchController.start();\n    await onMainWindowLoad(window);","    batchController.start();\n    await onMainWindowLoad(window);\n    siPeekStart();")
    source=once(source,"    addon.data.alive = false;\n    disposePrefsScripts();","    siPeekStop();\n    addon.data.alive = false;\n    disposePrefsScripts();")
    old='number: text2.match(/\\d+/)?.[0] ?? "",'
    new='number: (() => { const ref = siRefs(text2, true)[0]; return ref ? (ref.supplemental ? "S" : "") + ref.n : (text2.match(/\\d+/)?.[0] ?? ""); })(),'
    source=once(source, old,new)
    # Supplementary captions on a page adjacent to a large image.
    old='const number = FIGURE_CAPTION_HEADING.exec(comment)?.[1];'
    new='const ref = siRefs(comment, true)[0];\n      const number = ref?.kind === "figure" ? (ref.supplemental ? "S" : "") + ref.n : FIGURE_CAPTION_HEADING.exec(comment)?.[1];'
    source=once(source,old,new)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.output,"w",zipfile.ZIP_DEFLATED) as out:
        for info in original.infolist():
            data=original.read(info)
            if info.filename==script: data=source.encode()
            elif info.filename=="manifest.json": data=json.dumps(manifest,ensure_ascii=False,indent=2).encode()
            out.writestr(info,data)
        out.writestr("SI-PEEK-MODIFICATIONS.txt","Local modification by ChatGPT; original upstream PDF Figure 1.0.9 by Polygon. Upstream AGPL-3.0-or-later: https://github.com/MuiseDestiny/zotero-figure. This adds cross-attachment exact caption matching, local Word OOXML document extraction, a selection entry and a local preview panel. Upstream model and data storage unchanged. Source patch provided alongside the XPI.")
        out.writestr("si-peek-source.js",patch)
    with zipfile.ZipFile(args.output) as out:
        assert out.testzip() is None
        assert len(out.namelist())==len(original.namelist())+2
    Path(__file__).with_name("patched-bundle.js").write_text(source)
    print(args.output, args.output.stat().st_size)
