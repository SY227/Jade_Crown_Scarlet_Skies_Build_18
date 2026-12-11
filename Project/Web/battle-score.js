/* Regional battle score. All positions and transitions use the audible audio clock. */
(function (global) {
  'use strict';
  const visits = new Map();
  const lastEntrance = new Map();
  // The six missions open on a statement, answer, development, return, lift and final approach.
  function cueFor(stage, guardian) {
    const region = Math.floor((stage - 1) / 6);
    const number = 3 * region + (guardian ? (stage % 6 === 0 ? 3 : 2) : 1);
    return global.SCARLET_BATTLE_SCORE?.cues[number];
  }
  function entrance(cue, stage, visit) {
    const entries = cue.entries;
    if (cue.role === 'finale') return entries[0]; // The boundary guardian enters on its opening downbeat.
    const mission = (stage - 1) % 6;
    let section = (mission + visit) % entries.length;
    if (entries.length > 1 && lastEntrance.get(cue.id) === section) section = (section + 1) % entries.length;
    lastEntrance.set(cue.id, section);
    return entries[section];
  }
  function playbackLevel(cue) {
    return .60 * (cue.trim ?? 1);
  }
  function playhead(voice, now) {
    const raw = voice.offset + Math.max(0, now - voice.at);
    const {loopStart, loopEnd} = voice.source;
    return raw < loopEnd ? raw : loopStart + (raw - loopStart) % (loopEnd - loopStart);
  }
  function release(voice, when, fade) {
    if (!voice || voice.stopped) return;
    const now = voice.context.currentTime;
    voice.stopped = true;
    if (fade > 0 && voice.at < now) {
      const gain = voice.gain.gain;
      gain.cancelScheduledValues(now);
      const current = voice.level * Math.min(1, Math.max(0, now - voice.at) / voice.fadeIn);
      gain.setValueAtTime(current, now);
      gain.setValueAtTime(current, when);
      gain.linearRampToValueAtTime(0, when + fade);
    } else {
      // Silence immediately on interruption, including nodes scheduled ahead of the clock.
      voice.gain.disconnect();
    }
    try { voice.source.stop(when + fade); } catch {}
  }
  class BattleScore {
    constructor() {
      this.cache = new Map();
      this.voices = new Set();
      this.active = null;
      this.wanted = null;
      this.allow = false;
      this.generation = 0;
      this.loading = null;
      this.media = null;
    }
    begin(stage, allowed) {
      this.end();
      this.transport = new AbortController();
      this.stage = stage;
      this.visit = visits.get(stage) || 0;
      visits.set(stage, this.visit + 1);
      this.allow = allowed;
      this.select(false);
    }
    guardian() {
      if (this.wanted && !this.wanted.guardian) this.select(true);
    }
    select(guardian) {
      const cue = cueFor(this.stage, guardian);
      if (!cue) return;
      this.wanted = {cue, guardian, offset:entrance(cue, this.stage, this.visit)};
      this.generation++;
      this.loading = null;
      this.play();
    }
    buffer(cue, context) {
      let request = this.cache.get(cue.id);
      if (!request) {
        request = global.SkiesFlightSound.readBuffer(cue.url, context, this.transport.signal);
        this.cache.set(cue.id, request);
        request.catch(() => { if (this.cache.get(cue.id) === request) this.cache.delete(cue.id); });
      }
      return request;
    }
    async play() {
      const wanted = this.wanted;
      if (!this.allow || !wanted || document.hidden || this.loading === wanted ||
          this.active?.cue === wanted.cue || this.media?.cue === wanted.cue) return;
      const graph = global.SkiesFlightSound.graph();
      if (!graph) {
        // Some legacy browsers only expose an HTML media player.
        if (!global.AudioContext && !global.webkitAudioContext) this.stream(wanted);
        return;
      }
      const {context, battle} = graph;
      const generation = this.generation;
      this.loading = wanted;
      try {
        const buffer = await this.buffer(wanted.cue, context);
        if (!this.allow || generation !== this.generation || document.hidden) return;
        const cue = wanted.cue, old = this.active, now = context.currentTime;
        // Start the new phrase on the outgoing pulse subdivision; the danger cue sounds immediately.
        let wait = 0;
        if (old && old.cue.beat > 0) {
          const subdivision = old.cue.beat / Math.ceil(old.cue.beat / .22);
          const phase = playhead(old, now) - old.cue.loopStart;
          wait = ((-phase % subdivision) + subdivision) % subdivision;
        }
        this.stopMedia();
        const at = now + wait, fade = old ? .29 : .018;
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = cue.loopStart;
        source.loopEnd = Math.min(cue.loopEnd, buffer.duration);
        source.connect(gain); gain.connect(battle);
        const level = playbackLevel(cue);
        gain.gain.setValueAtTime(0, now);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(level, at + fade);
        const voice = {source, gain, at, offset:wanted.offset, cue, context, fadeIn:fade, level};
        source.onended = () => { source.disconnect(); gain.disconnect(); this.voices.delete(voice); };
        source.start(at, voice.offset);
        this.voices.add(voice);
        this.active = voice;
        release(old, at, fade);
        // Decode only the single guardian/finale that can enter this sortie.
        if (cue.role === 'flight') {
          // Give the opening painting and weapon sounds the first few seconds of the load budget.
          clearTimeout(this.warmTimer);
          this.warmTimer = setTimeout(() => {
            if (!this.allow || generation !== this.generation) return;
            const next = cueFor(this.stage, true);
            if (next) this.buffer(next, context).catch(() => {});
          }, 3500);
        }
      } catch (error) {
        if (this.allow && this.generation === generation) this.stream(wanted);
      } finally {
        if (this.loading === wanted && generation === this.generation) this.loading = null;
      }
    }
    stream(wanted) {
      // Some standalone file viewers allow media playback while blocking reads of local bytes.
      this.stopVoices();
      this.stopMedia();
      const cue = wanted.cue, el = new Audio(cue.url);
      const media = {cue, el};
      this.media = media;
      el.volume = playbackLevel(cue) * global.SkiesFlightSound.levels.music;
      el.loop = false;
      el.preload = 'auto';
      el.onloadedmetadata = () => {
        if (this.media !== media) return;
        el.currentTime = wanted.offset;
        el.play().catch(() => {});
      };
      el.ontimeupdate = () => {
        if (this.media === media && el.currentTime >= cue.loopEnd) el.currentTime = cue.loopStart + (el.currentTime - cue.loopEnd);
      };
      el.onended = () => {
        if (this.media !== media || !this.allow) return;
        el.currentTime = cue.loopStart;
        el.play().catch(() => {});
      };
      el.load();
    }
    stopMedia() {
      if (!this.media) return;
      const el = this.media.el;
      this.media = null;
      el.onloadedmetadata = el.ontimeupdate = el.onended = null;
      el.pause(); el.removeAttribute('src'); el.load();
    }
    stopVoices() {
      for (const voice of this.voices) {
        voice.gain.disconnect();
        try { voice.source.stop(); } catch {}
      }
      this.voices.clear();
      this.active = null;
    }
    enable(allowed) {
      allowed = !!allowed;
      if (allowed === this.allow) { if (allowed) this.play(); return; }
      this.allow = allowed;
      if (!allowed) {
        this.generation++;
        this.loading = null;
        if (this.active && this.active.cue === this.wanted?.cue)
          this.wanted.offset = playhead(this.active, this.active.context.currentTime);
        if (this.media?.el.readyState >= 1 && this.media.cue === this.wanted?.cue) this.wanted.offset = this.media.el.currentTime;
        this.stopVoices(); this.stopMedia();
      } else this.play();
    }
    end() {
      this.enable(false);
      clearTimeout(this.warmTimer);
      this.transport?.abort();
      this.wanted = null;
      this.cache.clear();
    }
    levelsChanged() {
      if (this.media) this.media.el.volume = playbackLevel(this.media.cue) * global.SkiesFlightSound.levels.music;
    }
  }
  global.SkiesBattleScore = new BattleScore();
  const menu = new BattleScore();
  global.SkiesMenuScore = {
    set(inMenu, audible) {
      if (!inMenu) {
        if (menu.wanted) menu.end();
        return;
      }
      if (!audible && !menu.wanted) return;
      if (!menu.wanted) {
        menu.transport = new AbortController();
        menu.wanted = {cue:global.SCARLET_BATTLE_SCORE.menu, offset:0};
      }
      menu.enable(audible);
      menu.levelsChanged();
    }
  };
})(window);
