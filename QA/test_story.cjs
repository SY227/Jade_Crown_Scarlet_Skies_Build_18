// Keep the two campaign exports, localized instructions and portrait dialogue in sync.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const web=path.resolve(__dirname,'../Project/Web');
global.window=global;
for(const file of ['data/content.js','data/assets.js','locales.js','data/flight-story21.js'])require(path.join(web,file));
assert.equal(SkiesLocales.orders.length,48);
for(const [i,s] of SKIES_DATA.stages.entries()){
  const route=SKIES_DATA.campaign.stages[i];
  assert.equal(route.id,s.stage_id);
  assert.deepEqual(SkiesLocales.orders[i],[s.flight_objective.en,s.flight_objective.zh_hant]);
  assert.deepEqual(s.flight_objective,{en:route.flightObjective.en,zh_hant:route.flightObjective.zhHant});
  assert.deepEqual(route.objectiveSpec.flightObjective,s.flight_objective,route.id+' stores a stale flight order');
  assert.doesNotMatch(s.flight_objective.en,/\bindependent(?:ly)?\b|\bemitter\b|scripted resolution|held clear scene|separate owners/i);
  assert.doesNotMatch(s.flight_objective.zh_hant,/腳本收束|過關演出|無須額外手勢/);
}
for(const beat of ['arrival','seal','defeat']){
  const lines=SKIES_DATA.stages.map(s=>SkiesFlightStory.line(s.stage_id,beat));
  for(const locale of ['en','zhHant']){
    const copy=lines.map(line=>line[locale]);
    assert.equal(new Set(copy).size,48,beat+' '+locale);
    assert.ok(copy.every(str=>typeof str==='string'&&str.length>1&&str.length<90));
  }
  for(const line of lines){
    assert.equal(SkiesLocales.cast[line.speaker].length,2);
    const portrait=SKIES_ASSETS.cast[SkiesFlightStory.portraits[line.speaker]];
    assert.ok(fs.existsSync(path.join(web,portrait)),portrait);
  }
}
console.log('48 paired objectives, 96 flight calls and 48 defeat replies in both languages passed.');
