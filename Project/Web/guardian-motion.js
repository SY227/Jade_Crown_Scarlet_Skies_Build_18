/* Painted guardian performances. Animation reads the simulation clock and firing
   sockets. It cannot advance a timer or change an attack's collision geometry. */
(function (global) {
  'use strict';

  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

  function decide(actor, time, reducedMotion) {
    let charge = 0, chargingSlot = 0;
    let elapsed = Infinity, firedSlot = 0;
    for (let i = 0; i < Math.min(2, actor.slots.length); i++) {
      const slot = actor.slots[i];
      if (!slot.active) continue;
      if (slot.warning > charge) {
        charge = slot.warning;
        chargingSlot = i;
      }
      if (Number.isFinite(slot.firedAt)) {
        const since = time - slot.firedAt;
        if (since >= 0 && since < elapsed) {
          elapsed = since;
          firedSlot = i;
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
    ctx.drawImage(image, (frame % 6) * w, Math.floor(frame / 6) * h, w, h,
      actor.x + (x - sourceW / 2) * scale, actor.y + (y - sourceH / 2) * scale,
      width * scale, height * scale);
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
    return sign * (.036 * pendulum * (1-charge) + .17 * charge * charge - .14 * kick);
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

  global.SkiesGuardianMotion = Object.freeze({body, decide, toolAngle, knot});
})(window);
