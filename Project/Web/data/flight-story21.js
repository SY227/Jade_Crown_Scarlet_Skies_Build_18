// Each watch has two radio calls and a reply for a rider who comes back empty-handed.
// Keep calls brief enough to read without taking an eye off the flight.
(function(global){
  'use strict';
  const rows=[
    ['xiaoman', 'Hear it knocking under the eaves?', '聽，屋簷底下又在敲了。', 'There! Xiaoshi’s tooth mark on the corner.', '那裡！籤角上是小石的牙印。', 'Again. I’ll count the knocks with you.', '再來。這次我陪妳數。'],
    ['wen_du', 'That clerk still carries the dispatch.', '那份公文還在書吏身上。', 'I can read the date through the ash.', '灰底下的日子看得清了。', 'Come back. I kept the unburnt half.', '回來吧，沒燒掉的半張我收著。'],
    ['a_ling', 'The clay still takes a thumbprint.', '泥還軟，拇指按得下去。', 'One name loose. Give me the tile.', '有個名字鬆了。泥片給我。', 'Wet the cloth again. We can keep the names soft.', '把布再沾濕。別讓那些名字乾透。'],
    ['mio', 'I know that western shelter bell.', '是西邊避難所的鐘，我認得。', 'The clapper left a mark on the cord.', '鐘舌在繩上留了印。', 'Listen from lower down. The rope carries the note.', '再低些聽。鐘聲會順著繩子傳。'],
    ['wen_du', 'Easy. A roof hangs from that post.', '慢點。那根樁上吊著屋頂。', 'I feel the weight coming onto my line.', '重量轉到我這條繩上了。', 'My line held. Come take the other end.', '我這頭還撐得住。來接另一端。'],
    ['xiaoman', 'Look at its hand. It can’t let go.', '看牠的手。牠鬆不開。', 'A finger moved. Did you see?', '一根手指動了。妳看見了嗎？', 'I’ll brace the post. You get its fingers free.', '我頂著樁。妳去鬆開牠的手。'],
    ['xiaoman', 'Under the rail. His mark ran over the edge.', '在船欄下。他刻的字一路跑到邊上。', 'That oversized mark is Xiaoshi’s.', '那個特別大的字是小石刻的。', 'I could find his mark in the dark. Take my hand.', '摸黑我也能找到他的字。牽著我。'],
    ['xiaoman', 'Feel the rope hum under that stone?', '石頭底下那條繩，在妳手上顫嗎？', 'There’s the third ring in the water.', '水裡第三圈出來了。', 'Take my end of the silk. We can feel it together.', '拿著我這端的絲。我們一起摸。'],
    ['xiaoman', 'The bride hears the rope before the bell.', '新娘先聽見繩響，才聽見鈴。', 'One wing’s gone quiet. Mind its mate.', '一邊翅膀靜了。當心另一邊。', 'Let that last ring die. I’ll listen with you.', '等最後一聲散了。我陪妳聽。'],
    ['a_ling', 'Why are both pans sinking?', '兩個秤盤怎麼都往下沉？', 'One passenger. Two toll marks.', '一個乘客。兩道收費的記號。', 'Put my ticket back on the pan. We’ll weigh it again.', '把我的渡籤放回盤上。我們再秤一次。'],
    ['xiaoman', 'See those bills? Same splash of ink.', '看那兩張帳單。墨點一模一樣。', 'Hold them to the light. They match.', '舉起來讓光照。對得上。', 'I saved both receipts. We’ll follow the ink.', '兩張收據我都留著。我們順著墨跡找。'],
    ['xiaoman', 'It’s trying to turn for home.', '牠想轉身回家。', 'The yoke gave. Look at its neck!', '重軛鬆了。看牠的脖子！', 'Give the turtle a breath. Then we go together.', '讓龜喘口氣。我們再一起去。'],
    ['ren', 'Seven cuts, but I count six beats.', '七道刻痕，我卻只數到六拍。', 'Hear that buoy? A beat late.', '聽那顆浮標。晚了一拍。', 'Sit on the salt step. Tap it out on my palm.', '坐到鹽階上。在我手心打一次拍子。'],
    ['ren', 'Save the fourth beat for me.', '第四拍留給我。', 'There. The silence has a shape.', '就是這裡。空的那拍也有形狀。', 'I’ll leave the fourth beat empty again.', '第四拍我還是會空著，等妳。'],
    ['ren', 'The torn rim shakes before it sings.', '破鼓框會先抖，才出聲。', 'I can hear the other drum now.', '現在聽得見另一面鼓了。', 'Rest your hands. The next rest belongs to us.', '鬆鬆手。下一個休止拍是我們的。'],
    ['mio', 'There’s ink on both faces of that sail.', '帆的正反兩面都有墨。', 'The fold’s open. Read it with me.', '摺邊打開了。一起讀。', 'I stitched the corner loose. Try the fold again.', '帆角我縫鬆了。再試試那道摺。'],
    ['mio', 'That bell was borrowed from my bank.', '那座鐘，是從我那一岸借走的。', 'Listen. The west is answering.', '妳聽。西岸在回應了。', 'Borrow my breath for the next crossing.', '下趟過去，借妳我的這口氣。'],
    ['ren', 'Follow the lamps. Both lines are lit.', '跟著燈走。兩排都亮了。', 'The tide has a door after all.', '原來這道潮，真有一扇門。', 'I’ll relight the low lamp. Find me there.', '我去點低處那盞燈。妳來找我。'],
    ['fuyu', 'My shuttle used to run right here.', '我的梭子從前就從這裡走。', 'A red thread. Still warm from the stove.', '是紅線。還帶著爐子的暖。', 'Warm your fingers. I’ll thread the shuttle.', '把手烘暖。我來穿梭線。'],
    ['fuyu', 'I know that sleeve by its darn.', '那截衣袖上的補針，我認得。', 'The sling’s showing under the snow.', '雪底下的吊帶露出來了。', 'That sleeve made it across once. So will we.', '那截衣袖渡過去一次了。我們也能。'],
    ['fuyu', 'The red spool is taking the strain.', '紅線軸正在吃力。', 'Feel the bridge settle? Keep it level.', '橋穩下來了，感覺到了嗎？扶平它。', 'I’ve untangled worse knots by the stove.', '在爐邊，我解過比這更亂的結。'],
    ['fuyu', 'Wait. The flue’s about to breathe.', '等等。風道快吐氣了。', 'There’s warm air behind the sleeve.', '衣袖後面有股暖風。', 'Put a hand here. We’ll feel the next draft.', '手放這裡。我們等下一陣暖風。'],
    ['ren', 'That shape in the ash is your seal.', '灰裡那個形狀，是妳的印。', 'A thread leads out through the frost.', '有根線穿過霜層，伸出來了。', 'Hold still with me. The ash will settle.', '陪我靜一會兒。灰會慢慢落下。'],
    ['fuyu', 'Look for the heel in the ember light.', '趁餘燼還亮，找腳跟那一印。', 'One print. Small enough for my hand.', '一個腳印。就跟我手掌一樣小。', 'I’ve banked an ember. We can look again.', '我留了點餘燼。我們還能再找。'],
    ['wen_du', 'Watch the heel that makes the ice sag.', '看那個讓冰面下陷的腳跟。', 'That’s a real step. See it fill?', '是真的腳印。看見裡頭積水了嗎？', 'Keep the shoe. Next time we match the heel.', '鞋留著。下次拿腳跟來對。'],
    ['a_ling', 'The receipt says fourth morning.', '單上寫的是第四天早上。', 'Fresh ink on an old statement.', '舊供詞上還有新墨。', 'I want to read that date with my own eyes.', '再去一次。我想親眼讀出那個日子。'],
    ['mio', 'Keep the meal stamps turning.', '印飯票的那一方，讓它繼續轉。', 'Good. I can still hear the meal press.', '好。印飯票的機子還響著。', 'Someone still needs supper. Let’s go back.', '還有人等著吃晚飯。我們回去。'],
    ['xiaoman', 'Seven bowls. I know that chipped one.', '七隻碗。缺口那隻我認得。', 'Three dates, all in the same indigo.', '三個日子，都是一樣的靛青。', 'I remember who took the last spoonful.', '最後一口是誰吃的，我還記得。'],
    ['xiaoman', 'A-Ling? Can you hear me down the tube?', '阿翎？妳在筒子那頭聽得見嗎？', 'That’s my voice coming back!', '那是我的聲音傳回來了！', 'I’m still at this end. Try calling again.', '我還在這一頭。再喊一聲。'],
    ['a_ling', 'Watch its lips. Those aren’t my words.', '看那張嘴。那不是我的話。', 'Quiet. I’ll say the names myself.', '安靜。我自己念名字。', 'Ask me again. I know all seven names.', '再問我一次。七個名字我都記得。'],
    ['ji_heng', 'Water’s reached the capital stair.', '水已經漫到京城的石階了。', 'Pass me her statement. I’ll keep it dry.', '把她的供詞給我。我護著，別讓它濕了。', 'The upper stair is dry. Catch your breath here.', '上面那級還乾。來這裡喘口氣。'],
    ['wen_du', 'Look for the chisel cuts under the beam.', '看樑底下的鑿痕。', 'That joint fits the house by the well.', '那個榫，合的是井邊那間屋。', 'We’ll start at the first joint. I marked it.', '從第一個榫頭重來。我留了記號。'],
    ['xiaoman', 'That roof is looking for its house.', '那個屋頂在找自己的家。', 'Wrong address. I knew that door!', '門牌寫錯了。我認得那扇門！', 'I’ll walk you there. I know the old address.', '我領妳去。我還記得舊門牌。'],
    ['wen_du', 'My hand made that fold in the register.', '那名冊，是我親手摺的。', 'Yes. I wrote your name there.', '對。是我把妳的名字寫在那裡。', 'Leave the page open. You deserve to read it.', '別合上。妳有權把那頁看完。'],
    ['ren', 'The kite’s tail knows the slower wind.', '風箏尾巴知道哪股風慢。', 'There. Sideways under the ridge.', '就是那裡。橫著穿過山脊下方。', 'Take the string. Feel when the wind lets go.', '線拿著。風鬆手時，妳會覺得出來。'],
    ['ji_heng', 'Keep those roof tiles where they are.', '那些瓦，得好好留在屋頂上。', 'A lane just opened under the fan.', '扇子底下開了一條路。', 'I’ll walk the low road while you try again.', '妳再試一次。我從底下的小路陪妳。'],
    ['xiaoman', 'Blue line, low gauge. I see both.', '藍線、低水尺。兩個我都看到了。', 'The line runs all the way downstream.', '這條線一直通到下游。', 'Tie the blue line to my wrist this time.', '這次把藍線繫到我手腕上。'],
    ['mio', 'That face looks like my grandmother.', '那張臉，好像我祖母。', 'The face moved. The water mark stayed.', '臉移走了。水痕還在。', 'I can look at her again. Stay with me.', '我還能再看她一眼。妳陪我。'],
    ['mio', 'I stamped both banks with my own name.', '兩岸我都蓋了自己的名印。', 'The trail on this bank runs true.', '這一岸的水痕接得上。', 'Keep both copies. I’ll stand by my name.', '兩張都留著。我會認我的名字。'],
    ['wen_du', 'Third handle turns the other way.', '第三支把手得反著轉。', 'That crew has the gate. Pass it on!', '這一班接住閘了。傳下去！', 'I’ll take the third handle on our next turn.', '輪到下一趟，第三支把手給我。'],
    ['ji_heng', 'See the blanket on the second step?', '看見第二級石階上那條毯子嗎？', 'Still dry. Hold the upper line.', '還乾著。守住上面那一路。', 'I folded you a dry corner. Sit awhile.', '我替妳摺了塊乾處。坐一會兒。'],
    ['xiaoman', 'All seven currents meet under us.', '七道水流都在我們底下會合。', 'A landing! Just big enough to stand on.', '有個渡口！剛好夠人站住腳。', 'That little landing is still there. I saw it.', '那個小渡口還在。我看見了。'],
    ['a_ling', 'There’s frost on the watch sheet.', '班表上都結霜了。', 'Make room. Someone’s signing.', '讓個位子。有人要簽名了。', 'Pencils in my pocket. We’ll ask each keeper.', '鉛筆在我口袋裡。我們再逐站去問。'],
    ['mio', 'Pass the bell into an open hand.', '把鈴交到攤開的手裡。', 'Hear the answer from the next station?', '聽見下一站回的那一聲了嗎？', 'My hand’s warm. Let me hold the bell awhile.', '我的手還暖。鈴先讓我拿著。'],
    ['ji_heng', 'Gloves off, A-Ling. Watch my wrist.', '手套脫了，阿翎。看我的手腕。', 'Clean cut. I felt it through the hilt.', '俐落。我從劍柄上感覺到了。', 'Again, when you’re ready. It’s a practice blade.', '等妳準備好，再來。這是練習劍。'],
    ['wen_du', 'That empty sleeve writes in my hand.', '那截空袖，寫的是我的字。', 'For a moment the brush lifted.', '剛才有那麼一刻，筆抬起來了。', 'I know that stroke. Let me show you where it ends.', '這一筆我認得。我指給妳看它在哪收尾。'],
    ['wen_du', 'Help me turn the casting over.', '搭把手，一起把鑄件翻過來。', 'See the seam on the underside?', '看見底下那道接縫了嗎？', 'I’ll hold the plate. You find the last seam.', '底板我托著。最後那道縫，妳來找。'],
    ['a_ling', 'Keep count with me. All seven.', '陪我一起數。七個，一個都別漏。', 'The sleeve is open. This choice is ours.', '衣袖打開了。這次由我們選。', 'Keep a place for me. I’m coming back to the ferry.', '留個位子給我。我還要回渡口。']
  ];
  const index={arrival:1,seal:3,defeat:5};
  const portraits={a_ling:'aling',xiaoman:'xiaoman',wen_du:'wendu',ji_heng:'jiheng',mio:'mio',ren:'ren',fuyu:'fuyu'};
  function line(stageId,beat){
    const row=rows[Number(String(stageId).replace(/^S/,''))-1],column=index[beat];
    return row&&column?{speaker:row[0],en:row[column],zhHant:row[column+1]}:null;
  }
  global.SkiesFlightStory={line,portraits};
})(window);
