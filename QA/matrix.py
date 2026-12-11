"""Exercise all stages on identical campaign/encounter seeds; keep compact, reviewable results."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("web", type=Path)
parser.add_argument("out", type=Path)
parser.add_argument("--baseline", action="store_true", help="record a pre-Build-19 comparison without enforcing the new release gates")
args = parser.parse_args()
harness = Path(__file__).parent / "support" / "compare_flights.cjs"
rows = {}
seeds = "11,22,33"
targeted = "8,18,19,21,23,28,32,33,35,39,41,45,46,48"
with tempfile.TemporaryDirectory() as temp:
    for mode, stages in [("learner","all"), ("carry","all"), ("evade",targeted), ("still","1,3,5,6")]:
        details = Path(temp) / (mode + ".json")
        subprocess.run(["node", str(harness), str(args.web), str(details), mode, seeds, stages], check=True, stdout=subprocess.DEVNULL)
        raw = json.loads(details.read_text())
        cases = []
        for case in raw["rows"]:
            attempt = case["attempts"][-1]
            row = {k:attempt[k] for k in ("stage","seed","outcome","at","firstEnemyShot","firstHit","guardianAt","guardianDuration","longestFlatHP","hintCount","failureReason")}
            row["campaignSeed"] = case["seed"]
            row["attempts"] = len(case["attempts"])
            if attempt["hint"]:
                row["firstHint"] = attempt["hint"]
            cases.append(row)
        summary = {k:raw["sum"][k] for k in ("stages","clears","firstAttemptClears","missedMandatory","medianGuardianDuration")}
        summary["perRegionClears"] = [sum(row["outcome"]=="clear" for row in cases if (int(row["stage"][1:])-1)//6==idx) for idx in range(8)]
        summary["finishedBy440s"] = sum(row["outcome"]!="playing" for row in cases)
        summary["withGuardianGuidance"] = sum(row["hintCount"]>0 for row in cases)
        attempts=[a for row in raw["rows"] for a in row["attempts"]]
        summary["totalAttempts"] = len(attempts)
        summary["escapeAcrossAllAttempts"] = sum(a["failureReason"]=="guardianEscaped" for a in attempts)
        summary["simulationCapAcrossAllAttempts"] = sum(a["outcome"]=="playing" for a in attempts)
        rows[mode] = {"summary":summary,"cases":cases}
        print(mode, summary, flush=True)
        assert len(cases) == len(raw["seeds"])*len(raw["stages"]), mode

args.out.parent.mkdir(exist_ok=True,parents=True)
receipt = {"scope":"Fixed 60 Hz engine. Direct seeds for starter-loadout learner and evade. Carry mode deterministically derives each stage seed from campaign seed, stage and attempt and retries with earned gear. The evade policy deliberately avoids the guardian after reaching it. The original report's dodge pilot was not supplied. Automated clear rates are specific to these pilots.","seeds":[11,22,33],"scripts":raw["scripts"],"pilotSHA256":raw["pilotSHA256"],"runs":rows}
args.out.write_text(json.dumps(receipt,ensure_ascii=False,separators=(",",":"))+"\n")

if not args.baseline:
    avoids = rows["evade"]["cases"]
    assert all(r["outcome"]=="failed" and r["failureReason"] in {"hull","guardianEscaped"} for r in avoids),"An evasive guardian run never resolved, or granted an unearned win."
    assert any(r["failureReason"]=="guardianEscaped" and r["hintCount"] for r in avoids),"The guardian escape path never ran."
    for r in rows["still"]["cases"]:
        if r["stage"]=="S01":
            assert r["firstEnemyShot"] is not None and r["firstEnemyShot"]>=12 and r["firstHit"]>=12,r
