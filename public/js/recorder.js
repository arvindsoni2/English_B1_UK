/* Microphone capture: records raw audio with an AudioWorklet, detects speech by loudness,
   and returns a 16 kHz mono 16-bit WAV (the format Azure pronunciation assessment wants). */
(function () {
  const WORKLET = `class Cap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.i=0}
  process(inp){const c=inp[0]&&inp[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.i++]=c[k];if(this.i===2048){this.port.postMessage(this.b.slice(0));this.i=0}}}return true}}
  registerProcessor('cap',Cap);`;

  function makeWav(pcm, sr) {
    const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true);
    d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data');
    d.setUint32(40, pcm.length * 2, true); new Int16Array(b, 44).set(pcm);
    return new Blob([b], { type: 'audio/wav' });
  }

  const Mic = {
    ready: false, ctx: null, stream: null, node: null, rec: null,
    level: 0, floor: 0.006, speechLevel: 0,
    /** Call straight from a click: creates the audio context in the gesture, then asks for the mic. */
    async init() {
      if (this.ready) return;
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const resumed = this.ctx.resume().catch(() => {});
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the microphone. Try Chrome, Edge or Safari.');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      await resumed;
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.node = new AudioWorkletNode(this.ctx, 'cap');
      src.connect(this.node);
      this.node.port.onmessage = e => this._chunk(e.data);
      try { const s = JSON.parse(localStorage.getItem('b1.mic') || 'null'); if (s && s.floor) this.floor = s.floor; } catch (e) {}
      this.ready = true;
    },
    _chunk(f) {
      let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i];
      const r = Math.sqrt(e / f.length); this.level = r;
      const rec = this.rec;
      if (!rec || !rec.on) { // learn the room's background noise while nobody is being recorded
        this.floor = this.floor * 0.97 + Math.min(r, 0.04) * 0.03;
        return;
      }
      rec.chunks.push(f);
      if (r > this.threshold()) {
        rec.voiced += f.length / this.ctx.sampleRate;
        if (rec.voiced > 0.15) rec.spoke = true;
        rec.last = performance.now();
        rec.peak = Math.max(rec.peak, r);
      }
    },
    threshold() { return Math.max(0.012, this.floor * 3.5); },
    start() { this.rec = { on: true, chunks: [], spoke: false, voiced: 0, peak: 0, last: performance.now() }; },
    /** Stops and returns { blob, spoke, peak }. */
    stop() {
      const r = this.rec; if (!r) return null;
      r.on = false; this.rec = null;
      if (r.spoke) { this.speechLevel = r.peak; try { localStorage.setItem('b1.mic', JSON.stringify({ floor: this.floor })); } catch (e) {} }
      return { blob: this._wav(r.chunks, this.ctx.sampleRate), spoke: r.spoke, peak: r.peak };
    },
    _wav(chunks, sr) {
      const n = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n);
      let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      const ratio = sr / 16000, m = Math.floor(n / ratio), pcm = new Int16Array(m);
      for (let i = 0; i < m; i++) {
        const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio));
        let s = 0; for (let k = a; k < b; k++) s += all[k];
        pcm[i] = Math.max(-1, Math.min(1, s / Math.max(1, b - a))) * 32767;
      }
      return makeWav(pcm, 16000);
    }
  };
  window.Mic = Mic;
})();
