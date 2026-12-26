// Trozos de GLSL y materiales. Todo lo horneado ya viene revelado (color de pantalla); solo la gente se ilumina en vivo y pasa por la misma curva.
import * as T from './lib/three.module.js';

export const U = { t: { value: 0 }, solDir: { value: new T.Vector3(0, 0, 1) }, solCol: { value: new T.Vector3() }, sh: { value: Array.from({ length: 9 }, () => new T.Vector3()) }, curva: { value: null }, mascara: { value: null }, sombra: { value: null }, sombraM: { value: new T.Matrix4() }, tinte: { value: new T.Vector3(.4, .42, .5) }, adapta: { value: 1 }, zAgua: { value: -99 }, zPiso: { value: 0 }, anchoS: { value: 48 }, ancha: { value: 0 }, banda: { value: null }, franja: { value: new T.Vector2(0, 1) }, ojoZ: { value: 2 }, alza: { value: 0 }, colorA: { value: new T.Vector3(.45, .4, .32) } };
const uso = (...n) => Object.fromEntries(n.map(k => [k, U[k]]));

const REVELAR = `
uniform sampler2D curva;
vec3 revelar(vec3 c) {
  vec3 q = clamp((log2(max(c, vec3(1e-6))) + 12.) / 18. * 47., 0., 47.); float b0 = floor(q.b), b1 = min(b0 + 1., 47.); vec2 p = vec2((q.r + .5) / 2304., (q.g + .5) / 48.);
  return mix(texture(curva, p + vec2(b0 / 48., 0.)).rgb, texture(curva, p + vec2(b1 / 48., 0.)).rgb, q.b - b0);
}`;
const SOMBRA = `
uniform highp sampler2DShadow sombra; uniform mat4 sombraM; uniform sampler2D mascara; uniform vec3 solDir; uniform float anchoS;
float dinamica(vec3 p, float sesgo) {
  vec3 q = (sombraM * vec4(p, 1.)).xyz; if (abs(q.x - .5) > .49 || abs(q.y - .5) > .49 || q.z > .999) return 1.;
  float s = 0., k = 1.1 / 2048.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(sombra, vec3(q.xy + vec2(i, j) * k, q.z - sesgo)); return s / 9.;
}
float fija(vec3 p, float z0) { vec2 u = (p.xy - solDir.xy * (p.z - z0) / max(solDir.z, .08)) / anchoS + .5; vec2 b = smoothstep(vec2(0.), vec2(.03), u) * smoothstep(vec2(0.), vec2(.03), 1. - u); return mix(1., smoothstep(.12, .62, texture(mascara, u).r), b.x * b.y); }`;
const RUIDO = `
float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y); }`;
// el rio cercano: de costado refleja lo mismo que el rio lejano del panorama, desde arriba muestra su color propio
const RIO = `
uniform sampler2D banda; uniform vec2 franja; uniform float ojoZ, alza; uniform vec3 colorA;
vec3 cieloEn(float az, float el) { return textureLod(banda, vec2(az / 6.2831853 + .5, clamp((.5 + el / 3.14159265 - franja.x) / (franja.y - franja.x), .01, .97)), 2.).rgb; }
/* con el paseo grande el rio se mira desde cualquier lado: su plano de verdad, que refleja el cielo del panorama */
vec3 rioAncho(vec3 p) {
  vec2 q = p.xy, w = p.xy - cameraPosition.xy; float d = length(w), h = max(cameraPosition.z - zAgua, .3), cerca = smoothstep(170., 12., d), medio = smoothstep(1400., 60., d);
  vec2 o = (vec2(ruido(q * vec2(.9, .4) + t * vec2(.5, .3)) + .5 * ruido(q * vec2(2.3, 1.1) - t * vec2(.6, .5)), ruido(q * vec2(.4, .9) - t * vec2(.35, .5) + 9.) + .5 * ruido(q * vec2(1.2, 2.4) + t * vec2(.5, .7) + 5.)) - .75) * cerca;
  vec2 g = (vec2(ruido(q * vec2(.09, .05) + t * .12), ruido(q * vec2(.05, .11) - t * .1 + 4.)) + .6 * vec2(ruido(q * vec2(.024, .013) - t * .03 + 7.), ruido(q * vec2(.012, .03) + t * .03 + 2.)) - .8) * medio;
  vec3 v = normalize(cameraPosition - p), n = normalize(vec3(o * .16 + g * .05, 1.)); float f = pow(1. - max(dot(n, v), 0.), 5.), az = atan(w.x, w.y), el = atan(h, d); vec3 a = vec3(0.);
  for (int i = 0; i < 4; i++) a += cieloEn(az + (float(i) - 1.5) * .03 + o.x * .06, max(el + .035 + float(i) * .05 + o.y * .22 + g.y * .06, .02)) * .25;
  return mix(colorA * (1. + o.x * .12 + g.x * .1), a * (1. + o.y * .08), clamp(.06 + f * .82, 0., .8));
}
vec3 lejos(float az, float r) { float v = .5 + atan(zAgua - ojoZ, r) / 3.14159265; return textureLod(banda, vec2(az / 6.2831853 + .5, clamp((v - franja.x) / (franja.y - franja.x), .01, .99)), 1.5).rgb; }
vec3 rio(vec3 p, vec3 propio) {
  if (alza > .5) return rioAncho(p);
  float r = length(p.xy), d = distance(cameraPosition, p); vec2 q = p.xy;
  vec2 o = vec2(ruido(q * vec2(.9, .4) + t * vec2(.5, .3)) + .5 * ruido(q * vec2(2.3, 1.1) - t * vec2(.6, .5)), ruido(q * vec2(.4, .9) - t * vec2(.35, .5) + 9.) + .5 * ruido(q * vec2(1.2, 2.4) + t * vec2(.5, .7) + 5.)) - .75;
  vec3 v = normalize(cameraPosition - p), n = normalize(vec3(o * .16 * smoothstep(160., 10., d), 1.)); float f = pow(1. - max(dot(n, v), 0.), 5.), az; vec2 h = cameraPosition.xy + normalize(p.xy - cameraPosition.xy) * 320.; az = atan(h.x, h.y);
  float R = max(r, 118.); vec3 a = vec3(0.); for (int i = 0; i < 4; i++) a += lejos(az + (float(i) - 1.5) * .022 + o.x * .02, R * (1. + float(i) * .13) + o.y * 40.) * .25;
  return mix(propio * (1. + o.x * .1), a * (1. + o.y * .07), clamp(.12 + f * 1.25, 0., 1.));
}`;
// como el ojo o una camara: en la sombra cerrada la imagen se aclara un poco (sin quemar los blancos). Se aplica al final de todos los materiales
const mat = (o) => { const f = o.fragmentShader, k = f.lastIndexOf('void main()'), mezcla = o.blending === T.CustomBlending; return new T.ShaderMaterial({ glslVersion: T.GLSL3, ...o, uniforms: { ...o.uniforms, adapta: U.adapta }, fragmentShader: 'out vec4 color; uniform float adapta;\n' + f.slice(0, k) + 'void dibujar()' + f.slice(k + 11) + `\nvoid main() { dibujar(); if (adapta > 1.002) { float a_ = ${mezcla ? 'max(color.a, 1e-3)' : '1.'}; vec3 c_ = color.rgb / a_; color.rgb = a_ * c_ * adapta / (1. + (adapta - 1.) * min(c_, 1.)); } }` }); };
const MEZCLA = { transparent: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };      // alfa premultiplicado, en el orden que fija renderOrder

export function matFondo(todo, banda, franja, atras = 0) {             // atras = 1: las cortinas entre una cosa y lo que tiene detras; solo tapan huecos

  return mat({ side: T.DoubleSide, uniforms: { atras: { value: atras }, todo: { value: todo }, banda: { value: banda }, franja: { value: new T.Vector2(...franja) }, ...uso('t', 'zAgua', 'ojoZ', 'ancha', 'alza', 'colorA') },
    vertexShader: `in float agua; out vec2 vUv; out vec3 vP; out float vA, vZ; flat out vec2 pz; void main() { vUv = uv; vP = position; vA = agua; vec4 q = modelViewMatrix * vec4(position, 1.); vZ = q.z; pz = vec2(projectionMatrix[2][2], projectionMatrix[3][2]); gl_Position = projectionMatrix * q; }`,          // el terreno del panorama tapa lo que queda enterrado detras de el, con un margen; el suelo cercano tiene su propia malla
    fragmentShader: `uniform sampler2D todo; uniform float t, zAgua, ancha, atras; in vec2 vUv; in vec3 vP; in float vA, vZ; flat in vec2 pz; ${RUIDO} ${RIO}
    void main() {
      float lado = max(abs(vP.x), abs(vP.y)), kz = (atras > .5 ? 90. : mix(24., alza > .5 ? mix(1.03, 1.012, smoothstep(250., 262., lado)) : 1.012, smoothstep(74., 75.5, lado))) * min(vZ, -.01); gl_FragDepth = clamp(.5 - .5 * (pz.x * kz + pz.y) / kz, 0., 1.);
      vec2 u = vUv, w = vP.xy * min(20., (zAgua - ojoZ) / min(vP.z - ojoZ, -.01)); float d = length(w), agua = smoothstep(.5, 1., vA); agua *= smoothstep(18., 40., d) * (1. - smoothstep(1500., 2600., d));
      if (agua > 0. && alza < .5) { float n = ruido(w * vec2(.55, .22) + vec2(t * .5, t * .32)) + ruido(w * vec2(.21, .5) - vec2(t * .3, t * .45)) - 1.; u.y += n * agua * min(.0011, .09 / d); u.x += n * agua * .00025; }
      vec3 a = textureGrad(todo, u, dFdx(vUv), dFdy(vUv)).rgb; float v = (u.y - franja.x) / (franja.y - franja.x), k = smoothstep(0., .015, v) * smoothstep(0., .03, 1. - v);
      if (k > 0.) a = mix(a, textureGrad(banda, vec2(u.x, v), dFdx(vUv) * vec2(1., 1. / (franja.y - franja.x)), dFdy(vUv) * vec2(1., 1. / (franja.y - franja.x))).rgb, k);
      if (alza > .5 && vA > 0.) a = mix(a, rioAncho(vP), smoothstep(.35, .75, vA) * smoothstep(5200., 1800., length(vP.xy)));
      color = vec4(a, 1.);
    }` });
}
export function matRioLejos() {                                // el rio mas alla del terreno real, hasta el horizonte: queda apenas detras de las orillas del panorama
  return mat({ side: T.DoubleSide, uniforms: { ...uso('t', 'zAgua', 'ojoZ', 'alza', 'colorA', 'banda', 'franja') },
    vertexShader: `out vec3 vP; out float vZ; flat out vec2 pz; void main() { vP = position; vec4 q = modelViewMatrix * vec4(position, 1.); vZ = q.z; pz = vec2(projectionMatrix[2][2], projectionMatrix[3][2]); gl_Position = projectionMatrix * q; }`,
    fragmentShader: `uniform float t, zAgua; in vec3 vP; in float vZ; flat in vec2 pz; ${RUIDO} ${RIO}
    void main() { float kz = 1.05 * min(vZ, -.01); gl_FragDepth = clamp(.5 - .5 * (pz.x * kz + pz.y) / kz, 0., 1.); color = vec4(rioAncho(vP), 1.); }` });
}
export function matMedio(mapa, franja) {
  return mat({ ...MEZCLA, side: T.DoubleSide, uniforms: { mapa: { value: mapa }, franja: { value: new T.Vector2(...franja) } },
    vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec2 franja; in vec2 vUv; void main() { vec2 u = vec2(vUv.x, (vUv.y - franja.x) / (franja.y - franja.x)); if (u.y < 0. || u.y > 1.) discard; vec4 c = texture(mapa, u); if (c.a < .03) discard; color = c; }` });
}
export function matSuelo(mapa, borde, ancho, dentro, hoja, verde = null, anchoV = 48, fin = [69, 74]) {
  return mat({ ...MEZCLA, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, side: T.DoubleSide, uniforms: { fin: { value: new T.Vector2(...fin) }, anchoV: { value: anchoV }, verde: { value: verde }, hayVerde: { value: verde ? 1 : 0 }, hoja: { value: hoja }, mapa: { value: mapa }, borde: { value: borde }, ancho: { value: ancho }, dentro: { value: dentro }, ...uso('t', 'zAgua', 'tinte', 'sombra', 'sombraM', 'mascara', 'solDir', 'anchoS', 'ancha', 'banda', 'franja', 'ojoZ', 'alza', 'colorA') },
    vertexShader: `out vec3 vP; uniform vec2 fin; void main() { vP = position; if (fin.x > 100.) vP.z -= .35 * (1. - smoothstep(74., 80., max(abs(vP.x), abs(vP.y)))); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `uniform vec2 fin; uniform sampler2D mapa, borde, verde; uniform float anchoV, hayVerde, hoja, ancho, dentro, ancha, t, zAgua; uniform vec3 tinte; in vec3 vP; ${SOMBRA} ${RUIDO} ${RIO}
    void main() {
      float r = length(vP.xy), a = 1., co = texture(borde, vP.xy / ancho + .5).r, fw = max(fwidth(co), .02);
      if (dentro > 0.) { if (max(abs(vP.x), abs(vP.y)) < dentro) discard; a = ancha > .5 ? 1. - smoothstep(fin.x, fin.y, max(abs(vP.x), abs(vP.y))) : 1. - smoothstep(58., 70., r); }
      if (hoja > 0.) { if (co < .25) discard; } else a *= 1. - smoothstep(.5 - fw * .7, .5 + fw * .7, co);
      vec3 c = texture(mapa, vP.xy / ancho + .5).rgb; if (hayVerde > 0.) { vec3 g = texture(verde, vP.xy / anchoV + .5).rgb; c = mix(c, g * .92, .75 * smoothstep(.03, .14, distance(textureLod(mapa, vP.xy / ancho + .5, 4.).rgb, g))); } float mo = 1. - smoothstep(.1, .3, vP.z - zAgua); if (mo > 0.) c = mix(c, rio(vP, c), mo);
      if (max(abs(vP.x), abs(vP.y)) < anchoS * .495) { float s = 1. - dinamica(vP, .0012); if (s > 0.) c *= mix(vec3(1.), tinte, s * smoothstep(.12, .62, texture(mascara, vP.xy / anchoS + .5).r)); }
      if (a <= .003) discard; color = vec4(c * a, a);
    }` });
}
// sombra viva de la gente sobre lo que se pisa (andenes, muelles, escalones)
const PISADO = `uniform vec3 tinte; vec3 pisado(vec3 c, vec3 p) { vec3 n = normalize(cross(dFdx(p), dFdy(p))); if (abs(n.z) < .8 || max(abs(p.x), abs(p.y)) > anchoS * .49) return c; float s = 1. - dinamica(p, .0012); return s > 0. ? c * mix(vec3(1.), tinte, s * smoothstep(.12, .62, texture(mascara, p.xy / anchoS + .5).r)) : c; }`;
const NEGRO = 'vec3(.055, .062, .064)';                          // nada es del todo negro a la luz del dia (vidrios, huecos)
const VIVO = ['tinte', 'sombra', 'sombraM', 'mascara', 'solDir', 'anchoS'];
export function matCerca(mapa) {
  return mat({ side: T.DoubleSide, uniforms: { mapa: { value: mapa }, ...uso(...VIVO) }, vertexShader: `out vec2 vUv; out vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform sampler2D mapa; in vec2 vUv; in vec3 vP; ${SOMBRA} ${PISADO} void main() { color = vec4(max(pisado(texture(mapa, vUv).rgb, vP), ${NEGRO}), 1.); }` });
}
export function matVertices() {
  return mat({ side: T.DoubleSide, uniforms: uso('t', ...VIVO),
    vertexShader: `in vec4 tono; uniform float t; out vec3 vC, vP; void main() { vec3 p = position; float w = tono.a; vC = tono.rgb;
      if (w > 0.) { float f = t * 3.4 - w * 5.5, k = sin(f) * .55 + sin(f * 1.7 + p.z * .8) * .3; p.xy += vec2(.62, -.78) * k * w * .42; p.z += cos(f * .8) * w * .12; vC *= 1. + .16 * cos(f) * w; }
      vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `in vec3 vC, vP; ${SOMBRA} ${PISADO} void main() { color = vec4(max(pisado(vC, vP), ${NEGRO}), 1.); }` });
}

const CIELO = `vec3 cielo(vec3 n) { return max(vec3(0.), sh[0] * .282095 + sh[1] * .488603 * n.y + sh[2] * .488603 * n.z + sh[3] * .488603 * n.x + sh[4] * 1.092548 * n.x * n.y + sh[5] * 1.092548 * n.y * n.z + sh[6] * .315392 * (3. * n.z * n.z - 1.) + sh[7] * 1.092548 * n.x * n.z + sh[8] * .546274 * (n.x * n.x - n.y * n.y)); }`;
const HUESOS = `
uniform highp sampler2D huesos; uniform vec3 lo, hi; in vec4 hue, pes, iA, iB;
void fila(int f, float w, inout vec4 a, inout vec4 b, inout vec4 c) { if (w <= 0.) return; for (int i = 0; i < 4; i++) { float k = pes[i] * w; if (k <= 0.) continue; int h = int(hue[i] + .5) * 3; a += texelFetch(huesos, ivec2(h, f), 0) * k; b += texelFetch(huesos, ivec2(h + 1, f), 0) * k; c += texelFetch(huesos, ivec2(h + 2, f), 0) * k; } }
vec3 posar(vec3 p, inout vec3 n) { vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.); float mz = mod(iB.w, 2.); fila(int(iB.y + .5), 1. - mz, a, b, c); fila(int(iB.z + .5), mz, a, b, c); vec4 q = vec4(lo + p * (hi - lo), 1.); q.xyz = vec3(dot(a, q), dot(b, q), dot(c, q)); n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n));
  float s = sin(iA.w), o = cos(iA.w); n.xy = vec2(o * n.x - s * n.y, s * n.x + o * n.y); q.xy = vec2(o * q.x - s * q.y, s * q.x + o * q.y); return q.xyz * iB.x + iA.xyz; }`;
export function matGente(mapa, u) {
  return mat({ side: T.DoubleSide, alphaToCoverage: true, uniforms: { mapa: { value: mapa }, ...u, ...uso('curva', 'solDir', 'solCol', 'sh', 'sombra', 'sombraM', 'mascara', 'anchoS') },
    vertexShader: `${HUESOS} out vec2 vUv; out vec3 vN, vP; out float vZ, vF; void main() { vUv = uv; vF = 1. - floor(iB.w * .5) / 15.; vec3 n = normal; vP = posar(position, n); vN = n; vZ = iA.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec3 solCol, sh[9]; in vec2 vUv; in vec3 vN, vP; in float vZ, vF; ${REVELAR} ${SOMBRA}
    ${CIELO}
    void main() {
      if (vF < .99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > vF) discard;      // quien se cruza entre la camara y el viajero se desvanece
      vec4 c = texture(mapa, vUv); float a = (c.a - .42) / max(fwidth(c.a), .4) + .5; if (c.a < .2) discard;      // de cerca las puntas del pelo se desvanecen en vez de cortarse
     
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 v = normalize(cameraPosition - vP), alb = pow(c.rgb, vec3(2.2)); float nl = dot(n, solDir), luz = 0.;
      if (nl > -.2) luz = min(dinamica(vP + n * .025, .0016), fija(vP, vZ));
      vec3 e = cielo(n) + solCol * (max(nl, 0.) * .94 + smoothstep(-.2, .35, nl) * .06) * luz;
      float bor = pow(1. - max(dot(n, v), 0.), 4.); vec3 r = alb * e / 3.14159 + cielo(reflect(-v, n)) * bor * .018;
      color = vec4(revelar(r), clamp(a, 0., 1.));
    }` });
}
// transito: dos luces horneadas (cielo y sol) y cuanto sol hay en ese punto del recorrido
const RODADO = `in float rueda; uniform vec4 lugar; uniform float rumbo, giro, dobla, eje; uniform vec2 ruedas[4], cuesta; vec3 rodar(vec3 p) { int k = int(rueda + .5); if (k > 0) { vec2 r = ruedas[k - 1], q = p.xz - vec2(r.x, r.y); float g = -giro / r.y, s = sin(g), c = cos(g); p.xz = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + r; if (dobla != 0. && r.x > 0.) { vec2 e = vec2(r.x, sign(p.y) * eje), d = p.xy - e; s = sin(dobla); c = cos(dobla); p.xy = e + vec2(c * d.x - s * d.y, s * d.x + c * d.y); } } p = vec3(p.xy - p.z * cuesta, p.z + dot(p.xy, cuesta)); float s = sin(rumbo), c = cos(rumbo); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) + lugar.xyz; }`;
// Vidrios, cromados y pintura: lo que reflejan se busca en vivo en el panorama. Detras del vidrio se dibuja un interior: asientos, alguna cabeza y las ventanillas del otro lado
const REFLEJO = `uniform sampler2D todo, medio; uniform vec3 franjaM; uniform vec4 vid; uniform vec3 solDir; uniform float rumbo;
vec3 paisaje(vec3 d, float l) { vec2 u = vec2(atan(d.x, d.y) / 6.2831853 + .5, .5 + asin(clamp(d.z, -1., 1.)) / 3.1415927); l += 5. * d.z * d.z * d.z * d.z; vec3 c = textureLod(todo, u, l).rgb; float y = (u.y - franjaM.x) / (franjaM.y - franjaM.x); if (franjaM.z > 0. && y > 0. && y < 1.) { vec4 q = textureLod(medio, vec2(u.x, y), l); c = c * (1. - q.a) + q.rgb; } return mix(c, vec3(.36, .35, .34) * (1. + .4 * d.z), smoothstep(-.01, -.16, d.z)); }          // para abajo, la calle
vec3 brillar(vec3 base, float k, vec3 p, vec3 n, vec3 l, float s) {
  vec3 V = normalize(p - cameraPosition), N = normalize(n + 1e-5), G = normalize(cross(dFdx(p), dFdy(p))); if (dot(G, V) > 0.) G = -G; if (dot(N, G) < 0.) N = -N; N = normalize(mix(G, N, smoothstep(.55, .85, dot(N, G)))); vec3 R = reflect(V, N); float c = max(dot(-V, N), 0.), f = pow(1. - c, 5.), sol = max(dot(R, normalize(solDir)), 0.);
  if (k < .5) return mix(base, paisaje(R, 2.), .03 + .5 * f) + vec3(1., .95, .85) * pow(sol, 260.) * .55 * s;
  if (k < .8) return base * mix(vec3(.55), paisaje(R, 1.5) * 1.25, .75) + paisaje(R, 1.5) * .25 + pow(sol, 200.) * .6 * s;
  float a = sin(rumbo), b = cos(rumbo); vec3 v = vec3(b * V.x + a * V.y, b * V.y - a * V.x, V.z), m = vec3(b * N.x + a * N.y, b * N.y - a * N.x, N.z); bool lado = abs(m.y) > abs(m.x); float hondo = max(c, .22);
  vec3 q = l + v * (.5 / hondo), r = l + v * ((lado ? vid.w * 1.7 : 1.7) / hondo); float w = lado ? q.x : q.y, i = floor(w / .82), x = w - (i + .5) * .82, z = q.z - vid.x, hay = step(.52, fract(sin(i * 12.99 + vid.z * 7.1) * 4375.5));
  float asiento = smoothstep(.03, 0., max(abs(x) - .24, z - .16)), cabeza = hay * smoothstep(.03, 0., min(length(vec2(x, (z - .30) * .82)) - .095, max(abs(x) - .19 + max(0., z - .08) * .8, z - .2)));
  float claro = smoothstep(0., .05, r.z - vid.x) * smoothstep(0., .05, vid.y - r.z) * smoothstep(.0, .05, abs(fract((lado ? r.x : r.y) / 1.05) - .5) * 1.05 - .05 + .02);
  vec3 fondo = mix(base * .42, paisaje(V, 2.5) * vec3(.40, .44, .43), claro); fondo *= 1. - max(asiento * .42 * smoothstep(-.6, -.2, z), cabeza * .75); return fondo * (1. - f) + paisaje(R, .5) * (.10 + .85 * f) + vec3(1., .96, .88) * pow(sol, 900.) * .9 * s;
}`;
export function matAuto(u, { solRuta, tope, alto, largo, pano, vid }) {
  return mat({ side: T.DoubleSide, uniforms: { ...u, solRuta: { value: solRuta }, tope: { value: tope }, alto: { value: alto }, largo: { value: largo }, todo: { value: pano.todo }, medio: { value: pano.medio || pano.todo }, franjaM: { value: new T.Vector3(...(pano.medio ? pano.franja : [0, 1]), pano.medio ? 1 : 0) }, vid: { value: vid }, ...uso('curva', 'solDir', 'solCol', 'sh', 'sombra', 'sombraM', 'mascara', 'anchoS') },
    vertexShader: `${RODADO} in vec4 cielo, sol; in vec3 nor, liso; uniform float vivo; uniform vec2 alto; uniform float largo; out vec3 vA, vS, vP, vN, vL; out vec2 vR; out float vK; void main() { vA = vivo > 0. ? liso : cielo.rgb; vS = sol.rgb; vK = cielo.a; vL = position; vP = rodar(position); vN = vec3(cos(rumbo) * nor.x - sin(rumbo) * nor.y, sin(rumbo) * nor.x + cos(rumbo) * nor.y, nor.z); vR = vec2((position.z - alto.x) / (alto.y - alto.x), (lugar.w + position.x) / largo); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `uniform sampler2D solRuta; uniform vec2 tope; uniform vec4 lugar; uniform float asoma, velo, vivo; uniform vec3 solCol, sh[9]; in vec3 vA, vS, vP, vN, vL; in vec2 vR; in float vK; ${REVELAR} ${RUIDO} ${SOMBRA} ${REFLEJO.replace(' uniform vec3 solDir;', '')} ${CIELO} void main() { if (asoma < 1. && azar(floor(gl_FragCoord.xy)) > asoma) discard; if (velo < .99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > velo) discard; float v = texture(solRuta, clamp(vR, vec2(.08, .002), vec2(.92, .998))).r; vec3 c; if (vivo > 0.) { vec3 G = normalize(cross(dFdx(vP), dFdy(vP))), n = normalize(vN + 1e-5), b = vA * vA * tope.x; if (dot(G, vP - cameraPosition) > 0.) G = -G; if (dot(n, G) < 0.) n = -n; n = normalize(mix(G, n, smoothstep(.55, .85, dot(n, G)))); float de = max(dot(n, solDir), 0.); /* con el sol rasante hay que apartarse mas de la chapa, o se mancha con su propia sombra */ v = min(dinamica(vP + n * mix(.17, .05, smoothstep(.05, .5, de)), .0016), fija(vP, lugar.z)) * smoothstep(0., .1, de); c = revelar(b * mix(.55, 1., fija(vP, lugar.z)) + b / max(cielo(n), vec3(.05)) * solCol * de * v * vivo); } else c = revelar(vA * vA * tope.x * mix(.55, 1., v) + vS * vS * tope.y * v); /* donde no da el sol tampoco llega la luz que rebota en la calle */ if (vK > .2) c = brillar(c, vK, vP, vN, vL, v); color = vec4(c, 1.); }` });
}
export function matAutoSombra(u) { return mat({ side: T.DoubleSide, uniforms: u, vertexShader: `${RODADO} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(rodar(position), 1.); }`, fragmentShader: `void main() { color = vec4(1.); }` }); }
export function matBajoAuto(u, caja) {                          // lo oscuro debajo de la carroceria
  return mat({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, uniforms: { ...u, caja: { value: caja } },
    vertexShader: `uniform vec4 lugar, caja; uniform vec2 cuesta; uniform float rumbo; out vec2 q; void main() { vec2 m = (caja.zw - caja.xy) * .5; q = position.xy * (m + .45); vec2 p = q + (caja.xy + caja.zw) * .5; float s = sin(rumbo), c = cos(rumbo); gl_Position = projectionMatrix * modelViewMatrix * vec4(lugar.xyz + vec3(c * p.x - s * p.y, s * p.x + c * p.y, .02 + dot(p, cuesta)), 1.); }`,
    fragmentShader: `uniform vec4 caja; uniform float asoma; in vec2 q; void main() { vec2 m = (caja.zw - caja.xy) * .5, d = abs(q) - m + .35; float l = length(max(d, 0.)) + min(max(d.x, d.y), 0.); color = vec4(vec3(1. - .72 * asoma * (1. - smoothstep(-.45, .75, l))), 1.); }` });
}
export function matGenteSombra(u) { return mat({ side: T.DoubleSide, uniforms: u, vertexShader: `${HUESOS} void main() { vec3 n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(posar(position, n), 1.); }`, fragmentShader: `void main() { color = vec4(1.); }` }); }
export function matContacto() {
  return mat({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, transparent: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, uniforms: {},
    vertexShader: `in vec4 iA, iB; out vec2 q; void main() { q = position.xy; float s = sin(iA.w), c = cos(iA.w); vec2 p = q * vec2(.42, .36) * iB.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(iA.xyz + vec3(c * p.x - s * p.y, s * p.x + c * p.y, .012), 1.); }`,
    fragmentShader: `in vec2 q; void main() { float d = 1. - smoothstep(.1, 1., length(q)); color = vec4(vec3(1. - .5 * d * d), 1.); }` });
}
export function matPasto(mapa, ancho = 48, hasta = 1e6) {
  return mat({ side: T.DoubleSide, uniforms: { mapa: { value: mapa }, anchoC: { value: ancho }, hasta: { value: hasta }, ...uso('t', 'tinte', 'sombra', 'sombraM', 'mascara', 'solDir', 'anchoS') },
    vertexShader: `in vec4 iA; in vec3 iB; uniform float t, anchoC, hasta; uniform sampler2D mapa; uniform vec3 tinte; out vec3 vC; ${SOMBRA}
    void main() { float s = sin(iB.x), c = cos(iB.x), h = position.z; vec2 p = mat2(c, s, -s, c) * position.xy; float al = mix(1., 1.9, iA.w) * smoothstep(0., .12, (1. - smoothstep(hasta * .2, hasta, distance(iA.xyz, cameraPosition))) * 1.12 - iB.z); /* de lejos quedan menos matas */ vec3 q = iA.xyz + vec3(p, h * al) * iB.y; float v = sin(t * 1.6 + q.x * .55 + q.y * .4) * .5 + sin(t * 3.7 + q.x * 2.1) * .2; q.xy += vec2(.8, .35) * v * h * h * 2.2 * iB.y;
      vec3 k = texture(mapa, iA.xy / anchoC + .5).rgb; float hoja = fract(sin(dot(iA.xy + floor(float(gl_VertexID) / 7.), vec2(39.3, 11.1))) * 9371.7); vC = k * vec3(1.1, 1.13, 1.3) * mix(.6, 1.2, smoothstep(0., .22, h)) * mix(.84, 1.14, hoja); vC = mix(vC, vec3(dot(vC, vec3(.4, .5, .1))) * vec3(1.42, 1.32, .92), step(.8, hoja) * (.35 + .35 * iA.w) * smoothstep(.02, .2, h));
      float cl = pow(max(dot(normalize(q - cameraPosition), normalize(vec3(solDir.xy, solDir.z * .4))), 0.), 3.) * (1. - solDir.z); vC *= mix(vec3(1.), vec3(1.5, 1.46, 1.2), cl * smoothstep(.02, .2, h)); float so = 1. - dinamica(iA.xyz + vec3(0., 0., .05), .002); if (so > 0.) vC *= mix(vec3(1.), tinte, so * smoothstep(.12, .62, texture(mascara, iA.xy / anchoS + .5).r)); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    fragmentShader: `in vec3 vC; void main() { color = vec4(vC, 1.); }` });
}
export function matHumo(tono) {
  return mat({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { tono: { value: new T.Vector3(...tono) }, ...uso('t') },
    vertexShader: `in vec4 iA, iB; uniform float t; out vec2 q; out float vA, vR; void main() { float f = fract(t / iB.y + iB.x); vec3 p = iA.xyz + vec3(.75, .28, 0.) * f * iB.z * .7 + vec3(sin(iB.x * 40. + t * .3) * f, cos(iB.x * 31. + t * .27) * f, f * iB.z); vR = iB.x; vA = smoothstep(0., .08, f) * pow(1. - f, 1.4); float r = iA.w * mix(.35, 2.6, f); vec4 m = modelViewMatrix * vec4(p, 1.); q = position.xy; float g = iB.x * 6.3 + t * .1; m.xy += mat2(cos(g), sin(g), -sin(g), cos(g)) * q * r; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 tono; in vec2 q; in float vA, vR; ${RUIDO} void main() { float d = length(q); float n = ruido(q * 2.3 + vR * 20.) * .6 + ruido(q * 5.1 + vR * 9.) * .4, a = smoothstep(1., .15, d + (n - .5) * .7) * vA * .5; if (a < .004) discard; color = vec4(tono * (.86 + .28 * n) * a, a); }` });
}
export function matFuego() {                                      // llama viva: lenguas de ruido que suben y se afinan
  return mat({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: uso('t'),
    vertexShader: `in vec4 iA, iB; out vec2 q; out float vR; void main() { q = position.xy; vR = iB.y; vec4 m = modelViewMatrix * vec4(iA.xyz + vec3(0., 0., q.y * iB.x), 1.); m.x += q.x * iA.w; m.z += iA.w * .3; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float t; in vec2 q; in float vR; ${RUIDO} void main() { float y = q.y, s = t * 1.9 + vR * 17.; float a = ruido(vec2(q.x * 1.7 + vR * 9., y * 2.1 - s)), b = ruido(vec2(q.x * 3.9 + 5., y * 4.6 - s * 1.7)), c = ruido(vec2(q.x * 9., y * 9. - s * 2.6)), n = a * .55 + b * .3 + c * .15;
      float x = q.x + (n - .5) * 1.5 * smoothstep(.05, .9, y) + .10 * sin(s * 1.3 + y * 4.) * y, w = .66 * pow(max(1. - y, 0.), .62) * smoothstep(-.06, .16, y) + .02, d = abs(x) / w, f = clamp((1. - d) * 1.55 + .12 - y * (.35 + 1.35 * (1. - n)), 0., 1.);
      vec3 k = mix(vec3(.93, .27, .04), vec3(1., .62, .16), smoothstep(.05, .4, f)); k = mix(k, vec3(1., .93, .70), smoothstep(.35, .85, f)); float al = smoothstep(.0, .22, f) * mix(.72, .97, f) * smoothstep(1., .82, y); float h = exp(-dot(vec2(q.x, y - .34) * vec2(1.5, 2.1), vec2(q.x, y - .34) * vec2(1.5, 2.1)) * 2.2) * smoothstep(1., .55, abs(q.x)) * smoothstep(1., .7, y) * smoothstep(0., .1, y); color = vec4(k * al + vec3(1., .46, .12) * h * .16 * (.85 + .3 * a) * (1. - al), al); }` });
}
export function matAves() {
  return mat({ side: T.DoubleSide, uniforms: uso('t'),
    vertexShader: `in vec4 iA, iB; uniform float t; out float vL; void main() { float a = iA.w + iB.w * t * .5236, f = t * 17. + iB.x * 40., pl = smoothstep(-.4, .5, sin(t * .5 + iB.x * 30.)); vec3 p = position; float h = max(abs(p.y) - .04, 0.); p.z += h * sin(f) * .95 * pl + h * .22 * (1. - pl); vL = .62 + .3 * normal.z + .16 * sin(f) * step(.05, h); p *= 1.25; float g = a + iB.w * 1.5708, b = iB.w * .3; p.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.yz; p.xy = mat2(cos(g), sin(g), -sin(g), cos(g)) * p.xy; vec3 q = iA.xyz + vec3(cos(a), sin(a), 0.) * iB.y + p; q.z += sin(t * .7 + iB.x * 50.) * .5 + iB.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    fragmentShader: `in float vL; void main() { color = vec4(vec3(.93, .92, .9) * vL, 1.); }` });
}
