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
  const line = (en,zhHant) => ({en,zhHant});
  // The order is the one A-Ling reads from the passenger ledger at S30.
  const passengers = [
    [line('Gao Chun','高春'), line('holds the bow rope until the first plank settles.','在船頭拉緊纜繩，等跳板落穩。')],
    [line('He Suyun','何素雲'), line('steps off and turns to offer a hand.','踏上岸，轉身伸出手。')],
    [line('Qiu Shun','邱順'), line('takes it. The plank gives one good creak.','一把握住。腳下的跳板吱呀響了一聲。')],
    [line('Lin Que','林雀'), line('pauses for a breath of river air.','站住腳，深深吸了一口河上的風。')],
    [line('Shen Guan','沈觀'), line('finds the old mooring ring under the grass.','撥開草，摸到舊日繫船的鐵環。')],
    [line('Lu Yin','陸茵'), line('leaves a wet footprint beside it.','在鐵環旁留下一個濕腳印。')],
    [line('Tao Xiaoshi','陶小石'), line('looks back. “Same time tomorrow?”','回過頭問：「明兒也是這個時辰？」')]
  ];
  const epilogue = [
    {plate:'bridge-48'},
    {plate:'bridge-30', title:line('At the rail','船舷邊'), voice:line('A-Ling runs a finger down the ledger. This time each name has someone to answer it.','阿翎用手指沿著名簿往下讀。這一回，每喊一聲，都有人應。'), passengers:passengers.slice(0,3)},
    {plate:'dawn', title:line('The last four ashore','最後四人上岸'), voice:line('The boat lifts a little with every step. Xiaoman keeps it snug against the landing.','每下一個人，船身便浮起一些。小滿撐著篙，讓船舷緊貼碼頭。'), passengers:passengers.slice(3)},
    {plate:'bridge-43', title:line('When the bell goes quiet','鈴聲歇了'), voice:line('Along the river, the guardians settle into the shallows. Ji Heng unhooks the little bell from his bronze cuff. He sets it on the landing. For once he can hear the water underneath.','守關的眾靈沿河在淺灘歇下。季衡從青銅護腕解下小鈴，擱在渡頭。鈴聲一歇，他終於聽見石階底下的流水。')},
    {plate:'bridge-46', title:line('Seven seams','七道接縫'), voice:line('Wen Du lays seven bamboo tickets beside the seven casting seams. One by one the boat crews take them up. At the far bank a hand pulls a gate open. Nobody waits for the court to give the word.','溫渡沿著七道鑄縫，一道旁擺一支竹籤。掌船的人各領一支。對岸有人伸手拉開水閘，再也用不著等宮裡傳令。')},
    {plate:'epilogue'}
  ];
  const alternateHint = {
    crossedSeam:line('Some say the crown broke instead. What would be left in the boat if you struck its core?','也有人說，碎的是王冠。若在末戰擊破冠芯，船上會留下什麼？'),
    brokenCore:line('Some say a boat slipped through a seam beneath the crown. Next time, watch for the opening.','也有人說，有艘船從冠下的退榫穿了過去。下回再來，留心那道縫。')
  };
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
  global.SkiesJourneyRecord = Object.freeze({endings,epilogue,alternateHint,validEnding,merge,record,latest,timestamp});
})(window);
