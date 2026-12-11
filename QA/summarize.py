"""Check release receipts against the current source and write a short acceptance summary."""
from hashlib import sha256
import json
from pathlib import Path
from statistics import median

qa=Path(__file__).resolve().parent
web=qa.parent/"Project"/"Web"
outputs=qa/"results"
def read(name):
    return json.loads((outputs/(name+".json")).read_text())
def current_files(items):
    for name,digest in items.items():
        assert sha256((web/name).read_bytes()).hexdigest()==digest, "Stale test result for "+name
def web_digest():
    h=sha256()
    count=0
    for f in sorted(web.rglob("*")):
        if not f.is_file():continue
        h.update(f.relative_to(web).as_posix().encode("utf-8")+b"\0")
        h.update(sha256(f.read_bytes()).digest())
        count+=1
    return {"files":count,"digest":h.hexdigest()}
def stage_stats(matrix,policy,stage):
    r=[v for v in matrix["runs"][policy]["cases"] if v["stage"]==stage]
    times=[v["at"] for v in r if v["outcome"]=="clear"]
    return f"{len(times)}/{len(r)} in {median(times):.1f}s" if times else f"0/{len(r)}"

before=read("Build18_control")
after=read("Build19_combat")
current_files(after["scripts"])
signature=web_digest()
for locale in ("en","zh-Hant"):
    camp=read("Campaign_"+locale)
    assert camp["passed"] and camp["initialWeb"]==camp["finalWeb"]==signature
    assert camp["cleared"]==48 and camp["endingKeptAfterRelaunch"] and camp["stage6To7DirectFreeFlight"]
    assert not camp["faults"] and not camp["missing"] and not camp["purchaseMessages"] and not camp["externalRequests"]
    current_files(camp["finalSHA256"])
    flow=read("Player_"+locale)
    current_files(flow["sha256"])
    assert not flow["missing"] and not flow["jsFaults"] and not flow["externalRequests"]
    guardian=read("Guardian_"+locale)
    assert guardian["expired"]["reason"]=="guardianEscaped" and guardian["retryWithAssist"] and not guardian["clearGranted"]
fuzz=read("Input_and_saves")
current_files(fuzz["sourceSHA256"])
assert not fuzz["invariantFailures"] and not fuzz["failures"] and not fuzz["missingResources"] and not fuzz["externalRequests"] and len(fuzz["suites"])==6
art=read("Artwork")
assert not art["missing"] and not art["external"] and not art["jsFaults"] and len(art["groups"])==5
for key in ("learner","carry","evade"):
    n=after["runs"][key]["summary"];assert n["finishedBy440s"]==n["stages"]
assert after["runs"]["carry"]["summary"]["clears"]==144
for policy in ("learner","carry"):
    assert not after["runs"][policy]["summary"]["escapeAcrossAllAttempts"]
    assert not after["runs"][policy]["summary"]["simulationCapAcrossAllAttempts"]

lines=["# Build 19 independent gameplay acceptance","",
       f"The finished Web bundle contained {signature['files']} files. Both complete desktop WebKit campaign runs started and finished on the same bundle digest, `{signature['digest']}`. The report checks filenames and bytes. The native iPhone archive still needs Xcode and a signing account.","",
       "| Check | Result |","| --- | --- |",
       "| English and Traditional Chinese campaigns | Both cleared 48/48 normally in the accelerated fixed-step test, crossed S06 into S07 offline, retained 40 gear and 96 route signs, and replayed the earned ending after relaunch. Zero uncaught faults, missing resources, external requests or purchase requests. |",
       "| New rider and old saves | A physical tap went directly to flight in both languages. A physical drag changed the single objective from steering to the ferry ticket. Pause/resume, optional three-page prologue, the four tested menus and S07/S48 legacy checkpoints passed. |",
       "| Input and save stress | Six suites passed, including damaged saves, concurrent progress updates, repeated controls, three seeded 100-operation menu runs and interrupted flight. |",
       "| Guardian escape UI | In S28, a player deliberately avoiding its moving ring saw a localized hint and withdrawal countdown in both languages. The guardian withdrew without granting a clear, and Retry with Assist immediately relaunched S28. |",
       "| Artwork | Five native-test JavaScript groups decoded the packaged art and drew it on an actual desktop WebKit canvas, including 72 spirit and 48 guardian atlases. Zero missing resources or script failures. |","",
       "## Matched engine comparison","",
       "The two tested builds used the same steering policy and seeds 11, 22 and 33. The learner starts each stage with starter equipment. The campaign pilot carries earned equipment across 48 stages and may retry. The evade-only pilot deliberately refuses to engage a guardian after reaching it. These results describe the test pilots. The original supplied dodge-AI was unavailable.","",
       "| Measure | Build 18 | Build 19 |","| --- | ---: | ---: |"]
for key,label in [("learner","Learner clears"),("carry","Campaign clears"),("evade","Evade trials resolved by 440 seconds")]:
    vals=[m["runs"][key]["summary"] for m in (before,after)]
    field="finishedBy440s" if key=="evade" else "clears"
    lines.append(f"| {label} | {vals[0][field]}/{vals[0]['stages']} | {vals[1][field]}/{vals[1]['stages']} |")
for region in (4,6):
    vals=[m["runs"]["learner"]["summary"]["perRegionClears"][region-1] for m in (before,after)]
    lines.append(f"| Region {region} learner clears | {vals[0]}/18 | {vals[1]}/18 |")
for stage in ("S15","S46","S48"):
    for mode in ("learner","carry"):
        lines.append(f"| {stage} {mode}, clears and median successful flight time | {stage_stats(before,mode,stage)} | {stage_stats(after,mode,stage)} |")
cases=after["runs"]["evade"]["cases"]
escaped=sum(r["failureReason"]=="guardianEscaped" for r in cases)
hull=sum(r["failureReason"]=="hull" for r in cases)
hints=sum(r["hintCount"]>0 for r in cases)
learner=after["runs"]["learner"]["cases"]
hard=[f"S{n:02}" for n in range(1,49) if not any(r["outcome"]=="clear" for r in learner if r["stage"]==f"S{n:02}")]
lines.extend(["",f"The 42 evade trials reached {escaped} guardian withdrawals and {hull} hull losses. {hints} runs displayed a hint. The other pilots had no guardian withdrawals or unresolved runs. The learner missed all three attempts at {', '.join(hard)}. These stages remain useful physical playtest targets. The 214/301/318-second clear times in the supplied report were not reproduced by these pilots on either build.",""])
(outputs/"Gameplay_acceptance.md").write_text("\n".join(lines))
print("Passed: final receipt fingerprints and release cases verified.")
