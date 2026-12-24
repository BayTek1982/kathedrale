// Sammelt einfache Körper je Material und fügt sie zu einem Netz zusammen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { zufall } from './masse.js';

// Oberflächen-Koordinaten in Metern. Große Flächen laufen über alle Teile durch, Stäbe und Bretter bekommen die Maserung längs.
const WELT = ['stein', 'gewoelbe', 'boden', 'dach'], GANZ = [];
const weltUV = g => { const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); if (b >= a && b >= c) t.setXY(i, p.getX(i), -p.getZ(i)); else if (a > c) t.setXY(i, -p.getZ(i), p.getY(i)); else t.setXY(i, p.getX(i), p.getY(i)); } };
function kastenUV(g, mat, masse, flansch) {   // vor dem Drehen aufrufen
  const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, f = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const N = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), k = N.indexOf(Math.max(...N)); let [a, b] = [0, 1, 2].filter(q => q !== k); if (masse[a] > masse[b]) [a, b] = [b, a]; if (mat === 'blech' && k !== 2) { a = 2; b = k === 0 ? 1 : 0; }
    t.setXY(i, p.getComponent(i, a) + (mat === 'blech' ? 0.52 : 0), p.getComponent(i, b)); if (k === 1) f[i] = flansch;
  }
  g.userData.flansch = f;
}
const malUV = (g, a, b) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * a, t.getY(i) * b); };

const rund = u => Math.max(0.9, Math.round(u / 0.9) * 0.9);   // Umfang auf ganze Steinlängen, damit die Fugen ringsum aufgehen
const oben = new THREE.Vector3(0, 1, 0);
export class Bau {
  constructor() { this.teile = new Map(); this.rz = zufall(4711); }
  dazu(mat, geo, m) {
    if (m) geo.applyMatrix4(m);
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (WELT.includes(mat) && !geo.userData.rund) weltUV(geo);
    const z = this.rz(), t = new Float32Array(geo.attributes.position.count * 2); for (let i = 0; i < t.length; i += 2) { t[i] = z; t[i + 1] = geo.userData.flansch?.[i / 2] ?? 0; } geo.setAttribute('teil', new THREE.BufferAttribute(t, 2));
    geo.clearGroups();
    if (!this.teile.has(mat)) this.teile.set(mat, []);
    this.teile.get(mat).push(geo); return geo;
  }
  box(mat, x, y, z, bx, by, bz, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    const g = new THREE.BoxGeometry(bx, by, bz); if (!GANZ.includes(mat)) kastenUV(g, mat, [bx, by, bz], 0); return this.dazu(mat, g, m);
  }
  kasten(mat, g, masse, m) { kastenUV(g, mat, masse, 0); return this.dazu(mat, g, m); }
  // Stab von a nach b; breite quer (waagrecht), hoehe in Richtung "nach"
  stab(mat, a, b, breite, hoehe, nach = oben) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = new THREE.Vector3().subVectors(B, A), len = l.length(); l.normalize();
    let q = new THREE.Vector3().crossVectors(nach, l); if (q.lengthSq() < 1e-6) q.set(1, 0, 0); q.normalize();
    const h = new THREE.Vector3().crossVectors(l, q);
    const g = new THREE.BoxGeometry(breite, hoehe, len); kastenUV(g, mat, [breite, hoehe, len], mat === 'eisen' && breite >= 0.13 ? breite : 0);
    return this.dazu(mat, g, new THREE.Matrix4().makeBasis(q, h, l).setPosition(A.add(B).multiplyScalar(0.5)));
  }
  rohr(mat, a, b, r0, r1 = r0, seiten = 14) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = new THREE.Vector3().subVectors(B, A), len = l.length();
    const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(oben, l.normalize()), new THREE.Vector3(1, 1, 1));
    const g = new THREE.CylinderGeometry(r1, r0, len, seiten); malUV(g, rund(Math.PI * (r0 + r1)), len); { const t = g.attributes.uv, y = Math.min(a[1], b[1]); for (let i = 0; i < t.count; i++) t.setY(i, t.getY(i) + y); } g.userData.rund = true; return this.dazu(mat, g, m);
  }
  drehkoerper(mat, punkte, x, y, z, seiten = 20) {
    const g = new THREE.LatheGeometry(punkte.map(p => new THREE.Vector2(p[0], p[1])), seiten), l = [y + punkte[0][1]]; g.userData.rund = true; for (let j = 1; j < punkte.length; j++) l.push(l[j - 1] + Math.hypot(punkte[j][0] - punkte[j - 1][0], punkte[j][1] - punkte[j - 1][1]));
    const um = rund(2 * Math.PI * Math.max(...punkte.map(q => q[0])) * 0.8); for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) * um, l[i % punkte.length]);
    return this.dazu(mat, g, new THREE.Matrix4().makeTranslation(x, y, z));
  }
  viereck(mat, p) {   // vier Ecken gegen den Uhrzeigersinn
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return this.dazu(mat, g);
  }
  // fase > 0: Kanten abgeschrägt (stufen = 1) oder gerundet; die Gesamtdicke bleibt "tiefe", die Löcher sind in der Mitte der Dicke so groß wie gezeichnet
  extrudiert(mat, form, tiefe, m, fase = 0, stufen = 1) {
    if (!fase) return this.dazu(mat, new THREE.ExtrudeGeometry(form, { depth: tiefe, bevelEnabled: false, curveSegments: 14 }), m);
    const g = new THREE.ExtrudeGeometry(form, { depth: tiefe - 2 * fase, bevelEnabled: true, bevelThickness: fase, bevelSize: fase, bevelOffset: -fase, bevelSegments: stufen, curveSegments: 14 }); g.translate(0, 0, fase); return this.dazu(mat, g, m);
  }
  netze(materialien, karten = [], uvs = null, ohne = []) {   // karten: diese Materialien bekommen die Lichtkarten-Koordinaten, in dieser Reihenfolge
    const gruppe = new THREE.Group(), ab = {}; let summe = 0;
    for (const n of karten) { ab[n] = summe; for (const g of this.teile.get(n)) summe += g.index.count; }
    if (uvs && uvs.length !== summe * 2) throw new Error('Das vorberechnete Licht passt nicht mehr zum Bau. Bitte neu rechnen.');
    for (const [name, liste] of this.teile) {
      if (ohne.includes(name)) continue;
      if (!materialien[name]) throw new Error('Material fehlt: ' + name);
      let g = mergeGeometries(liste, false); if (!g) throw new Error('Zusammenfügen misslungen: ' + name);
      if (uvs && name in ab) { g = g.toNonIndexed(); g.setAttribute('uv1', new THREE.BufferAttribute(uvs.slice(ab[name] * 2, (ab[name] + g.attributes.position.count) * 2), 2)); }
      const n = new THREE.Mesh(g, materialien[name]); n.name = name; n.castShadow = !materialien[name].userData.keinSchatten; n.receiveShadow = true; gruppe.add(n);
    }
    return gruppe;
  }
}
