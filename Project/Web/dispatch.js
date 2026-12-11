/* Offline daily routes and the eight regional guardian rematches. */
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

  function circuitLeg(leg = 0, score = 0) {
    return {kind:'circuit', stage:circuit[leg], leg, score, seed:seed('scarlet/circuit/' + leg)};
  }

  function row(a, b) {
    return {score: Math.max(integer(a?.score), integer(b?.score)), clear:a?.clear === true || b?.clear === true,
      noHit:a?.noHit === true || b?.noHit === true, formations:a?.formations === true || b?.formations === true};
  }

  function better(a, b) {
    const first = {cleared:Math.min(8,integer(a?.cleared)),score:integer(a?.score)};
    const next = {cleared:Math.min(8,integer(b?.cleared)),score:integer(b?.score)};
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
    return {version:1,days,circuit:better(inputs[0]?.circuit,inputs[1]?.circuit)};
  }

  function finish(log, run, result) {
    const extra = {version:1,days:{}};
    const score = integer(result.score);
    if (run.kind === 'daily') {
      extra.days[run.day] = {[stageKey(run.stage)]:{score,clear:result.cleared === true,
        noHit:result.cleared === true && result.marks?.noHit === true,
        formations:result.cleared === true && result.marks?.formations === true}};
    } else {
      extra.circuit = {cleared:run.leg + (result.cleared ? 1 : 0),score:run.score + score};
    }
    return merge(log, extra);
  }

  global.ScarletDispatch = Object.freeze({key,circuit,stageKey,localDate,dailyRoutes,daily,circuitLeg,merge,finish});
})(window);
