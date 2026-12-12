// End-of-flight presentation uses the settled frame. The engine keeps the exact
// score, positions and time used by the save and challenge records.
(function (global) {
  'use strict';
  const slowSeconds = .6;
  const clearSeconds = .96;
  const defeatSeconds = .74;
  let priorPage = null;

  function drift(items, elapsed) {
    return (items || []).map(item => ({
      ...item, x: item.x + (item.vx || 0) * elapsed, y: item.y + (item.vy || 0) * elapsed
    }));
  }
  function closingFrame(state, realTime) {
    const elapsed = Math.min(slowSeconds, realTime) * .25 + Math.max(0, realTime - slowSeconds);
    return {...state, t: state.t + elapsed, finaleElapsed: realTime,
      petals: drift(state.petals, elapsed).map(p => ({...p, life: p.life - elapsed})).filter(p => p.life > 0),
      bursts: (state.bursts || []).map(b => ({...b, life: b.life - elapsed})).filter(b => b.life > 0),
      friendly: drift(state.friendly, elapsed), shots: drift(state.shots, elapsed)
    };
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function finale(root, state, locale, reduced, render, done) {
    const cleared = state.mode === 'clear', zh = locale === 'zh-Hant';
    const layer = element('div', 'flight-finale ' + (cleared ? 'route-cleared' : 'route-fallen'));
    const artwork = element('div', 'finale-mark');
    artwork.setAttribute('aria-hidden', 'true');
    const mark = element('strong', 'finale-calligraphy', cleared ? '此程已通' : '落印');
    mark.lang = 'zh-Hant';
    artwork.append(mark);
    if (cleared) {
      const caption = element('span', 'finale-gloss', 'Route cleared');
      caption.lang = 'en';
      artwork.append(caption);
    }
    const skip = element('button', 'finale-skip', zh ? '查看結算' : 'View results');
    skip.type = 'button';
    layer.append(artwork, skip);
    root.append(layer);
    let raf = 0, timer = 0, ended = false;
    const start = performance.now(), duration = cleared ? clearSeconds : defeatSeconds;
    function cancel() {
      ended = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      layer.remove();
    }
    function finish() {
      if (ended) return;
      cancel();
      done();
    }
    function frame(now) {
      if (ended) return;
      const age = Math.max(0, (now - start) / 1000);
      if (age >= duration) { finish(); return; }
      if (cleared) render(closingFrame(state, age));
      raf = requestAnimationFrame(frame);
    }
    skip.addEventListener('click', finish);
    // The active field has finished accepting gameplay input.
    skip.focus({preventScroll:true});
    if (reduced || document.hidden) {
      layer.hidden = true;
      timer = setTimeout(finish, 0);
    } else {
      raf = requestAnimationFrame(frame);
      timer = setTimeout(finish, duration * 1000 + 90);
    }
    return {finish, cancel};
  }

  function discardPage() {
    if (priorPage) { priorPage(); priorPage = null; }
  }
  function turnPage(app, reduced) {
    discardPage();
    if (reduced || document.hidden || !app.firstElementChild || app.querySelector('iframe,video,audio,canvas')) return;
    // Reparent the outgoing folio to an inert shadow tree. Navigation, focus
    // and selectors immediately see the new page, even during a rapid retry.
    const veil = element('div', 'folio-turn');
    veil.inert = true;
    veil.setAttribute('aria-hidden', 'true');
    const shadow = veil.attachShadow({mode:'closed'});
    for (const link of document.head.querySelectorAll('link[rel="stylesheet"]')) shadow.append(link.cloneNode());
    const leaf = app.cloneNode(false), scroll = window.scrollY;
    leaf.style.transform = 'translateY(' + (-scroll) + 'px)';
    leaf.append(...Array.from(app.childNodes));
    shadow.append(leaf);
    document.body.append(veil);
    let timer;
    function remove() {
      clearTimeout(timer);
      veil.remove();
      if (priorPage === remove) priorPage = null;
    }
    priorPage = remove;
    veil.addEventListener('animationend', event => { if (event.target === veil) remove(); });
    timer = setTimeout(remove, 410);
  }

  function regionCrossing(figure, from, to) {
    if (!figure) return;
    const card = element('div', 'region-crossing');
    card.setAttribute('aria-hidden', 'true');
    const chart = element('div', 'crossing-chart');
    for (const region of [from, to]) {
      const land = element('div', 'crossing-land');
      const art = element('img', 'crossing-land-art');
      art.src = region.art; art.alt = '';
      land.append(art);
      chart.append(land);
    }
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox','0 0 400 156');
    line.setAttribute('preserveAspectRatio','none');
    line.classList.add('crossing-course');
    const route = 'M76 108 C124 116 117 57 175 65 S247 105 307 46';
    line.innerHTML = '<g class="crossing-contours"><path d="M-8 55 Q31 62 57 36 T117 16 M-8 61 Q32 70 63 40 T126 17 M-8 67 Q44 75 68 44 T132 20 M268 160 Q278 128 320 125 T404 91 M283 163 Q286 133 326 131 T411 96 M294 163 Q303 140 333 138 T411 106"/></g>'+
      '<path class="crossing-river" d="M-15 152 Q58 138 70 99 T169 78 Q224 115 257 63 T413 -9"/>'+
      '<path class="crossing-ink-line" pathLength="1" d="'+route+'"/>'+
      '<circle cx="76" cy="108" r="3.3"/><circle cx="307" cy="46" r="3.3"/>'+
      '<g class="crossing-skiff"><path d="M-6 -3 L6 0 L-6 3 L-3 0 Z"/><animateMotion dur="1.65s" fill="freeze" path="'+route+'" rotate="auto"/></g>';

    chart.append(line);
    const origin = element('span', 'crossing-origin', from.name);
    const destination = element('strong', 'crossing-destination', to.name);
    chart.append(origin, destination);
    card.append(chart);
    figure.append(card);
    card.addEventListener('animationend', event => { if (event.target === card) card.remove(); });
  }

  global.SkiesStaging = {finale, turnPage, discardPage, regionCrossing};
})(window);
