// Bildaufbau: Bau -> farbiges Sonnenlicht durch die Glasfenster -> farbige Strahlen im Staub -> Kantenglättung -> Leuchten -> Kamera
import * as THREE from 'three';
import { vorbereiten } from './vorbereiten.js';
import { Fn, pass, mrt, output, velocity, velocityViewZ, vec2, vec3, vec4, float, mix, smoothstep, length, uniform, screenUV, screenCoordinate, time, interleavedGradientNoise, convertToTexture, positionWorld, hash, instanceIndex, uv, sin, cameraPosition } from 'three/tsl';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { strahlen as strahlenBauen } from './strahlen.js';
import { STOFFE, LICHT, LICHTKARTE } from './stoffe.js';
import { lichtLaden, lichtAnlegen, diaAnlegen, zurSonne, indirekt, neutral, weichheit } from './licht.js';
import { M } from './masse.js';
import { Bau } from './bau.js';
import { kircheBauen } from './kirche.js';
import { Laeufer } from './laufen.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { oberflaechen, fotosLaden, bodenSpiegel, spiegelStark, relief } from './oberflaeche.js';
import { Ton } from './ton.js';

const el = id => document.getElementById(id);
const fehler = e => { console.error(e); el('meldung').textContent = 'Fehler: ' + (e.message || e); el('start').classList.remove('aus'); };
addEventListener('error', e => fehler(e.error || e)); addEventListener('unhandledrejection', e => { if (e.reason?.name !== 'SecurityError' && e.reason?.name !== 'WrongDocumentError') fehler(e.reason); });

// Glasbild: eigenes Ornament aus werkzeug/glas.py; dasselbe Bild färbt das Sonnenlicht
const glasBild = await new THREE.TextureLoader().loadAsync('texturen/glas.webp'); glasBild.colorSpace = THREE.SRGBColorSpace; glasBild.wrapS = glasBild.wrapT = THREE.RepeatWrapping; glasBild.anisotropy = 8;
const materialien = {}, glasHell = uniform(1.25);
for (const [name, [farbe, rauheit, metall]] of Object.entries(STOFFE)) materialien[name] = new THREE.MeshStandardNodeMaterial({ color: farbe, roughness: rauheit, metalness: metall });
materialien.glas = new THREE.MeshBasicNodeMaterial({ map: glasBild, side: THREE.DoubleSide }); materialien.glas.userData.keinSchatten = true;   // Glas leuchtet vom Himmel dahinter und lässt die Sonne durch
materialien.flamme = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(9, 4.6, 1.3) }); materialien.flamme.userData.keinSchatten = true;   // Kerzenflammen leuchten selbst
materialien.gewoelbe.side = THREE.DoubleSide; oberflaechen(materialien, await fotosLaden());
for (const m of Object.values(materialien)) m.shadowSide = THREE.DoubleSide;

const renderer = new THREE.WebGPURenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
try { await renderer.init(); } catch (e) { throw new Error('Die Grafikkarte antwortet gerade nicht. Bitte die Seite neu laden (F5) oder den Browser neu starten.', { cause: e }); }
renderer.onDeviceLost = i => { renderer.setAnimationLoop(null); document.exitPointerLock(); fehler(new Error('Die Grafikkarte wurde zurückgesetzt. Bitte die Seite neu laden (F5). ' + (i?.message || ''))); };

const szene = new THREE.Scene(); szene.background = new THREE.Color(0x0b0a09);
const kamera = new THREE.PerspectiveCamera(innerWidth < innerHeight ? 84 : 66, innerWidth / innerHeight, 0.05, 200); kamera.rotation.order = 'YXZ';

const sonne = new THREE.DirectionalLight(new THREE.Color(...LICHT.sonneFarbe), LICHT.sonne), mitte = new THREE.Vector3(0, 20, -17);
sonne.target.position.copy(mitte); sonne.position.copy(mitte).addScaledVector(zurSonne, 80); sonne.castShadow = true; {
  sonne.updateMatrixWorld(); sonne.target.updateMatrixWorld();   // Schattenrahmen aus den Ecken des Baus
  const sicht = new THREE.Matrix4().lookAt(sonne.position, sonne.target.position, new THREE.Vector3(0, 1, 0)).setPosition(sonne.position).invert(), k = new THREE.Box3();
  for (const x of [-17.5, 17.5]) for (const y of [-0.5, 45]) for (const z of [2, -40]) k.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(sicht));
  Object.assign(sonne.shadow.camera, { left: k.min.x, right: k.max.x, bottom: k.min.y, top: k.max.y, near: 10, far: 160 });
}
sonne.shadow.mapSize.setScalar(8192); sonne.shadow.bias = -0.0004; sonne.shadow.normalBias = 0.04;
szene.add(sonne, sonne.target);

// Kerzenschein: kleine warme Lichter ohne Schatten (Altar, Standleuchter, Opferkerzen)
{ const oben = M.podest.stufen * M.podest.stufe + M.altar.h, orte = [...M.leuchter.map(([x, z]) => [x, 2.1, z, 1.6]), [-0.75, oben + 0.75, M.altar.z - 0.1, 0.9], [0.75, oben + 0.75, M.altar.z - 0.1, 0.9], [M.opfer.x, 1.25, M.opfer.z, 3.2]];
  for (const [x, y, z, st] of orte) { const l = new THREE.PointLight(0xffa24a, st, 7, 2); l.position.set(x, y, z); szene.add(l); } }

const licht = await lichtLaden();   // null, solange das Licht noch nicht vorberechnet ist
if (licht) lichtAnlegen(materialien, licht); else szene.add(new THREE.HemisphereLight(LICHT.obenFarbe, LICHT.untenFarbe, LICHT.raum * 0.25));

const t0 = performance.now(), bau = new Bau(); kircheBauen(bau);
const kirche = licht ? bau.netze(materialien, LICHTKARTE, licht.uv) : bau.netze(materialien); szene.add(kirche);
let dreiecke = 0; kirche.traverse(n => { if (n.isMesh) { dreiecke += (n.geometry.index ?? n.geometry.attributes.position).count / 3; n.matrixAutoUpdate = false; } });
sonne.shadow.autoUpdate = false; sonne.shadow.needsUpdate = true;   // nichts bewegt sich: Schatten einmal rechnen
const bauzeit = performance.now() - t0;

// Farbiges Sonnenlicht: Die Sonne nimmt an jedem Ort die Farbe der Scheibe an, durch die ihr Strahl gefallen ist
const dia = diaAnlegen(renderer, sonne, kirche.getObjectByName('glas'), glasBild, kirche.children.filter(n => n.name !== 'glas'));
sonne.colorNode = vec3(...LICHT.sonneFarbe).mul(LICHT.sonne).mul(dia.farbe(positionWorld));
materialien.glas.color.setScalar(glasHell.value); const spiegel = bodenSpiegel(materialien, szene);

// Staub: winzige Teilchen, die nur im Sonnenstrahl aufblitzen (Farbe aus dem Dia), treiben langsam
const staubHell = uniform(1);
{ const zahl = 60000, von = vec3(-15.2, 0.1, -37), weite = vec3(30.4, 24, 37), i = float(instanceIndex), z = k => hash(i.mul(1.37).add(k));
  const ruhe = von.add(vec3(z(1), z(2).mul(z(2)), z(3)).mul(weite)), t = time.mul(0.05);
  const ort = ruhe.add(vec3(sin(t.mul(z(4).add(0.5)).add(z(5).mul(6.3))), sin(t.mul(z(6).add(0.4)).add(z(7).mul(6.3))).mul(0.5), sin(t.mul(z(8).add(0.5)).add(z(9).mul(6.3)))).mul(0.6));
  const funkeln = sin(time.mul(z(10).mul(2.2).add(0.6)).add(z(11).mul(6.3))).mul(0.5).add(0.5).pow(6).mul(2.6).add(0.25), nah = smoothstep(0.25, 1.2, ort.distance(cameraPosition));
  const stoff = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  stoff.positionNode = ort; stoff.scaleNode = z(12).mul(0.007).add(0.005);
  const farbe = dia.farbeGrob(ort, 2).mul(dia.imLicht(ort)).mul(vec3(...LICHT.sonneFarbe)).mul(funkeln).mul(nah).mul(staubHell).toVarying();
  stoff.colorNode = farbe; stoff.opacityNode = smoothstep(0.5, 0.1, uv().sub(0.5).length());
  const staub = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), stoff, zahl); staub.frustumCulled = false; staub.castShadow = staub.receiveShadow = false; staub.name = 'staub'; szene.add(staub); }

const belichtung = uniform(1.3), linse = uniform(1), strahlStaerke = uniform(1.4), pipeline = new THREE.RenderPipeline(renderer);
const grund = pass(szene, kamera); grund.setMRT(mrt({ output, velocity: vec3(velocity, velocityViewZ) })); grund.getTexture('velocity').type = THREE.HalfFloatType;
const tiefe = grund.getTextureNode('depth'), strahlen = strahlenBauen(tiefe, kamera, sonne, dia.textur); strahlen._godraysRenderTarget.texture.type = THREE.HalfFloatType;   // 8 Bit gäben Stufen im Dunst
strahlen.raymarchSteps.value = 36; strahlen.density.value = 7; strahlen.maxDensity.value = 0.85; strahlen.distanceAttenuation.value = 1.2;
const kontakt = ao(tiefe, null, kamera); kontakt.resolutionScale = 0.5; kontakt.radius.value = 0.55; kontakt.samples.value = 8; kontakt.distanceExponent.value = 1.4; kontakt.thickness.value = 0.7;   // dunkle Ecken, Kehlen und Auflagen
const farbig = grund.getTextureNode('output'), helle = farbig.rgb.dot(vec3(0.2126, 0.7152, 0.0722)), schatten = mix(kontakt.getTextureNode().r.mul(0.85).add(0.15), 1, smoothstep(0.8, 3, helle).mul(0.8)), weich = bilateralBlur(strahlen.getTextureNode()).getTextureNode();
const gemischt = convertToTexture(vec4(farbig.rgb.mul(schatten).add(weich.rgb.mul(strahlStaerke)), 1));
const ruhig = convertToTexture(traa(gemischt, tiefe, grund.getTextureNode('velocity'), kamera)), glanz = bloom(ruhig, 0.3, 0.7, 1.5);
pipeline.outputNode = Fn(() => {
  const m = screenUV.sub(0.5), r2 = m.dot(m), k = linse.mul(0.09), o = m.mul(r2.mul(k).add(1).sub(k.mul(0.5))).add(0.5), saum = m.mul(r2).mul(linse.mul(0.004));
  const f = vec3(ruhig.sample(o.add(saum)).r, ruhig.sample(o).g, ruhig.sample(o.sub(saum)).b).add(glanz.sample(o).rgb);
  const rand = mix(0.55, 1, smoothstep(0.92, 0.28, length(m.mul(vec2(1, 1.08))).mul(1.2)));
  return vec4(f.mul(rand).mul(belichtung).mul(interleavedGradientNoise(screenCoordinate.add(time.mul(61))).sub(0.5).mul(0.035).add(1)), 1);
})();

const laeufer = new Laeufer(), tasten = new Set(), ton = new Ton(); let gesperrt = false, messwerte = false, zieht = false, stumm = false, schrittNr = 0, warAmBoden = true;
addEventListener('keydown', e => { if (e.code === 'F3') { messwerte = !messwerte; e.preventDefault(); } if (e.code === 'KeyM') { stumm = !stumm; ton.stumm(stumm); } if (gesperrt && ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); tasten.add(e.code); });
addEventListener('keyup', e => tasten.delete(e.code)); addEventListener('blur', () => tasten.clear());
const spielen = an => { gesperrt = an; zieht = false; tasten.clear(); el('start').classList.toggle('aus', an); if (!an) el('meldung').textContent = 'Pause. Klicken zum Weitergehen.'; };
const drehen = (x, y) => { laeufer.gier -= x; laeufer.nick = Math.max(-1.5, Math.min(1.5, laeufer.nick - y)); };
const gefangen = () => document.pointerLockElement === renderer.domElement;
// Lässt sich die Maus nicht einfangen, geht es trotzdem los: dann mit gedrückter Maustaste umsehen, Esc = Pause
let bereit = false;   // erst nach dem Übersetzen der Grafikprogramme (vorbereiten.js)
el('start').addEventListener('click', async () => { if (!bereit) return; try { ton.start(); } catch (e) { console.warn('Ton geht nicht', e); } try { await renderer.domElement.requestPointerLock(); } catch { /* Ersatz unten */ } setTimeout(() => { if (!gefangen()) spielen(true); }, 150); });
document.addEventListener('pointerlockchange', () => spielen(gefangen()));
addEventListener('keydown', e => { if (e.code === 'Escape' && gesperrt && !gefangen()) spielen(false); });
renderer.domElement.addEventListener('pointerdown', () => { zieht = true; if (gesperrt && !gefangen()) renderer.domElement.requestPointerLock()?.catch?.(() => {}); }); addEventListener('pointerup', () => { zieht = false; });
addEventListener('mousemove', e => { if (!gesperrt || !(gefangen() || zieht)) return; drehen(e.movementX * 0.0021, e.movementY * 0.0021); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.fov = innerWidth < innerHeight ? 84 : 66; kamera.updateProjectionMatrix(); });

const an = (...c) => c.some(k => tasten.has(k)) ? 1 : 0;
let letzte = performance.now(), bilder = 0, seit = letzte, bps = 0;
function bild(jetzt) {
  const dt = Math.min(0.1, Math.max(0, (jetzt - letzte) / 1000)); letzte = jetzt;
  if (gesperrt) laeufer.schritt(dt, { vor: an('KeyW', 'ArrowUp') - an('KeyS', 'ArrowDown'), seite: an('KeyD', 'ArrowRight') - an('KeyA', 'ArrowLeft'), rennen: an('ShiftLeft', 'ShiftRight'), ducken: an('KeyC'), springen: an('Space') });
  { const nr = Math.floor(laeufer.weg / 0.75 + 0.5); if (nr !== schrittNr && laeufer.amBoden) ton.schritt(tasten.has('KeyC') ? 0.35 : an('ShiftLeft', 'ShiftRight') ? 1.25 : 0.8); schrittNr = nr;
    if (laeufer.amBoden && !warAmBoden) ton.schritt(1.6); warAmBoden = laeufer.amBoden; ton.takt(); }
  const g = laeufer.weg * Math.PI / 0.75;
  kamera.position.set(laeufer.x + Math.cos(laeufer.gier) * Math.sin(g) * 0.012, laeufer.y + laeufer.auge + Math.abs(Math.cos(g)) * 0.022 - 0.022, laeufer.z - Math.sin(laeufer.gier) * Math.sin(g) * 0.012);
  kamera.rotation.set(laeufer.nick, laeufer.gier, 0);
  pipeline.render();
  if (++bilder && jetzt - seit > 500) { bps = bilder * 1000 / (jetzt - seit); bilder = 0; seit = jetzt; el('info').style.display = messwerte ? 'block' : 'none'; if (messwerte) el('info').textContent = `${bps.toFixed(0)} Bilder/s   x ${laeufer.x.toFixed(1)}  z ${laeufer.z.toFixed(1)}  Höhe ${laeufer.y.toFixed(2)}   ${laeufer.beruehrt}`; }
}
// Erst alle Grafikprogramme übersetzen und zwei Bilder fertig rechnen lassen, dann freigeben
await vorbereiten(renderer, szene, () => bild(performance.now()), (n, von) => { el('meldung').textContent = `Die Kathedrale wird aufgebaut … ${n} von ${von}`; });
for (let i = 0; i < 2; i++) { renderer._nodes.nodeFrame.update(); bild(performance.now()); await renderer.backend.device?.queue.onSubmittedWorkDone(); }
renderer.setAnimationLoop(bild); bereit = true;
el('meldung').textContent = 'Klicken zum Losgehen';

// Zum Prüfen in der Browser-Konsole: KA.sicht(x, z, gier, nick), KA.stand()
window.KA = { THREE, neutral, spiegel, spiegelStark, kontakt, bild, ton, weichheit, relief, staubHell, pipeline, belichtung, linse, strahlen, strahlStaerke, glanz, indirekt, dia, licht: !!licht, glasHell, laeufer, kamera, szene, renderer, sonne, materialien, ohneMenue: () => el('start').classList.add('aus'),
  sicht: (x, z, gier = 0, nick = 0) => { Object.assign(laeufer, { x, z, gier, nick, y: 0, vx: 0, vz: 0, vy: 0 }); },
  stand: () => ({ bps: +bps.toFixed(1), dreiecke, bauzeit: Math.round(bauzeit), webgpu: !!renderer.backend.isWebGPUBackend, x: laeufer.x, y: laeufer.y, z: laeufer.z, aufrufe: renderer.info.render.drawCalls }) };
