import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const A = window.ASSETS, MAT = window.MATERIALS, L = window.LAYOUT, PANO = window.PANOS;
const $ = id => document.getElementById(id), S = L.S, H = L.H, FL2 = L.FL2, TOP2 = L.FL2 + L.H2, FB = L.FB, H1 = L.H1, yOf = f => f > 0 ? FL2 : f < 0 ? FB : 0; // suterén −1, prízemie 0, poschodie 1
const X = p => (p - 233) / S, Z = p => (p - 310) / S;          // pixely pôdorysu -> metre
const fail = m => { $('msg').textContent = m; $('load').hidden = false; $('load').style.opacity = 1; };
const touch = matchMedia('(pointer:coarse)').matches;

/* ---------- miestnosti: štart [x, z v px pôdorysu, smer pohľadu v stupňoch (0 = sever, 90 = východ)] ---------- */
const ROOMS = [
  { id: 'liv', n: 'Obývačka', a: '20,91 m²', at: [1180, 905, -18] },
  { id: 'kit', n: 'Kuchyňa', a: '20,40 m²', at: [425, 940, 22], py: -105 },
  { id: 'bed', n: 'Spálňa', a: '13,65 m²', at: [1200, 1500, -72] },
  { id: 'zad', n: 'Zádverie', a: '5,04 m²', at: [1462, 1088, 176] },
  { id: 'hall', n: 'Chodba', a: '8,93 m²', at: [1215, 1165, -90] },
  { id: 'bath', n: 'Kúpeľňa a WC', a: '7,8 m²', at: [522, 1556, -26, -.12], py: -60 },
  { id: 'stair', n: 'Schodisko', a: '5,78 m²', at: [882, 1120, -90], py: 78 },
  { id: 'usof', n: 'Izba s posteľou Sofia', a: '19,1 m²', at: [1128, 955, -14], f: 1, py: 72 },
  { id: 'uizb', n: 'Veľká spálňa', a: '20,4 m²', at: [735, 895, -42], f: 1 },
  { id: 'uhal', n: 'Horná chodba', a: '11,6 m²', at: [1265, 1165, -90], f: 1 },
  { id: 'ukup', n: 'Horná kúpeľňa', a: '7,9 m²', at: [600, 1420, -120], f: 1 },
  { id: 'ubed', n: 'Horná spálňa', a: '11,2 m²', at: [1160, 1470, -72], f: 1 },
  { id: 'usat', n: 'Šatník', a: '1,9 m²', at: [1266, 1318, 172], pano: 'ubed', f: 1, py: 60 },
  { id: 'psol', n: 'Spoločenská miestnosť', a: '14,7 m²', at: [690, 725, -38], f: -1, py: -15 },
  { id: 'pkuc', n: 'Letná kuchynka', a: '20,9 m²', at: [880, 540, 150], f: -1, py: 165 },
  { id: 'pkup', n: 'Kúpeľka', a: '2,9 m²', at: [422, 812, -145, -.3], f: -1, py: -140 },
  { id: 'pdie', n: 'Pivnica s náradím', a: '5,0 m²', at: [1478, 1068, 178, -.12], f: -1, py: 180 },
];
const RECT = { 0: { stair: [[283, 1045, 900, 1157], [283, 1157, 545, 1263]], ...Object.fromEntries(Object.entries(L.rooms).map(([k, r]) => [k, [r]])) },
  1: { ...L.rooms2, ubed: [L.rooms2.ubed[0]], usat: [L.rooms2.ubed[1]] }, [-1]: L.rooms3 };
const roomAt = (px, py, f) => {
  const d = k => Math.min(...RECT[f][k].map(r => Math.max(r[0] - px, px - r[2], 0) + Math.max(r[1] - py, py - r[3], 0)));
  return Object.keys(RECT[f]).reduce((b, k) => d(k) < d(b) ? k : b);
};
const floorOf = k => ROOMS.find(r => r.id === k).f || 0;

/* ---------- načítanie s priebehom ---------- */
const boot = Object.keys(A).filter(k => !A[k].lazy), total = boot.reduce((s, k) => s + A[k].size, 0); let got = 0;
async function grab(k) {
  const r = await fetch(A[k].url); if (!r.ok) throw new Error(k);
  if (A[k].lazy || !r.body) { const b = await r.arrayBuffer(); if (!A[k].lazy) got += b.byteLength; return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; got += value.length; $('prog').style.width = Math.min(100, got / total * 100) + '%'; }
  const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o.buffer;
}
async function image(k) {
  const im = new Image(), u = URL.createObjectURL(new Blob([await grab(k)], { type: k.endsWith('png') ? 'image/png' : 'image/jpeg' }));
  im.src = u; await im.decode(); URL.revokeObjectURL(u); return im;
}
async function texture(k, o = {}) {
  const t = new THREE.Texture(await image(k)); t.flipY = false; t.anisotropy = o.lm ? 2 : aniso; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (!o.lm) t.wrapS = t.wrapT = THREE.RepeatWrapping; else { t.channel = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  t.needsUpdate = true; return t;
}

/* ---------- renderer ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { fail('Tento prehliadač nepodporuje 3D (WebGL 2). Skúste aktuálny Chrome, Edge alebo Safari.'); throw e; }
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
// AgX s kontrastom ako pri renderoch v Blenderi
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) { vec3 c = AgXToneMapping( color ); c = pow( c, vec3( 1.0 / 2.2 ) ); float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = mix( vec3( l ), c, 1.04 ); c = clamp( ( c - .5 ) * 1.12 + .515, 0., 1. ); return pow( c, vec3( 2.2 ) ); }`);
renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.19; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .04, 80); camera.rotation.order = 'YXZ';
let maxDpr = touch ? 1.5 : 2;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 82 : 66; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ---------- shader: zapečené svetlo + odlesky premietnuté na steny miestnosti ---------- */
const envChunk = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `
  vec3 wp = clamp( vWP, uB0 + .01, uB1 - .01 ); vec3 ta = ( uB1 - wp ) / reflectVec, tb = ( uB0 - wp ) / reflectVec, tm = max( ta, tb );
  reflectVec = normalize( wp + reflectVec * min( min( tm.x, tm.y ), tm.z ) - uP );
  vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );`);
const mapsChunk = `
#if defined( RE_IndirectDiffuse )
  #ifdef USE_LIGHTMAP
    vec3 lmc = pow( texture2D( lightMap, vLightMapUv ).rgb, vec3( 2.2 ) ) * 6.0;
  #else
    vec3 lmc = vec3( .5 );
  #endif
  irradiance += lmc * PI;
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * clamp( dot( lmc, vec3( .33 ) ) * 2.6 + .06, 0., 1. );
#endif`;
function patch(m, probe) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uB0: { value: probe.b0 }, uB1: { value: probe.b1 }, uP: { value: probe.p } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uB0, uB1, uP;').replace('#include <envmap_physical_pars_fragment>', envChunk).replace('#include <lights_fragment_maps>', mapsChunk);
  };
  m.customProgramCacheKey = () => 'dom'; return m;
}
const equi = `vec2 eq( vec3 d ){ return vec2( atan( d.x, -d.z ) / 6.2831853 + .5, asin( clamp( d.y, -1., 1. ) ) / 3.1415927 + .5 ); }`;
const skyMat = (map, hdr) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: !!hdr, uniforms: { t: { value: map } },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1. ); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 d; uniform sampler2D t; ${equi} void main(){ vec3 c = textureLod( t, eq( normalize( d ) ), 0. ).rgb; ${hdr ? 'gl_FragColor = vec4( pow( c, vec3( 2.2 ) ) * 16., 1. );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n' : 'gl_FragColor = vec4( c, 1. );'} }` });

const probes = {}, flames = [], mirrors = [], clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), H - .02);
const overviewOnly = []; let house;

async function envMap(k, pm) {
  const im = await image('env_' + k + '.jpg'), W = im.width, Hh = im.height, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const s = g.getImageData(0, 0, W, Hh).data, d = new Float32Array(W * Hh * 4);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const a = ((Hh - 1 - y) * W + (x + W / 4) % W) * 4, b = (y * W + x) * 4; for (let j = 0; j < 3; j++) d[b + j] = Math.pow(s[a + j] / 255, 2.2) * 16; d[b + 3] = 1; }
  const t = new THREE.DataTexture(d, W, Hh, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const r = pm.fromEquirectangular(t).texture; t.dispose(); return r;
}

async function load() {
  const tex = {}, jobs = [], lm = {}, env = {}, pm = new THREE.PMREMGenerator(renderer);
  const add = (o, k, f, opt) => jobs.push(texture(f, opt).then(t => o[k] = t));
  for (const f of boot) {
    let m; if ((m = f.match(/^tex_(\w+)_([cnr])\.jpg$/))) add(tex, m[1] + m[2], f, { srgb: m[2] === 'c' });
    else if ((m = f.match(/^lm_(\w+)\.jpg$/))) add(lm, m[1], f, { lm: 1 });
    else if ((m = f.match(/^env_(\w+)\.jpg$/))) jobs.push(envMap(m[1], pm).then(t => env[m[1]] = t));
  }
  add(tex, 'flame', 'flame.jpg'); let sky; jobs.push(image('sky.jpg').then(im => { sky = new THREE.Texture(im); sky.needsUpdate = true; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; }));
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder); let gltf, gup, gub, glo, gdo, gba; jobs.push(grab('house.glb').then(b => gl.parseAsync(b, '')).then(g => gltf = g), grab('upper.glb').then(b => gl.parseAsync(b, '')).then(g => gup = g), grab('zmeny.glb').then(b => gl.parseAsync(b, '')).then(g => gub = g), grab('lower.glb').then(b => gl.parseAsync(b, '')).then(g => glo = g), grab('dopln.glb').then(b => gl.parseAsync(b, '')).then(g => gdo = g), grab('kupelna.glb').then(b => gl.parseAsync(b, '')).then(g => gba = g));
  await Promise.all(jobs); $('msg').textContent = 'Pripravujem miestnosti…'; await new Promise(r => setTimeout(r, 30));
  for (const k in L.rooms) { const r = L.rooms[k]; probes[k] = { b0: new THREE.Vector3(X(r[0]), 0, Z(r[1])), b1: new THREE.Vector3(X(r[2]), H, Z(r[3])), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  for (const k in L.rooms2) { const q = L.rooms2[k], m = (i, f) => f(...q.map(r => r[i])); probes[k] = { b0: new THREE.Vector3(X(m(0, Math.min)), FL2, Z(m(1, Math.min))), b1: new THREE.Vector3(X(m(2, Math.max)), TOP2, Z(m(3, Math.max))), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  for (const k in L.rooms3) { const q = L.rooms3[k], m = (i, f) => f(...q.map(r => r[i])); probes[k] = { b0: new THREE.Vector3(X(m(0, Math.min)), FB, Z(m(1, Math.min))), b1: new THREE.Vector3(X(m(2, Math.max)), FB + H1, Z(m(3, Math.max))), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  probes.pext = { ...probes.psol }; probes.ext = { ...probes.hall }; probes.uext = { ...probes.uhal };
  const cache = {}, whiteT = new THREE.Color();
  function material(name, room) {
    const key = name + '|' + room; if (cache[key]) return cache[key]; const d = MAT[name], pr = probes[room] || probes.hall; let m;
    if (name === 'flame') { m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: tex.flame }, k: { value: 0 }, o: { value: flames.length * 3.7 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float k, o; float n( vec2 p ){ return sin( p.x * 7.1 + o ) * sin( p.y * 5.3 - k * 5. + o ) + .5 * sin( p.x * 17. - k * 3. ) * sin( p.y * 13. - k * 9. + o ); }
        void main(){ float h = 1. - v.y; vec2 q = v; q.x += n( v * 1.3 ) * .055 * h; q.y += ( .07 * sin( k * 6.3 + o + v.x * 9. ) + .05 * sin( k * 11. + o ) ) * h; float a = texture2D( t, clamp( q, .01, .99 ) ).r * smoothstep( 0., .12, v.x ) * smoothstep( 1., .88, v.x );
        vec3 c = mix( vec3( 1., .16, .015 ), vec3( 1., .55, .12 ), smoothstep( .1, .8, a * ( 1.25 - h * .6 ) ) ); gl_FragColor = vec4( c * a * 3.4, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` }); flames.push(m); return m; }
    if (d.e) m = new THREE.MeshBasicMaterial({ color: new THREE.Color(d.c).multiplyScalar(d.e) });
    else if (d.e0) m = new THREE.MeshBasicMaterial({ color: '#33363d' });
    else {
      m = patch(new THREE.MeshStandardMaterial({ color: d.c, roughness: d.r, metalness: d.m || 0, envMap: pr.env, lightMap: lm[room] || null }), pr);
      if (d.t) { m.map = d.t === 'star' || d.t === 'art' || d.t === 'leaf' ? tex[d.t + 'c'] : tex[d.t + 'c']; if (!d.only) { m.normalMap = tex[d.t + 'n']; m.normalScale.set(d.n, d.n); m.roughnessMap = tex[d.t + 'r']; } }
      if (['glass', 'tint', 'frost', 'screen', 'mirror', 'black', 'ring', 'brass', 'chrome', 'beer', 'sklob'].includes(name) || room === 'pext' || room === 'ext' || room === 'uext') m.lightMap = null;
      if (d.a) { m.transparent = true; m.opacity = name === 'glass' ? .1 : name === 'sheer' ? .88 : name === 'sklob' ? .8 : d.a; m.depthWrite = false; }
      if (['sheer', 'drape', 'leaf', 'frost', 'coat', 'glass', 'tint', 'duvet', 'duvetB', 'throw', 'shade'].includes(name)) m.side = THREE.DoubleSide;
    }
    if (name !== 'cap') m.clippingPlanes = topMode;
    return cache[key] = m;
  }
  house = new THREE.Group(); const parts = [gltf.scene, gup.scene, gub.scene, glo.scene, gdo.scene, gba.scene]; house.add(...parts); const list = []; house.traverse(o => o.isMesh && list.push(o));
  for (const o of list) {
    const name = o.material.name.replace(/\.\d+$/, ''), nm = (o.parent && !parts.includes(o.parent) && !/^fx_/.test(o.name) ? o.parent.name : o.name), fx = nm.match(/^fx_[a-zA-Z]+_([a-z]+)/), room = fx ? fx[1] : nm.replace(/_\d+$/, '');
    o.material = material(name, room); o.matrixAutoUpdate = false; o.updateMatrix();
    o.userData.f = room[0] === 'u' ? 1 : room[0] === 'p' ? -1 : 0; o.userData.top = name; if (name === 'cap' && room[0] === 'p') { o.userData.low = 1; o.position.y -= H1 - 1.9; o.updateMatrix(); } // rez suterénom je nižšie, aby bolo vidno do sauny
    if (o.material.transparent) o.renderOrder = name === 'glass' ? 3 : name === 'flame' ? 2 : 1;
    if (name === 'mirror') mirrors.push(o);
  }
  scene.add(house); house.updateMatrixWorld(true);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat(sky, true)); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome); skyDome = dome;
  // skutočné zrkadlá
  for (const o of mirrors) {
    const g = plain(o.geometry).applyMatrix4(o.matrixWorld), n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0).normalize(); g.computeBoundingSphere(); const c = g.boundingSphere.center.clone();
    const h = new THREE.Object3D(); h.position.copy(c); h.lookAt(c.clone().add(n)); h.updateMatrixWorld(true); const pos = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3), v = new THREE.Vector3(), inv = h.matrixWorld.clone().invert();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, 0); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', pos); g2.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2)); g2.setIndex(g.index); g2.computeVertexNormals();
    const r = new Reflector(g2, { textureWidth: touch ? 512 : 1024, textureHeight: touch ? 512 : 1024, clipBias: .002, multisample: touch ? 0 : 4, color: 0x7a7d7c }); r.position.copy(c).addScaledVector(n, .003); r.quaternion.copy(h.quaternion); r.visible = false; r.userData = { c, n }; scene.add(r); o.userData.r = r;
  }
  pm.dispose(); renderer.compile(scene, camera);
}
let skyDome; const topMode = [];
function plain(g) { // rozbalí kvantované atribúty na obyčajné float hodnoty
  const r = new THREE.BufferGeometry(), v = new THREE.Vector3(); r.setIndex(g.index);
  for (const k of ['position', 'normal']) { const a = g.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).toArray(f, i * 3); r.setAttribute(k, new THREE.BufferAttribute(f, 3)); }
  return r;
}

/* ---------- kolízie a výšky podlahy ---------- */
const obs = L.solids.map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), s[4], s[5] > 2.5 ? FL2 : s[5]]).concat(L.solids2.map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), FL2 + s[4], s[5] > 2.5 ? 99 : FL2 + s[5]]), L.solids3.map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), FB + s[4], FB + s[5]]));
const F = (x1, y1, x2, y2, a = 0, b = 2) => obs.push([X(x1), Z(y1), X(x2), Z(y2), a, b]);
[[283, 360, 361, 995], [507, 516, 619, 790], [464, 530, 512, 775], [614, 530, 662, 775], [540, 470, 586, 520], [540, 788, 586, 836], [507, 880, 676, 890, -3, 3], [666, 833, 676, 890, -3, 3], [666, 833, 781, 843, 0, 3],
 [819, 372, 877, 622], [955, 384, 1330, 500], [1204, 500, 1330, 809], [1040, 570, 1150, 715], [1128, 945, 1330, 995], [819, 903, 938, 995],
 [746, 1281, 979, 1535], [684, 1281, 740, 1334], [984, 1281, 1040, 1334], [1255, 1281, 1330, 1606], [916, 1590, 1034, 1606], [1147, 1281, 1152, 1379],
 [283, 1281, 348, 1406], [345, 1281, 551, 1345], [538, 1409, 657, 1468], [383, 1480, 395, 1606], [632, 1468, 657, 1606], [566, 1512, 634, 1561], [401, 1592, 526, 1606], [643, 1281, 648, 1356],
 [853, 1045, 957, 1077], [1160, 1045, 1328, 1052], [538, 1154, 556, 1263, 0, 1.9], [545, 1150, 836, 1162, 0, 2.6], [430, 1150, 545, 1162, 0, 3.75],
 [1547, 1205, 1604, 1381], [1565, 1033, 1604, 1205], [1455, 1033, 1556, 1050], [233, 1045, 296, 1263, 2, 6], [1398, 1376, 1510, 1418]].forEach(a => F(...a));
// poschodie: zábradlie, dvere von, nábytok
[[545, 1150, 805, 1162], [791, 1045, 805, 1162], [1330, 1049, 1380, 1124], [1318, 1140, 1330, 1245], [985, 1045, 1033, 1092],
 [1072, 525, 1338, 757], [1275, 455, 1338, 510], [1275, 737, 1338, 792], [820, 658, 990, 777], [1260, 844, 1338, 995], [820, 500, 870, 627], [819, 351, 957, 428], [890, 430, 940, 490], [1282, 358, 1332, 410], [976, 351, 1180, 372], [1172, 895, 1181, 995],
 [283, 503, 543, 737], [283, 452, 336, 503], [283, 737, 336, 788], [283, 918, 678, 995], [704, 370, 781, 520], [651, 415, 704, 475], [726, 540, 781, 720], [448, 360, 616, 370], [683, 940, 781, 947],
 [283, 1393, 384, 1594], [283, 1296, 360, 1379], [410, 1281, 534, 1340], [607, 1508, 669, 1546], [653, 1468, 669, 1606], [558, 1281, 563, 1381], [540, 1597, 612, 1606],
 [756, 1281, 989, 1535], [694, 1281, 750, 1334], [994, 1281, 1050, 1334], [926, 1590, 1044, 1606], [1091, 1281, 1096, 1381], [1217, 1394, 1224, 1492], [1299, 1281, 1330, 1606], [1240, 1530, 1330, 1606]].forEach(a => F(...a, FL2, FL2 + 2));
// suterén: linka, stôl, dvere, kúpeľka, kachľovec, sauna, výčap
const LOWF = [[819, 879, 935, 995], [932, 880, 978, 995], [978, 917, 1330, 995], [936, 360, 1224, 466], [1018, 503, 1142, 568], [387, 881, 500, 995], [315, 912, 355, 995], [283, 982, 385, 995], [448, 795, 500, 869],
  [566, 806, 614, 854], [644, 360, 781, 603], [373, 366, 433, 568], [283, 370, 322, 562], [436, 377, 478, 555]];
LOWF.push([1380, 1076, 1434, 1328], [1442, 1322, 1604, 1381], [1532, 1160, 1604, 1300], [1586, 1045, 1604, 1140], [1526, 1033, 1586, 1052], [1383, 1334, 1424, 1374]); // pivnica pod zádverím
LOWF.concat([[1430, 995, 1517, 1033], [300, 690, 305, 775], [682, 610, 781, 616], [1330, 597, 1380, 709]]).forEach(a => F(...a, FB, FB + 2));
const steps = L.steps.map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), s[4], s[5]]);
const well = [[507, 890, 781, 995], [676, 833, 781, 890]].map(r => [X(r[0]), Z(r[1]), X(r[2]), Z(r[3])]);
const well2 = L.well2.map(r => [X(r[0]), Z(r[1]), X(r[2]), Z(r[3])]), inside = [X(270), Z(345), X(1345), Z(1610)];
const inR = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3], RAD = .17;
const pl = { x: 0, z: 0, y: 0, eye: 1.65, yaw: 0, pitch: 0, vx: 0, vz: 0 };
function ground(x, z, y) { // výška pod nohami, null = neprejde
  let g = well.some(r => inR(r, x, z)) ? -9 : y < -1 ? FB : 0; if (y > FL2 - .25 && inR(inside, x, z) && !well2.some(r => inR(r, x, z))) return FL2;
  for (const s of steps) if (inR(s, x, z)) { if (s[5] <= y + .24) g = Math.max(g, s[5]); else if (s[4] < y + 1.5) return null; }
  return g < y - .5 ? null : g;
}
function free(x, z, y) {
  for (const o of obs) { if (o[4] > y + 1.55 || o[5] < y + .22) continue; const dx = x - Math.max(o[0], Math.min(x, o[2])), dz = z - Math.max(o[1], Math.min(z, o[3])); if (dx * dx + dz * dz < RAD * RAD) return false; }
  return ground(x, z, y) !== null;
}
function move(dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .05)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) { if (free(pl.x + dx, pl.z, pl.y)) { pl.x += dx; pl.y = ground(pl.x, pl.z, pl.y); } if (free(pl.x, pl.z + dz, pl.y)) { pl.z += dz; pl.y = ground(pl.x, pl.z, pl.y); } }
}

/* ---------- režimy ---------- */
let mode = 'walk', fl = null, cur = '', panoK = '', orbit, panoDome; const look = { yaw: 0, pitch: 0 };
const fade = async f => { const e = $('fade'); e.style.opacity = 1; await new Promise(r => setTimeout(r, 230)); try { await f(); } finally { e.style.opacity = 0; } };
function hint(t, ms = 6000) { const h = $('hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hint.t); hint.t = setTimeout(() => h.style.opacity = 0, ms); }
const HINT = { walk: touch ? 'Krúžkom vľavo chodíte, ťahaním po obraze sa rozhliadate' : 'Kliknite do obrazu a rozhliadajte sa myšou, chodí sa klávesmi W A S D', pano: 'Fotorealistický záber: ťahaním sa rozhliadate, dole vyberiete miestnosť', top: 'Ťahaním otáčate, kolieskom alebo prstami približujete' };
function ui() {
  for (const [b, m] of [['mWalk', 'walk'], ['mPano', 'pano'], ['mTop', 'top']]) $(b).setAttribute('aria-pressed', mode === m);
  $('joy').hidden = mode !== 'walk'; $('map').hidden = mode === 'top'; $('room').hidden = mode === 'top'; $('cross').style.opacity = 0;
}
function setFloor(f) { if (f === fl) return; fl = f; for (const [b, i] of [['fm', -1], ['f0', 0], ['f1', 1]]) $(b).setAttribute('aria-pressed', i === f); for (const b of $('rooms').children) b.hidden = floorOf(b.dataset.k) !== f; $('rooms').scrollLeft = 0; }
function setRoom(k) { if (k === cur) return; cur = k; setFloor(floorOf(k)); const r = ROOMS.find(r => r.id === k); $('room').children[0].textContent = r.n; $('room').children[1].textContent = r.a; for (const b of $('rooms').children) { const on = b.dataset.k === k; b.setAttribute('aria-pressed', on); if (on && b.parentNode.scrollWidth > b.parentNode.clientWidth) b.parentNode.scrollTo({ left: b.offsetLeft - innerWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); } }
function place(k) { const a = ROOMS.find(r => r.id === k).at; pl.x = X(a[0]); pl.z = Z(a[1]); pl.y = yOf(floorOf(k)); pl.eyeY = pl.y; pl.yaw = -a[2] * Math.PI / 180; pl.pitch = a[3] ?? -.06; }
function topView(top) { // rez podlažím: na prízemí sa skryje celé poschodie, na poschodí rez nad prízemím
  clip.constant = (fl > 0 ? TOP2 : fl < 0 ? FB + 1.9 : H) - .02;
  house.traverse(o => { const u = o.userData; if (u.top) o.visible = !top || u.f <= fl && !(u.top === 'ceil' && u.f === fl) && !(u.top === 'cap' && u.f < fl); if (u.low) o.visible = top && fl < 0; });
}
async function goFloor(f) {
  if (f === fl) return; if (mode === 'top') return fade(() => { setRoom(['psol', 'liv', 'uhal'][f + 1]); place(cur); topView(true); camera.position.y += yOf(f) - orbit.target.y; orbit.target.y = yOf(f); orbit.update(); });
  const k = ['psol', 'hall', 'uhal'][f + 1]; if (mode === 'pano') return setMode('pano', k); fade(() => place(k));
}
async function setMode(m, k) {
  if (document.pointerLockElement) document.exitPointerLock();
  await fade(async () => {
    if (m === 'pano') {
      const want = ROOMS.find(r => r.id === (k || cur)), key = want.pano || want.id;
      if (key !== panoK) { const im = await image('pano_' + key + '.jpg'), t = new THREE.Texture(im); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; if (panoDome.material.uniforms.t.value) panoDome.material.uniforms.t.value.dispose(); panoDome.material.uniforms.t.value = t; panoK = key; }
      if (mode !== 'pano') { look.yaw = pl.yaw; look.pitch = 0; } if (k) { look.yaw = -(want.py ?? want.at[2]) * Math.PI / 180; look.pitch = -.05; } setRoom(want.id);
    }
    if (mode === 'pano' && m === 'walk' && cur) { const p = PANO[ROOMS.find(r => r.id === cur).pano || cur]; if (cur === 'stair') place('stair'); else { const y = yOf(floorOf(cur)); if (free(p[0], p[2], y)) { pl.x = p[0]; pl.z = p[2]; pl.y = pl.eyeY = y; } else place(cur); } pl.yaw = look.yaw; pl.pitch = look.pitch; }
    mode = m; const top = m === 'top'; house.visible = m !== 'pano'; skyDome.visible = m === 'walk'; panoDome.visible = m === 'pano'; topMode.length = 0; if (top) topMode.push(clip);
    topView(top); scene.background = top ? new THREE.Color('#d9cfc2') : null; orbit.enabled = top; camera.near = top ? .5 : .04; camera.updateProjectionMatrix();
    if (top) { const y = yOf(fl); camera.position.set(5.6, 12.2 + y, 11.6); orbit.target.set(5.6, y, 5.4); if (innerWidth < innerHeight) camera.position.set(5.6, 22 + y, 16); orbit.update(); }
    ui(); hint(HINT[m], m === 'walk' ? 9000 : 5000);
  });
}

/* ---------- ovládanie ---------- */
const keys = {}, joy = { x: 0, y: 0, id: null }, cv = $('gl');
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (KEY[e.code] && !e.ctrlKey && !e.metaKey) { keys[KEY[e.code]] = 1; if (e.code.startsWith('Arrow') && mode !== 'top') e.preventDefault(); } });
addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
const turn = (dx, dy, k) => { const o = mode === 'pano' ? look : pl; o.yaw -= dx * k; o.pitch = Math.max(-1.45, Math.min(1.45, o.pitch - dy * k)); };
let drag = null, moved = 0;
cv.addEventListener('pointerdown', e => { if (mode === 'top' || document.pointerLockElement) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; moved = 0; try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => { if (document.pointerLockElement === cv) { turn(e.movementX, e.movementY, .0021); return; } if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy); turn(-dx, -dy, e.pointerType === 'mouse' ? .0032 : .0048); drag.x = e.clientX; drag.y = e.clientY; });
const up = e => { if (drag && e.pointerId === drag.id) { if (e.type === 'pointerup' && mode === 'walk' && moved < 5 && e.pointerType === 'mouse') { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => hint('Rozhliadajte sa ťahaním myšou, chodí sa W A S D alebo šípkami')); } catch {} } drag = null; } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === cv; $('cross').style.opacity = on ? .8 : 0; if (on) hint('Esc uvoľní myš', 2500); });
const jy = $('joy'); const jm = e => { const r = jy.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = y / l; $('knob').style.transform = `translate(${joy.x * 34}px,${joy.y * 34}px)`; };
jy.addEventListener('pointerdown', e => { joy.id = e.pointerId; try { jy.setPointerCapture(e.pointerId); } catch {} jm(e); }); jy.addEventListener('pointermove', e => { if (e.pointerId === joy.id) jm(e); });
for (const t of ['pointerup', 'pointercancel']) jy.addEventListener(t, () => { joy.id = null; joy.x = joy.y = 0; $('knob').style.transform = ''; });
$('mWalk').onclick = () => mode !== 'walk' && setMode('walk'); $('mPano').onclick = () => mode !== 'pano' && setMode('pano'); $('mTop').onclick = () => mode !== 'top' && setMode('top'); $('f0').onclick = () => goFloor(0); $('f1').onclick = () => goFloor(1); $('fm').onclick = () => goFloor(-1);
for (const r of ROOMS) { const b = document.createElement('button'); b.textContent = r.n; b.dataset.k = r.id; b.onclick = () => { if (mode === 'pano') setMode('pano', r.id); else if (mode === 'top') { place(r.id); setMode('walk'); } else fade(() => place(r.id)); b.blur(); }; $('rooms').append(b); }

/* ---------- mapka ---------- */
const mp = $('map'), mg = mp.getContext('2d'), MS = 492 / 1476, bgs = [0, 1, -1].reduce((o, i) => (o[i] = mkMap(), o), {});
function mkMap() { const c = document.createElement('canvas'); c.width = 492; c.height = 471; return c; }
const mx = p => (p - 200) * MS, my = p => (p - 280) * MS;
{ const g = bgs[0].getContext('2d'), R = (r, c) => { g.fillStyle = c; g.fillRect(mx(r[0]), my(r[1]), (r[2] - r[0]) * MS, (r[3] - r[1]) * MS); };
  for (const k in L.rooms) R(L.rooms[k], '#fffaf2'); R([233, 310, 1380, 1655], '#fffaf2'); R([1330, 995, 1641, 1418], '#fffaf2');
  g.fillStyle = '#d9c9b4'; for (const r of [[283, 360, 358, 995], [507, 516, 619, 790], [819, 372, 875, 622], [955, 384, 1330, 500], [1204, 500, 1330, 808], [1040, 570, 1150, 715], [1128, 945, 1330, 995], [819, 915, 920, 995], [750, 1283, 975, 1531], [1255, 1281, 1330, 1606], [283, 1281, 345, 1393], [345, 1281, 551, 1343], [538, 1412, 657, 1468], [384, 1480, 394, 1606], [632, 1468, 657, 1606], [568, 1514, 632, 1559], [1549, 1205, 1604, 1381], [1567, 1033, 1604, 1205]]) R(r, '#dccbb5');
  for (const s of L.steps) if (s[2] - s[0] > 20) { g.strokeStyle = '#a88f74'; g.strokeRect(mx(s[0]), my(s[1]), (s[2] - s[0]) * MS, (s[3] - s[1]) * MS); }
  for (const s of L.solids) if (s[4] === 0) R(s, s[5] > 1 ? '#4d382b' : '#a9c7d6'); }
{ const g = bgs[1].getContext('2d'), R = (r, c) => { g.fillStyle = c; g.fillRect(mx(r[0]), my(r[1]), (r[2] - r[0]) * MS, (r[3] - r[1]) * MS); };
  R([1380, 995, 1641, 1418], '#e9e0d2'); R([1380, 1418, 1542, 1655], '#e9e0d2'); R([233, 310, 1380, 1655], '#fffaf2');
  for (const r of [[1077, 527, 1336, 757], [820, 658, 990, 777], [1262, 845, 1338, 995], [820, 502, 869, 627], [820, 352, 957, 427], [285, 507, 541, 733], [285, 920, 676, 995], [704, 370, 781, 520], [728, 543, 781, 717], [283, 1393, 383, 1593], [283, 1296, 358, 1379], [410, 1281, 534, 1339], [760, 1283, 985, 1531], [694, 1283, 750, 1333], [994, 1283, 1050, 1333], [1300, 1281, 1330, 1606], [1240, 1532, 1330, 1606]]) R(r, '#dccbb5');
  g.strokeStyle = '#a88f74'; for (const s of L.steps) if (s[5] > 0) g.strokeRect(mx(s[0]), my(s[1]), (s[2] - s[0]) * MS, (s[3] - s[1]) * MS); R([545, 1150, 805, 1162], '#4d382b'); R([792, 1045, 805, 1162], '#4d382b');
  for (const s of L.solids2) if (s[4] === 0) R(s, s[5] > 1.2 || s[2] - s[0] < 40 ? '#4d382b' : '#a9c7d6'); R([1330, 1049, 1380, 1259], '#a9c7d6'); R([233, 1070, 283, 1238], '#a9c7d6'); }
{ const g = bgs[-1].getContext('2d'), R = (r, c) => { g.fillStyle = c; g.fillRect(mx(r[0]), my(r[1]), (r[2] - r[0]) * MS, (r[3] - r[1]) * MS); };
  R([233, 310, 1380, 1045], '#fffaf2'); R([1380, 995, 1641, 1418], '#fffaf2'); for (const r of LOWF) R(r, '#dccbb5'); g.strokeStyle = '#a88f74'; for (const s of L.steps) if (s[5] < 0 && s[2] - s[0] > 20) g.strokeRect(mx(s[0]), my(s[1]), (s[2] - s[0]) * MS, (s[3] - s[1]) * MS);
  for (const s of L.solids3) if (s[4] === 0) R(s, s[5] > 1.2 ? '#4d382b' : '#a9c7d6'); R([1340, 597, 1370, 709], '#a88f74'); }
function drawMap() {
  mg.clearRect(0, 0, 492, 471); mg.drawImage(bgs[fl] || bgs[0], 0, 0); const k = mode === 'pano' ? PANO[panoK] : null, x = mx((k ? k[0] : pl.x) * S + 233), y = my((k ? k[2] : pl.z) * S + 310), yaw = mode === 'pano' ? look.yaw : pl.yaw;
  mg.save(); mg.translate(x, y); mg.rotate(-yaw); mg.fillStyle = 'rgba(197,110,46,.28)'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 62, -Math.PI / 2 - .6, -Math.PI / 2 + .6); mg.fill(); mg.restore();
  mg.fillStyle = '#c0561f'; mg.strokeStyle = '#fff'; mg.lineWidth = 4; mg.beginPath(); mg.arc(x, y, 11, 0, 7); mg.fill(); mg.stroke();
}
mp.addEventListener('click', e => { const r = mp.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 1476 + 200, py = (e.clientY - r.top) / r.height * 1413 + 280, k = roomAt(px, py, fl), y = yOf(fl); if (mode === 'pano') return setMode('pano', k); fade(() => { const x = X(px), z = Z(py); if (free(x, z, y) && ground(x, z, y) === y) { pl.x = x; pl.z = z; pl.y = pl.eyeY = y; } else { const a = pl.yaw; place(k); if (cur === k) pl.yaw = a; } }); });

/* ---------- slučka ---------- */
let last = performance.now(), time = 0; const v3 = new THREE.Vector3(); let slow = 0, frames = 0;
function tick() {
  const now = performance.now(), dt0 = (now - last) / 1000, dt = Math.min(.05, dt0); last = now; time += dt;
  if (mode === 'walk') {
    const tn = (keys.tr || 0) - (keys.tl || 0); pl.yaw -= tn * dt * 1.9;
    let f = (keys.f || 0) - (keys.b || 0) - joy.y, s = (keys.r || 0) - (keys.l || 0) + joy.x; const l = Math.max(1, Math.hypot(f, s)), sp = (keys.run ? 2.9 : 1.55) / l, a = pl.yaw;
    const tx = (-Math.sin(a) * f + Math.cos(a) * s) * sp, tz = (-Math.cos(a) * f - Math.sin(a) * s) * sp, q = 1 - Math.exp(-dt * 11); pl.vx += (tx - pl.vx) * q; pl.vz += (tz - pl.vz) * q;
    if (Math.hypot(pl.vx, pl.vz) > .01) move(pl.vx * dt, pl.vz * dt);
    pl.eyeY = (pl.eyeY ?? 0) + (pl.y - (pl.eyeY ?? 0)) * (1 - Math.exp(-dt * 9)); camera.position.set(pl.x, pl.eyeY + pl.eye, pl.z); camera.rotation.set(pl.pitch, pl.yaw, 0); setRoom(roomAt(pl.x * S + 233, pl.z * S + 310, pl.y > 2.2 ? 1 : pl.y < -1.2 ? -1 : 0));
  } else if (mode === 'pano') { const tn = (keys.tr || keys.r || 0) - (keys.tl || keys.l || 0); look.yaw -= tn * dt * 1.6; camera.rotation.set(look.pitch, look.yaw, 0); }
  else orbit.update();
  for (const o of mirrors) { const r = o.userData.r; if (!r) continue; const d = v3.copy(camera.position).sub(r.userData.c); const on = mode === 'walk' && d.length() < 6 && d.dot(r.userData.n) > .02; r.visible = on; }
  for (const m of flames) m.uniforms.k.value = time;
  renderer.render(scene, camera); if (mode !== 'top') drawMap();
  if (++frames > 40 && mode === 'walk' && !document.hidden && dt0 < .5) { slow += (dt0 > .034 ? 1 : -1); slow = Math.max(0, slow); if (slow > 45 && maxDpr > 1) { maxDpr = Math.max(1, maxDpr - .35); slow = 0; frames = 0; resize(); } }
}
load().then(() => {
  orbit = new OrbitControls(camera, cv); orbit.enabled = false; orbit.enableDamping = true; orbit.maxPolarAngle = 1.35; orbit.minDistance = 3; orbit.maxDistance = 32;
  panoDome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMat(null, false)); panoDome.frustumCulled = false; panoDome.visible = false; scene.add(panoDome);
  place('liv'); ui(); hint(HINT.walk, 10000); renderer.setAnimationLoop(tick); $('load').style.opacity = 0; setTimeout(() => $('load').hidden = true, 650);
  window.__dom = { pl, place, setMode, goFloor, free, ground, move, renderer, camera, look, get mode() { return mode; } };
}).catch(e => { console.error(e); fail('Dom sa nepodarilo načítať. Skontrolujte pripojenie a otvorte stránku znova.'); });
