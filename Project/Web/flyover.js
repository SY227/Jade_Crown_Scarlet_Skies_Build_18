/* The rider and every point on the ground share one overhead camera. */
(function (global) {
  'use strict';

  const flightWidth = 390;
  const flightHeight = 720;
  const flightBounds = {left: 0, top: 0, width: flightWidth, height: flightHeight};
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const wrap = (value, size) => value - Math.floor(value / size) * size;

  function sources(regionId, stageId) {
    const region = Number(String(regionId).replace('R', '')) || 1;
    const id = stageId || 'S' + String((region - 1) * 6 + 1).padStart(2, '0');
    const route = global.SkiesRouteAtlas?.[id];
    return {
      course: 'assets/overhead11/' + id + '.webp',
      ground: route?.surface || 'assets/campaign10/floor-' + id.slice(1) + '.webp'
    };
  }

  class Flyover {
    constructor(region, stage, getImage) {
      const id = stage.id || stage.stage_id || 'S01';
      this.number = Number(id.slice(1));
      this.route = global.SkiesRouteAtlas?.[id] || {speed: 82, weather: 'dust'};
      this.files = sources(region, id);
      this.image = getImage;
      this.lastTime = 0;
      this.courseTime = 0;
      this.scrolling = true;
      this.pan = 0;
    }

    travel(time) {
      // Ease into full forward speed without starting from a standstill.
      const pace = 62 + (this.route.speed - 64) * .53;
      return pace * (time - .12 * (1 - Math.exp(-time * 2)));
    }

    geometry(bounds, image = this.image(this.files.course)) {
      const aspect = image ? image.naturalHeight / image.naturalWidth : 2.35;
      // Keep the complete painted lane legible on a phone. Wider devices expose
      // more of the banks, and tall devices never show the same landmark twice.
      const baseWidth = Math.max(430, bounds.width * .89);
      const width = Math.max(baseWidth, bounds.height * 1.05 / aspect);
      return {width, height: width * aspect};
    }

    ground(context, bounds, camera, distance, pan) {
      const course = this.image(this.files.course);
      const image = course || this.image(this.files.ground);
      if (!image) {
        context.fillStyle = '#263943';
        context.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);
        return;
      }
      const size = course ? this.geometry(camera, image) : {width: 245, height: 245};
      const bend = 5 * Math.sin(distance / 480 + this.number * .81);
      const left = (flightWidth - size.width) / 2 - pan * 8 + bend;
      const right = left + size.width;
      const origin = (flightHeight - size.height) / 2 + distance;
      const first = bounds.top - wrap(bounds.top - origin, size.height);
      const edge = bounds.left + bounds.width;
      // Draw the decoded JPEG straight to the presenting canvas. A one-pixel
      // overlap closes fractional-device-pixel seams where the map wraps.
      for (let y = first; y < bounds.top + bounds.height; y += size.height) {
        if (bounds.left < left) {
          context.drawImage(image, 0, 0, 4, image.naturalHeight,
            bounds.left, y, left - bounds.left + 1, size.height + 1);
        }
        if (right < edge) {
          context.drawImage(image, image.naturalWidth - 4, 0, 4, image.naturalHeight,
            right - 1, y, edge - right + 1, size.height + 1);
        }
        context.drawImage(image, left, y, size.width, size.height + 1);
      }
    }

    weather(context, bounds, distance, time, pan) {
      // Air moves independently above the ground. Faint marks stay along the
      // banks where they cannot be confused with an incoming attack.
      const field = this.route.weather;
      const wet = ['rain', 'drip', 'spray'].includes(field);
      const snow = field === 'snow';
      if (!wet && !snow && !['ember', 'ash', 'leaf', 'paper', 'silk'].includes(field)) return;
      const color = snow || wet ? '#cddadf' : field === 'ember' ? '#c99871' : '#bdac94';
      const count = wet || snow ? 18 : 8;
      const extent = bounds.height + 44;
      context.save();
      context.fillStyle = context.strokeStyle = color;
      for (let i = 0; i < count; i++) {
        const seed = this.number * .51 + i * 2.73;
        const jitter = wrap(Math.sin(seed * 17.1) * 2383.8, 1);
        const side = i % 2 ? 1 : -1;
        const y = bounds.top - 22 + wrap(jitter * extent + distance * (wet ? 1.78 : 1.2) + i * 131, extent);
        const offset = bounds.width * (.26 + .25 * jitter) + Math.sin(time * .57 + seed) * 7;
        const x = bounds.left + bounds.width / 2 + offset * side - pan * 3;
        const size = .6 + jitter * .9;
        context.globalAlpha = (snow ? .23 : .15) * (.6 + .4 * jitter);
        context.beginPath();
        if (wet) {
          context.lineWidth = .75;
          context.moveTo(x, y);
          context.lineTo(x - 1.7, y + 5.5);
          context.stroke();
        } else {
          context.ellipse(x, y, size * (snow ? 1 : 1.6), size * .56, seed + time * .55, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.restore();
    }

    paint(context, state, preferences, viewport, camera) {
      const bounds = viewport || flightBounds;
      const time = Math.max(0, state.t || 0);
      const scrolling = preferences.scrollTerrain !== false;
      if (time < this.lastTime) this.courseTime = scrolling ? time : 0;
      else if (scrolling && this.scrolling) this.courseTime += time - this.lastTime;
      this.lastTime = time;
      this.scrolling = scrolling;
      if (preferences.reducedMotion) this.pan = 0;
      else if (scrolling) this.pan = clamp((state.hero.x - flightWidth / 2) / (flightWidth / 2), -1, 1);
      const distance = this.travel(this.courseTime);
      context.save();
      this.ground(context, bounds, camera || bounds, distance, this.pan);
      if (scrolling && !preferences.reducedMotion) this.weather(context, camera || bounds, distance, time, this.pan);
      context.restore();
    }
  }

  global.SkiesFlyover = Object.freeze({
    create: (region, stage, image) => new Flyover(region, stage, image),
    sources
  });
})(window);
