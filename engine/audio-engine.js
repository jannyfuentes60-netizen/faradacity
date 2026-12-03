/**
 * Faradacity Audio Engine
 * Browser-side multitrack editing foundation.
 *
 * This module is an original Web Audio implementation used while the
 * Audacity C/C++ processing libraries are being ported to WebAssembly.
 * It does not claim to be the upstream Audacity engine yet.
 */
export class AudioEngine extends EventTarget {
  constructor({ maxHistory = 25 } = {}) {
    super();
    this.context = null;
    this.dsp = null;
    this.tracks = [];
    this.selection = { start: 0, end: 0 };
    this.playhead = 0;
    this.clipboard = null;
    this.sources = [];
    this.playing = false;
    this.startedAt = 0;
    this.startedOffset = 0;
    this.animationFrame = 0;
    this.history = [];
    this.maxHistory = maxHistory;
    this._lastProgress = 0;
  }

  async enableWasm() {
    try {
      const { loadDspWasm } = await import("./wasm-adapter.js");
      this.dsp = await loadDspWasm();
      this._emit("enginebackend", { backend: "wasm" });
      return true;
    } catch (error) {
      this.dsp = null;
      this._emit("enginebackend", { backend: "javascript", reason: error.message });
      return false;
    }
  }

  async _audioContext() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error("Este navegador no ofrece Web Audio API.");
      this.context = new Context();
    }
    if (this.context.state === "suspended") await this.context.resume();
    return this.context;
  }

  _emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  get duration() {
    return this.tracks.reduce((max, track) => Math.max(max, track.buffer.duration), 0);
  }

  getTrack(id) {
    return this.tracks.find(track => track.id === id) || null;
  }

  async importFile(file) {
    if (!file) return null;
    const context = await this._audioContext();
    const bytes = await file.arrayBuffer();
    const decoded = await context.decodeAudioData(bytes.slice(0));
    this._checkpoint();
    const track = {
      id: globalThis.crypto?.randomUUID?.() || `track-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name: file.name.replace(/\.[^.]+$/, "") || "Audio importado",
      buffer: decoded,
      muted: false,
      gain: 1,
      color: ["violet", "coral", "blue", "mint"][this.tracks.length % 4]
    };
    this.tracks.push(track);
    this.playhead = 0;
    this._emit("trackschange", { tracks: this.tracks, track });
    this._emit("durationchange", { duration: this.duration });
    return track;
  }

  removeTrack(id) {
    const index = this.tracks.findIndex(track => track.id === id);
    if (index < 0) return false;
    this._checkpoint();
    this.tracks.splice(index, 1);
    this._emit("trackschange", { tracks: this.tracks });
    this._emit("durationchange", { duration: this.duration });
    return true;
  }

  renameTrack(id, name) {
    const track = this.getTrack(id);
    if (!track || !String(name).trim()) return false;
    track.name = String(name).trim().slice(0, 100);
    this._emit("trackschange", { tracks: this.tracks });
    return true;
  }

  setTrackGain(id, gain) {
    const track = this.getTrack(id);
    if (!track) return;
    track.gain = Math.max(0, Math.min(2, Number(gain) || 0));
  }

  setTrackMuted(id, muted) {
    const track = this.getTrack(id);
    if (!track) return;
    track.muted = Boolean(muted);
    this._emit("trackschange", { tracks: this.tracks });
  }

  setSelection(start, end) {
    const limit = this.duration;
    const a = Math.max(0, Math.min(limit, Number(start) || 0));
    const b = Math.max(0, Math.min(limit, Number(end) || 0));
    this.selection = { start: Math.min(a, b), end: Math.max(a, b) };
    this._emit("selectionchange", { ...this.selection });
  }

  seek(time) {
    this.playhead = Math.max(0, Math.min(this.duration, Number(time) || 0));
    this._emit("playhead", { time: this.playhead });
    return this.playhead;
  }

  getPeaks(id, buckets = 1200) {
    const track = this.getTrack(id);
    if (!track) return [];
    if (!track._peakCache) {
      const channel = track.buffer.getChannelData(0);
      const baseCount = Math.min(channel.length, Math.max(256, Math.min(4096, Math.ceil(channel.length / 2048))));
      const block = Math.max(1, Math.floor(channel.length / baseCount));
      const cache = new Array(baseCount);
      for (let i = 0; i < baseCount; i++) {
        const from = i * block;
        const to = Math.min(channel.length, from + block);
        let min = 1, max = -1;
        for (let j = from; j < to; j++) {
          const value = channel[j];
          if (value < min) min = value;
          if (value > max) max = value;
        }
        cache[i] = { min, max };
      }
      track._peakCache = cache;
    }
    const source = track._peakCache;
    const count = Math.max(1, Math.min(Math.floor(buckets), source.length));
    if (count === source.length) return source;
    const peaks = new Array(count);
    const block = source.length / count;
    for (let i = 0; i < count; i++) {
      const from = Math.floor(i * block);
      const to = Math.max(from + 1, Math.floor((i + 1) * block));
      let min = 1, max = -1;
      for (let j = from; j < to; j++) {
        min = Math.min(min, source[j].min);
        max = Math.max(max, source[j].max);
      }
      peaks[i] = { min, max };
    }
    return peaks;
  }

  async play({ from = this.playhead, to = null } = {}) {
    if (!this.tracks.length) return false;
    await this._audioContext();
    this.stop();
    const start = Math.max(0, Math.min(this.duration, Number(from) || 0));
    const end = to == null ? this.duration : Math.max(start, Math.min(this.duration, Number(to)));
    if (end <= start) return false;

    const when = this.context.currentTime + 0.025;
    this.sources = [];
    for (const track of this.tracks) {
      if (track.muted || track.gain <= 0 || start >= track.buffer.duration) continue;
      const source = this.context.createBufferSource();
      const gain = this.context.createGain();
      source.buffer = track.buffer;
      gain.gain.value = track.gain;
      source.connect(gain);
      gain.connect(this.context.destination);
      const trackEnd = Math.min(end, track.buffer.duration);
      if (trackEnd <= start) continue;
      source.start(when, start, trackEnd - start);
      this.sources.push(source);
    }
    if (!this.sources.length) return false;
    this.playing = true;
    this.startedAt = when;
    this.startedOffset = start;
    this._emit("playstate", { playing: true });
    this._tick(end);
    return true;
  }

  _tick(end) {
    cancelAnimationFrame(this.animationFrame);
    const update = () => {
      if (!this.playing) return;
      const elapsed = Math.max(0, this.context.currentTime - this.startedAt);
      this.playhead = Math.min(end, this.startedOffset + elapsed);
      const now = performance.now();
      if (now - this._lastProgress > 32) {
        this._lastProgress = now;
        this._emit("playhead", { time: this.playhead });
      }
      if (this.playhead >= end) {
        this.stop();
        this.seek(end);
        return;
      }
      this.animationFrame = requestAnimationFrame(update);
    };
    this.animationFrame = requestAnimationFrame(update);
  }

  pause() {
    if (!this.playing) return;
    const position = this.playhead;
    this.stop();
    this.seek(position);
  }

  stop() {
    cancelAnimationFrame(this.animationFrame);
    for (const source of this.sources) {
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
    }
    this.sources = [];
    const wasPlaying = this.playing;
    this.playing = false;
    if (wasPlaying) this._emit("playstate", { playing: false });
  }

  _checkpoint() {
    const snapshot = {
      tracks: this.tracks.map(track => ({ ...track, buffer: this._cloneBuffer(track.buffer) })),
      selection: { ...this.selection },
      playhead: this.playhead
    };
    this.history.push(snapshot);
    if (this.history.length > this.maxHistory) this.history.shift();
  }

  _cloneBuffer(buffer) {
    const copy = this.context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      copy.copyToChannel(buffer.getChannelData(channel).slice(), channel);
    }
    return copy;
  }

  undo() {
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    this.stop();
    this.tracks = snapshot.tracks;
    this.selection = snapshot.selection;
    this.playhead = snapshot.playhead;
    this._emit("trackschange", { tracks: this.tracks });
    this._emit("selectionchange", { ...this.selection });
    this._emit("durationchange", { duration: this.duration });
    this.seek(this.playhead);
    return true;
  }

  copy(id) {
    const track = this.getTrack(id);
    const { start, end } = this.selection;
    if (!track || end <= start) return false;
    const a = Math.min(track.buffer.length, Math.floor(start * track.buffer.sampleRate));
    const b = Math.min(track.buffer.length, Math.floor(end * track.buffer.sampleRate));
    const length = Math.max(0, b - a);
    if (!length) return false;
    const copy = this.context.createBuffer(track.buffer.numberOfChannels, length, track.buffer.sampleRate);
    for (let channel = 0; channel < copy.numberOfChannels; channel++) {
      copy.copyToChannel(track.buffer.getChannelData(channel).slice(a, b), channel);
    }
    this.clipboard = copy;
    this._emit("clipboardchange", { available: true });
    return true;
  }

  cut(id) {
    if (!this.copy(id)) return false;
    return this.deleteSelection(id);
  }

  deleteSelection(id) {
    const track = this.getTrack(id);
    const { start, end } = this.selection;
    if (!track || end <= start) return false;
    this._checkpoint();
    track.buffer = this._spliceBuffer(track.buffer, start, end, null);
    track._peakCache = null;
    this.setSelection(start, start);
    this._emit("trackschange", { tracks: this.tracks });
    this._emit("durationchange", { duration: this.duration });
    return true;
  }

  trimToSelection(id) {
    const track = this.getTrack(id);
    const { start, end } = this.selection;
    if (!track || end <= start) return false;
    this._checkpoint();
    track.buffer = this._sliceBuffer(track.buffer, start, end);
    track._peakCache = null;
    this.setSelection(0, track.buffer.duration);
    this.seek(0);
    this._emit("trackschange", { tracks: this.tracks });
    this._emit("durationchange", { duration: this.duration });
    return true;
  }

  paste(id, at = this.playhead) {
    const track = this.getTrack(id);
    if (!track || !this.clipboard) return false;
    this._checkpoint();
    const time = Math.max(0, Math.min(track.buffer.duration, Number(at) || 0));
    track.buffer = this._spliceBuffer(track.buffer, time, time, this.clipboard);
    track._peakCache = null;
    this.setSelection(time, time + this.clipboard.duration);
    this.seek(time + this.clipboard.duration);
    this._emit("trackschange", { tracks: this.tracks });
    this._emit("durationchange", { duration: this.duration });
    return true;
  }

  _sliceBuffer(buffer, start, end) {
    const rate = buffer.sampleRate;
    const a = Math.max(0, Math.floor(start * rate));
    const b = Math.min(buffer.length, Math.floor(end * rate));
    const length = Math.max(1, b - a);
    const out = this.context.createBuffer(buffer.numberOfChannels, length, rate);
    for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).slice(a, b), c);
    return out;
  }

  _spliceBuffer(original, start, end, insert) {
    const rate = original.sampleRate;
    const a = Math.max(0, Math.min(original.length, Math.floor(start * rate)));
    const b = Math.max(a, Math.min(original.length, Math.floor(end * rate)));
    const insertLength = insert ? Math.floor(insert.duration * rate) : 0;
    const outLength = Math.max(1, original.length - (b - a) + insertLength);
    const out = this.context.createBuffer(original.numberOfChannels, outLength, rate);
    for (let c = 0; c < original.numberOfChannels; c++) {
      const source = original.getChannelData(c);
      const target = out.getChannelData(c);
      target.set(source.subarray(0, a), 0);
      if (insert) {
        const insertChannel = insert.getChannelData(Math.min(c, insert.numberOfChannels - 1));
        const n = Math.min(insertChannel.length, outLength - a);
        target.set(insertChannel.subarray(0, n), a);
      }
      const tailStart = b;
      const targetStart = a + insertLength;
      target.set(source.subarray(tailStart), targetStart);
    }
    return out;
  }

  applyGain(id, gain) {
    const track = this.getTrack(id);
    if (!track) return false;
    this._checkpoint();
    const factor = Math.max(0, Math.min(8, Number(gain) || 0));
    track._peakCache = null;
    for (let c = 0; c < track.buffer.numberOfChannels; c++) {
      const data = track.buffer.getChannelData(c);
      if (this.dsp) this.dsp.gain(data, factor);
      else for (let i = 0; i < data.length; i++) data[i] *= factor;
    }
    this._emit("trackschange", { tracks: this.tracks });
    return true;
  }

  normalize(id, target = 0.95) {
    const track = this.getTrack(id);
    if (!track) return false;
    let peak = 0;
    for (let c = 0; c < track.buffer.numberOfChannels; c++) {
      const data = track.buffer.getChannelData(c);
      peak = Math.max(peak, this.dsp ? this.dsp.peak(data) : data.reduce((max, value) => Math.max(max, Math.abs(value)), 0));
    }
    if (!peak) return false;
    return this.applyGain(id, Math.max(0, Math.min(1, target)) / peak);
  }

  fade(id, direction = "in") {
    const track = this.getTrack(id);
    if (!track) return false;
    const { start, end } = this.selection.end > this.selection.start
      ? this.selection : { start: 0, end: track.buffer.duration };
    const rate = track.buffer.sampleRate;
    const a = Math.floor(start * rate), b = Math.min(track.buffer.length, Math.floor(end * rate));
    if (b <= a) return false;
    this._checkpoint();
    track._peakCache = null;
    for (let c = 0; c < track.buffer.numberOfChannels; c++) {
      const data = track.buffer.getChannelData(c);
      const length = b - a;
      if (this.dsp) this.dsp.fade(data.subarray(a, b), direction === "in");
      else for (let i = a; i < b; i++) {
        const progress = length <= 1 ? 1 : (i - a) / (length - 1);
        data[i] *= direction === "out" ? 1 - progress : progress;
      }
    }
    this._emit("trackschange", { tracks: this.tracks });
    return true;
  }

  async exportWav({ filename = "faradacity-export.wav", bitDepth = 16 } = {}) {
    if (!this.tracks.length) throw new Error("No hay pistas para exportar.");
    const rate = this.context?.sampleRate || this.tracks[0].buffer.sampleRate;
    const length = Math.max(1, Math.ceil(this.duration * rate));
    const channels = Math.min(2, Math.max(...this.tracks.map(t => t.buffer.numberOfChannels)));
    const mix = Array.from({ length: channels }, () => new Float32Array(length));
    for (const track of this.tracks) {
      if (track.muted) continue;
      for (let c = 0; c < channels; c++) {
        const input = track.buffer.getChannelData(Math.min(c, track.buffer.numberOfChannels - 1));
        const count = Math.min(input.length, length);
        for (let i = 0; i < count; i++) mix[c][i] += input[i] * track.gain;
      }
    }
    const bytesPerSample = bitDepth === 24 ? 3 : 2;
    const dataBytes = length * channels * bytesPerSample;
    const buffer = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buffer);
    const write = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
    write(0, "RIFF"); view.setUint32(4, 36 + dataBytes, true); write(8, "WAVE");
    write(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, channels, true); view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * bytesPerSample, true);
    view.setUint16(32, channels * bytesPerSample, true); view.setUint16(34, bitDepth, true);
    write(36, "data"); view.setUint32(40, dataBytes, true);
    let offset = 44;
    for (let i = 0; i < length; i++) for (let c = 0; c < channels; c++) {
      const sample = Math.max(-1, Math.min(1, mix[c][i]));
      if (bitDepth === 24) {
        const value = Math.round(sample < 0 ? sample * 0x800000 : sample * 0x7fffff);
        view.setUint8(offset++, value & 255); view.setUint8(offset++, (value >> 8) & 255); view.setUint8(offset++, (value >> 16) & 255);
      } else {
        view.setInt16(offset, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true); offset += 2;
      }
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  destroy() {
    this.stop();
    if (this.context && this.context.state !== "closed") this.context.close();
    this.context = null;
  }
}
