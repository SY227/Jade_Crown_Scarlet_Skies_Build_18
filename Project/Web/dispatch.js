/* Offline daily routes and regional guardian rematches. */
(function (global) {
  'use strict';

  const key = 'skies.replay.v1';
  const circuit = Object.freeze([6, 12, 18, 24, 30, 36, 42, 48]);
  const stageKey = n => 'S' + String(n).padStart(2, '0');
  const integer = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;

  function localDate(now = new Date()) {
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  }

  function seed(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    return value >>> 0;
  }

  // Every region has one published route per local calendar date. S01 is always
  // available; the other entries require a lifetime clear of that precise stage.
  function dailyRoutes(wins, day) {
    const routes = [1];
    for (let region = 0; region < 8; region++) {
      const n = region * 6 + 1 + seed('region/' + region + '/' + day) % 6;
      if (n !== 1 && wins?.[stageKey(n)]?.clear === true) routes.push(n);
    }
    return routes;
  }

  function daily(day, stage) {
    return {kind:'daily', day, stage, seed:seed('scarlet/daily/' + day + '/' + stage)};
  }

  // Each regional rush pairs its chapter guardian with its finale. The original
  // eight-finale circuit keeps its seeds and personal best on existing saves.
  function circuitLeg(leg = 0, score = 0, region = 0, immortal = false, hull = 3) {
    if (!Number.isInteger(region) || region < 0 || region > circuit.length) return null;
    const stages = region ? [circuit[region-1]-3, circuit[region-1]] : circuit;
    if (!Number.isInteger(leg) || leg < 0 || leg >= stages.length) return null;
    const seedKey = region ? 'scarlet/rush/' + region + '/' + leg : 'scarlet/circuit/' + leg;
    return {kind:'circuit', stage:stages[leg], leg, length:stages.length, score:integer(score), region,
      immortal:immortal === true, hull:immortal ? 1 : Math.max(1,Math.min(3,integer(hull))), seed:seed(seedKey)};
  }

  function circuitKey(run) {
    return (run.region || 'full') + (run.immortal ? '/immortal' : '/normal');
  }

  function circuitBest(log, run) {
    if (!run.region && !run.immortal) return better(log?.circuit, null);
    return better(log?.rushes?.[circuitKey(run)], null, run.length);
  }

  function row(a, b) {
    return {score: Math.max(integer(a?.score), integer(b?.score)), clear:a?.clear === true || b?.clear === true,
      noHit:a?.noHit === true || b?.noHit === true, formations:a?.formations === true || b?.formations === true};
  }

  function better(a, b, length = circuit.length) {
    const first = {cleared:Math.min(length,integer(a?.cleared)),score:integer(a?.score)};
    const next = {cleared:Math.min(length,integer(b?.cleared)),score:integer(b?.score)};
    return next.cleared > first.cleared || (next.cleared === first.cleared && next.score > first.score) ? next : first;
  }

  function merge(a, b) {
    const days = {};
    const inputs = [a,b].filter(input => input?.version === 1);
    const dates = [...new Set(inputs.flatMap(x => x.days && typeof x.days === 'object' && !Array.isArray(x.days) ? Object.keys(x.days) : []))]
      .filter(d => /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(d)).sort().slice(-31);
    for (const d of dates) {
      const stages = {};
      for (const input of inputs) {
        for (let n = 1; n <= 48; n++) {
          const id = stageKey(n), value = input.days?.[d]?.[id];
          if (value && typeof value === 'object') stages[id] = row(stages[id], value);
        }
      }
      if (Object.keys(stages).length) days[d] = stages;
    }
    const rushes = {};
    for (let region = 0; region <= circuit.length; region++) {
      for (const immortal of [false,true]) {
        if (!region && !immortal) continue;
        const id = circuitKey({region,immortal});
        const [first,second] = inputs.map(input => input.rushes?.[id]);
        if (first || second) rushes[id] = better(first,second,region ? 2 : circuit.length);
      }
    }
    return {version:1,days,circuit:better(inputs[0]?.circuit,inputs[1]?.circuit),rushes};
  }

  function finish(log, run, result) {
    const extra = {version:1,days:{}};
    const score = integer(result.score);
    if (run.kind === 'daily') {
      extra.days[run.day] = {[stageKey(run.stage)]:{score,clear:result.cleared === true,
        noHit:result.cleared === true && result.marks?.noHit === true,
        formations:result.cleared === true && result.marks?.formations === true}};
    } else {
      const best = {cleared:run.leg + (result.cleared ? 1 : 0),score:run.score + score};
      if (run.region || run.immortal) extra.rushes = {[circuitKey(run)]:best};
      else extra.circuit = best;
    }
    return merge(log, extra);
  }

  global.ScarletDispatch = Object.freeze({key,circuit,stageKey,localDate,dailyRoutes,daily,circuitLeg,circuitBest,merge,finish});
})(window);
