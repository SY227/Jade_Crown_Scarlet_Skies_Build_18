/* Registered, stage-streamed animation sheets. Poses use simulation time and share the combat anchor. */
(function (global) {
  'use strict';
  const cell = 144;
  const artFraction = .78;
  const families = {
    hop: 'E01 E08 E21 L01 L05 L37 L40 L43',
    scamper: 'E02 L02',
    stride: 'E03 E11 E15 L03 L07 L11 L12 L25 L44 L48',
    crouch: 'E04 E09 E20 E22 L08 L10 L14 L21',
    drift: 'E05 E16 E18 L20 L24',
    bound: 'E06 E10 E13 L09 L27 L29 L39',
    swing: 'E07 E12 E23 L04 L13 L16 L26 L30',
    wing: 'E14 E24 L19 L22 L23 L35 L38 L41 L47',
    ribbon: 'E17 L28 L42',
    roll: 'E19 L32 L36',
    heavy: 'L06 L17 L31 L33 L34 L45',
    slash: 'L15 L18 L46',
  };
  const tallPaintings = {E03: 1.0323, E06: 1.0048, E07: 1.0401, E10: 1.0197, E12: 1.0427, E16: 1.1067, E18: 1.0024, E19: 1.0048, E23: 1.0172};
  const cyclesPerSecond = {hop:1.2, stride:1.32, scamper:1.65, heavy:.96, bound:1.32,
    wing:1.18, swing:.86, crouch:1.04, ribbon:.80, roll:1.45, slash:1.15, drift:.88};
  const registeredSquare = new Set(['L01','E01','E07','E14','E17']);
  const sprites = new Map();
  for (const [family, ids] of Object.entries(families)) {
    for (const id of ids.split(' ')) {
      sprites.set(id, {
        url:'assets/spirit-motion/'+id+'.webp', family,
        // Redrawn actors use square, pre-registered key art.
        scale:(registeredSquare.has(id)?1:(tallPaintings[id]||1)) / artFraction
      });
    }
  }

  function source(id) { return sprites.get(id)?.url; }

  function frameIndex(actor, time, reduced, recoil, costume=actor.kind) {
    let warning=0, firedAt=-Infinity;
    for (const slot of actor.slots || []) {
      if (!slot.active) continue;
      warning=Math.max(warning,slot.warning||0);
      firedAt=Math.max(firedAt,slot.firedAt??-Infinity);
    }
    // The strongest warning pose reads even when the marked emitter is being hit.
    if (warning>0) return warning<.19?8:warning<.43?9:warning<.73?10:11;
    const since=time-firedAt;
    if (since>=0 && since<.30) return since<.09?12:since<.19?13:14;
    if (!reduced && recoil>.38) return 15;
    const turn=actor.maneuver;
    if(turn && time<turn.commit && turn.commit-time<.32){
      // Hold a compact contact pose for the last beat of an announced body move.
      return actor.role==='spring'?3:actor.role==='sweep'?6:2;
    }
    const profile=sprites.get(costume);
    const age=Math.max(0,time-(actor.born||0));
    // Personal phase keeps a single formation from moving as a row of identical puppets.
    const offset=(actor.i||0)*.283+(actor.event?.centerLane||0)*.137;
    const cadence=cyclesPerSecond[profile?.family]||1.2;
    return Math.floor((age*cadence*(reduced ? .78 : 1)+offset)*8)%8;
  }

  function draw(context, atlas, actor, time, reduced, recoil, costume=actor.kind) {
    const profile=sprites.get(costume);
    if (!atlas || !profile) return false;
    const frame=frameIndex(actor,time,reduced,recoil,costume);
    const size=(actor.width||47)*profile.scale;
    const turn=actor.maneuver;
    let bank=actor.rotation||0;
    if(turn && time<turn.commit){
      const windup=Math.min(1,(time-turn.began)/.32);
      bank=-Math.sign(turn.targetX-turn.pivotX)*.17*windup;
    }
    const angle=reduced?0:Math.max(-.32,Math.min(.32,bank))*(turn ? .68 : .55);
    const bob=reduced?0:Math.min(1.35,recoil||0);
    const x=actor.x,y=actor.y-bob;
    if (angle) {
      context.save();context.translate(x,y);context.rotate(angle);
      context.drawImage(atlas,(frame%4)*cell,Math.floor(frame/4)*cell,cell,cell,-size/2,-size/2,size,size);
      context.restore();
    } else {
      context.drawImage(atlas,(frame%4)*cell,Math.floor(frame/4)*cell,cell,cell,x-size/2,y-size/2,size,size);
    }
    return true;
  }
  global.SkiesSpiritMotion=Object.freeze({source,draw,frameIndex});
})(window);
