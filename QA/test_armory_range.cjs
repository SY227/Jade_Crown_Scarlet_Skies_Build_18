'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const web = path.resolve(__dirname, '../Project/Web');
require('../Project/Tools/load_flight_engine.cjs')(web);
require(path.join(web, 'armory-range.js'));

const mountedAt = 1000;
const callbacks = [];
global.performance = {now: () => mountedAt};
global.requestAnimationFrame = callback => callbacks.push(callback);

let draws = 0;
const ctx = {
  clearRect() { draws++; },
  beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}
};
const canvas = {width: 300, height: 146, dataset: {weapon: 'G01'}, isConnected: true, getContext: () => ctx};
function frame(timestamp) {
  assert.equal(callbacks.length, 1, 'An active preview needs one frame callback');
  callbacks.shift()(timestamp);
}

SkiesArmoryRange.mount(canvas, false);
assert.equal(draws, 1, 'The preview should paint immediately');
frame(mountedAt - .25); // A display refresh may have started before the preview was mounted.
assert.equal(draws, 1, 'The early callback should retain the first frame');
frame(mountedAt + 100);
assert.equal(draws, 2, 'The next refresh should advance the animation');
frame(mountedAt + 180000); // The tab returns after a long suspension.
assert.equal(draws, 3);
canvas.isConnected = false;
frame(mountedAt + 180100);
assert.equal(draws, 3);
assert.equal(callbacks.length, 0, 'Detached previews should release their animation loop');

canvas.isConnected = true;
SkiesArmoryRange.mount(canvas, true);
assert.equal(draws, 4, 'Reduce Motion should draw once');
assert.equal(callbacks.length, 0);
console.log('Armory range passed early, resumed, detached and reduced-motion frame checks.');
