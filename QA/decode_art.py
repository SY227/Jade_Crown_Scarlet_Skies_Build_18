"""Execute the bundled XCTest artwork-probe JavaScript inside an actual desktop WebKit canvas."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

sys.path.insert(0,str(Path(__file__).parent/"support"))
from webkit_driver import Game

project=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
swift=(project/"Tests/CampaignTests.swift").read_text()
section=swift.split("private func checkWebArtwork(_ group: String)")[1]
body=re.search(r'let report = try await bridgeCall\("""(.*?)""", in: host\)',section,re.S).group(1)
groups=["presentation","scenery","spirits","guardians-first","guardians-last"]
game=Game(project/"Web","en",True,True)
results=[]
for name in groups:
    code=body.replace(r'\(group)',name).replace(r'\\n',r'\n')
    assert name in code
    game.js("(window.__artReport=null,(async()=>{"+code+"})().then(r=>window.__artReport=r,e=>window.__artReport=String(e)),true)")
    game.wait("typeof window.__artReport==='string'",150)
    issue=game.js("window.__artReport")
    assert issue=="",(name,issue)
    results.append(name)
assert not game.missing and not game.external and not game.js("window.__jsFaults"),(game.missing,game.external)
receipt={"scope":"Desktop WebKitGTK using the shipping local-scheme game resources. The JS for all five artwork probes comes from the current Swift XCTest source; iOS ImageIO and native XCTest require Xcode.","groups":results,"requests":game.requests,"missing":game.missing,"external":game.external,"jsFaults":game.js("window.__jsFaults"),"swiftSHA256":sha256(swift.encode()).hexdigest(),"probeSHA256":sha256(body.encode()).hexdigest()}
out.write_text(json.dumps(receipt,indent=2)+"\n")
print("Passed",", ".join(results))
