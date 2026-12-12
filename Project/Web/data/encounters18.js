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
    ['Mio’s kappa crossed the sea with a single silk line. Now they help the gate apes tie a second toll knot.','河童隨澪渡海，只帶來一條絲纜。如今牠們幫閘門的鉚工小猿多打了一個收費結。'],
    ['The fork-tailed cats patrol the bride’s alarm rope.','雙尾貓沿繩巡守，誰碰染繩，新娘就會聽見。'],
    ['The kappa weigh one crossing on two toll pans.','秤盤河童讓一次過渡壓下兩個收費盤。'],
    ['The horned clerks are guarding two receipts for the same crossing.','獨角小吏守著一趟船開出的兩張收據。'],
    ['Rain boys gauge the wake chained to the toll turtle.','雨童盯著浪尺，量的是拴在收費龜背後的尾浪。'],
    ['The lanterns that floated in on the eastern tide burn salt wicks above the drowned steps.','隨東海潮水漂來的提燈小妖點起鹽芯，照著沒入水中的石階。'],
    ['The coin toads keep time for the drummer, even through his rest.','錢蟾替鼓手數拍，連該停的那一拍也照敲。'],
    ['The sickle weasels stitch the split drum rim shut between beats.','鎌鼬趁鼓聲間歇，把裂開的鼓緣補起來。'],
    ['The lantern spirits patrol the sail to hide the writing on its back.','燈童沿著帆邊巡守，不讓人翻看背面的字。'],
    ['The kettles from Mio’s galley guard the socket that stood empty when she sailed away with the bell.','澪船上灶間來的茶釜狸守著空鐘座。她借了鐘出海，鐘座就一直空著。'],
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
  // Notes in the harbour register follow the migrant crews and their descendants.
  const passages = {
    E03:['On the sea crossing, the rain boys opened their hats over the drinking casks. The ferry crew saved them a berth.','渡海時，雨童張開斗笠，替船員接滿飲水桶。從此船上總替牠們留個鋪位。'],
    E07:['The first umbrella scout arrived folded among the spare sails of a trading ship from the east. It hopped ashore in the rain and stayed to keep watch.','頭一個傘童藏在東海船隊的備帆裡。靠岸那天下雨，牠跳上碼頭，就留下來放哨了。'],
    E09:['The kappa who crossed with Mio brought water from their home river in their head dishes. The ferry hands gave them the first silk mooring line.','跟澪渡海來的河童，頭頂的碟子還盛著故鄉的河水。渡工將頭一條絲纜交給牠們。'],
    E11:['An eastern cook left a kettle on the quay. It whistled back when the fog bell rang. The salt crews have set out a cup for it ever since.','東海來的廚子把茶釜落在碼頭。霧鐘一響，茶釜也鳴了一聲。打那天起，鹽工總替牠留一個杯子。'],
    E12:['A lantern went overboard on the eastern crossing. The salt workers saw its light drifting through the fog and hauled it up by its wick.','一盞船燈在渡海時落了水。鹽工望見霧裡一點火光，便攀著燈芯把牠救上岸。'],
    E13:['A sail split on Mio’s crossing. By morning the weasels had stitched it shut with hair-fine cuts. The drummer hired them to mend his drum.','澪渡海時，帆裂了一道口子。天亮前，鎌鼬已用細如髮絲的刀口將破處接好。鼓手請牠們也來修鼓。'],
    E14:['The first crow scout followed Mio’s mast all the way across the sea. When the ship lowered its colours, the scout carried them up the ridge.','頭一隻烏天狗跟著澪的桅杆飛過整片海。船上降旗時，牠銜起旗子，飛上山脊。'],
    E17:['The long strip caught in an eastern junk’s rigging came free at the witness quay. It still knows the knot that held it through the storm.','東海帆船的索具上，纏著一匹長布。到了證詞碼頭才解開。那個陪牠捱過風雨的繩結，牠到今天還記得。'],
    E19:['An eastern merchant brought a wheel ashore as a spare. It rolled uphill by itself and has worked the ridge road ever since.','東海商人卸下一個備用車輪。車輪自行滾上坡道，從此就在山脊當差。'],
    E21:['After an east-sea storm, one wet sandal stepped out of the wrack. The sluice keepers tied a signal flag to its strap.','東海風暴過後，漂上岸的海草裡走出一隻濕草履。守閘人把信號旗繫在牠的鞋繩上。'],
    E24:['The first sparrow reached the pier tucked into an eastern grain basket. The ferrymen wove its chicks little baskets of their own.','頭一隻籃雀躲在東海來的穀籃裡上岸。後來渡工為牠的小雀各編了一只籃子。'],
    B13:['A mask washed into the sluice from across the sea. The keeper hung it above the gauge. By morning it was wearing the water’s face.','一張面具從海那頭漂進閘口。守閘人把它掛在水尺上。隔天清晨，面具已換上了水面的模樣。'],
    B14:['Seven mouths followed a sea serpent’s wake in from the east. The sluice keepers gave each one a channel, and discovered that all seven drew breath together.','有七張嘴循著東海蛇影的尾浪進港。守閘人分給每張嘴一條水道，才發現七嘴竟同吸一口氣。']
  };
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
  global.SkiesEncounterCast=Object.freeze({scene:stage=>scenes.get(stage),passage:id=>passages[id]});
})(window);
