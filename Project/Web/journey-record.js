// A route is recorded on landing. Marks from previous sorties and simultaneous saves accumulate.
(function (global) {
  'use strict';
  const endings = Object.freeze({
    crossedSeam: {
      title: {en:'A place left empty',zhHant:'留下的空位'},
      witness: {en:'A-Ling pulls her name slip free as she passes through the seam. On the landing, Xiaoshi puts his bitten ticket in her palm. For the first time she has to ask him where he wants to go.',zhHant:'阿翎穿過退榫，順手抽回寫著自己名字的竹籤。上岸時，小石將帶牙印的渡籤放進她手裡。這一回，她得先問他想去哪裡。'},
      plate:'assets/story10/ending-fare-returned.jpg',
      art:'assets/blender/bitten_bamboo_fare.png'
    },
    brokenCore: {
      title: {en:'The last order',zhHant:'最後一道令'},
      witness: {en:'A piece of the broken crown lands in the bailer. Xiaoman fishes it out before it can scratch the hull. Across the water, seven people are arguing cheerfully over who gets off first.',zhHant:'碎裂的冠片掉進水舀裡。小滿怕它刮傷船板，彎腰拾了起來。水那頭，七個人正笑著拌嘴，爭誰先下船。'},
      plate:'assets/story10/ending-broken-crown.jpg',
      art:'assets/blender/court_crown.png'
    }
  });
  const validEnding = key => Object.prototype.hasOwnProperty.call(endings,key);
  const maskOf = value => Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0;
  // Saves use epoch milliseconds. Reject corrupt values that cannot be dates in a four-digit year.
  function timestamp(value) {
    return Number.isSafeInteger(value) && value > 0 && value < 253402300800000 ? value : 0;
  }
  function merge(a = {}, b = {}) {
    const routes = {}, endingsAt = {};
    for (let i = 1; i <= 48; i++) {
      const key = 'S' + String(i).padStart(2, '0');
      const mask = maskOf(a?.routes?.[key]) | maskOf(b?.routes?.[key]);
      if (mask) routes[key] = mask;
    }
    for (const key of Object.keys(endings)) {
      const latest = Math.max(timestamp(a?.endingsAt?.[key]), timestamp(b?.endingsAt?.[key]));
      if (latest) endingsAt[key] = latest;
    }
    return {routes, endingsAt};
  }
  function record(book, stageId, results, ending, stamp) {
    for (const result of results) {
      if (result.success === true && (result.index === 1 || result.index === 2) && result.id === stageId + '.route.' + result.index)
        book.routes[stageId] = maskOf(book.routes[stageId]) | (1 << (result.index - 1));
    }
    if (stageId === 'S48' && validEnding(ending)) book.endingsAt[ending] = stamp;
  }
  function latest(book) {
    return Object.keys(book.endingsAt).sort((a,b)=>book.endingsAt[b]-book.endingsAt[a])[0] || null;
  }
  global.SkiesJourneyRecord = Object.freeze({endings,validEnding,merge,record,latest,timestamp});
})(window);
