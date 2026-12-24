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
  { id: 'spaj', n: 'Špajza', a: 'pod schodmi', at: [414, 1222, -48, -.12], py: -60 },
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
  { id: 'von', n: 'Ulica', a: 'pred domom', at: [1610, 2330, -24, .1], f: 2, py: -30 },
  { id: 'vst', n: 'Vchod', a: 'za bránkou', at: [1470, 1985, -8, .04], f: 2, py: -8 },
  { id: 'pred', n: 'Predsieň', a: 'schodíky k dverám', at: [1455, 1598, 0, -.05], f: 2, h: -.525, py: 0 },
  { id: 'dvor', n: 'Dvor', a: 'pod viničom', at: [1880, 690, -92, .04], f: 2, py: -80 },
  { id: 'zahr', n: 'Záhrada', a: 'za domom', at: [1500, 60, -140, .1], f: 2, py: 60 },
  { id: 'balk', n: 'Balkón', a: 'na poschodí', at: [1500, 1240, 20, -.05], f: 2, h: FL2 - .02, py: 60 },
];
const RECT = { 0: { stair: [[283, 1045, 900, 1157], [283, 1157, 545, 1263]], ...Object.fromEntries(Object.entries(L.rooms).map(([k, r]) => [k, [r]])) },
  2: { von: [[-1600, 2060, 3400, 3100]], vst: [[1375, 1655, 1770, 2060]], pred: [[1380, 1418, 1537, 1655]], dvor: [[1399, 300, 2300, 1012]], zahr: [[-330, -2100, 214, 2060], [214, 1674, 1370, 2060], [-330, -2100, 2300, 291], [1662, 1012, 2300, 1655], [1770, 1655, 2300, 2060]] },
  1: { ...L.rooms2, ubed: [L.rooms2.ubed[0]], usat: [L.rooms2.ubed[1]] }, [-1]: L.rooms3 };
const roomAt = (px, py, f) => {
  if (f === 2 && pl.out && pl.y > 2) return 'balk';
  if (!f && pl.y < .2 && px < 545 && py > 1045 && py < 1263) return 'spaj';   // špajza je pod podestou, nad ňou sú schody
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
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .04, 160); camera.rotation.order = 'YXZ';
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
  #elif defined( VONKU )
    vec3 nw = inverseTransformDirection( geometryNormal, viewMatrix ); vec3 lmc = mix( vec3( .22, .26, .2 ), vec3( .50, .59, .78 ), nw.y * .5 + .5 ) + vec3( 1.337, 1.257, 1.15 ) * max( dot( nw, vec3( .451, .712, .538 ) ), 0. );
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
const OUTR = ['von', 'ter', 'tyc', 'dal']; let house;   // skupiny exteriéru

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
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder); let gltf, gup, gub, glo, gdo, gba, gvo, gsp, gza; jobs.push(grab('zaclony.glb').then(b => gl.parseAsync(b, '')).then(g => gza = g), grab('spajz.glb').then(b => gl.parseAsync(b, '')).then(g => gsp = g), grab('von.glb').then(b => gl.parseAsync(b, '')).then(g => gvo = g), grab('house.glb').then(b => gl.parseAsync(b, '')).then(g => gltf = g), grab('upper.glb').then(b => gl.parseAsync(b, '')).then(g => gup = g), grab('zmeny.glb').then(b => gl.parseAsync(b, '')).then(g => gub = g), grab('lower.glb').then(b => gl.parseAsync(b, '')).then(g => glo = g), grab('dopln.glb').then(b => gl.parseAsync(b, '')).then(g => gdo = g), grab('kupelna.glb').then(b => gl.parseAsync(b, '')).then(g => gba = g));
  await Promise.all(jobs); $('msg').textContent = 'Pripravujem miestnosti…'; await new Promise(r => setTimeout(r, 30));
  for (const k in L.rooms) { const r = L.rooms[k]; probes[k] = { b0: new THREE.Vector3(X(r[0]), 0, Z(r[1])), b1: new THREE.Vector3(X(r[2]), H, Z(r[3])), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  for (const k in L.rooms2) { const q = L.rooms2[k], m = (i, f) => f(...q.map(r => r[i])); probes[k] = { b0: new THREE.Vector3(X(m(0, Math.min)), FL2, Z(m(1, Math.min))), b1: new THREE.Vector3(X(m(2, Math.max)), TOP2, Z(m(3, Math.max))), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  for (const k in L.rooms3) { const q = L.rooms3[k], m = (i, f) => f(...q.map(r => r[i])); probes[k] = { b0: new THREE.Vector3(X(m(0, Math.min)), FB, Z(m(1, Math.min))), b1: new THREE.Vector3(X(m(2, Math.max)), FB + H1, Z(m(3, Math.max))), p: new THREE.Vector3(...PANO[k]), env: env[k] }; }
  probes.spaj = { b0: new THREE.Vector3(X(283), 0, Z(1045)), b1: new THREE.Vector3(X(545), 1.93, Z(1263)), p: new THREE.Vector3(...PANO.spaj), env: env.spaj };
  probes.spajv = probes.spaj;
  probes.pext = { ...probes.psol }; probes.ext = { ...probes.hall }; probes.uext = { ...probes.uhal };
  for (const k of ['von', 'ter', 'tyc', 'dal']) probes[k] = { b0: new THREE.Vector3(-300, -300, -300), b1: new THREE.Vector3(300, 300, 300), p: new THREE.Vector3(8, 1, 12), env: env.von };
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
      if (['glass', 'tint', 'frost', 'screen', 'mirror', 'black', 'ring', 'brass', 'chrome', 'beer', 'sklob', 'okno', 'mliec', 'tma'].includes(name) || room === 'pext' || room === 'ext' || room === 'uext') m.lightMap = null;
      if (OUTR.includes(room) && !m.lightMap) m.defines.VONKU = '';
      if (d.a) { m.transparent = true; m.opacity = name === 'glass' ? .1 : name === 'sheer' ? .88 : name === 'sklob' ? .8 : d.a; m.depthWrite = false; }
      if (['sheer', 'drape', 'leaf', 'frost', 'coat', 'glass', 'tint', 'duvet', 'duvetB', 'throw', 'shade', 'list', 'salvia', 'buxus', 'vinic'].includes(name)) m.side = THREE.DoubleSide;
    }
    if (name === 'white' && room.startsWith('spaj')) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -40; }   // štítky a lišta tesne pred iným telesom
    if (name !== 'cap') m.clippingPlanes = topMode;
    return cache[key] = m;
  }
  house = new THREE.Group(); const parts = [gltf.scene, gup.scene, gub.scene, glo.scene, gdo.scene, gba.scene, gvo.scene, gsp.scene, gza.scene]; house.add(...parts); const list = []; house.traverse(o => o.isMesh && list.push(o));
  for (const o of list) {
    const name = o.material.name.replace(/\.\d+$/, ''), nm = (o.parent && !parts.includes(o.parent) && !/^fx_/.test(o.name) ? o.parent.name : o.name), fx = nm.match(/^fx_[a-zA-Z]+_([a-z]+)/), room = fx ? fx[1] : nm.replace(/_\d+$/, '');
    o.material = material(name, room); o.matrixAutoUpdate = false; o.updateMatrix();
    o.userData.f = OUTR.includes(room) ? 2 : room[0] === 'u' ? 1 : room[0] === 'p' ? -1 : 0; o.userData.old = /^[up]?ext$/.test(room); o.userData.top = name; if (name === 'cap' && room[0] === 'p') { o.userData.low = 1; o.position.y -= H1 - 1.9; o.updateMatrix(); } // rez suterénom je nižšie, aby bolo vidno do sauny
    if (o.material.transparent) o.renderOrder = name === 'glass' ? 3 : name === 'okno' ? 4 : name === 'flame' ? 2 : 1;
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
 [853, 1045, 957, 1077], [1160, 1045, 1328, 1052], [556, 1166, 632, 1176, 0, 1.9], [284, 1046, 327, 1262, 0, 1.75], [327, 1046, 436, 1088, 0, 1.6], [436, 1046, 545, 1151, 0, 1.3], [444, 1252, 530, 1263, 0, 1.6], [545, 1150, 836, 1162, 0, 2.6], [430, 1150, 545, 1162, 0, 3.75],
 [1547, 1205, 1604, 1381], [1565, 1033, 1604, 1205], [1455, 1033, 1556, 1050], [233, 1045, 296, 1263, 2, 6], [1398, 1376, 1510, 1418]].forEach(a => F(...a));
// poschodie: zábradlie, dvere von, nábytok
[[545, 1150, 805, 1162], [791, 1045, 805, 1162], [1330, 1049, 1380, 1124], [1307, 1126, 1330, 1262], [985, 1045, 1033, 1092],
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
const pl = { x: 0, z: 0, y: 0, eye: 1.65, yaw: 0, pitch: 0, vx: 0, vz: 0, out: false };
// ----- vonku: terén, dlažba a schody, prekážky, prechod dverami (rovnaké čísla ako v src/outside.py) -----
const PX = x => x * S + 233, PY = z => z * S + 310, prof = (P, y) => { if (y >= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (y >= P[i][0]) { const [a, p] = P[i - 1], [b, q] = P[i]; return q + (p - q) * (y - b) / (a - b); } return P[P.length - 1][1]; };
const TW = [[2060, -.68], [1655, -1], [700, -2.5]], TE = [[2060, -.74], [1655, -1.12], [1260, -1.38], [1010, -2.4]];
function ter(px, py) { if (py > 2060) return py < 2215 ? -.64 - .08 * (py - 2066) / 149 : py < 2232 ? -.68 : py < 3000 ? -.82 - .04 * (py - 2230) / 770 : -.7; let k = Math.min(1, Math.max(0, (px - 900) / 420)); k = k * k * (3 - 2 * k); const sq = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t)), o = sq((px - 1150) / 200) * (1 - sq((px - 1460) / 80)) * sq((py - 1700) / 130); return (prof(TW, py) * (1 - k) + prof(TE, py) * k) * (1 - o) - .6 * o; }
const ZP = -.525, BAL = FL2 - .02, SLAB = [[1381, 1657, 1560, 2060, -.565], [1375, 2052, 1566, 2068, -.5], [1381, 2068, 1560, 2215, -.6], [1560, 1680, 1604, 1800, -.74], [1604, 1680, 1650, 1800, -.91], [1539, 1440, 1662, 1679, -1.04], [1662, 1264, 1770, 1800, -1.09], ...[...Array(7)].map((_, i) => [1662, 1264 - (i + 1) * 36, 1770, 1264 - i * 36, -1.09 - .185 * (i + 1)]),
  [1382, 1536, 1527, 1647, ZP], [1382, 1508, 1527, 1537.5, -.35], [1382, 1480, 1527, 1509.5, -.175], [1382, 1419, 1527, 1481.5, 0], [1381, 971, 1669, 1446, BAL], [1381, 1446, 1555, 1679, BAL], [173, 1674, 1380, 1716, -.93]].map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), s[4]]);
const obsOut = [[214, 291, 1399, 1000, -4, 9], [214, 1000, 1381.5, 1674, -4, 2.7], [214, 976, 1399, 1674, 2.75, 9], [1380, 976, 1660, 1420, -4, 2.7], [1537, 1400, 1660, 1437, -4, 2.7], [1516, 1420, 1543, 1656, -3, 2.6], [1381, 1646, 1537, 1657.5, -3, 2.6],
  [1656, 970, 1670, 1447, 2.7, 4], [1402, 970, 1670, 980, 2.7, 4], [1548, 1433, 1670, 1447, 2.7, 4], [1548, 1433, 1560, 1680, 2.7, 4], [1399, 1668, 1560, 1680, 2.7, 4],
  [1580, 325, 1590, 335], [1580, 745, 1590, 755], [1636, 476, 1644, 484], [1636, 856, 1644, 864], [1956, 476, 1964, 484], [1956, 856, 1964, 864], [1684, 324, 1756, 396], [1396, 340, 1462, 560], [1396, 740, 1462, 930], [1561, 1810, 1690, 2060], [-250, 360, 195, 445],
  [-1700, 2020, -320, 2068], [2300, 2020, 3500, 2068], [-320, 2052, 1375, 2068], [1566, 2052, 2300, 2068], [1560, 1870, 1572, 2060], [-328, -2100, -314, 2068], [2294, -2100, 2308, 2068], [-328, -2096, 2308, -2080], [-1700, 2068, -1500, 3200], [3300, 2068, 3500, 3200], [-1700, 3000, 3500, 3200]].map(s => [X(s[0]), Z(s[1]), X(s[2]), Z(s[3]), s[4] ?? -4, s[5] ?? 1.2]);
// dvere: [plocha pred nimi, smer, výška, vonku?, kam x, y, výška, vonku?]
const DOORS = [[[1388, 1655, 1502, 1690], [0, -1], -.565, true, 1452, 1604, ZP, true], [[1388, 1618, 1502, 1650], [0, 1], ZP, true, 1445, 1715, -.565, true], [[1398, 1416, 1510, 1446], [0, -1], 0, true, 1455, 1325, 0, false], [[1398, 1345, 1510, 1380], [0, 1], 0, false, 1455, 1460, 0, true],
  [[1399, 597, 1432, 709], [-1, 0], -2.4, true, 1282, 653, FB, false], [[1298, 597, 1335, 709], [1, 0], FB, false, 1446, 653, null, true], [[1430, 943, 1517, 980], [0, 1], -2.4, true, 1473, 1078, FB, false], [[1430, 1030, 1517, 1066], [0, -1], FB, false, 1492, 915, null, true],
  [[1396, 1049, 1434, 1124], [-1, 0], BAL, true, 1282, 1087, FL2, false], [[1296, 1049, 1335, 1124], [1, 0], FL2, false, 1444, 1087, BAL, true]].map(d => (d[0][d[1][0] < 0 ? 2 : d[1][0] > 0 ? 0 : d[1][1] < 0 ? 3 : 1] -= 12 * (d[1][0] + d[1][1]), d)); // o 10 cm hlbšie, aby reagovali spoľahlivo
function doorAt(vx, vz) { const sp = Math.hypot(vx, vz), px = PX(pl.x), py = PY(pl.z); return sp < .3 ? null : DOORS.find(d => d[3] === pl.out && Math.abs(d[2] - pl.y) < .45 && px > d[0][0] && px < d[0][2] && py > d[0][1] && py < d[0][3] && (vx * d[1][0] + vz * d[1][1]) / sp > .6) || null; }
function pass(d) { pl.x = X(d[4]); pl.z = Z(d[5]); pl.y = pl.eyeY = d[6] ?? ter(d[4], d[5]); pl.out = d[7]; pl.vx = pl.vz = 0; }
function level(px, py) { let g = ter(px, py); for (const s of SLAB) if (s[4] < 2 && inR(s, X(px), Z(py))) g = Math.max(g, s[4]); return g; }
function groundOut(x, z, y) { let g = ter(PX(x), PY(z)); for (const s of SLAB) if (inR(s, x, z)) { if (s[4] <= y + .26) g = Math.max(g, s[4]); else if (s[4] < y + 1.6) return null; } return g < y - .5 ? null : g; }
function ground(x, z, y) { // výška pod nohami, null = neprejde
  if (pl.out) return groundOut(x, z, y);
  let g = well.some(r => inR(r, x, z)) ? -9 : y < -1 ? FB : 0; if (y > FL2 - .25 && inR(inside, x, z) && !well2.some(r => inR(r, x, z))) return FL2;
  for (const s of steps) if (inR(s, x, z)) { if (s[5] <= y + .24) g = Math.max(g, s[5]); else if (s[4] < y + 1.5) return null; }
  return g < y - .5 ? null : g;
}
function free(x, z, y) {
  for (const o of pl.out ? obsOut : obs) { if (o[4] > y + 1.55 || o[5] < y + .22) continue; const dx = x - Math.max(o[0], Math.min(x, o[2])), dz = z - Math.max(o[1], Math.min(z, o[3])); if (dx * dx + dz * dz < RAD * RAD) return false; }
  return ground(x, z, y) !== null;
}
function move(dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .05)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) { if (free(pl.x + dx, pl.z, pl.y)) { pl.x += dx; pl.y = ground(pl.x, pl.z, pl.y); } if (free(pl.x, pl.z + dz, pl.y)) { pl.z += dz; pl.y = ground(pl.x, pl.z, pl.y); } }
}

/* ---------- režimy ---------- */
let mode = 'walk', busy = false, fl = null, cur = '', panoK = '', orbit, panoDome; const look = { yaw: 0, pitch: 0 };
const fade = async f => { const e = $('fade'); e.style.opacity = 1; await new Promise(r => setTimeout(r, 230)); try { await f(); } finally { e.style.opacity = 0; } };
function hint(t, ms = 6000) { const h = $('hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hint.t); hint.t = setTimeout(() => h.style.opacity = 0, ms); }
const HINT = { walk: touch ? 'Krúžkom vľavo chodíte, ťahaním po obraze sa rozhliadate' : 'Kliknite do obrazu a rozhliadajte sa myšou, chodí sa klávesmi W A S D', pano: 'Fotorealistický záber: ťahaním sa rozhliadate, dole vyberiete miestnosť', top: 'Ťahaním otáčate, kolieskom alebo prstami približujete' };
function ui() {
  for (const [b, m] of [['mWalk', 'walk'], ['mPano', 'pano'], ['mTop', 'top']]) $(b).setAttribute('aria-pressed', mode === m);
  $('joy').hidden = mode !== 'walk'; $('map').hidden = mode === 'top'; $('room').hidden = mode === 'top'; $('cross').style.opacity = 0;
}
function setFloor(f) { if (f === fl) return; fl = f; for (const [b, i] of [['fm', -1], ['f0', 0], ['f1', 1], ['fv', 2]]) $(b).setAttribute('aria-pressed', i === f); for (const b of $('rooms').children) b.hidden = floorOf(b.dataset.k) !== f; $('rooms').scrollLeft = 0; }
function setRoom(k) { if (k === cur) return; cur = k; setFloor(floorOf(k)); const r = ROOMS.find(r => r.id === k); $('room').children[0].textContent = r.n; $('room').children[1].textContent = r.a; for (const b of $('rooms').children) { const on = b.dataset.k === k; b.setAttribute('aria-pressed', on); if (on && b.parentNode.scrollWidth > b.parentNode.clientWidth) b.parentNode.scrollTo({ left: b.offsetLeft - innerWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); } }
function sight() { // zvonka sa v oknách odráža obloha, zvnútra je cez ne vidno záhradu
  const o = mode === 'top' ? fl === 2 : pl.out; if (o === sight.o) return; sight.o = o; renderer.toneMappingExposure = o ? 1.02 : 1.19; for (const w of panes) w.visible = o; if (mode !== 'top') { camera.near = o ? .07 : .04; camera.updateProjectionMatrix(); }
}
const panes = [];
function place(k) { const r = ROOMS.find(r => r.id === k), a = r.at; pl.out = r.f === 2; pl.vx = pl.vz = 0; pl.x = X(a[0]); pl.z = Z(a[1]); pl.y = pl.out ? r.h ?? level(a[0], a[1]) : yOf(floorOf(k)); pl.eyeY = pl.y; pl.yaw = -a[2] * Math.PI / 180; pl.pitch = a[3] ?? -.06; }
function topView(top) { // rez podlažím: na prízemí sa skryje celé poschodie, na poschodí rez nad prízemím
  clip.constant = (fl === 2 ? 99 : fl > 0 ? TOP2 : fl < 0 ? FB + 1.9 : H) - .02;
  house.traverse(o => { const u = o.userData; if (u.top) o.visible = top && fl === 2 ? !u.old && u.top !== 'cap' : !top ? !u.old : u.f !== 2 && u.f <= fl && !(u.top === 'ceil' && u.f === fl) && !(u.top === 'cap' && u.f < fl); if (u.low) o.visible = top && fl < 0; }); sight.o = null; sight();
}
function topCam() { // pohľad zhora na podlažie alebo na celý dom zvonka
  const y = yOf(fl), port = innerWidth < innerHeight; skyDome.visible = fl === 2; scene.background = fl === 2 ? null : new THREE.Color('#d9cfc2');
  if (fl === 2) { orbit.target.set(5.6, 1.6, 6); camera.position.set(port ? 25 : 18, port ? 17 : 11.5, port ? 34 : 24.5); } else { orbit.target.set(5.6, y, 5.4); camera.position.set(5.6, (port ? 22 : 12.2) + y, port ? 16 : 11.6); } orbit.update();
}
async function goFloor(f) {
  if (f === fl) return; if (mode === 'top') return fade(() => { setRoom(['psol', 'liv', 'uhal', 'von'][f + 1]); place(cur); topView(true); topCam(); });
  const k = ['psol', 'hall', 'uhal', 'von'][f + 1]; if (mode === 'pano') return setMode('pano', k); fade(() => place(k));
}
async function setMode(m, k) {
  if (document.pointerLockElement) document.exitPointerLock();
  await fade(async () => {
    if (m === 'pano') {
      const want = ROOMS.find(r => r.id === (k || cur)), key = want.pano || want.id;
      if (key !== panoK) { const im = await image('pano_' + key + '.jpg'), t = new THREE.Texture(im); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; if (panoDome.material.uniforms.t.value) panoDome.material.uniforms.t.value.dispose(); panoDome.material.uniforms.t.value = t; panoK = key; }
      if (mode !== 'pano') { look.yaw = pl.yaw; look.pitch = 0; } if (k) { look.yaw = -(want.py ?? want.at[2]) * Math.PI / 180; look.pitch = -.05; } setRoom(want.id);
    }
    if (mode === 'pano' && m === 'walk' && cur) { const p = PANO[ROOMS.find(r => r.id === cur).pano || cur]; if (cur === 'stair' || fl === 2) place(cur); else { pl.out = false; const y = yOf(floorOf(cur)); if (free(p[0], p[2], y)) { pl.x = p[0]; pl.z = p[2]; pl.y = pl.eyeY = y; } else place(cur); } pl.yaw = look.yaw; pl.pitch = look.pitch; }
    mode = m; const top = m === 'top'; house.visible = m !== 'pano'; skyDome.visible = m === 'walk'; panoDome.visible = m === 'pano'; topMode.length = 0; if (top) topMode.push(clip);
    topView(top); scene.background = null; orbit.enabled = top; camera.near = top ? .5 : pl.out ? .07 : .04; camera.updateProjectionMatrix();
    if (top) topCam();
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
$('mWalk').onclick = () => mode !== 'walk' && setMode('walk'); $('mPano').onclick = () => mode !== 'pano' && setMode('pano'); $('mTop').onclick = () => mode !== 'top' && setMode('top'); $('f0').onclick = () => goFloor(0); $('f1').onclick = () => goFloor(1); $('fm').onclick = () => goFloor(-1); $('fv').onclick = () => goFloor(2);
for (const r of ROOMS) { const b = document.createElement('button'); b.textContent = r.n; b.dataset.k = r.id; b.onclick = () => { if (mode === 'pano') setMode('pano', r.id); else if (mode === 'top') { place(r.id); setMode('walk'); } else fade(() => place(r.id)); b.blur(); }; $('rooms').append(b); }

/* ---------- mapka ---------- */
const mp = $('map'), mg = mp.getContext('2d'), MS = 492 / 1476, bgs = [0, 1, -1, 2].reduce((o, i) => (o[i] = mkMap(), o), {});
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
{ const g = bgs[2].getContext('2d'), v = view(2), R = (r, c) => { g.fillStyle = c; g.fillRect((r[0] - v.x) * v.s, (r[1] - v.y) * v.s, (r[2] - r[0]) * v.s, (r[3] - r[1]) * v.s); };
  R([-2000, -2600, 5000, 4000], '#dfe6cc'); R([-320, -2088, 2300, 2060], '#cddab0'); R([-2000, 2230, 4000, 3000], '#c9c5bf'); for (const r of [[1380, 300, 1770, 1012], [1380, 1655, 1560, 2215], [1539, 1440, 1770, 1800], [1662, 1012, 1770, 1264]]) R(r, '#ece6da');
  R([-250, 360, 195, 445], '#8ea566'); R([1640, 480, 1960, 860], '#a9be7c'); R([1561, 1810, 1690, 2052], '#c9826b'); R([1400, 300, 1600, 770], '#b9b2a8'); R([214, 291, 1399, 1674], '#8a6f58'); R([1380, 976, 1660, 1437], '#8a6f58'); R([1380, 1418, 1540, 1655], '#fffaf2');
  g.strokeStyle = '#7a5a48'; g.lineWidth = 2.5; g.strokeRect((-320 - v.x) * v.s, (-2088 - v.y) * v.s, 2620 * v.s, 4148 * v.s); R([1384, 2040, 1558, 2085], '#ece6da'); }
function view(f) { return f === 2 ? { s: 471 / 4660, x: -1440, y: -2250 } : { s: MS, x: 200, y: 280 }; }
function drawMap() { const v = view(fl);
  mg.clearRect(0, 0, 492, 471); mg.drawImage(bgs[fl] || bgs[0], 0, 0); const k = mode === 'pano' ? PANO[panoK] : null, x = Math.min(478, Math.max(14, (PX(k ? k[0] : pl.x) - v.x) * v.s)), y = Math.min(457, Math.max(14, (PY(k ? k[2] : pl.z) - v.y) * v.s)), yaw = mode === 'pano' ? look.yaw : pl.yaw;
  mg.save(); mg.translate(x, y); mg.rotate(-yaw); mg.fillStyle = 'rgba(197,110,46,.28)'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 62, -Math.PI / 2 - .6, -Math.PI / 2 + .6); mg.fill(); mg.restore();
  mg.fillStyle = '#c0561f'; mg.strokeStyle = '#fff'; mg.lineWidth = 4; mg.beginPath(); mg.arc(x, y, 11, 0, 7); mg.fill(); mg.stroke();
}
mp.addEventListener('click', e => { const r = mp.getBoundingClientRect(), v = view(fl), px = (e.clientX - r.left) / r.width * 492 / v.s + v.x, py = (e.clientY - r.top) / r.height * 471 / v.s + v.y; if (fl === 2 && pl.out) pl.y = -1; const k = roomAt(px, py, fl), y = fl === 2 ? level(px, py) : yOf(fl); if (mode === 'pano') return setMode('pano', k); fade(() => { const x = X(px), z = Z(py); if (free(x, z, y) && ground(x, z, y) === y) { pl.x = x; pl.z = z; pl.y = pl.eyeY = y; } else { const a = pl.yaw; place(k); if (cur === k) pl.yaw = a; } }); });

/* ---------- slučka ---------- */
let last = performance.now(), time = 0; const v3 = new THREE.Vector3(); let slow = 0, frames = 0;
function tick() {
  const now = performance.now(), dt0 = (now - last) / 1000, dt = Math.min(.05, dt0); last = now; time += dt;
  if (mode === 'walk') {
    const tn = (keys.tr || 0) - (keys.tl || 0); pl.yaw -= tn * dt * 1.9;
    let f = (keys.f || 0) - (keys.b || 0) - joy.y, s = (keys.r || 0) - (keys.l || 0) + joy.x; const l = Math.max(1, Math.hypot(f, s)), sp = (keys.run ? 2.9 : 1.55) / l, a = pl.yaw;
    const tx = (-Math.sin(a) * f + Math.cos(a) * s) * sp, tz = (-Math.cos(a) * f - Math.sin(a) * s) * sp, q = 1 - Math.exp(-dt * 11); pl.vx += (tx - pl.vx) * q; pl.vz += (tz - pl.vz) * q;
    if (!busy && Math.hypot(pl.vx, pl.vz) > .01) { move(pl.vx * dt, pl.vz * dt); const d = doorAt(pl.vx, pl.vz); if (d) { busy = true; fade(() => pass(d)).finally(() => busy = false); } } sight();
    pl.eyeY = (pl.eyeY ?? 0) + (pl.y - (pl.eyeY ?? 0)) * (1 - Math.exp(-dt * 9)); camera.position.set(pl.x, pl.eyeY + pl.eye, pl.z); camera.rotation.set(pl.pitch, pl.yaw, 0); setRoom(roomAt(pl.x * S + 233, pl.z * S + 310, pl.out ? 2 : pl.y > 2.2 ? 1 : pl.y < -1.2 ? -1 : 0));
  } else if (mode === 'pano') { const tn = (keys.tr || keys.r || 0) - (keys.tl || keys.l || 0); look.yaw -= tn * dt * 1.6; camera.rotation.set(look.pitch, look.yaw, 0); }
  else orbit.update();
  for (const o of mirrors) { const r = o.userData.r; if (!r) continue; const d = v3.copy(camera.position).sub(r.userData.c); const on = mode === 'walk' && d.length() < 6 && d.dot(r.userData.n) > .02; r.visible = on; }
  for (const m of flames) m.uniforms.k.value = time;
  renderer.render(scene, camera); if (mode !== 'top') drawMap();
  if (++frames > 40 && mode === 'walk' && !document.hidden && dt0 < .5) { slow += (dt0 > .034 ? 1 : -1); slow = Math.max(0, slow); if (slow > 45 && maxDpr > 1) { maxDpr = Math.max(1, maxDpr - .35); slow = 0; frames = 0; resize(); } }
}
load().then(() => {
  orbit = new OrbitControls(camera, cv); orbit.enabled = false; orbit.enableDamping = true; orbit.maxPolarAngle = 1.35; orbit.minDistance = 3; orbit.maxDistance = 45;
  panoDome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMat(null, false)); panoDome.frustumCulled = false; panoDome.visible = false; scene.add(panoDome);
  house.traverse(o => { if (o.userData.top === 'okno') panes.push(o); }); place('von'); setRoom('von'); topView(false); ui(); hint(HINT.walk, 9000); setTimeout(() => mode === 'walk' && pl.out && hint('Dnu aj von sa ide cez dvere: stačí do nich vkročiť', 7000), 9500); renderer.setAnimationLoop(tick); $('load').style.opacity = 0; setTimeout(() => $('load').hidden = true, 650);
  window.__dom = { pl, place, setMode, goFloor, free, ground, move, doorAt, pass, level, renderer, camera, look, get mode() { return mode; } };
}).catch(e => { console.error(e); fail('Dom sa nepodarilo načítať. Skontrolujte pripojenie a otvorte stránku znova.'); });
