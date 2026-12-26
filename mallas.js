// Cuentas largas que arman un lugar: abrir los archivos y convertirlos en mallas. Corren en un hilo aparte (obrero.js) para que el juego no se congele al cambiar de epoca.
// Devuelven datos sueltos { at: { nombre: [numeros, por punto, normalizado] }, ix }; juego.js los convierte en geometrias.
const TAU = Math.PI * 2;
export const inflar = async b => { const q = new Uint8Array(b, 0, 2); return q[0] === 31 && q[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };         // algunos servidores ya lo entregan descomprimido
function armarMalla(b, q, uv) {                                 // deshace compacto.py: indices, posiciones y color vienen como diferencias, separadas por byte
  const n = q.n, t = q.t, I = new Uint32Array(t), V = new Float32Array(n * 3), k = uv ? 2 : 4, A = uv ? new Uint16Array(n * 2) : new Uint8Array(n * 4); let o = q.ind, m = 0; for (let i = 0; i < t; i++) { const d = b[o + i] | b[o + t + i] << 8 | b[o + 2 * t + i] << 16; I[i] = m - d; if (!d) m++; }
  for (let c = 0; c < 3; c++) { o = q.pos + c * 3 * n; let s = 0; for (let i = 0; i < n; i++) { const d = b[o + i] | b[o + n + i] << 8 | b[o + 2 * n + i] << 16; s += (d >>> 1) ^ -(d & 1); V[i * 3 + c] = s / (q.esc || 2048); } }
  for (let c = 0; c < k; c++) { o = q.at + c * n * (uv ? 2 : 1); let s = 0; for (let i = 0; i < n; i++) { const d = uv ? b[o + i] | b[o + n + i] << 8 : b[o + i]; s += (d >>> 1) ^ -(d & 1); A[i * k + c] = s; } }
  if (q.croma) for (let i = 0; i < n * 4; i += 4) { const v = A[i], r = v + 2 * (A[i + 1] << 24 >> 24), a = v + 2 * (A[i + 2] << 24 >> 24); A[i] = r < 0 ? 0 : r > 255 ? 255 : r; A[i + 1] = v; A[i + 2] = a < 0 ? 0 : a > 255 ? 255 : a; }          // achicar.py: verde y diferencias
  return { V, A, I, k, uv };
}
// saca de la malla las llamas fijas: en su lugar va el fuego que se mueve
function apagar({ V: P, A: C, I }, F) {
  for (let k = 0; k < I.length; k += 3) { let n = 0; for (let e = 0; e < 3; e++) { const v = I[k + e], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; for (const f of F) if (z > f.z - .08 && z < f.z + f.h + .15 && Math.hypot(x - f.x, y - f.y) < f.r + .25 && C[v * 4] > 135) { n++; break; } } if (n === 3) I[k + 1] = I[k + 2] = I[k]; }
}
// parte una malla en cuadros de `lado` metros, cada uno con sus propios puntos: solo se dibuja lo que entra en la imagen, y se pueden subir a la placa de a uno
function trozos({ V: P, A, I, k: ka, uv }, lado = 20) {
  const t = I.length / 3, n = P.length / 3; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const uno = t < 2e5, nx = uno ? 1 : Math.min(24, Math.ceil((x1 - x0) / lado)) || 1, ny = uno ? 1 : Math.min(24, Math.ceil((y1 - y0) / lado)) || 1, lx = (x1 - x0) / nx || 1, ly = (y1 - y0) / ny || 1, de = new Uint16Array(t), N = new Uint32Array(nx * ny + 1);
  for (let k = 0; k < t; k++) { const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3, cx = Math.min(nx - 1, ((P[a] + P[b] + P[c]) / 3 - x0) / lx | 0), cy = Math.min(ny - 1, ((P[a + 1] + P[b + 1] + P[c + 1]) / 3 - y0) / ly | 0), q = cy * nx + cx; de[k] = q; if (I[k * 3] !== I[k * 3 + 1]) N[q + 1]++; }
  for (let q = 0; q < nx * ny; q++) N[q + 1] += N[q]; const en = N.slice(), T_ = new Uint32Array(N[nx * ny]); for (let k = 0; k < t; k++) if (I[k * 3] !== I[k * 3 + 1]) T_[en[de[k]]++] = k;
  const L = [], pone = new Uint32Array(n), quien = new Uint32Array(n);                  // pone[v]: que numero lleva el punto v en el cuadro quien[v]
  for (let q = 0; q < nx * ny; q++) { const a = N[q], m = N[q + 1] - a; if (!m) continue; const ix = new Uint32Array(m * 3), lista = new Uint32Array(m * 3); let c = 0; for (let j = 0; j < m; j++) { const k = T_[a + j] * 3; for (let e = 0; e < 3; e++) { const v = I[k + e]; if (quien[v] !== q + 1) { quien[v] = q + 1; pone[v] = c; lista[c++] = v; } ix[j * 3 + e] = pone[v]; } }
    const p = new Float32Array(c * 3), w = new A.constructor(c * ka), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < c; i++) { const v = lista[i]; for (let e = 0; e < 3; e++) { const x = p[i * 3 + e] = P[v * 3 + e]; if (x < lo[e]) lo[e] = x; if (x > hi[e]) hi[e] = x; } for (let e = 0; e < ka; e++) w[i * ka + e] = A[v * ka + e]; }
    L.push({ at: { position: [p, 3], [uv ? 'uv' : 'tono']: [w, ka, true] }, ix: c < 65536 ? new Uint16Array(ix) : ix, lo, hi }); }
  return L;
}
function alisar(D, w, h, cielo, agua, real) {                           // lo de adelante se estira un poco sobre lo de atras: al moverse, los bordes finos (gruas, mastiles) no se rasgan
  const O = D.slice(), en = (A, i, j) => i < 0 || i >= h ? 0 : A[i * w + (j + w) % w];
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const k = i * w + j, d = O[k]; let m = 1e9; if (cielo) { if (agua[k]) { if (!real) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = en(O, i + a, j + b); if (q && q < m && !agua[(i + a) * w + (j + b + w) % w]) m = q; } if (m < d * .7) D[k] = m; continue; } for (let b = -2; b <= 2; b++) { const q = en(O, i, j + b); if (q && q < m) m = q; } if (!d) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = en(O, i + a, j + b); if (q && q < m) m = q; } if (m < 1e8 && (!d || m < d * .7)) D[k] = m; }
    else { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = en(O, i + a, j + b); if (q && q < m) m = q; } if (m < 1e8) D[k] = m; } }
  if (cielo) return horizonte(D, w, h, agua, 350, 4, real); for (let v = 0; v < 2; v++) { O.set(D); for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const d = O[i * w + j]; if (!d) continue; let s = 0, n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = en(O, i + a, j + b); if (q && Math.abs(q - d) < d * .18) { s += 1 / q; n++; } } D[i * w + j] = n / s; } }
}
function horizonte(D, w, h, agua, lejos = 350, r = 4, real = false) {            // la otra orilla, el puente y el cielo que los rodea: una sola tela sin saltos, para que los arboles del fondo no se corten
  const junto = k => { const i = k / w | 0, j = k % w; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (i + a >= 0 && i + a < h && agua[(i + a) * w + (j + b + w) % w]) return true; return false; }; let I = new Float32Array(w * h), O = new Float32Array(w * h); const lib = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) { lib[k] = !agua[k] && (!D[k] || D[k] > lejos) && !(real && D[k] && D[k] < 1000 && junto(k)) ? 1 : 0; I[k] = lib[k] ? 1 / (D[k] || 3200) : 0; }
  const pasa = (vert, med) => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const k = i * w + j; if (!lib[k]) { O[k] = 0; continue; } let m = 0, n = 0; for (let b = -r; b <= r; b++) { const y = vert ? i + b : i; if (y < 0 || y >= h) continue; const q = I[y * w + (vert ? j : (j + b + w) % w)]; if (!q) continue; if (med) { m += q; n++; } else if (q > m) m = q; } O[k] = med ? m / n : m; } [I, O] = [O, I]; };
  for (const med of [0, 1]) for (const v of [0, 1]) pasa(v, med); for (let k = 0; k < w * h; k++) if (lib[k]) D[k] = 1 / I[k];
}
function espejar(D, w, h, zo) {                              // el rio lejano es un espejo: se mueve con lo que refleja, no con su superficie. zo: altura del agua vista desde el ojo
  const A = new Float32Array(w * h); for (let j = 0; j < w; j++) { let u = 0; for (let i = 0; i < h; i++) { const k = i * w + j, d = D[k], e = (.5 - (i + .5) / h) * Math.PI; if (!d) continue; if (e < 0 && Math.abs(Math.sin(e) * d - zo) < .4) A[k] = u || 2500; else u = d * Math.cos(e); } }
  for (let i = 0; i < h; i++) { const e = (.5 - (i + .5) / h) * Math.PI; for (let j = 0; j < w; j++) { const k = i * w + j; if (!A[k]) continue; let s = 0, n = 0; for (let b = -2; b <= 2; b++) { const q = A[i * w + (j + b + w) % w]; if (q) { s += 1 / q; n++; } } D[k] = n / s / Math.cos(e); } } return A;
}
function esfera(dist, w, h, ojo, cielo, zAgua, real, hasta = 0, hunde = 0) {      // hunde: en las plazas el fondo se saca desde arriba y su suelo cercano sale grueso (un cordon, en dientes): baja un poco para no asomar sobre el suelo fino                   // panorama con distancia -> malla
  const D = new Float32Array(w * h); for (let i = 0; i < w * h; i++) D[i] = dist[i] ? .5 * 2 ** ((dist[i] - 1) / 65000 * 14) : 0;
  const agua = cielo ? espejar(real ? D.slice() : D, w, h, zAgua - ojo[2]) : null; alisar(D, w, h, cielo, agua, real); const pos = new Float32Array((w + 1) * h * 3), uv = new Float32Array((w + 1) * h * 2), I = [], Z = [], v = (i, j) => D[i * w + (j % w + w) % w];
  for (let i = 0; i < h; i++) for (let j = 0; j <= w; j++) {
    let d = v(i, j); if (!d) { if (cielo) d = 3200; else { let s = 0, n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = i + a >= 0 && i + a < h ? v(i + a, j + b) : 0; if (q) { s += q; n++; } } d = n ? s / n : 60; } }
    const k = i * (w + 1) + j, a = ((j + .5) / w - .5) * TAU, e = (.5 - (i + .5) / h) * Math.PI, c = Math.cos(e) * d; pos[k * 3] = c * Math.sin(a); pos[k * 3 + 1] = c * Math.cos(a); pos[k * 3 + 2] = ojo[2] + Math.sin(e) * d - (hunde && e < 0 && c < 64 ? hunde * Math.min(1, (64 - c) / 14) : 0); uv[k * 2] = (j + .5) / w; uv[k * 2 + 1] = 1 - (i + .5) / h;
  }
  for (let i = 0; i < h - 1; i++) for (let j = 0; j < w; j++) { if (!cielo && !(v(i, j) || v(i, j + 1) || v(i + 1, j) || v(i + 1, j + 1))) continue; const a = i * (w + 1) + j, b = a + 1, c = a + w + 1, d = c + 1; if (hasta) { const q = [v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j + 1)].map(d => d || 1e4), lo = Math.min(...q), se = Math.max(Math.abs(Math.sin((.5 - (i + 1) / h) * Math.PI)), .004); if (lo < hasta && Math.max(...q) > lo * (cielo ? 1.12 + 2.5 * Math.PI / h / se : 1.35)) { Z.push(a, c, b, b, c, d); continue; } } I.push(a, c, b, b, c, d); }
  const g = { at: { position: [pos, 3], uv: [uv, 2] }, ix: new Uint32Array(I) }; if (real) g.rio = abanico(agua, w, h, zAgua); if (cielo) { const q = new Float32Array((w + 1) * h); for (let i = 0; i < h; i++) for (let j = 0; j <= w; j++) q[i * (w + 1) + j] = agua[i * w + j % w] ? 1 : 0; g.at.agua = [q, 1]; } if (Z.length) g.cortinas = new Uint32Array(Z); return g;
}
function abanico(agua, w, h, z) {                               // plano del rio de 250 m a 6 km, solo hacia donde hay agua
  const hay = new Uint8Array(w); for (let j = 0; j < w; j++) for (let i = 0; i < h; i++) if (agua[i * w + j]) { hay[j] = 1; break; } const R = [250, 330, 450, 650, 1000, 1700, 3000, 6000], P = [], I = [];
  for (let j = 0; j <= w; j++) { const a = ((j + .5) / w - .5) * TAU; for (const r of R) P.push(r * Math.sin(a), r * Math.cos(a), z); } const n = R.length;
  for (let j = 0; j < w; j++) { let si = 0; for (let b = -40; b <= 40 && !si; b++) si = hay[(j + b + w) % w]; if (si) for (let k = 0; k < n - 1; k++) { const a = j * n + k; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } }
  if (!I.length) return null; return { at: { position: [new Float32Array(P), 3] }, ix: new Uint32Array(I) };
}
function suavizar(Z, n) {                                       // en la foto grande cada punto son 40 cm: el escalon de un cordon saldria en zigzag. Se vuelve una rampa suave y la linea la dibuja la foto
  const R = Z.slice(), tope = .26 / 60 * 65535; for (let i = 1; i < n - 1; i++) for (let j = 1; j < n - 1; j++) { const k = i * n + j; let lo = 65535, hi = 0, s = 0; for (let a = -n; a <= n; a += n) for (let b = -1; b < 2; b++) { const z = Z[k + a + b]; if (z < lo) lo = z; if (z > hi) hi = z; s += z; } if (hi > lo && lo >= 9 && hi - lo < tope) R[k] = s / 9; } return R;
}
function relieve(A, n, ancho, hoja) {                           // foto cenital con altura -> malla
  const m = n * n, alto = ancho < 100 ? A.subarray(hoja * m, (hoja + 1) * m) : suavizar(A.subarray(hoja * m, (hoja + 1) * m), n), F = A.subarray(2 * m), pos = new Float32Array(m * 3), I = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = i * n + j; pos[k * 3] = ((j + .5) / n - .5) * ancho; pos[k * 3 + 1] = ((i + .5) / n - .5) * ancho; pos[k * 3 + 2] = alto[k] / 65535 * 60 - 30; }
  const Fa = [], canto = .6 / 60 * 65535, mal = hoja ? 2 : 1, tope = (ancho < 100 ? .07 : .4) / 60 * 65535;            // hoja 0: el piso de arriba; hoja 1: solo lo de abajo junto a los cortes; falda: la cara de los cordones (escalones de menos de 60 cm), que entre las dos hojas quedaria abierta
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1, f = [F[a], F[b], F[c], F[d]], z = [alto[a], alto[b], alto[c], alto[d]], lo = Math.min(...z), hi = Math.max(...z); if (lo < 9 || hoja && !f.includes(1)) continue; if ((f.includes(mal) || hoja) && hi - lo > tope) { if (!hoja && ancho < 100 && hi - lo < canto) Fa.push(a, b, c, b, d, c); continue; } I.push(a, b, c, b, d, c); }
  return { at: { position: [pos, 3] }, ix: new Uint32Array(I), falda: new Uint32Array(Fa) };
}
// ------------------------------------------------------------------ lo que se le puede pedir al hilo aparte
export const OBRAS = {
  async cerca(gz, info, fuegos) { const b = new Uint8Array(await inflar(gz)), s = {}; if (info.tex) s.tex = trozos(armarMalla(b, info.tex, true)); if (info.col) { const m = armarMalla(b, info.col, false); if (fuegos?.length) apagar(m, fuegos); s.col = trozos(m); } return s; },
  async relieve(gz, n, ancho) { const A = new Uint16Array(await inflar(gz)); return [relieve(A, n, ancho, 1), relieve(A, n, ancho, 0)]; },
  async esfera(gz, ...a) { return esfera(new Uint16Array(await inflar(gz)), ...a); },
};
