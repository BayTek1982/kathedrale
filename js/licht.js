// Licht der Kathedrale: vorberechnete Lichtkarte und Lichtgitter (wie beim Bahnhof), dazu das "Dia":
// die Glasfenster aus Sicht der Sonne als Farbbild. Daraus lesen Stein, Boden und Staubstrahlen die Farbe des Sonnenlichts.
import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, float, uniform, texture, texture3D, uv, positionWorld, normalWorld, normalWorldGeometry, select, pow, max, dot, mix, positionView } from 'three/tsl';
import { M } from './masse.js';
import { LICHT, GITTER, LICHTKARTE } from './stoffe.js';

export const zurSonne = new THREE.Vector3(M.sonne.x, M.sonne.y, M.sonne.z).normalize();
export const himmel = Fn(([d]) => {   // genau wie in werkzeug/licht_blender.py
  const hoch = pow(max(d.y, 0), 0.5), s = max(dot(d, vec3(...zurSonne.toArray())), 0);
  return vec3(...LICHT.zenit).mul(hoch).add(vec3(...LICHT.horizont).mul(hoch.oneMinus())).mul(LICHT.himmel).add(vec3(...LICHT.schein).mul(pow(s, 6)).mul(LICHT.scheinStaerke));
});

// Fehlt das vorberechnete Licht (noch nicht gerechnet), kommt null zurück und das Bild nimmt ein gleichmäßiges Ersatzlicht.
export async function lichtLaden() {
  if (location.search.includes('roh')) return null;   // ?roh: Rohbau ohne vorberechnetes Licht ansehen (nach einem Umbau, vor der neuen Rechnung)
  const hol = async n => { const a = await fetch('licht/' + n); if (!a.ok) throw new Error('Licht fehlt: ' + n); return a; };
  let info; try { info = await hol('licht.json').then(a => a.json()); } catch { return null; }
  const [uvs, karte, gitter] = await Promise.all(['karte-uv.bin', 'karte.bin', 'gitter.bin'].map(n => hol(n + '.gz').then(a => new Response(a.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())));
  const k = new THREE.DataTexture(new Uint32Array(karte), info.groesse, info.groesse, THREE.RGBFormat, THREE.UnsignedInt5999Type); k.minFilter = k.magFilter = THREE.LinearFilter; k.channel = 1; k.needsUpdate = true;
  const [nx, ny, nz] = info.gitter.zahl, g = new THREE.Data3DTexture(new Uint16Array(gitter), nx, ny, nz * 6); g.format = THREE.RGBAFormat; g.type = THREE.HalfFloatType; g.minFilter = g.magFilter = THREE.LinearFilter; g.needsUpdate = true;
  return { info, uv: new Float32Array(uvs), karte: k, gitter: g };
}

const PI = Math.PI;
export const indirekt = uniform(1.45), neutral = uniform(0.35);   // neutral: Das zurückgeworfene Licht wird mit jedem Stein bunter; so viel davon wird auf warmes Weiß zurückgeholt
const mild = c => mix(c, vec3(1.05, 1, 0.9).mul(c.dot(vec3(0.2126, 0.7152, 0.0722))), neutral);
const seiten = l => {   // Licht aus sechs Richtungen an diesem Ort, für eine beliebige Blickrichtung n abfragbar
  const [nx, ny, nz] = GITTER.zahl, von = vec3(...GITTER.von), weite = vec3(...GITTER.bis.map((b, i) => b - GITTER.von[i]));
  const p = positionWorld.add(normalWorldGeometry.mul(0.2)).sub(von).div(weite).clamp(0, 1).mul(vec3(nx - 1, ny - 1, nz - 1)).add(0.5).toVar();
  return seite => texture3D(l.gitter, vec3(p.x.div(nx), p.y.div(ny), p.z.add(seite.mul(nz)).div(nz * 6))).level(0).rgb;
};
export const gitterLicht = l => Fn(() => {
  const n = normalWorld, lies = seiten(l), q = n.mul(n);
  const summe = lies(select(n.x.greaterThan(0), float(0), float(1))).mul(q.x).add(lies(select(n.y.greaterThan(0), float(2), float(3))).mul(q.y)).add(lies(select(n.z.greaterThan(0), float(4), float(5))).mul(q.z)).mul(PI).mul(indirekt).toVar(); return mild(summe);
})();
export const karteLicht = l => Fn(() => mild(texture(l.karte, uv(1)).rgb.mul(PI).mul(indirekt)))();
export function lichtAnlegen(materialien, l) {
  for (const [n, m] of Object.entries(materialien)) if (n !== 'glas' && n !== 'flamme') m.lightMapNode = LICHTKARTE.includes(n) ? karteLicht(l) : gitterLicht(l);
}

// Dia: nur die Glasscheiben, mit der Schattenkamera der Sonne aufgenommen. Weiß = kein Glas im Weg.
// Gibt die Textur und eine Funktion zurück, die für einen Ort im Raum die Farbe des Sonnenlichts liefert.
export const weichheit = uniform(0.9);   // Stufe 0,9 von 1 cm je Punkt = rund 2 cm Unschärfe
export function diaAnlegen(renderer, sonne, glasNetz, glasBild, sperren = [], groesse = 6144) {
  sonne.updateMatrixWorld(); sonne.target.updateMatrixWorld(); sonne.shadow.updateMatrices(sonne);
  const kam = sonne.shadow.camera, ziel = new THREE.RenderTarget(groesse, groesse, { depthBuffer: true, type: THREE.HalfFloatType });
  ziel.texture.generateMipmaps = true; ziel.texture.minFilter = THREE.LinearMipmapLinearFilter; ziel.texture.magFilter = THREE.LinearFilter;   // kleinere Stufen = weicheres Bild: Die Sonne ist keine Punktquelle
  const sz = new THREE.Scene(); sz.background = new THREE.Color(1, 1, 1);
  const stoff = new THREE.MeshBasicMaterial({ map: glasBild, side: THREE.DoubleSide }); sz.add(new THREE.Mesh(glasNetz.geometry, stoff));
  const schwarz = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }); for (const n of sperren) sz.add(new THREE.Mesh(n.geometry, schwarz));   // Mauern und Maßwerk: dahinter ist kein Sonnenlicht
  const alt = renderer.getRenderTarget(); renderer.setRenderTarget(ziel); renderer.render(sz, kam); renderer.setRenderTarget(alt);
  // Entfernung von der Sonne zur ersten festen Fläche hinter dem Glas: Alles dahinter liegt im Schatten (für den Staub)
  const tz = new THREE.RenderTarget(2048, 2048, { depthBuffer: true, type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), ts = new THREE.Scene(), tm = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); ts.background = new THREE.Color(1000, 1000, 1000);
  tm.colorNode = vec3(positionView.z.negate()); for (const n of sperren) ts.add(new THREE.Mesh(n.geometry, tm));
  { const a = renderer.getRenderTarget(); renderer.setRenderTarget(tz); renderer.render(ts, kam); renderer.setRenderTarget(a); }
  const sicht = uniform(kam.matrixWorldInverse.clone());
  const m = uniform(new THREE.Matrix4().multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse));
  const farbe = p => { const q = m.mul(vec4(p, 1)); return texture(ziel.texture, vec2(q.x.mul(0.5).add(0.5), q.y.mul(-0.5).add(0.5))).level(weichheit).rgb; };
  const farbeGrob = (p, stufe = 3) => { const q = m.mul(vec4(p, 1)); return texture(ziel.texture, vec2(q.x.mul(0.5).add(0.5), q.y.mul(-0.5).add(0.5))).level(stufe).rgb; };
  const imLicht = p => { const q = m.mul(vec4(p, 1)); return select(sicht.mul(vec4(p, 1)).z.negate().lessThan(texture(tz.texture, vec2(q.x.mul(0.5).add(0.5), q.y.mul(-0.5).add(0.5))).level(0).r.add(0.03)), 1, 0); };
  return { textur: ziel.texture, farbe, farbeGrob, imLicht };
}
