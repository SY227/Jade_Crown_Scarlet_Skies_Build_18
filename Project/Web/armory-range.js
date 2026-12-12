/* The practice range samples the equipped weapon's real emission and movement rules. */
(function () {
  'use strict';
  function mount(canvas, reducedMotion) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const range = window.SkiesEngine.create({
      stageId: 'S01', seed: 21, loadout: {slots: {weapon: canvas.dataset.weapon}}
    });
    // Keep the range empty so volleys can show their entire pattern.
    range.nextFire = 0;
    const frames = [];
    for (let tick = 0; tick < 150; tick++) {
      range.t = tick / 60;
      range.shootWeapons();
      range.advanceFriendly();
      if (tick % 4 === 0) {
        frames.push({
          bolts: range.friendly.map(bolt => [bolt.x, bolt.y, bolt.rotation, bolt.origin, bolt.kind]),
          thread: range.bursts.some(burst => burst.kind === 'thread' && burst.life > 0)
        });
      }
      for (const burst of range.bursts) burst.life -= 1 / 60;
      range.bursts = range.bursts.filter(burst => burst.life > 0);
    }
    const width = canvas.width, height = canvas.height;
    const scale = (height - 18) / range.hero.y;
    const x = value => width / 2 + (value - range.hero.x) * scale;
    const y = value => 4 + value * scale;
    function draw({bolts, thread}) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#dec292';
      ctx.beginPath();
      ctx.moveTo(x(range.hero.x), y(range.hero.y) - 4);
      ctx.lineTo(x(range.hero.x) - 5, y(range.hero.y) + 6);
      ctx.lineTo(x(range.hero.x) + 5, y(range.hero.y) + 6);
      ctx.fill();
      ctx.lineCap = 'round';
      if (thread) {
        ctx.strokeStyle = '#8ae1e3';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x(range.hero.x), 4); ctx.lineTo(x(range.hero.x), y(range.hero.y) - 5); ctx.stroke();
      }
      for (const [bx, by, angle, origin, kind] of bolts) {
        ctx.strokeStyle = origin === 'trail' ? '#9b8586' : origin === 'returning' ? '#ffb689' : '#a5ecea';
        ctx.lineWidth = origin === 'trail' ? 2 : 3;
        ctx.beginPath();
        if (kind === 'chakram' || kind === 'drum') {
          ctx.arc(x(bx), y(by), 3, 0, 2 * Math.PI);
        } else {
          ctx.moveTo(x(bx), y(by));
          ctx.lineTo(x(bx) - Math.sin(angle) * 5, y(by) + Math.cos(angle) * 5);
        }
        ctx.stroke();
      }
    }
    if (reducedMotion) {
      draw(frames[range.stats.weapon === 'thread' ? 0 : 16]);
      return;
    }
    const start = performance.now();
    let previous = -1;
    function animate(now) {
      if (!canvas.isConnected) return;
      // The browser timestamps a refresh before dispatching its callbacks. The
      // first refresh can therefore predate a mount performed in the same frame.
      const elapsed = Math.max(0, now - start);
      const index = Math.floor(elapsed * .015) % frames.length;
      const frame = frames[index];
      if (frame && index !== previous) {
        draw(frame);
        previous = index;
      }
      requestAnimationFrame(animate);
    }
    animate(start);
  }
  window.SkiesArmoryRange = {mount};
})();
