"""Check registered combat poses, rendering preferences and dense flight frames at 390×844."""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "support"))
from webkit_driver import Game

CHECK = """async id => {
  const host=document.createElement('div');host.style.cssText='position:fixed;inset:0';document.body.append(host);
  const ui=SkiesFlight.mount(host,{stageId:id,sound:false,guardianOnly:true,immortal:true,seed:183,reducedMotion:false,reducedFlash:false});
  await ui.ready;
  if(ui.error)throw ui.error;
  cancelAnimationFrame(ui.raf);ui.raf=0;
  const game=ui.game;
  for(let i=0;i<180&&!game.boss;i++)game.step(1/60,{x:195,y:650});
  if(!game.boss)game.makeBoss(game.stage.events.find(e=>e.kind==='boss'));
  const actor=game.boss, s=game.snapshot(), slot=actor.slots[0];
  const snapshot=()=>ui.guardianPlate(actor,s.t,false).toDataURL();
  const poses=new Set();
  for(const key of ['windup','release','recover']){
    for(const v of actor.slots){v.warning=0;v.firedAt=-100;}
    slot.warning=key==='windup'?.96:0;
    slot.firedAt=key==='release'?s.t-.035:key==='recover'?s.t-.20:-100;
    poses.add(snapshot());
  }

  ui.impact.advance(s);actor.hp-=.5;s.t+=.02;ui.impact.advance(s);
  ui.prefs.reducedFlash=true;ui.actor(actor,s);
  const quietFlash=!!ui.guardianWhite;
  ui.prefs.reducedFlash=false;ui.actor(actor,s);
  const white=!!ui.guardianWhite;

  // Draw an upper-density play lane with real stage art, clockwise and counter-
  // clockwise warnings and all three projectile silhouettes. Timings are
  // diagnostic numbers for this WebKit host, not a portable hardware threshold.
  const lead=game.stage.leadEnemyId,spirits=[],shots=[];
  for(let i=0;i<15;i++){
    const x=45+(i%5)*74,y=195+Math.floor(i/5)*65,emitter={x,y,owner:'fixture'+i,active:true,pattern:'regular',tellId:1,count:0,warning:0,angle:i%2?.25:-.25};
    ui.warnings.set(emitter.owner,{tellId:1,rays:[{a:emitter.angle,dx:0,dy:0,kind:'shot_seed',delay:0}]});
    spirits.push({id:'fixture'+i,kind:lead,i,width:47,height:47,x,y,born:0,visible:true,
      core:{x,y,r:12},event:{threatScale:1},slots:[emitter]});
  }
  const cast=['shot_seed','shot_needle','shot_lozenge'];
  for(let i=0;i<90;i++)shots.push({x:10+(i*19)%370,y:290+(i*23)%310,rotation:i*.19,kind:cast[i%3]});
  const scene={...s,actors:[actor,...spirits],shots},times=[];
  for(let i=0;i<90;i++){
    scene.t=s.t+i/60;
    for(const spirit of spirits)spirit.slots[0].warning=((i+spirit.i)%36)/35;
    const before=performance.now();ui.paint(scene);times.push(performance.now()-before);
  }
  times.sort((a,b)=>a-b);
  const plate=document.createElement('canvas');plate.width=plate.height=200;
  const brush=plate.getContext('2d');
  // Isolate the rider from its independent sword wake; capture its final draw.
  const riderKeys=quiet=>{
    const seen=new Set(),c=ui.c;let riderImage;
    ui.prefs.reducedMotion=quiet;
    const proxy=new Proxy(brush,{get(target,key){
      if(key==='drawImage')return source=>{riderImage=source;};
      const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
    },set(target,key,value){return Reflect.set(target,key,value,target);}});
    ui.c=proxy;
    for(let index=0;index<6;index++){
      ui.rider({...s,t:(index+.1)/11});
      brush.clearRect(0,0,200,200);brush.drawImage(riderImage,0,0,100,169);seen.add(plate.toDataURL());
    }
    ui.c=c;
    return seen.size;
  };
  const rider=riderKeys(false),quietRider=riderKeys(true);
  ui.prefs.reducedMotion=false;
  game.destroy(actor);const death=ui.guardianDefeat,inks=new Set();
  if(death)for(let i=0;i<7;i++){
    SkiesGuardianMotion.dissolve(brush,death,(i+.1)*.64/7);inks.add(death.plate.toDataURL());
  }
  const result={stage:id,poses:poses.size,white,quietFlash,rider,quietRider,inks:inks.size,
    cyan:ui.coolHostiles,medianPaintMs:times[45],p95PaintMs:times[85],failed:ui.debug.assetsFailed};
  ui.destroy();host.remove();return result;
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("web", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    game = Game(args.web, "en", False, True, initial={"version": 1, "locale": "en", "sound": False},
                save={"version": 1, "introSeen": True, "wins": {"S01": {"clear": True}}})
    game.start()
    rows = []
    for stage in ("S01", "S12", "S31", "S38", "S43", "S48"):
        game.js("(()=>{window.__combatArt=null;(" + CHECK + ")(" + json.dumps(stage) +
                ").then(r=>window.__combatArt=r).catch(e=>window.__combatArt={error:String(e)});return true})()")
        game.wait("!!window.__combatArt", 35)
        row = game.js("window.__combatArt")
        assert row.get("poses") == 3 and row["white"] and not row["quietFlash"], row
        assert (row["rider"], row["quietRider"], row["inks"]) == (6, 1, 7), row
        assert row["cyan"] == (stage in {"S01", "S12", "S43", "S48"}) and not row["failed"], row
        rows.append(row)
    assert not game.js("window.__jsFaults") and not game.missing and not game.external
    args.output.write_text(json.dumps(rows, indent=2) + "\n")
    print(json.dumps(rows))


if __name__ == "__main__":
    main()
