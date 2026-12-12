'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Use the same order as the offline bundle, including combat modules installed before engine.js.
module.exports = function loadFlightEngine(web) {
  global.window = global;
  const html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
  const order = [...html.matchAll(/<script\s+[^>]*?src=["']([^"']+)/g)].map(match => match[1]);
  const engine = order.indexOf('engine.js');
  if (engine < 0) throw Error('The packaged page has no engine.js');
  const scripts = order.filter((name, index) => index <= engine || name.startsWith('data/'));
  for (const name of scripts) require(path.join(web, name));
  SkiesEngine.configure(SKIES_DATA);
  return scripts;
};
