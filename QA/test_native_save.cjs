'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../Project/App/GameHost.swift'), 'utf8');
const match = /let bridge = """([\s\S]*?)"""/.exec(source);
assert(match, 'Native bridge bootstrap not found');
const bootstrap = match[1].replace(String.raw`\(save.initialJSON)`, '{}');
const nextTurn = () => new Promise(resolve => setImmediate(resolve));
const progress = 'skies.progress.v1', settings = 'skies.settings.v1';
const raw = (modifier,touched=0) => JSON.stringify({version:1,touched,armory:{slots:{modifier}}});

// A WK message handler has a reply for every call. Until it replies, emulate
// a host that may finish a newer request before an older one on the same key.
function host() {
  const waiting = [], disk = new Map();
  function postMessage({action,key,raw}) {
    assert.equal(action, 'save');
    return new Promise((resolve,reject) => {
      waiting.push({key,raw,commit() {disk.set(key,raw);resolve(true);},reject});
    });
  }
  const window = {webkit:{messageHandlers:{skiesGame:{postMessage}}}};
  vm.runInNewContext(bootstrap,{window,TextEncoder});
  return {bridge:window.SkiesNative, waiting, disk};
}

async function finishNewestFirst(waiting) {
  await nextTurn();
  while (waiting.length) {
    waiting.pop().commit();
    await nextTurn();
  }
}

async function run() {
  const {bridge,waiting,disk} = host();
  const unfit = raw(null), fitted = raw('G07'), prefs = '{"version":1,"sound":false}';
  const unfitAck = bridge.save(progress,unfit);
  const fitAck = bridge.save(progress,fitted);
  const settingsAck = bridge.save(settings,prefs);
  assert.equal(bridge.load(progress),fitted,'Armory must see its latest choice immediately');

  await nextTurn();
  assert(waiting.some(req => req.key===settings), 'A stalled progress write blocked settings');
  await finishNewestFirst(waiting);
  assert.equal(disk.get(progress),fitted,'A stale unfit write overwrote the fitted modifier');
  assert.equal(disk.get(settings),prefs);
  assert.deepEqual(await Promise.all([unfitAck,fitAck,settingsAck]),[true,true,true]);

  // A bridge transport rejection must reach its original caller and still
  // allow a newer, already-enqueued selection to reach native storage.
  const first = bridge.save(progress,unfit);
  const rejected = first.then(ok => ok===false, () => true);
  const latest = raw('G07',3);
  const retry = bridge.save(progress,latest);
  await nextTurn();
  const failed = waiting.shift();
  assert.equal(failed?.raw,unfit);
  failed.reject(new Error('Native host temporarily unavailable'));
  await finishNewestFirst(waiting);
  assert(await rejected,'The rejected call was reported as a successful save');
  assert.equal(await retry,true);
  assert.equal(disk.get(progress),latest);
  console.log('Native save ordering, independent keys and recovery passed.');
}

const deadline = setTimeout(() => {
  console.error('Native save bridge left a caller waiting for a reply.');
  process.exitCode=1;
},2000);
run().catch(error => {console.error(error);process.exitCode=1;}).finally(() => clearTimeout(deadline));
