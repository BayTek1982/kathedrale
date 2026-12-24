// Rohbau der Kathedrale: Pfeiler, Arkaden, Triforium, Obergaden, Gewölbe, Seitenschiffe, Westwand, Chorschluss.
import * as THREE from 'three';
import { M, apsisEcke, schiffF, seiteF, zufall } from './masse.js';

const V3 = THREE.Vector3, PI = Math.PI;

// Spitzbogen als Punktfolge vom rechten Fuß über den Scheitel zum linken Fuß. u = Mitte, s = halbe Weite, ys = Fußhöhe, h = Stich
export function spitzbogen(u, s, ys, h, n = 10) {
  const c = (h * h - s * s) / (2 * s), R = s + c, tm = Math.acos(c / R), p = [];
  for (let i = 0; i <= n; i++) { const t = tm * i / n; p.push([u - c + R * Math.cos(t), ys + R * Math.sin(t)]); }
  for (let i = n - 1; i >= 0; i--) { const t = tm * i / n; p.push([u + c - R * Math.cos(t), ys + R * Math.sin(t)]); }
  return p;
}

// ---------- Maßwerk ----------
// Platz der Glasbilder im Sammelbild texturen/glas.png: Rose links unten (halbe Breite und Höhe), sonst Streifen von 1/8 Breite und halber Höhe
export const zelle = i => i === 'rose' ? [0, 0, 0.5, 0.5] : i < 8 ? [i / 8, 0.5, (i + 1) / 8, 1] : [0.5 + (i - 8) / 8, 0, 0.5 + (i - 7) / 8, 0.5];
export const FENSTER = {};   // je Glasbild die Maße des Fensters und seines Maßwerks (für werkzeug/glas.py)
const abstand = (linie, x, y) => Math.min(...linie.map(([a, b]) => Math.hypot(a - x, b - y)));
const halbe = (w, ys, h) => { const s = w / 2, c = (h * h - s * s) / (2 * s), R = s + c; return y => y <= ys ? s : Math.sqrt(Math.max(0, R * R - (y - ys) ** 2)) - c; };   // halbe lichte Weite eines Spitzbogenfensters in der Höhe y
// Zwei Bahnen unter einem Pass (Kreis mit Nasen). rand = Steinrand, pf = Pfostenbreite
function zweibahn(u, w, y0, ys, h, rand, pf) {
  const aussen = spitzbogen(u, w / 2, ys, h, 30), weit = halbe(w, ys, h), lw = (w - 2 * rand - pf) / 2, ul = [u - (lw + pf) / 2, u + (lw + pf) / 2], hl = lw * 0.95;
  const R = w * 0.245; let yc = ys + h - R - rand; while (yc > ys - w && abstand(aussen, u, yc) < R + rand) yc -= 0.02;
  let ysL = yc + R; const passt = y => spitzbogen(ul[1], lw / 2, y, hl, 14).every(([a, b]) => Math.hypot(a - u, b - yc) >= R + pf * 0.85 && a - u <= weit(b) - rand * 0.8);
  while (ysL > y0 + 0.5 && !passt(ysL)) ysL -= 0.02;
  const k = Math.min(1, pf / 0.18);   // schmale Pfosten bekommen ein feineres Profil
  return { bahnen: ul.map(x => ({ u: x, w: lw, y0: y0 + rand, ys: ysL, h: hl, k })), kreise: [{ u, y: yc, r: R, n: w > 3 ? 6 : 4, k }], staebe: [{ u, y0: y0 + rand, y1: ysL, r: pf * 0.2 }] };
}
// Fenster: bis 4,6 m Breite zwei Bahnen und ein Pass; breiter: zwei Unterbögen mit je zwei Bahnen und kleinem Pass, darüber ein großer Pass
function fensterwerk(o) {
  if (o.w <= 4.6) return zweibahn(o.u, o.w, o.y0, o.ys, o.h, o.w > 3 ? 0.14 : 0.1, o.w > 3 ? 0.18 : 0.12);
  const rand = 0.15, pf = 0.2, aussen = spitzbogen(o.u, o.w / 2, o.ys, o.h, 30), weit = halbe(o.w, o.ys, o.h), R = o.w * 0.25; let yc = o.ys + o.h - R - rand; while (abstand(aussen, o.u, yc) < R + rand) yc -= 0.02;
  const w2 = (o.w - 2 * rand - pf) / 2, h2 = w2 * 0.95, u2 = [o.u - (w2 + pf) / 2, o.u + (w2 + pf) / 2]; let ys2 = yc + R;
  const passt = y => spitzbogen(u2[1], w2 / 2, y, h2, 14).every(([a, b]) => Math.hypot(a - o.u, b - yc) >= R + pf * 0.85 && a - o.u <= weit(b) - rand * 0.8);
  while (ys2 > o.y0 + 1 && !passt(ys2)) ys2 -= 0.02;
  const teile = u2.map(x => zweibahn(x, w2, o.y0 + rand - 0.07, ys2, h2, 0.07, 0.12));
  return { bahnen: teile.flatMap(t => t.bahnen), kreise: [{ u: o.u, y: yc, r: R, n: 8, k: 1 }, ...teile.flatMap(t => t.kreise)], staebe: [{ u: o.u, y0: o.y0 + rand, y1: ys2, r: 0.045 }, ...teile.flatMap(t => t.staebe)] };
}
const ROSE = { r0: 0.78, r1: 1.2, r2: 3.3, steg: 0.09, ra: 4.4, Ra: 0.56, rb: 4.62, Rb: 0.29 };   // Mitte, zwölf Blätter von r1 bis r2, außen zwölf große und zwölf kleine Kreise
const bahnPfad = (b, e) => { const p = new THREE.Path(), s = b.w / 2 + e; p.moveTo(b.u - s, b.y0 - e); p.lineTo(b.u + s, b.y0 - e); for (const [x, y] of spitzbogen(b.u, s, b.ys, b.h * s / (b.w / 2), 9)) p.lineTo(x, y); p.closePath(); return p; };
// Bahn mit Nasen im Kopf (Kleeblattbogen): zwei runde Seitenlappen und ein spitzer Lappen oben, nie größer als die glatte Bahn
const nasenPfad = b => {
  const p = new THREE.Path(), s = b.w / 2, weit = halbe(b.w, b.ys, b.h), rho = 0.56 * s, cy = b.ys + 0.12 * s, st = 0.52 * s, yt = b.ys + 0.5 * b.h, oben = halbe(2 * st, yt, b.ys + b.h - yt);
  const drin = (x, y) => { const d = Math.abs(x - b.u); if (y > b.ys + b.h || d > weit(y)) return false; return y <= cy || Math.hypot(d - (s - rho), y - cy) <= rho || d <= oben(y); };
  p.moveTo(b.u - s, b.y0); p.lineTo(b.u + s, b.y0); p.lineTo(b.u + s, cy);
  for (let i = 1; i < 72; i++) { const w = PI * i / 72; let a = 0, z = b.h + s; for (let j = 0; j < 22; j++) { const m = (a + z) / 2; if (drin(b.u + Math.cos(w) * m, cy + Math.sin(w) * m)) a = m; else z = m; } p.lineTo(b.u + Math.cos(w) * a, cy + Math.sin(w) * a); }
  p.lineTo(b.u - s, cy); p.closePath(); return p;
};
const passPfad = (k, e) => {   // Kreis mit n runden Nasen (n = 0: glatter Kreis); eine Nase zeigt nach oben
  const p = new THREE.Path(), R = k.r + e, n = k.n || 0, N = n ? n * 10 : 28, rho = R * (n > 4 ? 0.38 : 0.5), c = R - rho;
  for (let i = 0; i < N; i++) { const w = i / N * 2 * PI; let r = R; if (n) { let f = (((w - PI / 2) % (2 * PI / n)) + 2 * PI / n) % (2 * PI / n); if (f > PI / n) f -= 2 * PI / n; r = c * Math.cos(f) + Math.sqrt(Math.max(0, rho * rho - (c * Math.sin(f)) ** 2)); }
    p[i ? 'lineTo' : 'moveTo'](k.u + Math.cos(w) * r, k.y + Math.sin(w) * r); }
  p.closePath(); return p;
};
const blattPfad = (u, y, a, e) => {   // ein Blatt der Rose: innen schmal, außen rund
  const R = ROSE, st = R.steg - e, f1 = PI / 12 - Math.asin(st / R.r1), f2 = PI / 12 - Math.asin(st / R.r2), rho = R.r2 * Math.sin(f2), mc = R.r2 * Math.cos(f2), p = new THREE.Path(), P = (r, w) => [u + Math.cos(w) * r, y + Math.sin(w) * r];
  p.moveTo(...P(R.r1 - e, a - f1)); for (let i = 1; i <= 4; i++) p.lineTo(...P(R.r1 - e, a - f1 + 2 * f1 * i / 4));
  for (let i = 0; i <= 12; i++) { const t = PI / 2 - PI * i / 12; p.lineTo(u + Math.cos(a) * mc + Math.cos(a + t) * rho, y + Math.sin(a) * mc + Math.sin(a + t) * rho); }
  p.closePath(); return p;
};

// Wand von a nach b (Grundriss [x, z]); die Dicke liegt in Gehrichtung rechts. loecher: Spitzbogenfenster { u, w, y0, ys, h } oder Kreis { u, y, r }
function wand(bau, mat, a, b, y0, y1, dicke, loecher = []) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ex = new V3(dx / L, 0, dz / L), ey = new V3(0, 1, 0), ez = new V3().crossVectors(ex, ey);
  const m = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(a[0], 0, a[1]);
  const f = new THREE.Shape(); f.moveTo(0, y0); f.lineTo(L, y0); f.lineTo(L, y1); f.lineTo(0, y1); f.closePath();
  const ort = (u, y, t) => new V3(a[0], y, a[1]).addScaledVector(ex, u).addScaledVector(ez, t);
  const tief = loecher.some(o => !o.offen && (o.r || o.w > 1.2)) ? [[0, 0.16, 0.3], [0.16, 0.3, 0.15]] : [];   // Laibung nach innen in zwei Stufen geweitet: [von, bis, Erweiterung]
  for (const o of loecher) {
    const h = new THREE.Path();
    if (o.r) h.absarc(o.u, o.y, o.r, 0, PI * 2, false);
    else { h.moveTo(o.u - o.w / 2, o.y0); h.lineTo(o.u + o.w / 2, o.y0); for (const [x, y] of spitzbogen(o.u, o.w / 2, o.ys, o.h)) h.lineTo(x, y); h.closePath(); }
    f.holes.push(h);
    if (o.offen) continue;
    // Glasscheibe in der Mitte der Wanddicke; größer als das Loch, der Rest steckt im Stein
    const gb = o.r ? o.r * 2 : o.w, gy0 = o.r ? o.y - o.r : o.y0, gy1 = o.r ? o.y + o.r : o.ys + o.h, g = new THREE.PlaneGeometry(gb, gy1 - gy0), t = g.attributes.uv;   // eine einzige Lage: sonst ginge das Licht in der Rechnung zweimal durchs Glas
    const bild = o.r ? 'rose' : o.bild ?? 0, [zu0, zv0, zu1, zv1] = zelle(bild), ru = (zu1 - zu0) * 0.006, rv = (zv1 - zv0) * 0.002;
    for (let i = 0; i < t.count; i++) t.setXY(i, zu0 + ru + (zu1 - zu0 - 2 * ru) * t.getX(i), zv0 + rv + (zv1 - zv0 - 2 * rv) * t.getY(i));
    bau.dazu('glas', g, new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(ort(o.u, (gy0 + gy1) / 2, dicke / 2)));
    // Maßwerk: Steinplatte in der Öffnung, Bahnen und Pässe ausgeschnitten; zwei Lagen ergeben ein gestuftes Profil
    const mw = o.r ? { blaetter: 12, kreise: [{ u: o.u, y: o.y, r: ROSE.r0, n: 6, k: 1 }, ...Array.from({ length: 12 }, (_, k) => ({ u: o.u + Math.cos((k + 0.5) * PI / 6) * ROSE.ra, y: o.y + Math.sin((k + 0.5) * PI / 6) * ROSE.ra, r: ROSE.Ra, n: 4, k: 1 })), ...Array.from({ length: 12 }, (_, k) => ({ u: o.u + Math.cos(k * PI / 6) * ROSE.rb, y: o.y + Math.sin(k * PI / 6) * ROSE.rb, r: ROSE.Rb, n: 0, k: 0.5 }))], bahnen: [] } : o.w > 1.2 ? fensterwerk(o) : null;
    if (!FENSTER[bild]) FENSTER[bild] = o.r ? { rose: ROSE, r: o.r } : { w: gb, h: gy1 - gy0, bogen: o.ys - o.y0, stich: o.h, bahnen: (mw?.bahnen ?? []).map(q => ({ x: q.u - o.u + gb / 2, w: q.w, y0: q.y0 - gy0, ys: q.ys - gy0, h: q.h })), kreise: (mw?.kreise ?? []).map(q => ({ x: q.u - o.u + gb / 2, y: q.y - gy0, r: q.r, n: q.n })) };
    // drei Lagen: breiter Kern mit Fase, schmaler gerundeter Steg in der Glasebene, dünne Nasenlage (Kleeblattbögen in den Bahnen, Nasen in den Pässen)
    if (mw) for (const [e, T, fase, stufen, nasen] of [[0.045, 0.34, 0.02, 1, 0], [0, 0.16, 0.025, 3, 0], [0, 0.06, 0, 1, 1]]) {
      const pl = new THREE.Shape(), g2 = 0.03;
      if (o.r) pl.absarc(o.u, o.y, o.r + g2, 0, PI * 2, false); else { pl.moveTo(o.u - o.w / 2 - g2, o.y0 - g2); pl.lineTo(o.u + o.w / 2 + g2, o.y0 - g2); for (const [x, y] of spitzbogen(o.u, o.w / 2 + g2, o.ys, o.h + g2, 14)) pl.lineTo(x, y); pl.closePath(); }
      for (const q of mw.bahnen) pl.holes.push(nasen ? nasenPfad(q) : bahnPfad(q, e * q.k));
      for (const q of mw.kreise) pl.holes.push(nasen ? passPfad(q, 0) : passPfad({ ...q, n: 0 }, e * (q.k ?? 1)));
      if (o.r) for (let k = 0; k < 12; k++) pl.holes.push(blattPfad(o.u, o.y, k * PI / 6, e));
      bau.extrudiert('rippe', pl, T, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, dicke / 2 - T / 2)), fase, stufen);
    }
    // Rundstäbe vor den Pfosten, auf beiden Seiten, mit Sockel und kleinem Kelchkapitell
    for (const q of mw?.staebe ?? []) for (const seite of [-1, 1]) {
      const t = dicke / 2 + seite * (0.17 + q.r * 0.55), r = q.r, kh = r * 2.6, fuss = ort(q.u, 0, t);
      bau.rohr('rippe', [fuss.x, q.y0 + kh, fuss.z], [fuss.x, q.y1 - kh, fuss.z], r, r, 8);
      bau.drehkoerper('rippe', [[r * 1.7, 0], [r * 1.7, kh * 0.3], [r * 1.25, kh * 0.55], [r, kh]], fuss.x, q.y0, fuss.z, 8);
      bau.drehkoerper('rippe', [[r, 0], [r * 1.15, kh * 0.25], [r * 1.9, kh * 0.8], [r * 2.0, kh]], fuss.x, q.y1 - kh, fuss.z, 8);
    }
  }
  const ab = tief.length ? tief.at(-1)[1] : 0; bau.extrudiert(mat, f, dicke - ab, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, ab)));
  for (const [t0, t1, e] of tief) {
    const q = new THREE.Shape(); q.moveTo(0, y0); q.lineTo(L, y0); q.lineTo(L, y1); q.lineTo(0, y1); q.closePath();
    for (const o of loecher) q.holes.push(oeffnung(o, e));
    bau.extrudiert(mat, q, t1 - t0, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, t0)));
  }
  if (tief.length) for (const o of loecher) {
    if (o.offen || !(o.r || o.w > 1.2)) continue;
    for (const [t, e, r] of [[0.0, 0.33, 0.075], [0.16, 0.185, 0.05], [0.3, 0.03, 0.035]]) {   // Rundstäbe auf den Stufen
      const pts = o.r ? Array.from({ length: 73 }, (_, i) => ort(o.u + Math.cos(i * PI / 36) * (o.r + e), o.y + Math.sin(i * PI / 36) * (o.r + e), t + 0.01)) : [ort(o.u + o.w / 2 + e, o.y0 + 0.02, t + 0.01), ...weiter(o, e, 14).map(([x, y]) => ort(x, y, t + 0.01)), ort(o.u - o.w / 2 - e, o.y0 + 0.02, t + 0.01)];
      schlauch(bau, 'rippe', pts, kreisProfil(r, 7), ez);
      if (!o.r) for (const seite of [-1, 1]) { const c = ort(o.u + seite * (o.w / 2 + e), 0, t + 0.01); bau.drehkoerper('rippe', [[r * 1.9, 0], [r * 1.9, r * 2], [r * 1.35, r * 2.8], [r * 1.5, r * 3.6], [r, r * 4.4]], c.x, o.y0, c.z, 10);
        if (r > 0.045) kapitell(bau, c.x, o.ys, c.z, r, r * 2.1, r * 5.5, 6, 1, 0); }
    }
    if (!o.r) { const u0 = o.u - o.w / 2 - 0.3, u1 = o.u + o.w / 2 + 0.3, eck = (u, y, t) => ort(u, y, t).toArray(); bau.viereck(mat, [eck(u0, o.y0 - 0.12, -0.02), eck(u1, o.y0 - 0.12, -0.02), eck(u1, o.y0 + 0.02, 0.31), eck(u0, o.y0 + 0.02, 0.31)]); bau.stab('rippe', eck(u0 - 0.1, o.y0 - 0.17, 0.0), eck(u1 + 0.1, o.y0 - 0.17, 0.0), 0.16, 0.1); }   // schräge Sohlbank
  }
}

// ---------- Profile und Laub ----------
const oeffnung = (o, e) => { const h = new THREE.Path(); if (o.r) { h.absarc(o.u, o.y, o.r + e, 0, PI * 2, false); return h; } if (o.offen || o.w <= 1.2) e = 0; h.moveTo(o.u - o.w / 2 - e, o.y0); h.lineTo(o.u + o.w / 2 + e, o.y0); for (const [x, y] of weiter(o, e, 14)) h.lineTo(x, y); h.closePath(); return h; };
const weiter = (o, e, n) => { const s = o.w / 2, c = (o.h * o.h - s * s) / (2 * s), R = s + c + e; return spitzbogen(o.u, s + e, o.ys, Math.sqrt(R * R - c * c), n); };   // gleichlaufender Bogen im Abstand e
const kreisProfil = (r, n) => Array.from({ length: n + 1 }, (_, i) => { const w = i / n * 2 * PI; return [Math.cos(w) * r, Math.sin(w) * r]; });
// Profil [quer, hoch] entlang einer Punktfolge ziehen; nach = Richtung, die "hoch" bedeutet
function schlauch(bau, mat, pkt, profil, nach) {
  const pos = [], nor = [], uv = [], idx = [], m = profil.length, P = pkt.map(p => p.isVector3 ? p : new V3(...p)); let weg = 0;
  const pn = profil.map((_, j) => { const zu = Math.hypot(profil[0][0] - profil[m - 1][0], profil[0][1] - profil[m - 1][1]) < 1e-6, a = profil[j ? j - 1 : zu ? m - 2 : 0], b = profil[j < m - 1 ? j + 1 : zu ? 1 : m - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  { const mx = profil.reduce((a, q) => a + q[0], 0) / m, my = profil.reduce((a, q) => a + q[1], 0) / m; let su = 0; for (let j = 0; j < m; j++) su += pn[j][0] * (profil[j][0] - mx) + pn[j][1] * (profil[j][1] - my); if (su < 0) for (const n of pn) { n[0] *= -1; n[1] *= -1; } }
  let um = [0]; for (let j = 1; j < m; j++) um.push(um[j - 1] + Math.hypot(profil[j][0] - profil[j - 1][0], profil[j][1] - profil[j - 1][1]));
  for (let i = 0; i < P.length; i++) {
    if (i) weg += P[i].distanceTo(P[i - 1]);
    const t = new V3().subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize(), q = new V3().crossVectors(t, nach).normalize(), h = new V3().crossVectors(q, t);
    for (let j = 0; j < m; j++) { const p = P[i].clone().addScaledVector(q, profil[j][0]).addScaledVector(h, profil[j][1]); pos.push(p.x, p.y, p.z); const n = q.clone().multiplyScalar(pn[j][0]).addScaledVector(h, pn[j][1]); nor.push(n.x, n.y, n.z); uv.push(um[j], weg); }
    if (i) for (let j = 0; j < m - 1; j++) { const a = (i - 1) * m + j, b = i * m + j; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  { const A = new V3(...pos.slice(idx[0] * 3, idx[0] * 3 + 3)), B = new V3(...pos.slice(idx[1] * 3, idx[1] * 3 + 3)), C = new V3(...pos.slice(idx[2] * 3, idx[2] * 3 + 3)), n = new V3(...nor.slice(0, 3)); if (B.sub(A).cross(C.sub(A)).dot(n) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); } }   // Vorderseite nach außen
  bau.dazu(mat, g);
}
// Rippenquerschnitt: Rücken an der Gewölbefläche, unten ein Rundstab zwischen zwei Kehlen (b breit, h hoch)
const rippenProfil = (b, h) => { const p = [[b / 2, 0], [b / 2, -h * 0.35], [b * 0.36, -h * 0.42], [b * 0.24, -h * 0.55], [b * 0.2, -h * 0.66]]; for (let i = 0; i <= 8; i++) { const w = PI * 0.1 - PI * 1.2 * i / 8; p.push([Math.cos(w) * b * 0.27, -h + b * 0.27 + Math.sin(w) * b * 0.27]); } return [...p, [-b * 0.2, -h * 0.66], [-b * 0.24, -h * 0.55], [-b * 0.36, -h * 0.42], [-b / 2, -h * 0.35], [-b / 2, 0]].reverse(); };
// Ein Akanthusblatt: gelappter Umriss, Mittelrippe, Spitze rollt sich nach außen. Steht am Ort (0,0,0), wächst nach oben, Außenseite +x
const BLATT = (() => {
  const nu = 6, nv = 12, pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u = -1 + 2 * i / nu, zack = 0.8 + 0.2 * Math.cos(v * PI * 7), breit = 0.5 * Math.pow(Math.sin(PI * Math.min(1, 0.16 + v * 0.8)), 0.75) * zack * (1 - 0.35 * v), roll = Math.max(0, v - 0.6) / 0.4;
    let y = v, x = 0.1 * v + 0.12 * Math.sin(v * PI * 0.5); if (roll > 0) { const w = roll * 3.5, r = 0.095; x = 0.157 + r - r * Math.cos(w); y = 0.6 + r * 1.9 * Math.sin(w) + 0.12 * Math.min(1, roll * 2); }
    const welle = 0.05 * (1 - Math.abs(u)) + 0.035 * Math.cos(u * PI * 3) * Math.sin(v * PI) - 0.09 * u * u;   // Mittelrippe, Falten, Ränder nach hinten
    pos.push(x + welle, y, u * breit);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
})();
const blatt = (bau, x, y, z, w, gr, breit = 1, kipp = 0) => { const g = BLATT.clone(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.25), 2)); bau.dazu('rippe', g, new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(w)).multiply(new THREE.Matrix4().makeRotationZ(-kipp)).multiply(new THREE.Matrix4().makeScale(gr, gr, gr * breit))); };
// Laubkapitell um eine runde Stütze: Oberkante y, Schaft r, oben R, Höhe h, zahl Blätter je Reihe
function kapitell(bau, x, y, z, r, R, h, zahl, reihen = 2, versatz = 0.5, platte = true) {
  bau.drehkoerper('rippe', [[r, -h], [r * 1.12, -h + h * 0.03], [r * 1.16, -h + h * 0.06], [r * 1.05, -h + h * 0.1], [r * 1.02, -h * 0.6], [r + (R - r) * 0.3, -h * 0.35], [r + (R - r) * 0.72, -h * 0.16]], x, y, z, 16);
  for (let q = 0; q < reihen; q++) for (let i = 0; i < zahl; i++) { const w = (i + versatz + q * 0.5) / zahl * 2 * PI, ro = r * 1.03 + q * (R - r) * 0.12, gr = h * (reihen > 1 ? 0.78 : 0.95); blatt(bau, x + Math.cos(w) * ro, y - h * 0.92 + q * h * 0.3, z - Math.sin(w) * ro, w, gr, Math.min(1.25, 2 * PI * ro / zahl / gr * 1.25), 0.1 + q * 0.12); }
  if (platte) bau.drehkoerper('rippe', [[r, -h * 0.17], [R * 0.93, -h * 0.17], [R * 0.95, -h * 0.13], [R * 0.9, -h * 0.1], [R, -h * 0.05], [R, 0], [0, 0]], x, y, z, zahl > 6 ? 16 : 8);
}

// Kreuzgewölbe über einem Joch: Mitte (cx, cz), halbe Weiten a (quer) und b (längs), f = Bogenlinie
function gewoelbe(bau, cx, cz, a, b, f, N = 20) {
  const pos = [], nor = [], e = 1e-3, ab = t => (f(t + e) - f(t - e)) / (2 * e);
  const ecke = (i, j) => [-1 + 2 * i / N, -1 + 2 * j / N];
  const dreieck = (...p) => {
    const uc = (p[0][0] + p[1][0] + p[2][0]) / 3, vc = (p[0][1] + p[1][1] + p[2][1]) / 3, quer = Math.abs(uc) < Math.abs(vc);   // quer: Höhe hängt nur von x ab
    for (const [u, v] of p) {
      pos.push(cx + u * a, f(Math.min(Math.abs(u), Math.abs(v))), cz + v * b);
      const t = quer ? u : v, s = ab(Math.min(0.999, Math.max(e, Math.abs(t)))) * Math.sign(t) / (quer ? a : b), l = Math.hypot(s, 1);
      nor.push(quer ? s / l : 0, -1 / l, quer ? 0 : s / l);
    }
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = ecke(i, j), q = ecke(i + 1, j), r = ecke(i, j + 1), s = ecke(i + 1, j + 1);
    if ((i < N / 2) === (j < N / 2)) { dreieck(p, q, s); dreieck(p, s, r); } else { dreieck(p, q, r); dreieck(q, s, r); }   // Grat immer auf der Diagonale
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  bau.dazu('gewoelbe', g);
}
// Rippe entlang einer Punktfolge, hängt unter der Gewölbefläche
function rippe(bau, punkte, breite, hoehe) { schlauch(bau, 'rippe', punkte, rippenProfil(breite, hoehe), new V3(0, 1, 0)); }
const reihe = (n, fn) => Array.from({ length: n + 1 }, (_, i) => { const t = -1 + 2 * i / n; return fn(Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.7))); });   // zum Bogenfuß hin dichter: dort ist die Krümmung am stärksten

function pfeiler(bau, x, z) {
  const p = M.pfeiler, k = M.h.kapitell, s = Math.sign(x), basis = r => [[r + 0.14, 0], [r + 0.14, 0.06], [r + 0.155, 0.1], [r + 0.14, 0.15], [r + 0.08, 0.17], [r + 0.055, 0.21], [r + 0.07, 0.25], [r + 0.09, 0.28], [r + 0.07, 0.32], [r + 0.01, 0.35]];   // attischer Fuß: Wulst, Kehle, Wulst
  // achteckiger Sockel in zwei Stufen, darauf die Bündel
  for (const [y0, y1, r] of [[0, 0.42, p.sockel], [0.42, 0.9, p.sockel - 0.09]]) { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 8, 1, false, PI / 8).toNonIndexed(); g.computeVertexNormals(); bau.dazu('stein', g, new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z)); }
  bau.drehkoerper('stein', [[p.sockel - 0.09, 0.9], [p.sockel - 0.2, 0.97], [0, 0.97]], x, 0, z, 8);
  bau.drehkoerper('stein', [...basis(p.kern - 0.06).map(([r, y]) => [r, y + 0.97]), [p.kern - 0.05, k - 1.1]], x, 0, z, 28);
  const schaefte = []; for (let q = 0; q < 4; q++) { const w = q * PI / 2; schaefte.push([w, p.abstand, p.vorlage, 1]); for (const d of [-0.46, 0.46]) schaefte.push([w + d, 0.86, 0.1, 0]); }
  for (const [w, ab, r, gross] of schaefte) {
    const vx = x + Math.cos(w) * ab, vz = z - Math.sin(w) * ab, hoch = gross && Math.abs(Math.cos(w) + s) < 0.01;   // die Vorlage zum Mittelschiff läuft als Dienst bis zum Gewölbe
    bau.rohr('stein', [vx, 1.25, vz], [vx, hoch ? M.h.kaempfer - 0.6 : k - (gross ? 0.9 : 0.6), vz], r, r, gross ? 18 : 10);
    bau.drehkoerper('stein', basis(r).map(([a, y]) => [r + (a - r) * (gross ? 1 : 0.6), y + 0.97]), vx, 0, vz, gross ? 18 : 10);
    if (gross) kapitell(bau, vx, k - 0.14, vz, r, r + 0.17, 0.85, 8, 2, 0.5, false); else kapitell(bau, vx, k - 0.14, vz, r, r + 0.08, 0.6, 6, 1, 0, false);
  }
  kapitell(bau, x, k - 0.14, z, p.kern - 0.05, p.kern + 0.22, 1.05, 16, 2, 0.5, false);
  bau.drehkoerper('rippe', [[0.8, -0.2], [1.18, -0.2], [1.23, -0.16], [1.19, -0.12], [1.28, -0.07], [1.33, -0.05], [1.33, 0.02], [0, 0.02]], x, k, z, 8);   // Deckplatte
  // Dienste und Kapitelle am Gewölbeansatz
  const dxs = x - s * p.abstand;
  for (const dz of [-0.3, 0.3]) { bau.rohr('stein', [dxs + s * 0.12, k, z + dz], [dxs + s * 0.12, M.h.kaempfer - 0.4, z + dz], 0.1, 0.1, 10); kapitell(bau, dxs + s * 0.12, M.h.kaempfer, z + dz, 0.1, 0.22, 0.5, 6, 1, 0); }
  for (const y of [M.h.laubband, M.h.triforium]) bau.drehkoerper('rippe', [[0.24, -0.12], [0.31, -0.08], [0.33, 0], [0.31, 0.08], [0.24, 0.12]], dxs, y, z, 16);   // Schaftringe
  kapitell(bau, dxs, M.h.kaempfer, z, 0.24, 0.48, 0.8, 8, 2);
}

export function kircheBauen(bau) {
  for (const k of Object.keys(FENSTER)) delete FENSTER[k];
  const J = M.joch, n = M.joche, L = M.laenge, h = M.h, F = M.fenster, zA = M.apsis.z;
  // Boden und Sperren gegen Licht von oben (von innen nie zu sehen)
  bau.box('boden', 0, -0.5, (1.5 + zA - 8) / 2, 35, 1, 1.5 - (zA - 8));
  bau.box('dach', 0, h.wand + 0.4, -L / 2, 17, 0.8, L + 1);
  for (const s of [-1, 1]) bau.box('dach', s * 12.3, h.seiteWand - 0.4, -L / 2, 8.8, 0.8, L + 2.4);
  bau.dazu('dach', new THREE.CylinderGeometry(8.2, 8.2, 0.8, 28), new THREE.Matrix4().makeTranslation(0, h.wand + 0.4, zA));

  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
    pfeiler(bau, s * M.achse, -i * J);
    const x = s * M.seiteInnen;   // Wandvorlage im Seitenschiff
    for (const [dz, r, vor] of [[0, 0.24, 0.12], [-0.33, 0.11, 0.05], [0.33, 0.11, 0.05]]) { bau.rohr('stein', [x - s * vor, 0, -i * J + dz], [x - s * vor, h.kapitell - 0.5, -i * J + dz], r, r, r > 0.2 ? 18 : 10); bau.drehkoerper('stein', [[r + 0.13, 0.45], [r + 0.13, 0.7], [r + 0.15, 0.75], [r + 0.13, 0.8], [r + 0.05, 0.84], [r + 0.08, 0.9], [r, 0.95]], x - s * vor, 0, -i * J + dz, 14); kapitell(bau, x - s * vor, h.kapitell, -i * J + dz, r, r + 0.16, r > 0.2 ? 0.75 : 0.5, r > 0.2 ? 8 : 6, r > 0.2 ? 2 : 1); }
  }

  for (const s of [-1, 1]) {
    // a -> b so gewählt, dass die Wanddicke nach außen zeigt
    const lauf = (x, z0, z1) => s > 0 ? [[x, z0], [x, z1]] : [[-x, z1], [-x, z0]];
    const jochmitten = Array.from({ length: n }, (_, i) => (i + 0.5) * J);
    // Arkadenwand: je Joch ein Stück mit ausgeschnittenem Spitzbogen
    for (let i = 0; i < n; i++) {
      const f = new THREE.Shape(), b = spitzbogen(J / 2, M.arkade.halb, h.kapitell, h.arkade - h.kapitell, 14).reverse();
      f.moveTo(0, h.kapitell); for (const [u, y] of b) f.lineTo(u, y); f.lineTo(J, h.kapitell); f.lineTo(J, h.laubband); f.lineTo(0, h.laubband); f.closePath();
      const [a] = lauf(M.wandInnen, -i * J, -(i + 1) * J), ex = new V3(0, 0, -s), ey = new V3(0, 1, 0);
      bau.extrudiert('stein', f, M.wandAussen - M.wandInnen, new THREE.Matrix4().makeBasis(ex, ey, new V3().crossVectors(ex, ey)).setPosition(a[0], 0, a[1]));
    }
    // Triforium: Blende mit zweimal drei Bögen je Joch, dahinter ein dunkler Gang mit Rückwand
    wand(bau, 'stein', ...lauf(M.wandInnen, 0, -L), h.laubband, h.triforium, 0.4, jochmitten.flatMap(u => F.trif.mitten.map(d => ({ ...F.trif, u: u + d, offen: true }))));
    bau.box('stein', s * (M.wandAussen - 0.2), (h.laubband + h.triforium) / 2, -L / 2, 0.4, h.triforium - h.laubband, L);
    for (const u of jochmitten) for (const d of [-3.25, -2.25, -1.25, 1.25, 2.25, 3.25]) {   // Säulchen zwischen den Bögen
      const x = s * (M.wandInnen - 0.03), z = -(u + d);
      bau.rohr('rippe', [x, F.trif.y0 + 0.12, z], [x, F.trif.ys - 0.12, z], 0.065, 0.065, 8); bau.box('rippe', x, F.trif.y0 + 0.06, z, 0.2, 0.12, 0.2); bau.box('rippe', x, F.trif.ys - 0.06, z, 0.22, 0.12, 0.22);
    }
    for (let z = -0.25; z > -L; z -= 0.34) blatt(bau, s * (M.wandInnen - 0.26), h.laubband - 0.17, z, s > 0 ? PI : 0, 0.36, 1.1, 0.1);   // Laubband
    // Obergaden
    wand(bau, 'stein', ...lauf(M.wandInnen, 0, -L), h.triforium, h.wand, 1.0, jochmitten.map(u => ({ ...F.ober, u, bild: 3 })));
    bau.box('stein', s * (M.wandInnen + 1.3), h.triforium + 0.15, -L / 2, 0.6, 0.3, L);   // schließt den Gang oben
    // Gesimse: Laubband und Sohlbank der Obergadenfenster
    bau.box('rippe', s * (M.wandInnen - 0.1), h.laubband, -L / 2, 0.3, 0.36, L); bau.box('rippe', s * (M.wandInnen - 0.07), h.triforium, -L / 2, 0.24, 0.24, L);
    // Außenwand des Seitenschiffs mit Steinbank, Ostwand des Seitenschiffs
    wand(bau, 'stein', ...lauf(M.seiteInnen, 0, -L), 0, h.seiteWand, M.seiteDicke, jochmitten.map((u, i) => ({ ...F.seite, u, bild: (i + (s > 0 ? 0 : 1)) % 3 })));
    bau.box('stein', s * (M.seiteInnen - M.bank / 2), M.bankHoehe / 2, -L / 2, M.bank, M.bankHoehe, L);
    const ost = s > 0 ? [[16.5, zA], [M.wandInnen, zA]] : [[-M.wandInnen, zA], [-16.5, zA]];
    wand(bau, 'stein', ...ost, 0, h.seiteWand + 0.8, 1.2, [{ ...F.west, bild: 4, u: s > 0 ? 16.5 - M.seiteMitte : M.seiteMitte - M.wandInnen }]);
    // Gewölbe der Seitenschiffe mit Rippen
    for (let i = 0; i < n; i++) {
      const cz = -(i + 0.5) * J, cx = s * M.seiteMitte, a = M.seiteHalb;
      gewoelbe(bau, cx, cz, a, J / 2, seiteF, 16);
      for (const d of [-1, 1]) rippe(bau, reihe(20, u => [cx + u * a, seiteF(u), cz + d * u * J / 2]), 0.2, 0.26);
    }
    for (let i = 0; i <= n; i++) rippe(bau, reihe(20, u => [s * M.seiteMitte + u * M.seiteHalb, seiteF(u), -i * J]), 0.36, 0.4);
  }

  // Gewölbe des Mittelschiffs: Flächen, Gurtbögen, Kreuzrippen, Schlusssteine
  for (let i = 0; i < n; i++) {
    const cz = -(i + 0.5) * J;
    gewoelbe(bau, 0, cz, M.wandInnen, J / 2, schiffF, 24);
    for (const d of [-1, 1]) rippe(bau, reihe(30, u => [u * M.wandInnen, schiffF(u), cz + d * u * J / 2]), 0.26, 0.34);
    bau.dazu('rippe', new THREE.CylinderGeometry(0.42, 0.3, 0.4, 16), new THREE.Matrix4().makeTranslation(0, h.scheitel - 0.38, cz));
    for (let q = 0; q < 10; q++) { const w = q * PI / 5, g = BLATT.clone(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.25), 2)); bau.dazu('rippe', g, new THREE.Matrix4().makeTranslation(Math.cos(w) * 0.08, h.scheitel - 0.57, cz - Math.sin(w) * 0.08).multiply(new THREE.Matrix4().makeRotationY(w)).multiply(new THREE.Matrix4().makeRotationZ(-PI / 2)).multiply(new THREE.Matrix4().makeScale(0.45, 0.45, 0.4))); } bau.dazu('rippe', new THREE.SphereGeometry(0.13, 8, 6), new THREE.Matrix4().makeTranslation(0, h.scheitel - 0.64, cz));
  }
  for (let i = 0; i <= n; i++) rippe(bau, reihe(30, u => [u * M.wandInnen, schiffF(u), -i * J]), 0.5, 0.55);

  // Westwand mit Rose, zwei Fenstern und geschlossener Tür
  wand(bau, 'stein', [-16.5, 0], [16.5, 0], 0, h.wand + 0.8, 1.5, [{ ...F.rose, u: 16.5 }, { ...F.west, bild: 4, u: 16.5 - M.seiteMitte }, { ...F.west, bild: 4, u: 16.5 + M.seiteMitte }]);
  bau.box('holz', 0, 2.5, -0.06, 3.2, 5, 0.12);
  for (const x of [-1.75, 1.75]) bau.box('rippe', x, 2.6, -0.1, 0.3, 5.2, 0.2);
  for (const [u, y] of [[0, 0]]) { const b = spitzbogen(u, 1.9, 5.2, 2.2, 8); for (let k = 1; k < b.length; k++) bau.stab('rippe', [b[k - 1][0], b[k - 1][1], -0.1], [b[k][0], b[k][1], -0.1], 0.2, 0.3); }
  bau.box('holz', 0, 6.1, -0.05, 3.6, 2.2, 0.1);

  // Chorschluss: sieben Seiten, unten und oben je ein Fenster, dazwischen zwei kleine verglaste Bögen
  const A = M.apsis, seite = 2 * A.radius * Math.sin(PI / 14);
  for (let k = 0; k < A.seiten; k++) {
    wand(bau, 'stein', apsisEcke(k), apsisEcke(k + 1), 0, h.wand, 1.2, [{ ...F.chorUnten, bild: 5 + k % 2, u: seite / 2 }, { ...F.chorOben, bild: 7, u: seite / 2 }, { ...F.chorTrif, bild: 8, u: seite / 2 - 0.5 }, { ...F.chorTrif, bild: 8, u: seite / 2 + 0.5 }]);
    const [x0, z0] = apsisEcke(k), [x1, z1] = apsisEcke(k + 1), w = (k + 0.5) * PI / 7, ein = [-Math.cos(w) * 0.08, Math.sin(w) * 0.08];
    for (const [y, d] of [[h.laubband, 0.3], [h.triforium, 0.22]]) bau.stab('rippe', [x0 + ein[0], y, z0 + ein[1]], [x1 + ein[0], y, z1 + ein[1]], d, d);
  }
  for (let k = 0; k <= A.seiten; k++) {
    const [x, z] = apsisEcke(k), w = k * PI / 7;
    if (k > 0 && k < A.seiten) { bau.rohr('stein', [x, 0, z], [x, h.kaempfer - 0.5, z], 0.16, 0.16, 12); kapitell(bau, x, h.kaempfer, z, 0.16, 0.34, 0.7, 8, 2); }
    if (k > 0 && k < A.seiten) bau.rohr('dach', [x + Math.cos(w) * 0.87, 0, z - Math.sin(w) * 0.87], [x + Math.cos(w) * 0.87, h.wand, z - Math.sin(w) * 0.87], 0.42, 0.42, 8);   // Strebepfeiler-Ersatz: dichtet die Ecken von außen ab
  }
  // Chorgewölbe: Rippen vom Schlussstein zu den Ecken, dazwischen spitze Kappen
  const N = 14, Mh = 5, kappe = t => Math.pow(Math.max(0, 1 - t * t), 0.6);
  for (let k = 0; k < A.seiten; k++) {
    const w = (k + 0.5) * PI / 7, mx = Math.cos(w), mz = -Math.sin(w), tx = -Math.sin(w), tz = -Math.cos(w), pos = [], idx = [];
    for (let i = 0; i <= N; i++) for (let j = -Mh; j <= Mh; j++) {
      const d = A.apothem * i / N, q = j / Mh * d * Math.tan(PI / 14), r = schiffF(i / N);
      pos.push(mx * d + tx * q, r + (h.scheitel - r) * kappe(Math.abs(j) / Mh), zA + mz * d + tz * q);
    }
    const B = 2 * Mh + 1; for (let i = 0; i < N; i++) for (let j = 0; j < B - 1; j++) { const p = i * B + j; idx.push(p, p + 1, p + B, p + 1, p + B + 1, p + B); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); bau.dazu('gewoelbe', g);
  }
  for (let k = 1; k < A.seiten; k++) { const [x, z] = apsisEcke(k); rippe(bau, Array.from({ length: 13 }, (_, i) => [x * i / 12, schiffF(i / 12), zA + (z - zA) * i / 12]), 0.24, 0.32); }
  bau.dazu('rippe', new THREE.CylinderGeometry(0.5, 0.36, 0.45, 16), new THREE.Matrix4().makeTranslation(0, h.scheitel - 0.75, zA));

  // Altarstufen und Altarblock
  const p = M.podest;
  for (let k = 1; k <= p.stufen; k++) { const e = (k - 1) * p.tritt; bau.box('boden', 0, (k - 0.5) * p.stufe, (p.z0 + p.z1) / 2, 2 * (p.x - e), p.stufe, p.z0 - p.z1 - 2 * e); }
  const al = M.altar, oben = p.stufen * p.stufe;
  bau.box('stein', 0, oben + al.h / 2 - 0.05, al.z, al.b - 0.2, al.h - 0.1, al.t - 0.15); bau.box('rippe', 0, oben + al.h - 0.05, al.z, al.b, 0.1, al.t);
  ausstattung(bau);
}

// Kerze mit Flamme; die Flamme leuchtet selbst (Material 'flamme')
function kerze(bau, x, y, z, r, hoch, brennt = true) {
  bau.rohr('wachs', [x, y, z], [x, y + hoch, z], r, r * 0.92, 8);
  if (brennt) bau.dazu('flamme', new THREE.SphereGeometry(1, 6, 5), new THREE.Matrix4().makeTranslation(x, y + hoch + r * 1.9, z).multiply(new THREE.Matrix4().makeScale(r * 0.55, r * 1.7, r * 0.55)));
}
function ausstattung(bau) {
  const b = M.baenke, al = M.altar, oben = M.podest.stufen * M.podest.stufe, rz = zufall(99);
  // Kirchenbänke aus dunklem Holz, Blick nach Osten
  for (const s of [-1, 1]) for (let z = b.z0; z >= b.z1 - 0.01; z -= b.abstand) {
    const cx = s * (b.x0 + b.x1) / 2, br = b.x1 - b.x0;
    bau.box('holz', cx, 0.44, z, br, 0.05, 0.36); bau.box('holz', cx, 0.74, z + 0.21, br, 0.52, 0.04, 0.13); bau.box('holz', cx, 0.97, z + 0.28, br, 0.03, 0.13); bau.box('holz', cx, 0.14, z - 0.42, br, 0.05, 0.16);
    for (const d of [-1, 0, 1]) bau.box('holz', cx + d * (br / 2 - 0.025), d ? 0.49 : 0.22, z + 0.03, 0.05, d ? 0.98 : 0.42, d ? 0.56 : 0.3);
  }
  // Altar: Leinentuch, Kreuz, zwei Leuchter
  bau.box('tuch', 0, oben + al.h + 0.005, al.z, al.b + 0.16, 0.012, al.t + 0.04); for (const s of [-1, 1]) bau.box('tuch', s * (al.b / 2 + 0.085), oben + al.h - 0.2, al.z, 0.012, 0.42, al.t + 0.04);
  bau.box('messing', 0, oben + al.h + 0.03, al.z - 0.25, 0.22, 0.05, 0.14); bau.box('messing', 0, oben + al.h + 0.42, al.z - 0.25, 0.035, 0.75, 0.035); bau.box('messing', 0, oben + al.h + 0.58, al.z - 0.25, 0.34, 0.035, 0.035);
  for (const s of [-1, 1]) { const x = s * 0.75, y = oben + al.h + 0.01, z = al.z - 0.1; bau.drehkoerper('messing', [[0.075, 0], [0.07, 0.02], [0.02, 0.05], [0.016, 0.2], [0.035, 0.22], [0.016, 0.24], [0.016, 0.33], [0.05, 0.35], [0, 0.35]], x, y, z, 12); kerze(bau, x, y + 0.35, z, 0.017, 0.26); }
  // Standleuchter
  for (const [x, z] of M.leuchter) {
    bau.drehkoerper('messing', [[0.2, 0], [0.19, 0.03], [0.06, 0.1], [0.03, 0.16], [0.028, 0.7], [0.06, 0.74], [0.028, 0.78], [0.026, 1.38], [0.11, 1.42], [0.11, 1.44], [0, 1.44]], x, 0, z, 14); kerze(bau, x, 1.44, z, 0.032, 0.5);
  }
  // Opferkerzen: Eisentisch mit drei Reihen kleiner Kerzen, die meisten brennen
  const o = M.opfer; bau.box('eisen', o.x, 0.9, o.z, o.b, 0.03, o.t); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bau.box('eisen', o.x + a * (o.b / 2 - 0.03), 0.45, o.z + c * (o.t / 2 - 0.03), 0.03, 0.9, 0.03);
  bau.box('eisen', o.x, 0.3, o.z, o.b - 0.06, 0.02, 0.02); bau.box('eisen', o.x, 0.955, o.z - o.t / 2 + 0.01, o.b, 0.08, 0.012); bau.box('eisen', o.x, 0.955, o.z + o.t / 2 - 0.01, o.b, 0.08, 0.012);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 13; k++) if (rz() > 0.18) kerze(bau, o.x - o.b / 2 + 0.1 + k * 0.1, 0.915, o.z - 0.14 + r * 0.14, 0.011, 0.05 + rz() * 0.1, rz() > 0.25);
}
