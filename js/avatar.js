// O boneco 3D. Recebe a ficha (medidas + escolhas) e devolve um grupo do three.js.
import * as T from '../lib/three.js';
import { MEDIA } from './media.js';

const S = 1.55, SX = 1.13;            // do rosto medido para o mundo do boneco
const { sin, cos, PI, abs, sign, sqrt, max, min, hypot, tanh, exp } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const spow = (v, p) => sign(v) * abs(v) ** p;
const gau = (x, s) => exp(-x * x / (2 * s * s));
const cor = c => new T.Color(c);
export const misturar = (a, b, t) => '#' + cor(a).lerp(cor(b), t).getHexString();
function sorte(n) { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const mats = new Map();
function mat(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!mats.has(k)) { if (mats.size > 300) mats.clear(); mats.set(k, new T.MeshStandardMaterial({ color: c, roughness: .62, metalness: 0, ...o })); }
  return mats.get(k);
}
function malha(geo, m, sombra = true) { const x = new T.Mesh(geo, typeof m === 'string' ? mat(m) : m); x.castShadow = sombra; x.receiveShadow = true; return x; }
function geoDe(pos, idx, uv) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Grade de pontos f(i,j) -> [x,y,z]; fecha=true costura a primeira coluna na ultima. */
function grade(nl, nc, f, fecha, uv) {
  const pos = [], idx = [], uvs = uv ? [] : null, W = fecha && !uv ? nc : nc + 1;
  for (let i = 0; i <= nl; i++) for (let j = 0; j < W; j++) { pos.push(...f(i / nl, j / nc)); if (uvs) uvs.push(j / nc, 1 - i / nl); }
  for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) {
    const a = i * W + j, b = i * W + (fecha && !uv ? (j + 1) % nc : j + 1), c = a + W, d = b + W;
    idx.push(a, c, b, b, c, d);
  }
  const g = geoDe(pos, idx, uvs);
  if (fecha && uv) { // costura as normais
    const n = g.attributes.normal;
    for (let i = 0; i <= nl; i++) { const a = i * W, b = a + nc; const v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  }
  return g;
}
const tubo = (pts, r, seg = 24, lados = 8, fecha = false) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), fecha), seg, r, lados, fecha);
const bola = (r, sx = 1, sy = 1, sz = 1, n = 20) => { const g = new T.SphereGeometry(r, n + 4, n); g.scale(sx, sy, sz); return g; };
function curva(pts, n) { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], 0)), false, 'centripetal'); return c.getPoints(n).map(p => [p.x, p.y]); }
function varios(geo, m, lista) {
  const x = new T.InstancedMesh(geo, m, lista.length), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  lista.forEach((p, i) => { e.set(...(p.r || [0, 0, 0])); q.setFromEuler(e); M.compose(new T.Vector3(...p.p), q, new T.Vector3(...(p.s?.length ? p.s : [p.s, p.s, p.s]))); x.setMatrixAt(i, M); });
  x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; return x;
}

// ---------------------------------------------------------------- medidas -> caricatura
const exagera = (v, m, k, lim) => m + tanh(k * (v - m) / lim) * lim;
function tracos(med, aj) {
  const A = n => aj[n] || 0, M = MEDIA;
  const cen = l => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length];
  // contorno
  const oval = med.oval.map((p, i) => {
    let x = exagera(p[0], M.oval[i][0], 1.9, .13), y = exagera(p[1], M.oval[i][1], 1.5, .1);
    const baixo = suave(-.05, -.5, y);
    x *= 1 + .13 * A('rosto') + .2 * A('queixo') * baixo;
    y *= 1 - .09 * A('rosto') + .12 * A('altura');
    return [x * S * SX, y * S];
  });
  // olhos
  const co = cen(med.olho), cm = cen(M.olho);
  const oc = [exagera(co[0], cm[0], 2, .035) * S * 1.17 + .035 * A('olhoDist') + .012, exagera(co[1], cm[1], 1.4, .05) * S - .045];
  const te = 1 + .22 * A('olhoTam');
  const inc = l => (l[0][1] - l[8][1]) / (l[0][0] - l[8][0]), im = inc(M.olho), ti = exagera(inc(med.olho), im, 1.35, .16);
  const olho = med.olho.map((p, i) => {
    const m = M.olho[i], x = exagera(p[0] - co[0], m[0] - cm[0], 1.9, .035);
    const y = exagera(p[1] - co[1] - inc(med.olho) * (p[0] - co[0]), m[1] - cm[1] - im * (m[0] - cm[0]), 1.9, .024);
    return [x * S * 1.68 * te, (y * 3.25 * (1 + .3 * A('olhoAbre')) + ti * .9 * x * 1.68) * S * te];
  });
  const altoOlho = max(...olho.map(p => p[1]));
  // sobrancelhas, contadas a partir do olho
  const sob = med.sob.map((l, j) => l.map((p, i) => {
    const m = M.sob[j][i];
    return [(exagera(p[0] - co[0], m[0] - cm[0], 1.5, .05) * S * 1.35 + oc[0]),
      exagera(p[1] - co[1], m[1] - cm[1], 1.8, .05) * S * 1.05 + oc[1] + altoOlho * .52];
  }));
  // boca
  const cb = [0, med.boca.fs[5][1]], cbm = [0, M.boca.fs[5][1]];
  const bc = [0, exagera(cb[1], cbm[1], 1.4, .06) * S - .02];
  const tb = 1 + .22 * A('bocaTam'), boca = {};
  for (const n in med.boca) boca[n] = med.boca[n].map((p, i) => {
    const m = M.boca[n][i], ny = n[1] === 's' ? 1 : -1, fora = n[0] === 'f' ? 1 : 0;
    const x = exagera(p[0], m[0], 1.8, .06) * S * 1.0 * tb;
    let y = exagera(p[1] - cb[1], m[1] - cbm[1], 1.8, .04) * S * 1.1 * tb;
    y += ny * fora * .022 * A('labio') * (1 - (i / 5) ** 2) + .05 * A('sorriso') * ((i / 5) ** 2 - .4);
    return [x, y + bc[1]];
  });
  for (const [f, d] of [['fs', 'ds'], ['fi', 'di']]) boca[f] = boca[f].map((p, i) => [p[0], mix(p[1], boca[d][i][1], .28)]);
  const N = med.nariz, Nm = M.nariz, tn = 1 + .3 * A('nariz');
  return { oval, oc, olho, sob, boca, nariz: {
    l: max(.085, exagera(N[0], Nm[0], 2.3, .05) * S * .9) * (1 + .32 * A('narizLarg')) * sqrt(tn),
    yb: exagera(N[1], Nm[1], 1.5, .05) * S, yp: exagera(N[2], Nm[2], 1.5, .06) * S,
    z: max(.09, exagera(N[3], Nm[3], 1.8, .07) * S * .62) * tn,
    lp: exagera(N[4], Nm[4], 2, .03) * S, zp: max(.0, exagera(N[5], Nm[5], 1.8, .06) * S * .5) } };
}

// ---------------------------------------------------------------- cabeca
function cranio(t) {
  const o = t.oval, yq = o[18][1], ref = o[5], alt = o[0][1] - yq, yt = o[0][1] + alt * .27;
  const pts = o.slice(5).map(p => [p[1], p[0] ** 2]);           // do alto para baixo
  const G = 90, w2 = [];
  for (let i = 0; i <= G; i++) {
    const y = mix(yq, yt, i / G);
    if (y >= ref[1]) { const q = (y - ref[1]) / (yt - ref[1]); w2.push(ref[0] ** 2 * (1 + .07 * sin(PI * min(1, q * 1.25))) * (1 - q ** 2.35)); }
    else { let k = 0; while (k < pts.length - 2 && pts[k + 1][0] > y) k++; const [a, b] = [pts[k], pts[k + 1]]; w2.push(max(0, mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0] || 1), 0, 1)))); }
  }
  for (let r = 0; r < 8; r++) for (let i = 1, ant = w2[0]; i < G; i++) { const v = (ant + 2 * w2[i] + w2[i + 1]) / 4; ant = w2[i]; w2[i] = v; }
  const w = y => { const p = clamp((y - yq) / (yt - yq), 0, 1) * G, i = min(G - 1, p | 0); return sqrt(max(0, mix(w2[i], w2[i + 1], p - i))); };
  const wm = max(...o.map(p => p[0])), D = wm * .3 + alt * .3, meio = (yq + yt) / 2, h = (yt - yq) / 2;
  const prof = (y, e) => D * max(0, 1 - abs((y - meio) / h) ** e) ** (1 / e);
  const frente = y => prof(y, y < meio ? 2.7 : 2.25), tras = y => prof(y, 2.1) * 1.12 * (y < meio ? mix(.72, 1, suave(yq, meio, y)) : 1);
  const n = t.nariz, P = 2.35;
  const yBase = n.yb + .035;
  const bossa = (x, y) => {
    const ax = abs(x), q = clamp((t.oc[1] + .05 - y) / (t.oc[1] + .05 - n.yp), 0, 1), acima = y > n.yp;
    const bolinha = (dx, dy, rx, ry, h) => { const q = (dx / rx) ** 2 + (dy / ry) ** 2; return q > 4 ? 0 : h * exp(-q * q * .9 - q * .35); };
    const ry = acima ? .125 : max(.075, n.yp - n.yb + .03);
    const ponta = bolinha(x, y - n.yp + .01, n.l * .66, ry, n.z), asa = bolinha(ax - n.l * .7, y - yBase, n.l * .42, .065, n.z * .5);
    const ponte = acima ? mix(n.zp * .5 + .02, n.z * .72, q ** 1.3) * exp(-((x / mix(n.lp * .75, n.l * .5, q)) ** 2)) * suave(t.oc[1] + .22, t.oc[1] - .05, y) : 0;
    let z = (ponta ** 4 + asa ** 4 + ponte ** 4) ** .25;
    z -= .035 * gau(ax - t.oc[0], .12) * gau(y - t.oc[1], .1);                    // orbitas
    z += .03 * gau(ax - t.oc[0] * 1.08, .13) * gau(y - (n.yb + .02), .09);          // macas do rosto
    z += .03 * gau(x, .12) * gau(y - (yq + .1), .07);                              // queixo
    return z;
  };
  const casca = (a, y) => { const s = sin(a), c = cos(a); return [w(y) * spow(s, 2 / P), y, (c > 0 ? frente(y) : tras(y)) * spow(c, 2 / P)]; };
  const zEm = (x, y) => { const q = min(.999, abs(x) / max(w(y), .01)); return frente(y) * (1 - q ** P) ** (1 / P) + bossa(x, y); };
  let yl = 0, best = 0; for (let y = yq; y < yt; y += .02) if (w(y) > best) { best = w(y); yl = y; }
  return { w, frente, tras, casca, zEm, bossa, yq, yt, yl: clamp(yl, t.oc[1] - .1, t.oc[1] + .2), wm: best, alt, D };
}

function pele3d(c, ficha) {
  const nl = 150, nc = 150;
  const ang = u => { const v = (u - .5) * 2 * PI; return v - .72 * sin(v); };
  const g = grade(nl, nc, (i, j) => { const y = mix(c.yt, c.yq, (1 - cos(PI * i)) / 2), a = ang(j), p = c.casca(a, y); if (cos(a) > 0) p[2] += c.bossa(p[0], y) * suave(0, .25, cos(a)); return p; }, true);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), b = cor(ficha.pele), q = new T.Color();
  const corada = cor(misturar(ficha.pele, '#e0453a', .3)), clara = cor(misturar(ficha.pele, '#fff0e6', .78));
  const t = c.t, vit = ficha.marcas === 'vitiligo';
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); q.copy(b);
    if (z > 0) q.lerp(corada, .55 * gau(abs(x) - t.oc[0] * 1.28, .1) * gau(y - (t.nariz.yb + .03), .07) + .16 * gau(x, .07) * gau(y - t.nariz.yp, .06));
    if (vit) { const n = sin(x * 7 + 1.3) * cos(y * 6.1 - .7) + .55 * sin(x * 15 + y * 13) + .3 * sin(y * 27 - x * 19); q.lerp(clara, suave(.42, .55, n)); }
    col.set([q.r, q.g, q.b], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  return malha(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .6 }));
}

/** Almofada entre duas linhas (sobrancelha, labio): fofinha no meio, presa na pele nas bordas. */
function almofada(c, cima, baixo, alt, afasta, m) {
  const n = cima.length - 1, k = 8;
  return malha(grade(k, n, (i, j) => {
    const a = cima[Math.round(j * n)], b = baixo[Math.round(j * n)], x = mix(a[0], b[0], i), y = mix(a[1], b[1], i);
    return [x, y, c.zEm(x, y) + afasta + alt * sqrt(max(0, 1 - (2 * i - 1) ** 2)) * sqrt(max(0, 1 - (2 * j - 1) ** 8))];
  }), m, false);
}

function texOlho(iris, contorno, e, lado) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
  const alt = (max(...contorno.map(p => p[1])) - min(...contorno.map(p => p[1]))), esc = 256 / (2 * e);
  const r = clamp(alt * .56, e * .4, e * .62) * esc, cx = 128 - lado * 5, cy = 128 - (max(...contorno.map(p => p[1])) + min(...contorno.map(p => p[1]))) / 2 * esc - 1;
  const esc2 = misturar(iris, '#000000', .55), cl = misturar(iris, '#ffffff', .3);
  x.fillStyle = esc2; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  const g = x.createRadialGradient(cx, cy + r * .45, r * .1, cx, cy, r); g.addColorStop(0, cl); g.addColorStop(.55, iris); g.addColorStop(1, misturar(iris, '#000000', .3));
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * .88, 0, 7); x.fill();
  x.fillStyle = '#140d0b'; x.beginPath(); x.arc(cx, cy, r * .5, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + r * .3, cy - r * .32, r * .22, 0, 7); x.fill();
  x.globalAlpha = .75; x.beginPath(); x.arc(cx - r * .32, cy + r * .34, r * .11, 0, 7); x.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

function rosto(g, c, ficha) {
  const t = c.t, pele = ficha.pele, escura = misturar(pele, '#3a120a', .5);
  const partes = { olhos: [] };
  const pts = curva([...t.olho, t.olho[0]], 48).slice(0, 48), e = max(...t.olho.map(p => hypot(...p))) * 1.04;
  for (const lado of [1, -1]) {
    const o = new T.Group(), zc = c.zEm(t.oc[0], t.oc[1]);
    o.position.set(lado * t.oc[0], t.oc[1], zc);
    const L = pts.map(p => [p[0] * lado, p[1]]), z = (x, y) => c.zEm(lado * t.oc[0] + x, t.oc[1] + y) - zc;
    const pos = [0, 0, .062], uv = [.5, .5], idx = [], R = 9;
    for (let r = 1; r <= R; r++) for (const p of L) { const q = r / R, x = p[0] * q, y = p[1] * q; pos.push(x, y, z(p[0] * q, p[1] * q) * 1 + .012 + .05 * (1 - q * q)); uv.push(.5 + x / (2 * e), .5 + y / (2 * e)); }
    const N = L.length;
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; lado > 0 ? idx.push(0, 1 + k, 1 + j) : idx.push(0, 1 + j, 1 + k); for (let r = 0; r < R - 1; r++) { const a = 1 + r * N + j, b = 1 + r * N + k, d = a + N, f = b + N; lado > 0 ? idx.push(a, b, d, b, f, d) : idx.push(a, d, b, b, d, f); } }
    const m = new T.MeshStandardMaterial({ map: texOlho(ficha.olho, t.olho, e, lado), roughness: .25, side: T.DoubleSide });
    const globo = malha(geoDe(pos, idx, uv), m, false); globo.receiveShadow = false; o.add(globo);
    // palpebras: contorno de cima mais grosso
    const p3 = l => l.map(p => [p[0], p[1], z(p[0], p[1]) + .02]);
    const cima = p3([...L.slice(24), L[0]].length ? [...L.slice(0, 25)] : L), baixo = p3([...L.slice(24), L[0]]);
    o.add(malha(tubo(cima, .0155 * (1 + .55 * (ficha.cilios ? 1 : 0)), 30, 7), '#2a1a17', false));
    o.add(malha(tubo(baixo, .0075, 30, 6), escura, false));
    const dobra = cima.slice(3, 23).map(p => [p[0] * 1.04, p[1] + .038, z(p[0] * 1.04, p[1] + .038) + .006]);
    o.add(malha(tubo(dobra, .0085, 24, 6), misturar(pele, '#5a1d10', .28), false));
    if (ficha.cilios) for (const k of [1, 3, 5]) { const p = cima[k]; o.add(malha(tubo([p, [p[0] + lado * .035, p[1] + .025, p[2] + .012], [p[0] + lado * .06, p[1] + .055, p[2] + .008]], .008, 6, 5), '#2a1a17', false)); }
    g.add(o); partes.olhos.push(o);
    // sobrancelha
    const gs = 1 + .55 * (ficha.aj.sobr || 0), a = curva(t.sob[0], 24), b = curva(t.sob[1], 24);
    const Cc = a.map((p, i) => { const h = b[i], my = (p[1] + h[1]) / 2, mx = (p[0] + h[0]) / 2, q = i / 24, f = gs * 1.05 * mix(1, .55, q ** 2); return [[mx + (p[0] - mx) * f, my + (p[1] - my) * f], [mx + (h[0] - mx) * f, my + (h[1] - my) * f]]; });
    const cs = Cc.map(v => [v[0][0] * lado, v[0][1]]), bs = Cc.map(v => [v[1][0] * lado, v[1][1]]);
    const sm = mat(ficha.sobCor, { side: T.DoubleSide, roughness: .8 });
    const s = almofada(c, cs, bs, .03, .008, sm); g.add(s);
  }
  // boca
  const inteiro = l => { const v = [...l].reverse(); return curva([...v.map(p => [-p[0], p[1]]), ...l.slice(1)], 40); };
  const F = inteiro(t.boca.fs), D = inteiro(t.boca.ds), d = inteiro(t.boca.di), f = inteiro(t.boca.fi);
  const abre = D[20][1] - d[20][1], aberta = abre > .028;
  if (!aberta) for (let i = 0; i <= 40; i++) { const m = (D[i][1] + d[i][1]) / 2; D[i][1] = d[i][1] = m; }
  const lab = mat(ficha.labio, { side: T.DoubleSide, roughness: .45 });
  g.add(almofada(c, F, D, .026, .004, lab), almofada(c, d, f, .034, .004, lab));
  if (aberta) {
    const plano = (a, b, z, m) => malha(grade(4, 40, (i, j) => { const p = a[Math.round(j * 40)], q = b[Math.round(j * 40)], x = mix(p[0], q[0], i), y = mix(p[1], q[1], i); return [x, y, c.zEm(x, y) + z]; }), m, false);
    g.add(plano(D, d, .004, mat('#5b1220', { side: T.DoubleSide })));
    const meio = D.map((p, i) => [p[0], mix(p[1], d[i][1], .72)]);
    g.add(plano(D, meio, .011, mat('#ffffff', { side: T.DoubleSide, roughness: .3 })));
  } else g.add(malha(tubo(D.map(p => [p[0], p[1], c.zEm(p[0], p[1]) + .02]), .0075, 40, 6), misturar(ficha.labio, '#2a0508', .6), false));
  // cantinhos do sorriso
  for (const s of [1, -1]) { const p = F[s > 0 ? 40 : 0]; g.add(malha(tubo([[p[0] + s * .012, p[1] + .03], [p[0] + s * .03, p[1]], [p[0] + s * .014, p[1] - .028]].map(q => [q[0], q[1], c.zEm(q[0], q[1]) + .002]), .0065, 8, 5), misturar(pele, '#5a1d10', .3), false)); }
  // orelhas
  partes.orelha = [];
  for (const s of [1, -1]) {
    const y = mix(t.oc[1], t.nariz.yb, .5), x = c.w(y), o = new T.Group();
    o.position.set(s * (x + .015), y, -.05); o.rotation.set(0, s * -.45, s * -.12);
    o.add(malha(bola(.15, .5, 1.12, .8), pele), malha(bola(.1, .42, 1.05, .7), misturar(pele, '#8a2a1a', .28)));
    o.children[1].position.set(s * .036, .008, .035); g.add(o); partes.orelha.push(o);
  }
  // sardas e pinta
  const R = sorte(77), ponto = (x, y, r, m) => { const b = malha(bola(r, 1, 1, .35, 8), m, false); b.position.set(x, y, c.zEm(x, y) + .001); return b; };
  if (ficha.marcas === 'sardas') for (const s of [1, -1]) for (let i = 0; i < 13; i++) g.add(ponto(s * (t.oc[0] * .55 + R() * .3), t.nariz.yp + .02 + (R() - .5) * .15, .0085 + R() * .006, misturar(pele, '#8a3d14', .5)));
  if (ficha.marcas === 'pinta') g.add(ponto(t.boca.fs[5][0] + .05, bcY(t) + .1, .018, '#3a1d14'));
  if (ficha.barba && ficha.barba !== 'nao') barba(g, c, ficha, F, f);
  return partes;
}
const bcY = t => t.boca.fs[5][1];

function barba(g, c, ficha, F, f) {
  const t = c.t, tipo = ficha.barba, m = mat(misturar(ficha.barbaCor || ficha.cab.cor, ficha.pele, tipo === 'rala' ? .55 : .05), { side: T.DoubleSide, roughness: .9 });
  const e = tipo === 'rala' ? .012 : .055, xb = F[40][0];
  if (tipo !== 'bigode') {
    const largo = tipo !== 'cavanhaque', X = largo ? .96 : 0;
    g.add(malha(grade(26, 60, (i, j) => {
      const u = 2 * j - 1;
      if (!largo) { // queixo
        const x = u * xb * .85, topo = f[Math.round(clamp((x / xb + 1) / 2, 0, 1) * 40)][1] - .015, y = mix(topo, c.yq - .02, i), b = sqrt(max(0, (1 - u ** 4) * (1 - (2 * i - 1) ** 6)));
        return [x * mix(1, .8, i), y, c.zEm(x * mix(1, .8, i), max(y, c.yq + .02)) + e * b * 1.4 - .01];
      }
      const a = u * 1.5, k = abs(u), topo = mix(f[Math.round(clamp((sin(a) * c.w(t.nariz.yb) / xb + 1) / 2, 0, 1) * 40)][1] - .015, t.oc[1] - .1, suave(.35, .95, k));
      const y = mix(topo, c.yq + .012, i), p = c.casca(a, y), b = sqrt(max(0, (1 - (2 * i - 1) ** 6) * (1 - u ** 10))), q = 1 + e * b / max(.25, hypot(p[0], p[2]));
      return [p[0] * q, y - e * .8 * i, p[2] * q + c.bossa(p[0], y) * (cos(a) > 0 ? 1 : 0) - .006 + e * .3 * b];
    }), m));
  }
  const big = curva([[-xb * 1.02, F[0][1] - .01], [-xb * .5, mix(F[10][1], t.nariz.yb, .5)], [0, mix(F[20][1], t.nariz.yb, .55)], [xb * .5, mix(F[30][1], t.nariz.yb, .5)], [xb * 1.02, F[40][1] - .01]], 40);
  g.add(almofada(c, big, F.map(p => [p[0] * 1.03, p[1] + .004]), e * .8, .002, m));
}

// ---------------------------------------------------------------- cabelo
const voltas = a => ((a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
/** Superficie do cabelo: desce do alto da cabeca ate a borda yB(a), com grossura G(a,s,y). */
function superficie(c, o) {
  const yc = c.yl, H = c.yt - yc, L1 = H * PI / 2;
  const ponto = (a, s, extra = 0) => {
    const yb = o.borda(a), Lt = yb > yc ? L1 * Math.acos(clamp((yb - yc) / H, -1, 1)) / (PI / 2) : L1 + (yc - yb), q = s * Lt;
    const y = q < L1 ? yc + H * cos(q / L1 * PI / 2) : yc - (q - L1);
    const segue = o.solto ? c.casca(a, max(y, yc)) : c.casca(a, max(y, c.yq + .1));
    let p = segue; p[1] = y;
    const e = (1 - s) * Lt, rim = o.rim ?? .13, beira = e < rim ? sqrt(max(0, 1 - (1 - e / rim) ** 2)) : 1;
    let g = (o.grosso(a, s, y) + extra) * mix(o.piso ?? .0, 1, beira) - (1 - beira) * .025;
    if (y > yc) { const v = [p[0], y - yc + H * .25, p[2]], l = hypot(...v); p = [p[0] + v[0] / l * g, y + v[1] / l * g, p[2] + v[2] / l * g]; }
    else { const abre = 1 + (o.abre || 0) * (yc - y), l = max(.05, hypot(p[0], p[2])); p = [p[0] * abre + p[0] / l * g, y, p[2] * abre + p[2] / l * g]; }
    return p;
  };
  return { ponto, malha: (m, nl = 46, nc = 150) => malha(grade(nl, nc, (i, j) => { const v = (j - .5) * 2 * PI; return ponto(v - .35 * sin(v), mix(.001, 1, i)); }, true), m) };
}
/** Espalha pontos pela superficie com espacamento quase igual. */
function espalhar(sup, passo, semente = 5, de = 0, ate = 1) {
  const R = sorte(semente), out = [];
  const nl = 40; let ant = null, acc = passo;
  for (let i = 0; i <= nl; i++) {
    const s = mix(de, ate, i / nl), q = sup.ponto(PI / 2, s); if (ant) acc += hypot(q[0] - ant[0], q[1] - ant[1], q[2] - ant[2]); ant = q;
    if (acc < passo && i) continue; acc = 0;
    const r = max(.02, hypot(q[0], sup.ponto(0, s)[2])) * .75, n = max(1, Math.round(2 * PI * r / passo)), f = R() * 6;
    for (let j = 0; j < n; j++) { const a = voltas(f + j / n * 2 * PI + (R() - .5) * .25), p = sup.ponto(a, clamp(s + (R() - .5) * .03, 0, 1)); out.push({ p, a, s, k: R() }); }
  }
  return out;
}

function cabelo(g, c, ficha, chapeu) {
  const h = ficha.cab, tipo = h.tipo; if (tipo === 'careca') return;
  const t = c.t, dy = (f) => mix(c.yq, t.oval[0][1], f + .5);
  const m = mat(h.cor, { side: T.DoubleSide, roughness: .55 }), mc = mat(misturar(h.cor, '#000000', .16), { side: T.DoubleSide, roughness: .7 });
  const V = 1 + .55 * (h.vol || 0), yH = clamp(dy((h.linha ?? .64) - .1), t.oc[1] + .2, c.yt - .1);
  const topoSob = max(...t.sob[0].map(p => p[1]));
  const yF = min(yH, mix(topoSob + .1, topoSob - .03, .4));                      // altura da franja
  const comp = clamp(h.comp ?? 0, -1, 1);
  const R = sorte(31);
  const baixo = ch => ch ? (y => suave(chapeu.y - .02, chapeu.y - .28, y)) : (() => 1);
  const some = baixo(chapeu);
  const frente = (a, tem) => {                // linha da testa
    const k = abs(a), base = tem ? yF + .02 * sin(a * 11) : yH + .035 * gau(k - .6, .17) - .06 * suave(.55, 1, k);
    return base;
  };
  // corte curto: contorna a orelha e termina na nuca
  const bordaCurta = nuca => a => { const k = abs(a), or = mix(t.oc[1], t.nariz.yb, .5); const lado = or + .17; return mix(mix(frente(a, h.franja), t.oc[1] - .02, suave(.92, 1.12, k)), mix(lado, nuca, suave(1.75, 2.3, k)), suave(1.22, 1.45, k)); };
  const bordaLonga = (yb, ab = .82) => a => { const k = abs(a); return mix(frente(a, h.franja), yb + .03 * sin(a * 9), suave(ab, ab + .3, k)); };
  const risca = (a, s) => 1 - .5 * gau(voltas(a - (h.risca ?? .35)), .05) * suave(.12, .4, s);
  const nuca = c.yq + .25;
  const add = x => { g.add(x); return x; };
  const cap = (o, mm = m) => { const s = superficie(c, o); add(s.malha(mm)); return s; };
  const bolas = (lista, r, mm = m, det = 2) => add(varios(new T.IcosahedronGeometry(1, det), mm, lista.map(q => ({ p: q.p, s: r * (.82 + q.k * .4) * mix(.05, 1, some(q.p[1])) }))));
  const trancar = (pts, r, passo = 1.05) => { const cur = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n = max(3, cur.getLength() / (r * passo) | 0), out = []; for (let i = 0; i <= n; i++) { const p = cur.getPointAt(i / n), z = i % 2 ? 1 : -1, f = i > n - 1 ? .7 : 1; out.push({ p: [p.x + z * r * .38, p.y, p.z], s: [r * f, r * .95 * f, r * f], r: [0, 0, z * .6] }); } return out; };
  const esfera = new T.IcosahedronGeometry(1, 2);

  if (tipo === 'raspado') { cap({ borda: bordaCurta(nuca + .05), grosso: () => .022, rim: .05 }, mat(misturar(h.cor, ficha.pele, .28), { side: T.DoubleSide, roughness: .95 })); return; }

  if (tipo === 'curto' || tipo === 'topete' || tipo === 'espetado') {
    const alto = tipo === 'topete' ? .2 : tipo === 'espetado' ? .1 : .115, lado = tipo === 'topete' ? .035 : .06;
    cap({ borda: bordaCurta(nuca), rim: .1, grosso: (a, s, y) => {
      const topo = suave(c.yl + .05, c.yt - .15, y), fr = suave(1.5, .2, abs(a));
      let q = mix(lado, alto, topo) + (tipo === 'topete' ? .17 * fr * suave(.35, .95, s) * topo : .045 * fr * topo * suave(.2, .7, s));
      q *= V * (chapeu ? mix(.25, 1, some(y)) : 1);
      return q * (1 + .16 * sin(a * 13 + s * 7 + (h.risca ?? .35) * 9) * suave(.12, .5, s)) * (tipo === 'curto' ? risca(a, s) : 1);
    } });
    if (tipo === 'espetado' && !chapeu) { const s = superficie(c, { borda: bordaCurta(nuca), grosso: () => .1 * V, rim: .1 }); add(varios(new T.ConeGeometry(.5, 1, 7), m, espalhar(s, .17, 9, 0, .82).filter(q => q.p[1] > c.yl + .12).map(q => { const v = new T.Vector3(q.p[0] * .8, q.p[1] - c.yl + .25, q.p[2] * .8 + .12).normalize(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v)); const l = .24 * V * (.8 + q.k * .5); return { p: [q.p[0] + v.x * l * .3, q.p[1] + v.y * l * .3, q.p[2] + v.z * l * .3], s: [.17, l, .17], r: [e.x, e.y, e.z] }; }))); }
    return;
  }
  const mech = (n, f, on = 0) => (a, s, y) => 1 + f * sin(a * n + on * sin(y * 7)) * suave(.1, .4, s);
  if (tipo === 'chanel' || tipo === 'longo' || tipo === 'ondulado') {
    const yb = tipo === 'chanel' ? c.yq + .12 - comp * .25 : c.yq - .62 - comp * .35;
    const on = tipo === 'ondulado' ? 1.5 : 0, f = mech(15, on ? .24 : .13, on);
    cap({ borda: bordaLonga(yb), solto: true, abre: tipo === 'chanel' ? .06 : .02 + on * .08, rim: tipo === 'chanel' ? .2 : .3,
      grosso: (a, s, y) => { const topo = suave(c.yl, c.yt, y); let q = mix(.13, .12, topo) * V + (tipo === 'chanel' ? .07 * V * gau(y - (yb + .3), .25) : 0); q += on * .045 * sin(y * 9 + a * 2) * (1 - topo); if (chapeu) q *= mix(.3, 1, some(y)); return q * f(a, s, y) * risca(a, s); } });
    return;
  }
  if (tipo === 'cachoCurto' || tipo === 'cachos' || tipo === 'black' || tipo === 'crespoCurto') {
    const longo = tipo === 'cachos', bk = tipo === 'black', cc = tipo === 'crespoCurto';
    const yb = longo ? c.yq - .3 - comp * .4 : bk ? t.nariz.yb - .12 - comp * .12 : 0;
    const G = (bk ? .3 : cc ? .07 : .15) * V, r = bk ? .078 : cc ? .058 : longo ? .115 : .105;
    const borda = longo ? bordaLonga(yb, .88) : bk ? bordaLonga(yb, .95) : bordaCurta(nuca + .02);
    const gr = (a, s, y) => { let q = G * (bk ? mix(.35, 1, suave(1, .75, s)) : 1); if (chapeu) q *= mix(.12, 1, some(y)); return q; };
    const s = superficie(c, { borda, grosso: gr, solto: longo || bk, rim: .16, abre: longo ? .1 : 0 }); add(s.malha(mc));
    bolas(espalhar(s, r * (bk || cc ? 1.12 : 1.2), 7, 0, bk || cc ? .97 : .95).filter(q => !longo || q.p[1] > c.yl - .1 || abs(q.a) > .9), r, m, bk || cc ? 1 : 2);
    if (longo) for (let i = 0; i < 30; i++) { // molinhas
      const a = voltas(.98 + i / 29 * (2 * PI - 1.96)), ini = .5, pts = [], fase = R() * 6, rr = .055, comprido = .97 + R() * .06;
      for (let k = 0; k <= 34; k++) { const q = s.ponto(a, min(1, mix(ini, 1, k / 34) * .93 * comprido), .05); pts.push([q[0] + rr * cos(k * .95 + fase), q[1], q[2] + rr * sin(k * .95 + fase)]); }
      add(malha(tubo(pts, .042, 90, 6), m));
    }
    return;
  }
  if (tipo === 'trancas' || tipo === 'nago' || tipo === 'duasTrancas') {
    const solta = tipo === 'trancas';
    const nn = solta ? 13 : 11, s = superficie(c, { borda: bordaCurta(nuca), rim: .08, grosso: (a, q, y) => (.03 + .045 * abs(cos(a * nn)) ** .6 * (1 + .35 * sin(q * 70 + sign(sin(a * nn * 2)) * 1.2))) * (chapeu ? mix(.4, 1, some(y)) : 1) });
    add(s.malha(m, 90, 180));
    if (solta || tipo === 'nago') {
      const n = solta ? 26 : 9, yb = (solta ? c.yq - .5 : c.yq - .25) - comp * .4, l = [];
      const v = superficie(c, { borda: () => yb, solto: true, grosso: () => .06, rim: .02 });
      for (let i = 0; i < n; i++) { const a0 = solta ? 1.02 : 2.05, a = voltas(a0 + i / (n - 1) * (2 * PI - 2 * a0)), p = [], cam = i % 2 * .04; for (let k = 0; k <= 9; k++) { const q = v.ponto(a, mix(solta ? .3 : .52, .97 - R() * .02, k / 9), cam); p.push(q); } l.push(...trancar(p, solta ? .058 : .068)); if (h.contas !== false) { const f = p[9]; l.fim = l.fim || []; l.fim.push({ p: [f[0], f[1] - .06, f[2]], s: .055 }); } }
      add(varios(esfera, m, l)); if (l.fim) add(varios(esfera, mat(ficha.cab.enfeite || '#ffc52e', { roughness: .35 }), l.fim));
    } else for (const z of [1, -1]) {
      const y0 = mix(t.oc[1], t.nariz.yb, .9), x = c.w(y0) + .12, l = trancar([[z * x * .93, y0 + .1, -.12], [z * (x + .06), y0 - .15, -.02], [z * (x + .02), c.yq - .1, .16], [z * (x - .06), c.yq - .5 - comp * .3, .3]], .115, .95);
      add(varios(esfera, m, l)); const f = l[l.length - 1].p;
      const b = malha(new T.TorusGeometry(.07, .035, 10, 18), h.enfeite || '#ffc52e'); b.rotation.x = PI / 2; b.position.set(f[0], f[1] - .02, f[2]); add(b);
      const p = malha(bola(.09, .9, 1.4, .9, 12), m); p.position.set(f[0], f[1] - .13, f[2]); add(p);
    }
    return;
  }
  // presos: capa rente + volumes
  const s = cap({ borda: bordaCurta(nuca + .08), rim: .1, grosso: (a, q, y) => .07 * mix(1, V, .4) * (1 + .13 * sin(a * 22)) * (chapeu ? mix(.4, 1, some(y)) : 1) });
  const eli = h.enfeite || '#ffc52e', elastico = (p, r, rot = [PI / 2, 0, 0]) => { const b = malha(new T.TorusGeometry(r, .04, 10, 24), eli); b.position.set(...p); b.rotation.set(...rot); add(b); };
  if (tipo === 'puffs' && !chapeu) for (const z of [1, -1]) {
    const k = [z * c.wm * .82, c.yt + .08, -.08], r = .3 * V, l = [], n = 90;
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = sqrt(1 - y * y), f = i * 2.39996; l.push({ p: [k[0] + r * q * cos(f), k[1] + r * y, k[2] + r * q * sin(f)], k: R() }); }
    add(malha(bola(r, 1, 1, 1, 16), mc)).position.set(...k); bolas(l, .085, m, 1); elastico([k[0] * .8, k[1] - r * .8, k[2]], .13, [PI / 2, z * .5, 0]);
  }
  if (tipo === 'coque' && !chapeu) { const y = c.yt + .16, r = .27 * V; const b = malha(grade(24, 48, (i, j) => { const a = i * PI, f = j * 2 * PI, q = r * (1 + .06 * sin(f * 3 + a * 9)); return [q * sin(a) * cos(f) * 1.1, q * cos(a) * .92, q * sin(a) * sin(f)]; }, true), mat(h.cor, { side: T.DoubleSide, roughness: .55 })); b.position.set(0, y, -.12); add(b); elastico([0, y - r * .72, -.12], .16); }
  if (tipo === 'rabo') {
    const y0 = c.yt - .2, z0 = -c.D * .95, f = [[0, y0, z0], [.12, y0 + .22, z0 - .22], [.42, y0 - .05, z0 - .3], [.72, y0 - .6, z0 - .1], [.78, c.yq - .15 - comp * .35, z0 + .25]];
    const cur = new T.CatmullRomCurve3(f.map(p => new T.Vector3(...p))), fr = cur.computeFrenetFrames(40);
    add(malha(grade(40, 26, (i, j) => { const k = Math.round(i * 40), p = cur.getPointAt(i), a = j * 2 * PI, r = (.05 + .21 * V * sin(PI * i ** .62) ** .8) * (1 + .12 * sin(a * 6 + i * 4)), n = fr.normals[k], b = fr.binormals[k]; return [p.x + r * (n.x * cos(a) + b.x * sin(a)), p.y + r * (n.y * cos(a) + b.y * sin(a)), p.z + r * (n.z * cos(a) + b.z * sin(a))]; }, true), m)); elastico([0.02, y0 + .06, z0 - .06], .1, [.7, 0, 0]);
  }
}

// ---------------------------------------------------------------- na cabeca
const COBRE = { turbante: 1, lenco: 1, touca: 1, bone: 1 };
function cobrir(g, c, ficha) {
  const { tipo, cor: k, cor2 = '#ffffff' } = ficha.cabeca, t = c.t, m = mat(k, { side: T.DoubleSide, roughness: .8 }), testa = mix(max(...t.sob[0].map(p => p[1])), c.yt, .3);
  const vol = ficha.cab.tipo === 'careca' ? 0 : .03;
  if (tipo === 'lenco') {
    const s = superficie(c, { borda: a => mix(testa - .02, c.yq - .42, suave(.8, 1.12, abs(a))), solto: true, rim: .06, piso: .7, abre: .05, grosso: (a, q, y) => .1 + .012 * sin(a * 9 + y * 8) }); g.add(s.malha(m));
    g.add(malha(grade(30, 90, (i, j) => { const a = j * 2 * PI, y = mix(c.yq + .1, c.yq - .55, i), f = suave(1.4, .3, abs(voltas(a))), r = (mix(c.wm * .86, c.wm * 1.12, sin(i * PI * .75)) ) * (1 + .03 * sin(i * 26 + a * 2)); return [r * sin(a), y - .12 * f * (1 - i) - .05 * f, r * cos(a) * .92 * (cos(a) > 0 ? mix(.82, 1, i) : 1)]; }, true), m));
    return;
  }
  if (tipo === 'turbante') {
    const s = superficie(c, { borda: a => testa + .06 - .1 * (1 - cos(a)), rim: .1, piso: .5, grosso: (a, q, y) => .16 + .16 * suave(c.yl, c.yt, y) }); g.add(s.malha(m));
    const m2 = mat(misturar(k, '#000000', .1), { roughness: .8 });
    [[1, .02, 1], [1.07, .12, -1], [1.1, .23, 1], [1.02, .35, -1], [.86, .47, 1]].forEach(([f, dy, d], n) => {
      const p = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI; p.push([(c.wm * .97 + .07) * f * sin(a), testa + dy + d * .12 * sin(a) - .1 * (1 - cos(a)), (c.D + .06) * f * cos(a)]); }
      g.add(malha(tubo(p, .105, 90, 10, true), n % 2 ? m2 : m)); });
    const y = testa + .2, z = c.D * 1.08 + .16, n = malha(bola(.1, 1, 1.15, .6), mat(cor2, { roughness: .3 })); n.position.set(0, y, z); g.add(n);
    return;
  }
  if (tipo === 'bone' || tipo === 'touca') {
    const tc = tipo === 'touca', y0 = testa + (tc ? .03 : -.01), bd = a => y0 - .11 * (1 - cos(a)), s = superficie(c, { borda: bd, rim: .03, piso: .95, grosso: (a, q) => .13 + vol + (tc ? .03 * abs(sin(a * 14)) + .05 * (1 - q) : 0) });
    g.add(s.malha(m));
    if (tc) { const anel = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, y = bd(a) + .05, q = c.casca(a, y), l = hypot(q[0], q[2]), f = (l + .13 + vol) / l; anel.push([q[0] * f, y, q[2] * f]); } g.add(malha(tubo(anel, .09, 80, 10, true), cor2)); const p = malha(bola(.17), cor2); p.position.set(0, c.yt + .28, -.03); g.add(p); }
    else {
      g.add(malha(grade(14, 40, (i, j) => { const a = (j - .5) * PI * .92, q = s.ponto(a, .9), e = .58 * cos(a) ** .5; return [q[0] * (1 - .05 * i), q[1] + .03 - .24 * i ** 1.35 - .05 * sin(a) ** 2, q[2] - .05 + e * i]; }), mat(cor2, { side: T.DoubleSide, roughness: .7 })));
      const b = malha(bola(.05), cor2); b.position.set(0, c.yt + .15 + vol, 0); g.add(b);
    }
    return;
  }
  const topoY = c.yt + (ficha.cab.tipo === 'careca' || ficha.cab.tipo === 'raspado' ? .02 : .1), dentro = ['black'].includes(ficha.cab.tipo) ? .24 * (1 + .55 * (ficha.cab.vol || 0)) : .1;
  const arco = r => { const p = []; for (let i = 0; i <= 24; i++) { const a = (i / 24 - .5) * PI; const y = mix(c.yl - .1, c.yt, cos(a)); p.push([(c.wm + .06 + dentro) * sin(a), y + dentro * cos(a), .1]); } return tubo(p, r, 48, 8); };
  if (tipo === 'gato') { g.add(malha(arco(.035), k)); for (const q of [1, -1]) { const o = malha(new T.ConeGeometry(.19, .34, 20), k), i = malha(new T.ConeGeometry(.12, .24, 20), cor2); o.scale.z = i.scale.z = .5; o.position.set(q * .4, topoY + dentro + .06, .1); i.position.set(q * .4, topoY + dentro + .035, .15); o.rotation.z = i.rotation.z = q * -.35; g.add(o, i); } }
  if (tipo === 'laco') { const o = new T.Group(); for (const q of [1, -1]) { const l = malha(bola(.17, 1.15, .8, .5), k); l.position.x = q * .17; l.rotation.z = q * .35; o.add(l); } o.add(malha(bola(.08), cor2)); o.position.set(c.wm * .55, c.yt + dentro * .7 - .1, c.D * .55); o.rotation.set(-.3, .4, -.4); g.add(o); }
  if (tipo === 'flor') { const o = new T.Group(); for (let i = 0; i < 6; i++) { const l = malha(bola(.1, 1, 1, .45), k); l.position.set(.12 * cos(i * PI / 3), .12 * sin(i * PI / 3), 0); o.add(l); } const b = malha(bola(.08), cor2); b.position.z = .04; o.add(b); o.position.set(c.wm * .86 + dentro * .4, c.yl + .3, c.D * .5 + dentro * .5); o.rotation.y = .8; g.add(o); }
  if (tipo === 'coroa') { g.add(malha(arco(.04), k)); for (let i = -2; i <= 2; i++) { const b = malha(new T.ConeGeometry(.075, .24 - abs(i) * .04, 12), k), j = malha(bola(.045), cor2); const x = i * .17, y = topoY + dentro + .04 - abs(i) ** 2 * .022; b.position.set(x, y, .1); j.position.set(x, y + .13 - abs(i) * .02, .1); g.add(b, j); } }
}

function acessorios(g, c, ficha, partes) {
  const t = c.t, x = ficha.oculos;
  if (x && x.tipo !== 'nao') {
    const y = t.oc[1] - .01, rx = max(...t.olho.map(p => abs(p[0]))) * 1.28, R = clamp(rx, .17, t.oc[0] * .93), z = max(c.zEm(t.oc[0], y) + .1, c.zEm(0, y) + .02), m = mat(x.cor, { roughness: .35 });
    const forma = { redondo: a => [R * cos(a), R * sin(a)], quadrado: a => [R * 1.04 * spow(cos(a), .45), R * .82 * spow(sin(a), .45)], gatinho: a => [R * 1.04 * spow(cos(a), .75) + .02, R * .8 * spow(sin(a), .75) + .07 * max(0, cos(a)) * max(0, sin(a) + .4)], escuro: a => [R * 1.06 * spow(cos(a), .55), R * .88 * spow(sin(a), .6)] }[x.tipo];
    for (const s of [1, -1]) {
      const p = []; for (let i = 0; i < 36; i++) { const [a, b] = forma(i / 36 * 2 * PI); p.push([s * (t.oc[0] + a), y + b, z - .1 * max(0, (t.oc[0] + a) / c.wm - .35)]); }
      g.add(malha(tubo(p, .021, 72, 8, true), m));
      const pos = [s * t.oc[0], y, z], idx = []; p.forEach((q, i) => { pos.push(...q); idx.push(0, 1 + i, 1 + (i + 1) % 36); });
      g.add(malha(geoDe(pos, idx), x.tipo === 'escuro' ? new T.MeshStandardMaterial({ color: '#15181f', roughness: .15, side: T.DoubleSide, transparent: true, opacity: .88 }) : new T.MeshStandardMaterial({ color: '#ffffff', roughness: .1, side: T.DoubleSide, transparent: true, opacity: .05, depthWrite: false }), false));
      const e = p[0], o = partes.orelha[s > 0 ? 0 : 1].position; g.add(malha(tubo([e, [s * (max(abs(o.x), abs(e[0])) + .04), y + .03, e[2] - .22], [o.x + s * .03, o.y + .13, o.z]], .018, 16, 6), m));
    }
    const a = forma(PI)[0]; g.add(malha(tubo([[-(t.oc[0] + a), y + .02, z], [0, y + .055, z + .03], [t.oc[0] + a, y + .02, z]], .02, 12, 7), m));
  }
  const ex = ficha.extras || {};
  const o = partes.orelha;
  const pend = (s, f) => { const p = o[s > 0 ? 0 : 1].position; f(p, s); };
  if (ex.aparelho) for (const s of ex.aparelho === 'dois' ? [1, -1] : [1]) pend(s, (p) => { // aparelho auditivo
    const m = mat(ficha.corAparelho || '#2b7bff', { roughness: .3 });
    g.add(malha(tubo([[p.x + s * .06, p.y + .19, p.z + .02], [p.x + s * .1, p.y + .12, p.z - .08], [p.x + s * .1, p.y - .04, p.z - .1]], .048, 14, 10), m));
    g.add(malha(tubo([[p.x + s * .06, p.y + .2, p.z + .04], [p.x + s * .12, p.y + .16, p.z + .13], [p.x + s * .11, p.y + .02, p.z + .13], [p.x + s * .06, p.y - .02, p.z + .08]], .016, 18, 6), '#dff1ff'));
    const b = malha(bola(.045), m); b.position.set(p.x + s * .055, p.y - .02, p.z + .08); g.add(b);
  });
  if (ex.brinco) for (const s of [1, -1]) pend(s, p => { const b = malha(bola(.045), mat(ficha.corBrinco || '#ffc52e', { roughness: .2, metalness: .3 })); b.position.set(p.x + s * .04, p.y - .16, p.z + .06); g.add(b); });
  if (ex.fone) { const f = ficha.cab.tipo === 'black' || ficha.cab.tipo === 'cachos' ? .2 : .1, p = []; for (let i = 0; i <= 24; i++) { const a = (i / 24 - .5) * PI; p.push([(c.wm + .14) * sin(a), mix(o[0].position.y, c.yt + f, max(0, cos(a)) ** .7), -.04]); } g.add(malha(tubo(p, .042, 50, 8), '#2d3142')); for (const s of [1, -1]) { const b = malha(new T.CylinderGeometry(.17, .17, .13, 24), ficha.corFone || '#ff4f6d'); b.rotation.z = PI / 2; b.position.set(s * (c.wm + .13), o[0].position.y, -.02); g.add(b); } }
}

// ---------------------------------------------------------------- corpo
function texRoupa(r) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = r.cor; x.fillRect(0, 0, 1024, 512); x.fillStyle = r.cor2;
  if (r.tipo === 'listrada') for (let i = 0; i < 5; i++) x.fillRect(0, 70 + i * 92, 1024, 42);
  if (r.tipo === 'jaqueta') { x.beginPath(); x.moveTo(460, 0); x.lineTo(564, 0); x.lineTo(550, 512); x.lineTo(474, 512); x.fill(); }
  if (r.tipo === 'xadrez') { x.globalAlpha = .55; for (let i = 0; i < 16; i++) x.fillRect(i * 64, 0, 28, 512); for (let i = 0; i < 6; i++) x.fillRect(0, 20 + i * 86, 1024, 36); x.globalAlpha = 1; }
  if (r.tipo === 'time') { for (let i = 0; i < 8; i++) x.fillRect(i * 128 + 32, 0, 64, 512); }
  if (r.tipo === 'jardineira') { x.fillRect(0, 300, 1024, 212); x.fillRect(420, 130, 184, 200); for (const s of [-1, 1]) { x.save(); x.translate(512 + s * 78, 0); x.fillRect(-16, 0, 32, 150); x.restore(); x.fillRect(512 + s * 420 - 18, 0, 36, 320); x.fillStyle = '#ffd34a'; x.beginPath(); x.arc(512 + s * 76, 150, 13, 0, 7); x.fill(); x.fillStyle = r.cor2; } x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 5; x.strokeRect(462, 215, 100, 62); }
  if (r.tipo === 'poa') for (let i = 0; i < 16; i++) for (let j = 0; j < 7; j++) { x.beginPath(); x.arc(i * 64 + (j % 2) * 32, 40 + j * 74, 15, 0, 7); x.fill(); }
  if (r.tipo === 'moletom') { x.strokeStyle = 'rgba(0,0,0,.2)'; x.lineWidth = 6; x.beginPath(); x.moveTo(430, 300); x.lineTo(594, 300); x.lineTo(630, 420); x.lineTo(394, 420); x.closePath(); x.stroke(); x.strokeStyle = r.cor2; x.lineWidth = 9; x.beginPath(); x.moveTo(486, 60); x.lineTo(482, 170); x.moveTo(538, 60); x.lineTo(542, 170); x.stroke(); }
  const e = r.estampa, X = 512, Y = 200; x.fillStyle = r.cor2; x.lineJoin = 'round';
  if (e && e !== 'nao' && !['jaqueta', 'jardineira'].includes(r.tipo)) {
    if (['listrada', 'xadrez', 'time', 'poa'].includes(r.tipo)) { x.fillStyle = r.cor; x.beginPath(); x.arc(X, Y, 78, 0, 7); x.fill(); x.fillStyle = r.cor2; }
    x.save(); x.translate(X, Y); x.scale(.86, 1); x.beginPath();
    if (e === 'estrela') { for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, q = i % 2 ? 28 : 62; x.lineTo(q * cos(a), q * sin(a)); } x.closePath(); x.fill(); }
    if (e === 'coracao') { x.moveTo(0, 52); x.bezierCurveTo(-90, -8, -48, -70, 0, -28); x.bezierCurveTo(48, -70, 90, -8, 0, 52); x.fill(); }
    if (e === 'raio') { [[12, -66], [-40, 12], [-6, 12], [-14, 66], [42, -16], [8, -16]].forEach(p => x.lineTo(...p)); x.closePath(); x.fill(); }
    if (e === 'planeta') { x.arc(0, 0, 38, 0, 7); x.fill(); x.strokeStyle = r.cor2; x.lineWidth = 9; x.beginPath(); x.ellipse(0, 0, 66, 18, -.35, 0, 7); x.stroke(); }
    if (e === 'chip') { x.fillRect(-36, -36, 72, 72); for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) { x.fillRect(i * 22 - 5, s * 48 - 12, 10, 24); x.fillRect(s * 48 - 12, i * 22 - 5, 24, 10); } x.fillStyle = r.cor; x.fillRect(-16, -16, 32, 32); }
    x.restore();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

function corpo(ficha, yPesc) {
  const g = new T.Group(), r = ficha.roupa, b = ficha.baixo, pele = ficha.pele, senta = !!(ficha.extras || {}).cadeira;
  const y0 = yPesc, alto = .98, yq = y0 - alto, vestido = r.tipo === 'vestido';
  g.add(malha(new T.CylinderGeometry(.15, .17, .4, 24).translate(0, y0 + .08, 0), pele));
  // tronco
  const perfil = [[0, .13], [.02, .2], [.07, .33], [.16, .4], [.4, .4], [.7, .425], [.92, .43], [1, .37], [1.02, .0]];
  const raio = v => { let k = 0; while (k < perfil.length - 2 && perfil[k + 1][0] < v) k++; const [a, c] = [perfil[k], perfil[k + 1]], q = clamp((v - a[0]) / (c[0] - a[0]), 0, 1); return mix(a[1], c[1], q * q * (3 - 2 * q) * .5 + q * .5); };
  const tex = new T.MeshStandardMaterial({ map: texRoupa(r), roughness: .85 });
  g.add(malha(grade(36, 64, (i, j) => { const a = (j - .5) * 2 * PI, v = i * 1.02, q = raio(v); return [q * sin(a) * 1.06, y0 - v * alto, q * cos(a) * .82]; }, true, true), tex));
  const gola = (rr, e, c) => { const o = malha(new T.TorusGeometry(rr, e, 12, 32), c); o.rotation.x = PI / 2 + .1; o.scale.set(1.06, .9, 1); o.position.set(0, y0 - .02, .01); g.add(o); };
  if (r.tipo === 'moletom') { gola(.25, .085, r.cor); const o = malha(bola(.3, 1.05, .8, .55), r.cor); o.position.set(0, y0 - .1, -.34); g.add(o); } else if (r.tipo === 'jaqueta') gola(.22, .055, misturar(r.cor, '#000000', .2)); else gola(.2, .03, ['jardineira', 'vestido'].includes(r.tipo) ? r.cor : r.cor2);
  // saia
  const calca = r.tipo === 'jardineira' ? { tipo: b.tipo === 'saia' ? 'saia' : b.tipo, cor: r.cor2 } : vestido ? { tipo: 'saia', cor: r.cor } : b, saia = calca.tipo === 'saia';
  const yc = yq + .12;
  if (saia) g.add(malha(grade(16, 72, (i, j) => { const a = j * 2 * PI, q = mix(.41, senta ? .5 : .62, i ** .9) + .025 * i * sin(a * 12), zf = senta && cos(a) > 0 ? .55 * i * cos(a) : 0; return [q * sin(a) * 1.04, yc + (vestido ? .12 : 0) - (senta ? .3 : .46) * i, q * cos(a) * .88 + zf]; }, true), mat(calca.cor, { side: T.DoubleSide, roughness: .85 })));
  else g.add(malha(bola(.43, 1.05, .5, .85), calca.cor).translateY(yc - .02));
  // pernas
  const chao = senta ? yq - .62 : yq - .72, cp = saia ? (ficha.meia || pele) : calca.cor, curta = calca.tipo === 'bermuda';
  for (const s of [1, -1]) {
    const pts = senta ? [[s * .2, yq + .1, .1], [s * .21, yq + .1, .55], [s * .21, yq + .02, .74], [s * .21, chao + .15, .78]] : [[s * .2, yq + .1, 0], [s * .21, yq - .3, .01], [s * .215, chao + .12, 0]];
    const cur = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
    if (curta || saia) g.add(malha(new T.TubeGeometry(cur, 24, .125, 14), saia ? cp : pele));
    if (!saia) { const parte = curta ? new T.CatmullRomCurve3(cur.getPoints(20).slice(0, senta ? 13 : 11)) : cur; g.add(malha(new T.TubeGeometry(parte, 24, curta ? .185 : .165, 16), calca.cor)); if (curta || calca.tipo === 'calca') { const f = parte.getPoint(1), d = parte.getTangent(1), o = malha(new T.TorusGeometry(curta ? .16 : .145, .035, 10, 24), misturar(calca.cor, '#000000', .1)); o.position.copy(f); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d); g.add(o); } }
    // tenis
    const z = senta ? .84 : .07, p = new T.Group(); p.position.set(s * .215, chao, z);
    const pe = malha(bola(.19, .92, .74, 1.36), ficha.tenis); pe.position.y = .1; const sola = malha(new T.CylinderGeometry(.19, .19, .075, 28), '#ffffff'); sola.scale.set(.96, 1, 1.4); sola.position.y = .015; const bi = malha(bola(.1, 1.1, .7, .7), '#ffffff'); bi.position.set(0, .07, .19); p.add(pe, sola, bi); g.add(p);
  }
  // bracos
  const bracos = [], longa = ['moletom', 'jaqueta', 'xadrez'].includes(r.tipo), regata = r.tipo === 'regata';
  for (const s of [1, -1]) {
    const o = new T.Group(); o.position.set(s * .39, y0 - .17, 0);
    const pts = senta ? [[0, 0, 0], [s * .14, -.24, .02], [s * .19, -.42, .22], [s * .12, -.45, .42]] : [[0, 0, 0], [s * .13, -.2, .01], [s * .2, -.44, .05], [s * .22, -.62, .1]];
    const cur = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), manga = ['jaqueta', 'moletom', 'xadrez', 'jardineira'].includes(r.tipo) ? r.cor : r.tipo === 'camiseta' && r.raglan ? r.cor2 : r.cor;
    o.add(malha(new T.TubeGeometry(cur, 20, .1, 14), pele));
    if (!regata) { const parte = longa ? cur : new T.CatmullRomCurve3(cur.getPoints(20).slice(0, 9)); o.add(malha(new T.TubeGeometry(parte, 20, .142, 16), manga), malha(bola(.145), manga)); const f = parte.getPoint(1), q = malha(new T.TorusGeometry(.115, .034, 10, 22), longa ? misturar(manga, '#000000', .12) : r.tipo === 'jardineira' ? r.cor : r.cor2); q.position.copy(f); q.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), parte.getTangent(1)); o.add(q); } else o.add(malha(bola(.11), pele));
    const f = pts[3], mao = malha(bola(.135, 1, 1.05, .85), pele), ded = malha(bola(.055, 1, 1.5, 1), pele); mao.position.set(f[0], f[1] - .05, f[2] + .02); ded.position.set(f[0] - s * .1, f[1] - .03, f[2] + .08); ded.rotation.z = s * -.7; o.add(mao, ded);
    g.add(o); bracos.push(o);
  }
  const ex = ficha.extras || {};
  if (ex.mochila) { const m = ficha.corMochila || '#ff8a1f', o = malha(bola(.38, 1, 1.15, .6), m); o.position.set(0, y0 - .5, -.46); g.add(o); const bo = malha(bola(.24, 1, .7, .45), misturar(m, '#000000', .15)); bo.position.set(0, y0 - .7, -.64); g.add(bo); for (const s of [1, -1]) g.add(malha(tubo([[s * .25, y0 - .04, -.24], [s * .27, y0 - .02, .06], [s * .3, y0 - .22, .33], [s * .33, y0 - .52, .33], [s * .4, y0 - .68, .02]], .04, 24, 8), m)); }
  if (ex.colar) { const l = []; for (let i = 0; i < 17; i++) { const a = (i / 16 - .5) * PI * 1.1; l.push({ p: [.25 * sin(a), y0 - .06 - .13 * cos(a) ** 2, .12 + .2 * max(0, cos(a))], s: .038 }); } g.add(varios(new T.IcosahedronGeometry(1, 2), mat(ficha.corColar || '#ffffff', { roughness: .25 }), l)); }
  if (senta) cadeira(g, ficha, yq, chao);
  if (ex.bengala && !senta) { const o = bracos[1], f = [-.22, -.68, .16], comp = (y0 - .17 - .68) - chao; o.add(malha(tubo([[f[0], f[1] + .1, f[2]], [f[0] - .08, f[1] - comp * .5, f[2] + .22], [f[0] - .16, f[1] - comp + .02, f[2] + .44]], .024, 10, 8), '#ffffff'), malha(tubo([[f[0] - .13, f[1] - comp * .8, f[2] + .36], [f[0] - .16, f[1] - comp + .02, f[2] + .44]], .027, 6, 8), '#e8323c'), malha(tubo([[f[0] + .012, f[1] + .16, f[2] - .03], [f[0], f[1], f[2]]], .035, 6, 8), '#20242e')); }
  return { g, bracos, chao, senta };
}
function cadeira(g, ficha, yq, chao) {
  const k = ficha.corCadeira || '#ff4f6d', m = mat(k, { roughness: .35 }), aco = mat('#c9d1dc', { roughness: .3, metalness: .35 }), preto = mat('#272b36', { roughness: .8 }), y = yq - .06;
  const as = malha(new T.BoxGeometry(.92, .11, .85, 2, 2, 2), preto); as.position.set(0, y, .14); g.add(as);
  const en = malha(grade(10, 16, (i, j) => [(j - .5) * .92, y + .05 + i * .66, -.4 - .05 * cos((j - .5) * PI)]), mat(k, { side: T.DoubleSide, roughness: .8 })); g.add(en);
  const R = y - chao + .14 + .06;
  for (const s of [1, -1]) {
    const o = new T.Group(); o.position.set(s * .6, chao + R - .06, -.08); o.rotation.y = PI / 2; o.rotation.order = 'YXZ'; o.rotation.x = s * -.06;
    o.add(malha(new T.TorusGeometry(R - .05, .05, 12, 48), preto), malha(new T.TorusGeometry(R - .13, .022, 10, 48).translate(0, 0, s * .05), m), malha(new T.CylinderGeometry(.07, .07, .14, 20).rotateX(PI / 2), m));
    for (let i = 0; i < 8; i++) { const r = malha(new T.CylinderGeometry(.01, .01, R - .08, 6).translate(0, (R - .08) / 2, 0), aco); r.rotation.z = i * PI / 4; o.add(r); }
    g.add(o);
    g.add(malha(tubo([[s * .46, y + .74, -.62], [s * .46, y + .74, -.42], [s * .46, y, -.36], [s * .46, y, .55], [s * .4, y - .1, .68], [s * .36, chao + .02, .72]], .034, 40, 8), m));
    const f = malha(new T.TorusGeometry(.09, .042, 10, 24), preto); f.rotation.y = PI / 2; f.position.set(s * .46, chao + .07, .5); g.add(f); g.add(malha(tubo([[s * .46, y, .46], [s * .46, chao + .12, .5]], .026, 6, 6), aco));
  }
  const p = malha(new T.BoxGeometry(.78, .045, .36), preto); p.position.set(0, chao - .05, .86); g.add(p);
}

// ---------------------------------------------------------------- tudo junto
export function criarAvatar(ficha) {
  const raiz = new T.Group(), cab = new T.Group(), t = tracos(ficha.med, ficha.aj || {}), c = cranio(t); c.t = t;
  ficha = { ...ficha, aj: ficha.aj || {} };
  const pl = pele3d(c, ficha); pl.castShadow = false; cab.add(pl);
  // miolo escondido: faz a sombra da cabeca sem o nariz sujar o rosto
  const mi = malha(bola(1, c.wm * .9, (c.yt - c.yq) * .47, c.D * .8), ficha.pele); mi.position.y = (c.yt + c.yq) / 2; mi.receiveShadow = false; cab.add(mi);
  const partes = rosto(cab, c, ficha), kt = ficha.cabeca?.tipo || 'nao';
  const testa = mix(max(...t.sob[0].map(p => p[1])), c.yt, .3);
  if (kt !== 'lenco' && kt !== 'turbante') cabelo(cab, c, ficha, COBRE[kt] ? { y: testa } : null);
  if (kt !== 'nao') cobrir(cab, c, ficha);
  if (kt === 'lenco') partes.orelha.forEach(o => o.visible = false);
  acessorios(cab, c, ficha, partes);
  const b = corpo(ficha, c.yq - .02);
  raiz.add(b.g, cab);
  cab.userData.pivo = c.yq;
  raiz.position.y = -b.chao + .03;
  return { raiz, cab, bracos: b.bracos, olhos: partes.olhos, topo: c.yt - b.chao, queixo: c.yq - b.chao, chao: b.chao, senta: b.senta, medidas: { c, t } };
}
export function soltar(o) {
  o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material && ![...mats.values()].includes(x.material)) { x.material.map?.dispose(); x.material.dispose(); } if (x.isInstancedMesh) x.dispose(); });
}
export { T };
