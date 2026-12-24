// Ton ohne Tondateien: langer Nachhall, Schritte auf Stein, leiser Raumton, Wind an den Fenstern, ferne Glocke. Alles wird im Browser erzeugt.
export class Ton {
  constructor() { this.an = false; this.laut = 1; }
  start() {
    if (this.an) { this.ac.resume(); return; }
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)(), sr = ac.sampleRate; this.an = true;
    this.aus = ac.createGain(); this.aus.gain.value = this.laut; const druck = ac.createDynamicsCompressor(); this.aus.connect(druck).connect(ac.destination);
    // Nachhall einer großen Steinhalle: 7 Sekunden Rauschen, das leiser und dumpfer wird
    const dauer = 7, n = Math.floor(sr * dauer), antwort = ac.createBuffer(2, n, sr);
    for (let k = 0; k < 2; k++) { const d = antwort.getChannelData(k); let tief = 0; for (let i = 0; i < n; i++) { const t = i / sr, a = Math.min(0.9, 0.05 + t * 0.14); tief += ((Math.random() * 2 - 1) - tief) * (1 - a); d[i] = tief * Math.exp(-t * 0.95) * (t < 0.03 ? t / 0.03 : 1) * 1.6; } }
    this.hall = ac.createConvolver(); this.hall.buffer = antwort; const hallLaut = ac.createGain(); hallLaut.gain.value = 0.5; this.hall.connect(hallLaut).connect(this.aus);
    this.rauschen = ac.createBuffer(1, sr * 4, sr); { const d = this.rauschen.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const dauerton = (art, frequenz, guete, laut, schwankung, tempo) => {   // gefiltertes Rauschen, das langsam an- und abschwillt
      const q = ac.createBufferSource(); q.buffer = this.rauschen; q.loop = true; const f = ac.createBiquadFilter(); f.type = art; f.frequency.value = frequenz; f.Q.value = guete; const g = ac.createGain(); g.gain.value = laut;
      const lfo = ac.createOscillator(), tiefe = ac.createGain(); lfo.frequency.value = tempo; tiefe.gain.value = schwankung; lfo.connect(tiefe).connect(g.gain); lfo.start();
      q.connect(f).connect(g); g.connect(this.aus); g.connect(this.hall); q.start(0, Math.random() * 3);
    };
    dauerton('lowpass', 110, 0.5, 0.05, 0.015, 0.07);     // Raumton
    dauerton('bandpass', 420, 1.4, 0.006, 0.005, 0.045);  // Wind an den Fenstern
    dauerton('bandpass', 900, 3, 0.002, 0.002, 0.11);
    this.naechsteGlocke = ac.currentTime + 12 + Math.random() * 20;
  }
  stumm(ja) { this.laut = ja ? 0 : 1; if (this.an) this.aus.gain.setTargetAtTime(this.laut, this.ac.currentTime, 0.1); }
  // Schritt auf Steinplatten: kurzer Klack und dumpfer Aufsatz, der Hall trägt ihn durch den Raum
  schritt(staerke = 1) {
    if (!this.an) return; const ac = this.ac, t = ac.currentTime, ton = 0.92 + Math.random() * 0.2;
    const stoss = (art, frequenz, guete, laut, dauer, spaet = 0) => { const q = ac.createBufferSource(); q.buffer = this.rauschen; const f = ac.createBiquadFilter(); f.type = art; f.frequency.value = frequenz * ton; f.Q.value = guete; const g = ac.createGain();
      g.gain.setValueAtTime(0, t + spaet); g.gain.linearRampToValueAtTime(laut * staerke, t + spaet + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + spaet + dauer); q.connect(f).connect(g); g.connect(this.aus); const h = ac.createGain(); h.gain.value = 0.55; g.connect(h).connect(this.hall); q.start(t + spaet, Math.random() * 3, dauer + 0.05); };
    stoss('bandpass', 1500, 1.2, 0.16, 0.05); stoss('lowpass', 190, 0.7, 0.3, 0.11); stoss('bandpass', 2600, 2, 0.05, 0.03, 0.035);
  }
  // Ferne Glocke: mehrere Teiltöne, die verschieden schnell verklingen; durch Mauern gedämpft
  glocke() {
    const ac = this.ac, t = ac.currentTime, grund = 174, tp = ac.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.value = 1100; const g = ac.createGain(); g.gain.value = 0.045; tp.connect(g); g.connect(this.aus); g.connect(this.hall);
    for (const [mal, laut, dauer] of [[0.5, 0.5, 9], [1, 1, 7], [1.2, 0.6, 5], [1.5, 0.35, 4], [2, 0.5, 3.5], [2.67, 0.2, 2.2], [3.01, 0.15, 1.6]]) {
      const o = ac.createOscillator(); o.frequency.value = grund * mal; const h = ac.createGain(); h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(laut, t + 0.012); h.gain.exponentialRampToValueAtTime(0.0001, t + dauer); o.connect(h).connect(tp); o.start(t); o.stop(t + dauer + 0.1);
    }
  }
  takt() {   // einmal je Bild: läutet ab und zu
    if (!this.an) return; const t = this.ac.currentTime;
    if (t > this.naechsteGlocke) { const schlaege = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < schlaege; i++) setTimeout(() => this.glocke(), i * 2600); this.naechsteGlocke = t + 50 + Math.random() * 70; }
  }
}
