// El transito del centro: autos, omnibus y tranvias que siguen su carril, respetan los turnos del cruce y frenan si hay alguien adelante.
import * as T from './lib/three.module.js';
import { U, matAuto, matAutoSombra, matBajoAuto } from './luces.js';

const lerp = (a, b, k) => a + (b - a) * k, lim = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2, giro = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const PASO = .5, VEL = { tranvia: 4.6, tranvia57: 5.4, omnibus: 6.6, auto: 7.6 }, TURNO = 11, LIBRE = 3.5;      // metros por segundo; segundos de paso libre y de despeje

export function crear(info, B, esc, escS, basura, pano) {
  const N = info.altos.length, rutas = info.rutas.map(q => {
    const V = new Float32Array(B, q.via, q.n * 2), S = new Uint8Array(B, q.sol, q.n * N), t = new T.DataTexture(S, N, q.n, T.RedFormat); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; basura.push(t);
    return { V, n: q.n, L: (q.n - 1) * PASO, turno: q.turno, sol: t, autos: [] };
  });
  if (info.parados) { const t = new T.DataTexture(new Uint8Array(N * 2).fill(255), N, 2, T.RedFormat); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; basura.push(t); rutas.push({ V: new Float32Array([1e5, 0, 1e5 + PASO, 0]), n: 2, L: PASO, turno: 0, sol: t, autos: [] }); }          // sin transito: solo autos estacionados, para manejar
  const cx = info.cruce[0], cy = info.cruce[1], alto = new T.Vector2(info.altos[0], info.altos[N - 1]), turnos = Math.max(...rutas.map(r => r.turno)) + 1;
  for (const r of rutas) { r.alto = -1; for (let i = 0; i < r.n; i++) if (Math.abs(r.V[i * 2] - cx) < 6.4 && Math.abs(r.V[i * 2 + 1] - cy) < 6.4) { r.alto = i * PASO; break; } r.sale = r.alto; if (r.alto >= 0) for (let i = Math.round(r.alto / PASO); i < r.n; i++) if (Math.abs(r.V[i * 2] - cx) < 6.4 && Math.abs(r.V[i * 2 + 1] - cy) < 6.4) r.sale = i * PASO; else break; }
  const plano = new T.PlaneGeometry(2, 2); basura.push(plano);
  const autos = [], suma = (q, r, s0, g) => {
    const i = autos.length, ru = Array.from({ length: 4 }, (_, k) => new T.Vector2(...(q.ruedas[k] || [0, 1]))), u = { lugar: { value: new T.Vector4() }, cuesta: { value: new T.Vector2() }, rumbo: { value: 0 }, giro: { value: 0 }, dobla: { value: 0 }, eje: { value: Math.max(-q.lo[1], q.hi[1]) - .22 }, vivo: { value: 0 }, ruedas: { value: ru }, asoma: { value: 1 }, velo: { value: 1 } };
    const m = matAuto(u, { solRuta: r.sol, tope: new T.Vector2(info.ma, info.ms), alto, largo: r.n * PASO, pano, vid: new T.Vector4(...g.userData.vidrio, i * .37, Math.max(-q.lo[1], q.hi[1])) }), ms = matAutoSombra(u), mb = matBajoAuto(u, new T.Vector4(q.lo[0], q.lo[1], q.hi[0], q.hi[1])), malla = new T.Mesh(g, m), som = new T.Mesh(g, ms), bajo = new T.Mesh(plano, mb); malla.renderOrder = 5.6; bajo.renderOrder = 4; for (const k of [malla, som, bajo]) k.frustumCulled = false; esc.add(bajo, malla); escS.add(som); basura.push(m, ms, mb);
    const a = { i, r, u, m, malla, som, bajo, dobla: 0, libre: false, llamado: 0, L: q.hi[0] - q.lo[0], W: Math.max(-q.lo[1], q.hi[1]), z: q.z, s: s0, v: 0, vmax: (VEL[q.clase] || 7) * (.92 + .16 * ((i * .618) % 1)), rod: 0, espera: 0, x: 0, y: 0, a: null, clase: q.clase }; a.v = a.vmax * .6; r.autos.push(a); autos.push(a); situar(a); return a;
  };
  const geos = info.autos.map(q => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array(B, q.pos, q.n * 4), 4), 3, 0)); g.setAttribute('rueda', new T.InterleavedBufferAttribute(g.attributes.position.data, 1, 3)); g.setAttribute('cielo', new T.BufferAttribute(new Uint8Array(B, q.a, q.n * 4), 4, true)); g.setAttribute('sol', new T.BufferAttribute(new Uint8Array(B, q.s, q.n * 4), 4, true)); if (q.nor !== undefined) { g.setAttribute('nor', new T.BufferAttribute(new Int8Array(B, q.nor, q.n * 4), 4, true)); g.setAttribute('liso', new T.BufferAttribute(alisar(g), 4, true)); }
    const C = g.attributes.cielo.array, Z = g.attributes.position.data.array; let z0 = 1e9, z1 = -1e9; for (let i = 0; i < q.n; i++) if (C[i * 4 + 3] === 255) { z0 = Math.min(z0, Z[i * 4 + 2]); z1 = Math.max(z1, Z[i * 4 + 2]); } g.userData.vidrio = z1 > z0 ? [Math.max(z0, z1 - 1.15), z1] : [1, 1.4];          // entre que alturas van los vidrios
    g.setIndex(new T.BufferAttribute(new Uint32Array(B, q.ind, q.t), 1)); basura.push(g); return g;
  });
  if (info.parados) { for (const p of info.parados) { const a = suma(info.autos[p.modelo], rutas[0], 0, geos[p.modelo]); Object.assign(a, { x: p.x, y: p.y, z: p.z, a: p.a, v: 0, s: 0, libre: true, fuerza: .85, sube: p.sube || 0 }); a.u.vivo.value = a.fuerza; mostrar(a); } return { rutas, autos, turnos, t: 0, cx, cy, quieto: true }; }
  info.autos.forEach((q, i) => suma(q, rutas[q.ruta], q.s0, geos[i]));
  // los mismos modelos, repetidos en los huecos de cada recorrido (solo donde miran para el lado en que se les midio la luz)
  const cada = info.autos.some(q => q.clase === 'omnibus') ? 30 : 48, rumbo = (r, s) => Math.atan2(...vuelta(r, s)), P = info.autos.map((q, i) => ({ q, i, a: rumbo(rutas[q.ruta], q.s0), usos: 1 })).filter(p => p.q.clase === 'auto');
  for (const r of rutas) for (let s = 9; s < r.L - 9; s += 6) {
    if (r.alto >= 0 && s > r.alto - 5 && s < r.sale + 5 || r.autos.some(b => Math.abs(b.s - s) < cada)) continue; const [x, y] = punto(r, s); if (autos.some(b => Math.hypot(b.x - x, b.y - y) < b.L / 2 + 7)) continue;
    const a = rumbo(r, s), p = P.filter(p => Math.abs(giro(p.a - a)) < .9).sort((u, v) => u.usos + (rutas[u.q.ruta] === r ? .5 : 0) - v.usos - (rutas[v.q.ruta] === r ? .5 : 0))[0]; if (p) { p.usos++; suma(p.q, r, s, geos[p.i]); }
  }
  return { rutas, autos, turnos, t: 0, cx, cy };
}
function punto(r, s) { const k = lim(s / PASO, 0, r.n - 1.001), i = Math.floor(k), w = k - i, V = r.V; return [lerp(V[i * 2], V[i * 2 + 2], w), lerp(V[i * 2 + 1], V[i * 2 + 3], w)]; }
function situar(a) { const e = a.L * .3, p = punto(a.r, a.s - e), q = punto(a.r, a.s + e); a.x = (p[0] + q[0]) / 2; a.y = (p[1] + q[1]) / 2; a.a = Math.atan2(q[1] - p[1], q[0] - p[0]); }      // apoyado en sus dos ejes: los largos doblan bien
function adelante(a, x, y, ancho, hasta) {                    // a cuantos metros de camino esta algo que ocupa el carril; Infinity si no molesta
  if (Math.hypot(x - a.x, y - a.y) > hasta + a.L) return Infinity; const V = a.r.V, i0 = Math.max(0, Math.floor(a.s / PASO)), i1 = Math.min(a.r.n - 1, i0 + Math.ceil((hasta + a.L / 2) / PASO)); let m = 1e9, k = -1; for (let i = i0; i <= i1; i += 2) { const d = Math.hypot(V[i * 2] - x, V[i * 2 + 1] - y); if (d < m) { m = d; k = i; } } return k > i0 && m < a.W + ancho ? k * PASO - a.s : Infinity;
}
export function andar(Tr, dt, gente) {
  Tr.t += dt; for (const a of Tr.autos) if (a.libre && a !== Tr.manejado) volver(Tr, a, gente[0]); const ciclo = Tr.turnos * (TURNO + LIBRE), f = Tr.t % ciclo, turno = Math.floor(f / (TURNO + LIBRE)), pasa = f - turno * (TURNO + LIBRE) < TURNO;
  for (const a of Tr.autos) {
    if (a.libre) { mostrar(a); continue; } const r = a.r; let hueco = 60, freno = false; if (a.llamado > Tr.t) { hueco = 0; freno = true; } if (r.alto >= 0) { const d = r.alto - a.L / 2 - .8 - a.s; if (d > -1.2 && !(pasa && turno === r.turno)) hueco = Math.min(hueco, d); }
    for (const p of gente) { const d = adelante(a, p.x, p.y, .55, 12); if (d < 1e8) { hueco = Math.min(hueco, d - a.L / 2 - 1.5); freno = true; } }
    for (const b of Tr.autos) if (b !== a && (a.espera < 7 || b.libre)) { const cr = Math.abs(Math.sin(b.a - a.a)), d = adelante(a, b.x, b.y, b.libre ? cr * b.L * .5 + b.W + .15 : b.W * .8 + .1, 22); if (d < 1e8) { const de = b.r === r || Math.cos(b.a - a.a) > .5; if (de || b.i < a.i || b.v > .5) hueco = Math.min(hueco, d - a.L / 2 - (de ? b.L / 2 : b.W) - 1.7); } }
    const curva = Math.abs(giro(Math.atan2(...vuelta(r, a.s + 3)) - Math.atan2(...vuelta(r, a.s)))) > .12 ? 3.4 : 99, meta = Math.min(a.vmax, curva, Math.sqrt(2 * 2.2 * Math.max(0, hueco)));
    a.v = meta > a.v ? Math.min(meta, a.v + 1.5 * dt) : Math.max(meta, a.v - (hueco < 1 ? 14 : 5) * dt); if (a.v < .02) a.v = 0; a.espera = a.v < .1 && !freno && hueco < 1 && (r.alto < 0 || a.s > r.alto) ? a.espera + dt : a.v > 1 ? 0 : a.espera; a.s += a.v * dt; a.rod = (a.rod + a.v * dt) % 1e4;
    const M = Tr.manejado; a.trabado = M && a.v < .1 && Math.abs(M.v) < 1.5 && !(a.llamado > Tr.t) && costado(a, M.x, M.y) < M.L / 2 + 1.2 ? (a.trabado || 0) + dt : 0; a.ido = lim((a.ido || 0) + (a.trabado > 2.2 || a.ido > .5 ? dt * 1.6 : -dt * 2), 0, 1); if (a.ido === 1) { a.ido = a.trabado = 0; a.s = r.L; }          // quien queda trabado contra el auto del viajero se desvanece y vuelve a entrar por el principio
    if (a.s > r.L - 1) { const otro = Math.min(...r.autos.map(b => b === a ? 1e9 : b.s - b.L / 2)); if (otro > a.L + 6) { a.s = 1; a.v = a.vmax * .8; } else { a.s = r.L - 1; a.v = 0; } }
    situar(a); const u = a.u; u.lugar.value.set(a.x, a.y, a.z, a.s); u.rumbo.value = a.a; u.giro.value = a.rod; u.asoma.value = lim(Math.min(a.s - 1, r.L - 1 - a.s) / 7, 0, 1) * (1 - a.ido); a.malla.visible = a.bajo.visible = u.asoma.value > .01; a.som.visible = Math.hypot(a.x, a.y) < 34;
  }
}
const bola = new T.Sphere();
export function velar(Tr, vis, cx, cy, jx, jy) {                 // lo que se cruza entre la camara y el viajero (o pasa por encima de la camara) se desvanece
  const lx = jx - cx, ly = jy - cy, l = Math.max(.01, Math.hypot(lx, ly)), fin = Math.max(0, l - .7) / l;
  for (const a of Tr.autos) {
    if (!a.malla.visible) continue; if (a === Tr.manejado) { a.u.velo.value = 1; continue; } bola.center.set(a.x, a.y, a.z + 1); bola.radius = a.L / 2 + 1.2; if (!vis.intersectsSphere(bola)) { a.malla.visible = a.bajo.visible = false; continue; } const c = Math.cos(a.a), s = Math.sin(a.a); let m = 9; if (Math.hypot(a.x - cx, a.y - cy) < l + a.L) for (let i = 0; i <= 16; i++) { const k = fin * i / 16, dx = cx + lx * k - a.x, dy = cy + ly * k - a.y; m = Math.min(m, Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - a.L / 2), Math.max(0, Math.abs(dy * c - dx * s) - a.W))); }
    const v = lim((m - .12) / .75, 0, 1); a.u.velo.value = v * v * (3 - 2 * v); if (a.u.velo.value < .02) a.malla.visible = false;
  }
}
export const enCarril = (Tr, x, y, aire = 1.9) => Tr.rutas.some(r => { for (let i = 0; i < r.n; i++) if (Math.hypot(r.V[i * 2] - x, r.V[i * 2 + 1] - y) < aire) return true; return false; });
function vuelta(r, s) { const a = punto(r, s - .6), b = punto(r, s + .6); return [b[1] - a[1], b[0] - a[0]]; }
export function choca(Tr, x, y, aire = .32) { for (const a of Tr.autos) { const dx = x - a.x, dy = y - a.y; if (dx * dx + dy * dy > 49) continue; const c = Math.cos(a.a), s = Math.sin(a.a); if (Math.abs(dx * c + dy * s) < a.L / 2 + aire && Math.abs(dy * c - dx * s) < a.W + aire) return true; } return false; }

// ------------------------------------------------------------------ manejar: cualquier auto u omnibus del transito puede quedar en manos del viajero
const MANEJA = new Set(['auto', 'omnibus']);
const costado = (a, x, y) => { const c = Math.cos(a.a), s = Math.sin(a.a), dx = x - a.x, dy = y - a.y; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - a.L / 2), Math.max(0, Math.abs(dy * c - dx * s) - a.W)); };
export function cercano(Tr, x, y) { let m = null, d = 1e9; for (const a of Tr.autos) { if (!MANEJA.has(a.clase) || a.u.asoma.value < 1) continue; const q = costado(a, x, y) - (a.libre || a.llamado > Tr.t ? 1.5 : 0); if (q < d) { d = q; m = a; } } return m ? { a: m, d: costado(m, x, y) } : null; }
export function parar(Tr, a) { a.llamado = Tr.t + 9; }                                                      // se detiene y espera a que suban
// la luz horneada de la chapa trae grano: para el auto que se maneja se promedia con la de alrededor (unos veinte centimetros, mismo lado y mismo color)
function alisar(g) {
  const P = g.attributes.position.data.array, C = g.attributes.cielo.array, N = g.attributes.nor.array, n = C.length / 4, S = C.slice(), M = new Map(), PASO = .2, de = new Int32Array(n).fill(-1), eje = i => { const x = N[i * 4], y = N[i * 4 + 1], z = N[i * 4 + 2], a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); return a > b && a > c ? (x > 0 ? 0 : 1) : b > c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5; }, clave = (x, y, z, e) => (((x + 128) * 256 + y + 128) * 256 + z + 128) * 6 + e, igual = (q, r, v, a) => Math.abs(q[0] / q[6] - r) < 6 + .3 * r && Math.abs(q[1] / q[6] - v) < 6 + .3 * v && Math.abs(q[2] / q[6] - a) < 6 + .3 * a;
  for (let i = 0; i < n; i++) { const k = C[i * 4 + 3]; if (k < 51 || k > 127) continue; const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2], c = clave(Math.round(x / PASO), Math.round(y / PASO), Math.round(z / PASO), de[i] = eje(i)), r = C[i * 4], v = C[i * 4 + 1], a = C[i * 4 + 2]; let l = M.get(c); if (!l) M.set(c, l = []); let q = l.find(q => igual(q, r, v, a)); if (!q) l.push(q = [0, 0, 0, 0, 0, 0, 0]); q[0] += r; q[1] += v; q[2] += a; q[3] += x; q[4] += y; q[5] += z; q[6]++; }
  for (let i = 0; i < n; i++) { if (de[i] < 0) continue; const x = P[i * 4], y = P[i * 4 + 1], z = P[i * 4 + 2], X = Math.round(x / PASO), Y = Math.round(y / PASO), Z = Math.round(z / PASO), r = C[i * 4], v = C[i * 4 + 1], a = C[i * 4 + 2]; let s0 = 0, s1 = 0, s2 = 0, w = 0; for (let e = -1; e < 2; e++) for (let f = -1; f < 2; f++) for (let h = -1; h < 2; h++) { const l = M.get(clave(X + e, Y + f, Z + h, de[i])); if (l) for (const q of l) { if (!igual(q, r, v, a)) continue; const m = q[6], d = (q[3] / m - x) ** 2 + (q[4] / m - y) ** 2 + (q[5] / m - z) ** 2, p = Math.min(m, 60) * Math.exp(-d / .05); s0 += q[0] / m * p; s1 += q[1] / m * p; s2 += q[2] / m * p; w += p; } } if (w > 0) { S[i * 4] = s0 / w; S[i * 4 + 1] = s1 / w; S[i * 4 + 2] = s2 / w; } }
  // si es de un solo color, el tono es el mismo en todo el auto: lo que cambia de un lado a otro es la luz que rebotaba en lo que tenia cerca
  const R_ = [], A_ = []; for (let i = 0; i < n; i += 3) if (de[i] >= 0 && S[i * 4 + 1] > 12) { R_.push(S[i * 4] / S[i * 4 + 1]); A_.push(S[i * 4 + 2] / S[i * 4 + 1]); } if (R_.length < 50) return S;
  const med = L => Float32Array.from(L).sort()[L.length >> 1], mr = med(R_), ma = med(A_); let dentro = 0; for (let k = 0; k < R_.length; k++) if (Math.abs(Math.log(R_[k] / mr)) < .3 && Math.abs(Math.log((A_[k] + .01) / (ma + .01))) < .4) dentro++; if (dentro < R_.length * .7) return S;
  for (let i = 0; i < n; i++) if (de[i] >= 0) { const r = S[i * 4], v = S[i * 4 + 1], a = S[i * 4 + 2], l = (r * .3 + v * .59 + a * .11) / (mr * .3 + .59 + ma * .11), dr = Math.abs(Math.log((r + 2) / (l * mr + 2))), k = dr < .5 ? .85 : 0; S[i * 4] = Math.min(255, lerp(r, l * mr, k)); S[i * 4 + 1] = Math.min(255, lerp(v, l, k)); S[i * 4 + 2] = Math.min(255, lerp(a, l * ma, k)); }
  return S;
}
export function tomar(Tr, a) { const i = a.r.autos.indexOf(a); if (i >= 0) a.r.autos.splice(i, 1); a.libre = true; a.llamado = 0; a.espera = 0; a.v = 0; a.u.vivo.value = a.fuerza ??= calibrar(a); Tr.manejado = a; }
function calibrar(a) {                                          // cuanto sol recibe la chapa en la luz horneada, comparado con la cuenta en vivo: asi el auto no cambia de color al subirse
  const g = a.malla.geometry.attributes, A = g.cielo.array, S = g.sol.array, N = g.nor?.array, t = a.m.uniforms.tope.value, d = U.solDir.value, c = U.solCol.value, h = U.sh.value, r0 = a.a0 ?? a.a, co = Math.cos(r0), si = Math.sin(r0); if (!N) return 1; const R = [];
  for (let i = 0; i < A.length; i += 28) { if (A[i + 3] > 50) continue; let x = N[i] / 127, y = N[i + 1] / 127, z = N[i + 2] / 127; [x, y] = [co * x - si * y, si * x + co * y]; const nl = x * d.x + y * d.y + z * d.z; if (nl < .35 || S[i + 1] < 24) continue; const e = Math.max(.05, h[0].y * .282095 + (h[1].y * y + h[2].y * z + h[3].y * x) * .488603 + h[4].y * 1.092548 * x * y + h[5].y * 1.092548 * y * z + h[6].y * .315392 * (3 * z * z - 1) + h[7].y * 1.092548 * x * z + h[8].y * .546274 * (x * x - y * y)), m = (A[i + 1] / 255) ** 2 * t.x / e * c.y * nl; if (m > 1e-4) R.push((S[i + 1] / 255) ** 2 * t.y / m); }
  R.sort((p, q) => p - q); return R.length > 20 ? lim(R[R.length >> 1], .05, 3) : 1;
}
export function dejar(Tr) { const a = Tr.manejado; if (a) { a.v = 0; a.dejado = Tr.t; } Tr.manejado = null; }
function enRuta(Tr, a) {                                       // el punto de recorrido mas parecido a donde esta el auto y hacia donde mira
  let m = 1e9, R = a.r, S = a.s; for (const r of Tr.rutas) for (let i = 1; i < r.n - 1; i += 2) { const dx = r.V[i * 2] - a.x, dy = r.V[i * 2 + 1] - a.y, d = Math.hypot(dx, dy); if (d > m) continue; const k = d + 2.2 * (1 - Math.cos(Math.atan2(r.V[i * 2 + 3] - r.V[i * 2 + 1], r.V[i * 2 + 2] - r.V[i * 2]) - a.a)); if (k < m) { m = k; R = r; S = i * PASO; } } return [R, S, m];
}
function mostrar(a) { const u = a.u; u.cuesta.value.set(a.sube || 0, a.ladea || 0); u.lugar.value.set(a.x, a.y, a.z, a.s); u.rumbo.value = a.a; u.giro.value = a.rod; u.dobla.value = a.dobla; u.asoma.value = 1; a.malla.visible = a.bajo.visible = a.som.visible = true; }
function volver(Tr, a, J) {                                     // el auto que quedo solo se suma otra vez al transito cuando nadie lo ve
  if (Tr.quieto) return;  if (Tr.t - (a.dejado ?? 0) < 12 || a.malla.visible || J && Math.hypot(a.x - J.x, a.y - J.y) < 24) return; const [r, s, m] = enRuta(Tr, a), q = m < 9 ? s : 8; if (q < 4 || q > r.L - 6 || r.alto >= 0 && q > r.alto - 6 && q < r.sale + 6) return; const [x, y] = punto(r, q); if (Tr.autos.some(b => b !== a && Math.hypot(b.x - x, b.y - y) < (b.L + a.L) / 2 + 4)) return;
  a.r = r; a.s = q; a.v = 0; a.dobla = 0; a.libre = false; a.u.vivo.value = a.u.dobla.value = 0; r.autos.push(a); pintura(a, r); situar(a);
}
function pintura(a, r) { a.m.uniforms.solRuta.value = r.sol; a.m.uniforms.largo.value = r.n * PASO; }
// M: { calle(x, y): si ahi puede andar un auto; gente: [{x, y}] }. gas y vuelta van de -1 a 1; freno, de 0 a 1
export function manejar(Tr, dt, gas, vuelta_, freno, M) {
  const a = Tr.manejado, pesa = a.L > 7, tope = pesa ? 10 : 15, e = a.L * .29; let v = a.v;
  if (freno > 0) v -= Math.sign(v) * Math.min(Math.abs(v), 11 * freno * dt); else if (gas > 0) v += (v < 0 ? 9 : (pesa ? 2.4 : 5) * Math.max(0, 1 - v / tope)) * gas * dt; else if (gas < 0) v += (v > .2 ? 9 : 2.8 * Math.max(0, 1 + v / 3.4)) * gas * dt; else v -= Math.sign(v) * Math.min(Math.abs(v), (1 + Math.abs(v) * .12) * dt);
  const c0 = Math.cos(a.a), s0 = Math.sin(a.a), sg = Math.sign(v) || 1; a.gente = false; for (const p of M.gente) { const dx = p.x - a.x, dy = p.y - a.y; if (dx * dx + dy * dy > 500) continue; const lo = (dx * c0 + dy * s0) * sg, la = Math.abs(dy * c0 - dx * s0); if (lo < 0 || la > a.W + (p.V ? .3 : .06)) continue; const k = Math.sqrt(2 * 7 * Math.max(0, lo - a.L / 2 - .9)); if (Math.abs(v) > k) { v = sg * k; a.gente = k < 1.5; } }          // con alguien adelante frena solo
  a.dobla = lerp(a.dobla, vuelta_ * lerp(.62, .13, lim(Math.abs(v) / tope, 0, 1)), 1 - Math.exp(-dt * 6.5)); const mover = (th, v) => { const w = v * Math.tan(a.dobla) / (2 * e), x = a.x - Math.cos(th) * e + Math.cos(th) * v * dt, y = a.y - Math.sin(th) * e + Math.sin(th) * v * dt, t = giro(th + w * dt); return [x + Math.cos(t) * e, y + Math.sin(t) * e, t]; };
  const malo = (x, y, t) => { let n = 0; const c = Math.cos(t), s = Math.sin(t); for (const [i, j] of BORDE) { const l = i * (a.L / 2 - .12), w = j * (a.W - .14), px = x + c * l - s * w, py = y + s * l + c * w; if (!M.calle(px, py)) n++; for (const b of Tr.autos) if (b !== a && b.u.asoma.value > .5 && Math.abs(px - b.x) < 8 && Math.abs(py - b.y) < 8) { const cb = Math.cos(b.a), sb = Math.sin(b.a), ux = px - b.x, uy = py - b.y; if (Math.abs(ux * cb + uy * sb) < b.L / 2 && Math.abs(uy * cb - ux * sb) < b.W) n++; } } return n; };
  // encajado (contra un cordon o entre autos) y con el pie en el acelerador: busca el lugar libre mas cercano y se acomoda solo
  if (a.zafa) { const [x, y, t] = a.zafa, d = Math.hypot(x - a.x, y - a.y), g = giro(t - a.a), k = Math.min(1, dt * .9 / Math.max(d, Math.abs(g) * 1.6, 1e-4)); a.x += (x - a.x) * k; a.y += (y - a.y) * k; a.a = giro(a.a + g * k); v = 0; if (k >= 1) a.zafa = null; }
  else if (a.clavado > .7) { a.clavado = 0; busca: for (const r of [.06, .12, .2, .3, .45, .65, .9]) for (const g of [0, .06, -.06, .14, -.14, .25, -.25]) for (let i = 0; i < 12; i++) { const q = [a.x + Math.cos(i * .5236) * r, a.y + Math.sin(i * .5236) * r, giro(a.a + g)]; if (!malo(...q)) { a.zafa = q; break busca; } } }
  else if (Math.abs(v) > .01) { const m0 = malo(a.x, a.y, a.a); let ok = null; for (const [k, f] of ROCE) { const q = mover(giro(a.a + k), v * f), m = malo(...q); if (m <= m0 && (m === 0 || m < m0 || f === 1)) { ok = q; if (k) v *= Math.exp(-dt * 2.5); break; } } if (ok) { [a.x, a.y, a.a] = ok; a.clavado = 0; } else { a.clavado = (a.clavado || 0) + dt; a.golpe = Math.abs(v) > 3 ? Tr.t : a.golpe; v = Math.abs(v) > 1.5 ? -v * .18 : 0; } }          // contra el cordon roza y sigue; de frente, rebota
  a.v = v; a.rod = (a.rod + v * dt) % 1e4; const [r, s] = enRuta(Tr, a); a.s = s; if (a.m.uniforms.solRuta.value !== r.sol) pintura(a, r);
}
const BORDE = [[1, 1], [1, 0], [1, -1], [-1, 1], [-1, 0], [-1, -1], [.5, 1], [.5, -1], [0, 1], [0, -1], [-.5, 1], [-.5, -1]], ROCE = [[0, 1], [.02, 1], [-.02, 1], [.05, .9], [-.05, .9], [.1, .7], [-.1, .7]];
export function alLado(Tr, a, sirve) {                         // donde queda parado quien se baja: primero del lado del conductor
  const c = Math.cos(a.a), s = Math.sin(a.a); for (const r of [.55, .9, 1.5, 2.4, 3.6, 5]) for (const [i, j] of [[.1, 1], [.1, -1], [-.4, 1], [-.4, -1], [-1, 0], [1, 0]]) { const l = i * a.L / 2 + (Math.abs(i) === 1 ? i * r : 0), w = j * (a.W + r), x = a.x + c * l - s * w, y = a.y + s * l + c * w; if (sirve(x, y) && !choca(Tr, x, y, .3)) return [x, y]; } return null;
}
