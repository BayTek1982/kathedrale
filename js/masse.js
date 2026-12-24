// Alle Maße der Kathedrale in Metern. Bild, Berührung und Prüfskript rechnen mit denselben Zahlen.
// x: quer (0 = Achse des Mittelschiffs, +x = Süden), y: hoch (0 = Boden), z: längs (0 = Westwand innen, negativ = nach Osten zum Chor)
// Herkunft der Zahlen: PLAN.md. Belegt (Amiens): Mittelschiff 14,60 breit und 42,30 hoch, Seitenschiff 8,65 breit und 19,7 hoch,
// Pfeiler mit Kapitell 13,85, Arkade 18, sieben Chorseiten. Nachempfunden: Joch 7,7, Pfeilerdicke, Triforium, Fenster.
export const M = {
  joch: 7.7, joche: 4, laenge: 30.8,
  achse: 7.3,                 // Pfeilermitte (2 x 7,3 = 14,60)
  wandInnen: 6.5, wandAussen: 8.1,   // Hochschiffwand über den Arkaden
  seiteInnen: 15.3, seiteDicke: 1.2, bank: 0.5, bankHoehe: 0.45,   // Außenwand des Seitenschiffs (Achse 7,3 + 8,65 = 15,95)
  h: { kapitell: 13.85, arkade: 18, laubband: 21.15, triforium: 27, kaempfer: 33, scheitel: 42.3, seiteScheitel: 19.7, wand: 43.5, seiteWand: 21 },
  pfeiler: { kern: 0.8, sockel: 1.25, vorlage: 0.24, abstand: 0.85 },
  arkade: { halb: 2.85 },     // halbe lichte Weite des Arkadenbogens
  fenster: {
    seite: { w: 4.2, y0: 4, ys: 12, h: 3.8 },          // Seitenschiff
    ober: { w: 5.4, y0: 27.6, ys: 35, h: 4.9 },         // Obergaden
    trif: { w: 0.75, y0: 21.7, ys: 24.7, h: 0.9, mitten: [-2.75, -1.75, -0.75, 0.75, 1.75, 2.75] },   // zweimal drei Bögen je Joch
    chorUnten: { w: 1.9, y0: 5, ys: 15, h: 1.9 }, chorOben: { w: 1.9, y0: 27.6, ys: 36.5, h: 2 }, chorTrif: { w: 0.6, y0: 21.7, ys: 24.9, h: 0.7 },
    rose: { y: 33, r: 5.2 }, west: { w: 3.6, y0: 5, ys: 11.5, h: 3.4 },
  },
  apsis: { seiten: 7, radius: 6.5, z: -30.8 },
  podest: { x: 2.8, z0: -32.2, z1: -36.0, stufe: 0.16, tritt: 0.4, stufen: 3 },
  altar: { z: -34.3, b: 2.2, t: 0.9, h: 1.0 },
  baenke: { x0: 1.2, x1: 4.6, z0: -9.6, z1: -25.6, abstand: 1.0 },   // Kirchenbänke beiderseits des Mittelgangs
  leuchter: [[3.5, -32.7], [-3.5, -32.7], [3.4, -34.2], [-3.4, -34.2]],   // Standleuchter um den Altar
  opfer: { x: -13.4, z: -29.4, b: 1.4, t: 0.5 },   // Opferkerzen-Tisch im Nordseitenschiff
  sonne: { x: 0.75, y: 0.6, z: -0.3 },   // Richtung ZUR Sonne: Südosten, Vormittag
  start: { x: 0, z: -2.5, gier: 0, nick: 0.12 },
  auge: 1.7, augeGeduckt: 1.0, radius: 0.3,
};
M.seiteMitte = (M.wandAussen + M.seiteInnen) / 2; M.seiteHalb = (M.seiteInnen - M.wandAussen) / 2;
M.apsis.apothem = M.apsis.radius * Math.cos(Math.PI / 14);
export const apsisEcke = k => [M.apsis.radius * Math.cos(k * Math.PI / 7), M.apsis.z - M.apsis.radius * Math.sin(k * Math.PI / 7)];

// Spitzbogen-Linie eines Gewölbes: t = 0 Scheitel, t = 1 Kämpfer; a = halbe Spannweite
export function bogenF(a, fuss, scheitel) {
  const h = scheitel - fuss, c = (h * h - a * a) / (2 * a), R = a + c;
  return t => fuss + Math.sqrt(Math.max(0, R * R - (Math.min(1, Math.abs(t)) * a + c) ** 2));
}
export const schiffF = bogenF(M.wandInnen, M.h.kaempfer, M.h.scheitel), seiteF = bogenF(M.seiteHalb, M.h.kapitell, M.h.seiteScheitel);

export function bodenhoehe(x, z) {
  const p = M.podest;
  for (let k = p.stufen; k >= 1; k--) { const e = (k - 1) * p.tritt; if (Math.abs(x) <= p.x - e && z <= p.z0 - e && z >= p.z1 + e) return k * p.stufe; }
  return 0;
}

export function hindernisse() {
  const l = [];
  const kreis = (name, x, z, r, y0, y1) => l.push({ name, typ: 'kreis', x, z, r, y0, y1 });
  const kasten = (name, x0, x1, z0, z1, y0, y1) => l.push({ name, typ: 'kasten', x0, x1, z0, z1, y0, y1 });
  for (let i = 0; i <= M.joche; i++) for (const s of [-1, 1]) kreis('Pfeiler', s * M.achse, -i * M.joch, M.pfeiler.sockel, -1, 14);
  for (const s of [-1, 1]) kasten('Ostwand', s > 0 ? M.wandInnen : -30, s > 0 ? 30 : -M.wandInnen, M.apsis.z - 12, M.apsis.z, -1, 50);
  const b = M.baenke; for (const s of [-1, 1]) kasten('Bänke', Math.min(s * b.x0, s * b.x1) - 0.05, Math.max(s * b.x0, s * b.x1) + 0.05, b.z1 - 0.45, b.z0 + 0.45, -1, 1.1);
  for (const [x, z] of M.leuchter) kreis('Leuchter', x, z, 0.24, -1, 2); { const o = M.opfer; kasten('Kerzentisch', o.x - o.b / 2, o.x + o.b / 2, o.z - o.t / 2, o.z + o.t / 2, -1, 1.3); }
  const a = M.altar; kasten('Altar', -a.b / 2, a.b / 2, a.z - a.t / 2, a.z + a.t / 2, 0, 2);
  return l;
}
// Außenwände: Seitenschiff mit Steinbank, Westwand, Chorrund (als Kreis)
export function grenzen(l) {
  const r = M.radius, gx = M.seiteInnen - M.bank - r; let b = '';
  if (l.x < -gx) { l.x = -gx; b = 'Wand'; } if (l.x > gx) { l.x = gx; b = 'Wand'; }
  if (l.z > -r) { l.z = -r; b = 'Westwand'; }
  if (l.z < M.apsis.z) { const dz = l.z - M.apsis.z, d = Math.hypot(l.x, dz), g = M.apsis.apothem - r; if (d > g) { l.x *= g / d; l.z = M.apsis.z + dz * g / d; b = 'Chorwand'; } }
  return b;
}

export function zufall(saat) {
  let a = saat >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
