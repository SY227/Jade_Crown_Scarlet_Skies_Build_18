/* Painted guardian performances. Animation reads the simulation clock and firing
   sockets. It cannot advance a timer or change an attack's collision geometry. */
(function (global) {
  'use strict';

  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

  function decide(actor, time, reducedMotion) {
    let charge = 0, chargingSlot = 0;
    let elapsed = Infinity, firedSlot = 0;
    for (let i = 0; i < actor.slots.length; i++) {
      const slot = actor.slots[i];
      if (!slot.active) continue;
      if (slot.warning > charge) {
        charge = slot.warning;
        chargingSlot = i < 2 ? i : Number(slot.x > actor.x);
      }
      if (Number.isFinite(slot.firedAt)) {
        const since = time - slot.firedAt;
        if (since >= 0 && since < elapsed) {
          elapsed = since;
          firedSlot = i < 2 ? i : Number(slot.x > actor.x);
        }
      }
    }
    const age = Math.max(0, time - actor.born);
    const period = global.SkiesGuardianAtlases[actor.kind].period;
    if (reducedMotion) {
      // The quiet performance uses restrained anatomical keys with the same socket
      // timings. It has no camera travel, shake or large wing and accessory arcs.
      if (elapsed < .26 && (elapsed < .12 || charge < .72)) {
        return (elapsed < .11 ? 37 : 38) + 3 * firedSlot;
      }
      if (charge >= .40) return 36 + 3 * chargingSlot;
      const quietPeriod = period * 1.26;
      return 30 + Math.floor(age % quietPeriod / quietPeriod * 6);
    }
    if (elapsed < .32 && (elapsed < .16 || charge < .72)) {
      const step = elapsed < .062 ? 0 : elapsed < .14 ? 1 : elapsed < .225 ? 2 : 3;
      return 17 + 8 * firedSlot + step;
    }
    if (charge > .08) return 13 + 8 * chargingSlot + clamp(Math.floor(charge * 4), 0, 3);
    if (actor.stagger > time) return 29;
    return 1 + Math.floor(age % period / period * 12);
  }

  const attackPostures=[-.36,-.58,-.80,-1,1.12,.91,.35,-.16];
  const quietPostures=[-.48,.52,.12];
  function body(ctx, actor, time, reducedMotion, imageOf) {
    const rig = global.SkiesGuardianAtlases?.[actor.kind];
    if (!rig) return false;
    const image = imageOf(rig.url);
    if (!image) return false;
    const frame = decide(actor, time, reducedMotion);
    const [w, h] = rig.tile;
    const [sourceW, sourceH] = rig.canvas;
    const [x, y, width, height] = rig.box;
    const scale = actor.width / sourceW;
    // Counterlean into the raised tool, drive the shoulders through its release,
    // then settle back. The core and the separately painted emitter stay pinned.
    let posture=0, side=1;
    if(frame>=13 && frame<=28){
      const index=(frame-13)%8;
      posture=attackPostures[index];
      side=frame>=21?1:-1;
    }else if(frame>=36){
      posture=quietPostures[(frame-36)%3];
      side=frame>=39?1:-1;
    }
    if(posture){
      const pivot=actor.core||actor;
      ctx.save();ctx.translate(pivot.x,pivot.y);
      ctx.transform(1-posture*.041,0,side*posture*.164,1+posture*.12,0,0);
      ctx.translate(-pivot.x,-pivot.y);
    }
    ctx.drawImage(image, (frame % 6) * w, Math.floor(frame / 6) * h, w, h,
      actor.x + (x - sourceW / 2) * scale, actor.y + (y - sourceH / 2) * scale,
      width * scale, height * scale);
    if(posture)ctx.restore();
    return true;
  }

  function toolAngle(actor, index, time, reducedMotion) {
    const slot = actor.slots[index];
    const sign = index === 0 ? -1 : 1;
    const charge = clamp(slot.warning || 0, 0, 1);
    const since = time - (slot.firedAt ?? -Infinity);
    const kick = since >= 0 && since < .34 ? Math.cos(since * 15) * Math.exp(-since * 11) : 0;
    const pendulum = Math.sin((time - actor.born) * 3.5 - index * .86);
    if (reducedMotion) return sign * (.009 * pendulum * (1-charge) + .047 * charge - .041 * kick);
    // Rotate about the actual authored emitter, which stays under its reticle.
    return sign * (.036 * pendulum * (1-charge) + .32 * charge * charge - .29 * kick);
  }

  function knot(ctx, image, x, y, time, slot, reducedMotion) {
    // The bound top remains on the aim point; only the loose bead and tassel bend.
    const w = 43, h = 50, sw = image.naturalWidth, sh = image.naturalHeight;
    const cut = Math.round(sh * .56);
    const amplitude = reducedMotion ? .24 : 1;
    const charge = slot?.warning || 0;
    const since = time - (slot?.firedAt ?? -Infinity);
    const kick = since >= 0 && since < .42 ? Math.sin(since * 20) * Math.exp(-since * 6) : 0;
    ctx.save();
    ctx.translate(x, y - h / 2);
    ctx.drawImage(image, 0, 0, sw, cut, -w / 2, 0, w, h * cut / sh);
    ctx.translate(0, h * cut / sh);
    for (let i = 0; i < 3; i++) {
      const top = Math.round(cut + (sh - cut) * i / 3);
      const bottom = Math.round(cut + (sh - cut) * (i + 1) / 3);
      const height = (bottom - top) * h / sh;
      ctx.rotate(amplitude * (.064 * Math.sin(time * 4 - .46 * i) * (1 - charge) + .055 * charge + .13 * kick));
      ctx.drawImage(image, 0, top, sw, bottom-top, -w / 2, -.15, w, height+.15);
      ctx.translate(0, height);
    }
    ctx.restore();
  }

  // Seven fixed paper-grain masks. All guardians use the same small masks, and a
  // single defeat renders at most seven full-size plates over its entire lifetime.
  const masks=[];
  function inkMask(frame){
    if(masks[frame])return masks[frame];
    const n=72,canvas=document.createElement('canvas');canvas.width=canvas.height=n;
    const c=canvas.getContext('2d'),pixels=c.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const edge=Math.hypot((x-35.5)/38,(y-35.5)/39);
      const ripple=.10*Math.sin(x*.55+y*.25)+.09*Math.cos(y*.66-x*.31)
        +.10*Math.sin(y*.28+x*.15)+.07*Math.cos(x*.94-y*.78);
      const threshold=1.08-frame*.164;
      pixels.data[(y*n+x)*4+3]=Math.round(255*clamp((threshold-edge-ripple)*7,0,1));
    }
    c.putImageData(pixels,0,0);masks[frame]=canvas;return canvas;
  }

  function dissolve(ctx,e,age){
    if(age<0 || age>=.64)return;
    const frame=Math.min(6,Math.floor(age*7/.64));
    if(e.frame!==frame){
      const c=e.plate.getContext('2d'),n=e.plate.width;
      c.clearRect(0,0,n,n);c.drawImage(e.art,0,0);
      c.globalCompositeOperation='source-atop';
      c.fillStyle='rgba(22,25,38,'+Math.min(.93,.22+frame*.14)+')';c.fillRect(0,0,n,n);
      c.globalCompositeOperation='destination-in';c.drawImage(inkMask(frame),0,0,n,n);
      c.globalCompositeOperation='source-over';e.frame=frame;
    }
    const size=e.art.width;
    ctx.drawImage(e.plate,e.x-size/2,e.y-size/2);
    if(frame>0){
      ctx.fillStyle=frame<4?'#47343b':'#2b2932';
      for(let j=0;j<8;j++){
        const theta=j*2.40,travel=size*(.14+.025*frame)*(j%3+3)/5;
        const x=e.x+Math.cos(theta)*travel,y=e.y+Math.sin(theta)*travel+frame*1.6;
        ctx.beginPath();ctx.ellipse(x,y,(7-frame)*.50+1,(7-frame)*.83+1,theta,0,Math.PI*2);ctx.fill();
      }
    }
  }

  global.SkiesGuardianMotion = Object.freeze({body, decide, toolAngle, knot, dissolve});
})(window);
