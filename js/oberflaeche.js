// Oberflächen: Kalksteinquader, Bodenplatten, Putz, Holz. Fugen und Steinmaße rechnet die Grafikkarte (TSL), Korn, Risse und Kratzer
// kommen aus freien Fotos (Poly Haven, CC0, siehe QUELLEN.md). Die Farbe stellen wir selbst ein: Von den Fotos zählt nur Hell und Dunkel.
// Die Koordinaten uv() sind bei Stein, Boden und Gewölbe Meter im Raum (siehe bau.js).
import * as THREE from 'three';
import { uv, vec2, vec3, float, floor, fract, min, max, abs, pow, smoothstep, mix, select, hash, dot, cross, normalize, length, clamp, texture, texture3D, reflector, mx_noise_float, positionWorld, positionView, positionViewDirection, cameraPosition, normalViewGeometry, normalWorldGeometry, normalView, dFdx, dFdy, uniform, faceDirection, interleavedGradientNoise, screenCoordinate, time } from 'three/tsl';

export const relief = uniform(1);   // 0 = glatte Flächen (zum Vergleichen)
const lader = new THREE.TextureLoader();
const foto = async (n, art) => { const t = await lader.loadAsync(`texturen/foto/${n}_${art}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = art === 'farbe' ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
const FOTOS = { stein: ['sandstone_cracks', 'farbe', 'normal'], boden: ['concrete_floor_worn_001', 'farbe', 'normal', 'rau'], holz: ['oak_veneer_01', 'farbe', 'normal'] };
export async function fotosLaden() { const f = {}; await Promise.all(Object.entries(FOTOS).flatMap(([k, [n, ...arten]]) => arten.map(async a => { (f[k] ??= {})[a] = await foto(n, a); }))); return f; }
const grau = c => c.dot(vec3(0.2126, 0.7152, 0.0722));

// Höhe (in Metern) -> gekippte Oberfläche. Maßstabsgetreu: Die Kerbe sieht aus jeder Entfernung gleich tief aus.
const kippen = h => {
  const px = positionView.dFdx(), py = positionView.dFdy(), n = normalViewGeometry.mul(faceDirection), r1 = py.cross(n), r2 = n.cross(px), det = px.dot(r1);
  return det.abs().mul(n).sub(det.sign().mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2))).mul(relief)).normalize();
};
// Neigung aus einem Foto-Relief auf eine schon gekippte Oberfläche legen; p = Koordinaten in Metern
const dazu = (n, p, neigung) => {
  const N = normalViewGeometry.mul(faceDirection), q0 = positionView.dFdx(), q1 = positionView.dFdy(), a = dFdx(p), b = dFdy(p), s1 = q1.cross(N), s0 = N.cross(q0);
  const T = s1.mul(a.x).add(s0.mul(b.x)), B = s1.mul(a.y).add(s0.mul(b.y)), k = max(dot(T, T), dot(B, B)).max(1e-12).inverseSqrt();
  return n.add(T.mul(k).mul(neigung.x).add(B.mul(k).mul(neigung.y)).mul(relief)).normalize();
};
const ganz = (i, k = 0) => hash(i.mul(173).add(500000 + k));   // Zufallszahl je ganzer Zahl, auch für negative
// Reihe von Feldern der Breite 1 mit unregelmäßigen Grenzen: Nummer des Feldes und Abstand zur nächsten Grenze
const felder = (x, saat, streu) => {
  const i = floor(x).toVar(), f = fract(x), j = k => ganz(k.add(saat)).sub(0.5).mul(streu), l = j(i).toVar(), r = j(i.add(1)).add(1).toVar();
  return { nr: i.add(select(f.lessThan(l), -1, select(f.greaterThan(r), 1, 0))), d: min(abs(f.sub(l)), abs(f.sub(r))) };
};
// Quader im unregelmäßigen Verband: p in Metern, b x h = mittlere Steingröße. Abstand zur Fuge (m) und Zufallszahlen je Stein
const quader = (p, b, h, streu = 0.42) => {
  const y = felder(p.y.div(h), 40, 0.24), x = felder(p.x.div(b).add(y.nr.mul(0.5)), y.nr.mul(37), streu), nr = x.nr.add(y.nr.mul(41)).toVar();
  return { d: min(x.d.mul(b), y.d.mul(h)), zufall: ganz(nr, 7), zwei: ganz(nr, 100007), drei: ganz(nr, 200003) };
};
// Wolken und Flecken einmal vorrechnen statt für jeden Bildpunkt neu (spart rund ein Viertel der Bildzeit): nahtloser Würfel,
// der sich alle 16 Einheiten wiederholt. Kanal r = drei Schichten übereinander (wolkig), g = eine Schicht (glatt), beide 0..1
const WUERFEL = 96, PERIODE = 16;
function wolkenWuerfel() {
  const N = WUERFEL, roh = new Float32Array(N * N * N), daten = new Uint8Array(N * N * N * 2); let samen = 77; const zufall = () => (samen = (samen * 1664525 + 1013904223) >>> 0) / 4294967296;
  const G = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
  for (const [o, staerke] of [[1, 1], [2, 0.55], [4, 0.3]]) {
    const P = PERIODE * o, netz = new Uint8Array(P * P * P).map(() => zufall() * 12), i0 = [], i1 = [], f = [], w = [];
    for (let i = 0; i < N; i++) { const x = i * P / N, a = Math.floor(x), t = x - a; i0.push(a % P); i1.push((a + 1) % P); f.push(t); w.push(t * t * t * (t * (t * 6 - 15) + 10)); }
    const g = (x, y, z, a, b, c) => { const v = G[netz[(z * P + y) * P + x]]; return v[0] * a + v[1] * b + v[2] * c; }, l = (a, b, t) => a + (b - a) * t;
    for (let z = 0, k = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      const X = i0[x], X1 = i1[x], Y = i0[y], Y1 = i1[y], Z = i0[z], Z1 = i1[z], a = f[x], b = f[y], c = f[z], u = w[x], v = w[y];
      const e = l(l(g(X, Y, Z, a, b, c), g(X1, Y, Z, a - 1, b, c), u), l(g(X, Y1, Z, a, b - 1, c), g(X1, Y1, Z, a - 1, b - 1, c), u), v);
      const h = l(l(g(X, Y, Z1, a, b, c - 1), g(X1, Y, Z1, a - 1, b, c - 1), u), l(g(X, Y1, Z1, a, b - 1, c - 1), g(X1, Y1, Z1, a - 1, b - 1, c - 1), u), v);
      const r = l(e, h, w[z]) * 0.982; roh[k] += r * staerke; if (o === 1) daten[k * 2 + 1] = Math.max(0, Math.min(255, (r * 0.5 + 0.5) * 255));
    }
  }
  for (let k = 0; k < roh.length; k++) daten[k * 2] = Math.max(0, Math.min(255, (roh[k] * 0.5 + 0.5) * 255));
  const t = new THREE.Data3DTexture(daten, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const wuerfel = wolkenWuerfel(), flecken = p => texture3D(wuerfel, p.div(PERIODE)).r, glatt = p => texture3D(wuerfel, p.div(PERIODE)).g.mul(2).sub(1);   // flecken 0..1, glatt -1..1

export function oberflaechen(materialien, f) {
  const pw = positionWorld, SM = 0.386, BM = 0.093, HM = 0.239;   // mittlere Helligkeit der Fotos
  {   // Kalkstein: jeder Stein ein eigener Ausschnitt des Fotos, eigene Farbe und leicht eigene Neigung; Mörtelfugen, ausgebrochene Kanten, Poren
    const m = materialien.stein, p = uv(), q = quader(p, 0.86, 0.43), rauschen = mx_noise_float(pw.mul(11)), fein = glatt(pw.mul(37));
    const d = q.d.add(rauschen.mul(0.005)).add(fein.mul(0.002)), fuge = smoothstep(0.009, 0.004, d), kante = smoothstep(0.05, 0.004, d);
    const uf = p.div(2.0).add(vec2(q.zufall, q.zwei).mul(3)), dx = dFdx(p.div(2.0)), dy = dFdy(p.div(2.0)), korn = grau(texture(f.stein.farbe, uf).grad(dx, dy).rgb).div(SM), rel = texture(f.stein.normal, uf).grad(dx, dy).xy.mul(2).sub(1);
    const wolke = flecken(pw.mul(0.22)), alt = flecken(pw.mul(0.9).add(31)), streif = glatt(vec3(pw.x.mul(1.6), pw.y.mul(0.1), pw.z.mul(1.6))).mul(0.5).add(0.5);
    const pore = smoothstep(0.42, 0.62, glatt(pw.mul(vec3(23, 31, 23)))).mul(smoothstep(0.45, 0.62, alt)), feucht = smoothstep(1.5, 0.0, pw.y.add(wolke.mul(1.5))), russ = smoothstep(16, 44, pw.y).mul(0.1);
    const ton = float(0.9).add(q.zufall.sub(0.5).mul(0.2)).mul(mix(1, korn, 0.62)).mul(mix(0.88, 1.06, wolke)).mul(mix(0.9, 1.05, alt)).mul(mix(1, 0.9, streif.mul(streif))).mul(feucht.mul(0.2).oneMinus()).mul(russ.oneMinus()).mul(pore.mul(0.32).oneMinus()).mul(kante.mul(0.07).oneMinus());
    const warm = mix(vec3(1.02, 0.985, 0.92), vec3(0.98, 0.995, 1.02), q.zwei).mul(mix(vec3(1), vec3(1.03, 0.97, 0.86), smoothstep(0.55, 0.8, alt).mul(0.6)));   // manche Steine gelblicher, manche grauer, Rostflecken
    m.colorNode = vec3(...m.color.toArray()).mul(ton).mul(warm).mul(mix(vec3(1), vec3(0.7, 0.68, 0.64), fuge)).mul(mix(vec3(1), vec3(0.9, 0.93, 0.84), feucht.mul(0.6)));
    m.roughnessNode = mix(float(0.88), 0.66, feucht).add(fuge.mul(0.1)).sub(korn.sub(1).mul(0.25)).clamp(0.4, 1);
    const h = smoothstep(0.0, 0.016, d).mul(0.004).add(rauschen.mul(0.0008)).sub(pore.mul(0.0018));
    m.normalNode = dazu(kippen(h), p, rel.mul(0.42).add(vec2(q.drei, q.zufall).sub(0.5).mul(0.03)).mul(fuge.oneMinus()));
  }
  {   // Rippen, Maßwerk, Laub: feiner gearbeiteter Stein in Werkstücken von 0,5 m Länge
    const m = materialien.rippe, t = uv().y.div(0.5), fr = fract(t), d = min(fr, fr.oneMinus()).mul(0.5), fuge = smoothstep(0.005, 0.0015, d), n = abs(normalWorldGeometry), rauschen = mx_noise_float(pw.mul(28));
    const eben = select(n.y.greaterThan(max(n.x, n.z)), pw.xz, select(n.x.greaterThan(n.z), pw.zy, pw.xy)), e = eben.div(1.4), korn = grau(texture(f.stein.farbe, e).grad(dFdx(pw.xy.add(pw.zz)).div(1.4), dFdy(pw.xy.add(pw.zz)).div(1.4)).rgb).div(SM), wolke = flecken(pw.mul(0.45));
    const ton = float(0.95).add(ganz(floor(t)).sub(0.5).mul(0.12)).mul(mix(1, korn, 0.5)).mul(mix(0.86, 1.05, wolke)).add(rauschen.mul(0.025)).mul(smoothstep(16, 44, pw.y).mul(0.08).oneMinus());
    m.colorNode = vec3(...m.color.toArray()).mul(ton).mul(mix(1, 0.7, fuge)); m.normalNode = kippen(rauschen.mul(0.0011).add(mx_noise_float(pw.mul(9)).mul(0.0014)));
  }
  {   // Gewölbe: gekalkte kleine Steine, Fugen nur zu ahnen, Wasserflecken
    const m = materialien.gewoelbe, wolke = flecken(pw.mul(0.3)), wasser = smoothstep(0.62, 0.8, flecken(pw.mul(0.11).add(7))), q = quader(uv(), 0.55, 0.2), fuge = smoothstep(0.012, 0.002, q.d.add(glatt(pw.mul(9)).mul(0.004)));
    m.colorNode = vec3(...m.color.toArray()).mul(mix(0.88, 1.04, wolke)).mul(mix(vec3(1), vec3(0.86, 0.81, 0.71), wasser.mul(0.55))).mul(float(0.97).add(q.zufall.mul(0.07)).add(glatt(pw.mul(22)).mul(0.03))).mul(mix(1, 0.86, fuge));
  }
  {   // Boden: abgetretene Kalksteinplatten, unterschiedlich lang, gewölbt abgelaufen, in den Laufwegen blank
    const m = materialien.boden, p = uv(), q = quader(p, 0.95, 0.62, 0.5), rauschen = mx_noise_float(pw.mul(8)), d = q.d.add(rauschen.mul(0.006)).add(glatt(pw.mul(30)).mul(0.002)), fuge = smoothstep(0.01, 0.004, d);
    const uf = p.div(2.6).add(vec2(q.zufall, q.zwei).mul(5)), dx = dFdx(p.div(2.6)), dy = dFdy(p.div(2.6)), korn = grau(texture(f.boden.farbe, uf).grad(dx, dy).rgb).div(BM), rel = texture(f.boden.normal, uf).grad(dx, dy).xy.mul(2).sub(1), rau = texture(f.boden.rau, uf).grad(dx, dy).r.div(0.542);
    const us = p.div(2.0).add(vec2(q.zwei, q.drei).mul(4)), ader = grau(texture(f.stein.farbe, us).grad(dFdx(p.div(2)), dFdy(p.div(2))).rgb).div(SM);
    const wolke = flecken(pw.mul(0.4)), dunkel = smoothstep(0.7, 0.95, q.drei), blank = smoothstep(0.32, 0.68, flecken(vec3(pw.x.mul(0.5), 0, pw.z.mul(0.2)).add(3)).add(smoothstep(1.6, 0.4, abs(pw.x)).mul(0.25)));
    const ton = float(0.92).add(q.zufall.sub(0.5).mul(0.26)).mul(mix(1, korn, 0.75)).mul(mix(1, ader, 0.45)).mul(mix(0.84, 1.06, wolke)).mul(mix(1, 0.8, dunkel)).mul(smoothstep(0.07, 0.0, d).mul(0.14).oneMinus());
    m.colorNode = vec3(...m.color.toArray()).mul(ton).mul(mix(vec3(1.03, 0.98, 0.9), vec3(0.97, 0.99, 1.02), q.zwei)).mul(mix(1, 0.42, fuge));
    const rauh = mix(float(0.62), 0.27, blank).mul(rau).add(q.zwei.mul(0.1)).add(rauschen.mul(0.06)).add(fuge.mul(0.4)).clamp(0.16, 1).toVar(); m.roughnessNode = rauh;
    const h = smoothstep(0.0, 0.03, d).mul(0.004).add(mx_noise_float(pw.mul(2.6)).mul(0.0022));
    m.normalNode = dazu(kippen(h), p, rel.mul(0.45).add(vec2(q.drei, q.zufall).sub(0.5).mul(0.02)).mul(fuge.oneMinus())); m.userData.rauh = rauh; m.userData.fuge = fuge;
  }
  {   // Holz: Eiche nach Foto, an Kanten und Sitzflächen heller abgegriffen
    const m = materialien.holz, p = uv(), e = vec2(p.y.div(1.2), p.x.div(1.83)).add(ganz(floor(pw.z)).mul(3)), c = texture(f.holz.farbe, e), maser = grau(c.rgb).div(HM), wolke = flecken(pw.mul(1.7));
    m.colorNode = vec3(...m.color.toArray()).mul(mix(1, maser, 1.1)).mul(mix(0.72, 1.18, wolke)); m.roughnessNode = mix(float(0.62), 0.34, wolke).add(maser.sub(1).mul(-0.1)).clamp(0.2, 1);
    m.normalNode = dazu(normalViewGeometry.mul(faceDirection), vec2(e.x, e.y), texture(f.holz.normal, e).xy.mul(2).sub(1).mul(0.5));
  }
}

// Blank getretener Stein: Fenster und Pfeiler spiegeln sich darin, flach gesehen stärker, an rauen Stellen verschwommen (Verfahren aus der Bibliothek).
export const spiegelStark = uniform(1);
export function bodenSpiegel(materialien, szene, feinheit = 0.4) {
  const m = materialien.boden, r = reflector({ resolutionScale: feinheit, bounces: false, generateMipmaps: true }); r.target.rotation.x = -Math.PI / 2; r.target.position.set(0, 0.0005, -17); szene.add(r.target);
  const { rauh, fuge } = m.userData, weit = length(positionWorld.sub(cameraPosition)), wurf = interleavedGradientNoise(screenCoordinate.add(time.mul(61))).sub(0.5), nahe = float(1).div(weit.mul(0.35).add(1));
  const n = normalView.sub(normalViewGeometry), weich = clamp(rauh.sub(0.12), 0, 0.6), versatz = vec2(n.x.mul(0.35), abs(n.y.mul(0.3).add(wurf.mul(weich).mul(0.16)))).mul(nahe.add(0.25));
  const bild = r.sample(r.uvNode.add(versatz)).level(weich.mul(8).add(0.6)).rgb, c = clamp(dot(positionViewDirection, normalView), 0, 1), F = float(0.04).add(pow(c.oneMinus(), 5).mul(0.96).mul(rauh.mul(1.15).oneMinus().clamp(0.12, 1)));
  m.emissiveNode = bild.mul(F).mul(mix(1, 0.1, fuge)).mul(spiegelStark).mul(select(positionWorld.y.lessThan(0.02).and(normalWorldGeometry.y.greaterThan(0.5)), 1, 0)); return r.reflector;
}
