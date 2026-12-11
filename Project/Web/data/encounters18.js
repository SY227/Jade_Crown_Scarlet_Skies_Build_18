/* A route's patrol is the local working crew still carrying out the old order.
   Keep each creature's weapon family when assigning a named regional costume. */
(function (global) {
  'use strict';
  const reasons = [
    ['The gate couriers still stamp each ferry ticket “empty.”','門前的驛僵還在把每張渡籤蓋成「無人」。'],
    ['The stable monkeys are feeding the burnt dispatch to the kiln.','馬伕猴把燒焦的驛令往窯裡送。'],
    ['The clay clerks stamp names into the tiles before they harden.','磚坯還沒乾，泥印小吏就忙著把名字壓進去。'],
    ['The umbrella scouts stand watch over the bell’s missing tongue.','傘童替人放哨，守著失蹤的鐘舌。'],
    ['The moon hares keep the storm shelter from sliding off its ropes.','玉兔死守牽棚索，繩子一鬆，避雨棚就會滑落。'],
    ['The rivet apes hammer the flood chain shut around the oni’s wrist.','鉚工小猿一鎚一鎚，把閘鏈釘死在鬼將腕上。'],
    ['Rain boys guard the roof ferry and the seven cuts in its side.','雨童守著屋頂的渡船，也守著船舷上的七道刻痕。'],
    ['The kappa and the gate’s rivet apes fasten a second toll knot.','河童帶著閘門的鉚工小猿，在繫船石上加了第二個收費結。'],
    ['The fork-tailed cats patrol the bride’s alarm rope.','雙尾貓沿繩巡守，誰碰染繩，新娘就會聽見。'],
    ['The kappa weigh one crossing on two toll pans.','秤盤河童讓一次過渡壓下兩個收費盤。'],
    ['The horned clerks are guarding two receipts for the same crossing.','獨角小吏守著一趟船開出的兩張收據。'],
    ['Rain boys gauge the wake chained to the toll turtle.','雨童盯著浪尺，量的是拴在收費龜背後的尾浪。'],
    ['The lanterns burn salt wicks to mark the submerged steps.','提燈小妖點起鹽芯，標出水下的石階。'],
    ['The coin toads keep time for the drummer, even through his rest.','錢蟾替鼓手數拍，連該停的那一拍也照敲。'],
    ['The sickle weasels stitch the split drum rim shut between beats.','鎌鼬趁鼓聲間歇，把裂開的鼓緣補起來。'],
    ['The lantern spirits patrol the sail to hide the writing on its back.','燈童沿著帆邊巡守，不讓人翻看背面的字。'],
    ['The kettle cubs guard the empty socket for Mio’s borrowed bell.','茶釜狸守著空鐘座，等澪把借去的鐘送回來。'],
    ['The weasels haul the lamp line that holds the tide door shut.','鎌鼬拉緊燈纜，硬把潮門扣住。'],
    ['The crane weavers guard the hearth that keeps their shuttle moving.','織鶴守著爐火，梭線靠這股暖意才不會凍住。'],
    ['The bell children keep Fuyu’s discarded sleeve frozen to the bridge.','雪鈴童把冬羽留下的衣袖凍在橋上。'],
    ['The kappa wind the red spool that holds up the bridge.','河童轉動紅線軸；橋身的重量全壓在這條線上。'],
    ['The crane weavers follow the warm draft that shelters the sling.','織鶴循著煙道的暖流飛，守住吊帶避風的那一側。'],
    ['The young tengu sweep ash across A-Ling’s old courier seal.','小天狗揚起爐灰，蓋住阿翎從前的驛印。'],
    ['The bell children freeze the last footprint before it can thaw.','雪鈴童圍住最後一個腳印，趕在融冰前把它封住。'],
    ['Mirror clerks copy the child’s heel mark onto the wrong shoes.','鏡吏把孩子的鞋跟印，抄到不相干的鞋上。'],
    ['Brush imps file a fourth-day receipt as an eyewitness account.','筆靈正把第四天的收據，歸進目擊證詞那一冊。'],
    ['The foxes use the meal stamp to pass copies off as originals.','膳印狐拿著餐印，把抄本也蓋成了正本。'],
    ['The cloth runners hurry seven bowls past the three dated screens.','送碗布妖捧著七隻碗，穿過三面記著日期的屏風。'],
    ['Lamp foxes keep the speaking tube pointed at an empty yard.','燈狐守著傳聲筒，讓筒口一直朝向空院子。'],
    ['The brush imps write down the testimony before the witness speaks.','證人還沒開口，筆靈已動手記錄口供。'],
    ['The eaves lions guard the wet stair named in the corrected testimony.','簷獅守住濕階，那是更正後的供詞指認的地方。'],
    ['The wheel spirits haul the numbered pegs that once held the roof.','火輪搬運編了號的木榫，它們曾撐起整片屋頂。'],
    ['Echo spirits repeat a wrong address under the child’s height mark.','山彥在孩子量身高的刻痕下，一再報錯門牌。'],
    ['The eaves lions carry the reserve roster with a name folded under.','簷獅捧著遞補名冊，有個名字藏在折頁底下。'],
    ['The crow tengu pull on kite spars to test the crosswind.','烏天狗拉住風箏橫架，正試山脊的側風。'],
    ['The wheel spirits turn the ridge vanes away from the true wind.','車輪妖扳過脊上的風標，讓它偏離真正的風向。'],
    ['The sandal runners have tied their blue straps to the sluice gauge.','草履妖把藍鞋繩接在水閘的量尺上。'],
    ['The sparrows carry reed gauges to check the two painted waterlines.','籃雀叼來蘆葦量尺，核對兩道畫上去的水位。'],
    ['The ferry cats patrol both reflections of the same stamped gauge.','渡貓巡過兩岸，守的卻是同一枚水印的倒影。'],
    ['The sandal runners relay seven sluice handles between seven keepers.','草履妖跑過七座水閘，把七支閘柄逐一傳給守閘人。'],
    ['The sparrows chalk the flood height beside the child’s blanket.','籃雀在孩子的毯子旁，用粉筆記下水位。'],
    ['The cloth spirits stream from seven mouths fed by a single sluice.','七個水口各繫一條布妖，它們全都接在同一座閘上。'],
    ['The duty couriers guard a rota with seven signatures missing.','值簿驛僵捧著輪班冊，七欄都還少一個簽名。'],
    ['The bell children carry the watch bell from one keeper to the next.','鈴童沿著崗哨，把交更鐘從一雙手傳到下一雙。'],
    ['The practice lions are the captain’s sparring partners.','試劍石獅陪隊長練劍；牠們守的是他留給妳的破綻。'],
    ['The brush spirits keep signing A-Ling’s name inside an empty sleeve.','袖子裡明明沒人，筆靈卻一直簽著阿翎的名字。'],
    ['The sparrows keep the six bronze seals hung over the ferry backing.','籃雀看守六枚銅印，它們正遮住渡船底板的接縫。'],
    ['Tally clerks count the first ferry’s fares under the empty robe.','空袍還壓在渡口上方，籤吏已開始清點頭班船的渡籤。']
  ];
  const scenes = new Map();
  const casts = Object.entries(global.SkiesCast10);
  for (const [stage, cast] of casts) {
    const n = Number(stage.slice(1));
    const regionStart = Math.floor((n-1)/6)*6+1;
    const peers = casts.filter(([id]) => {
      const i=Number(id.slice(1));
      return i>=regionStart && i<regionStart+6;
    }).sort(([left], [right]) => Math.abs(Number(left.slice(1))-n)-Math.abs(Number(right.slice(1))-n));
    const wardrobe = new Map();
    for (const [id, peer] of peers) {
      if (!wardrobe.has(peer.minion.base)) wardrobe.set(peer.minion.base,'L'+id.slice(1));
    }
    // The seal courier is the one travelling trade. Its double jade knot is
    // the same power reward from South Gate to the final watch.
    if (!wardrobe.has('E01')) wardrobe.set('E01','L01');
    if (stage==='S08') wardrobe.set('E02','L06'); // The gate riveters tend the next mooring.
    const [en,zhHant]=reasons[n-1];
    scenes.set(stage,{lead:'L'+stage.slice(1),name:{en:cast.minion.en,zhHant:cast.minion.zh},
      art:cast.minion.art,reason:{en,zhHant},appearance(id){return wardrobe.get(id)||id;}});
  }
  global.SkiesEncounterCast=Object.freeze({scene:stage=>scenes.get(stage)});
})(window);
