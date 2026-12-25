// Analise da foto. Tudo roda no aparelho: a foto nunca sai daqui.
// Entrada: um <canvas> com a foto. Saida: medidas e cores (so numeros).

const base = new URL('../ia/', import.meta.url).href;
const ARQUIVOS = [
  ['vision_wasm_internal.wasm', 13793926],
  ['rosto.task', 3758596],
  ['cabelo.tflite', 781618],
];
let pronto = null;

async function baixar(nome, tamanho, avisar) {
  const r = await fetch(base + nome);
  if (!r.ok) throw new Error('Arquivo da IA não carregou: ' + nome);
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); avisar(tamanho); return b; }
  const leitor = r.body.getReader(), partes = [];
  let n = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value); n += value.length; avisar(value.length);
  }
  const tudo = new Uint8Array(n);
  let p = 0;
  for (const x of partes) { tudo.set(x, p); p += x.length; }
  return tudo;
}

/** Carrega a IA uma vez. aoAndar recebe um numero de 0 a 1. */
let ouvinte = () => {};
export function carregarIA(aoAndar) {
  if (aoAndar) ouvinte = aoAndar;
  if (pronto) return pronto;
  pronto = (async () => {
    const total = ARQUIVOS.reduce((s, a) => s + a[1], 0);
    let feito = 0;
    const avisar = n => { feito += n; ouvinte(Math.min(.97, feito / total)); };
    const [visao, wasm, rosto, cabelo] = await Promise.all([
      import('../ia/visao.js'), ...ARQUIVOS.map(a => baixar(a[0], a[1], avisar))]);
    const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    const fs = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: wasmUrl };
    const pontos = await visao.FaceLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetBuffer: rosto, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 2 });
    const mechas = await visao.ImageSegmenter.createFromOptions(fs, {
      baseOptions: { modelAssetBuffer: cabelo, delegate: 'CPU' }, runningMode: 'IMAGE',
      outputCategoryMask: false, outputConfidenceMasks: true });
    URL.revokeObjectURL(wasmUrl);
    ouvinte(1);
    return { pontos, mechas };
  })();
  pronto.catch(() => { pronto = null; });
  return pronto;
}

// ---- indices dos pontos (lado esquerdo e direito espelhados) ----
const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const OLHO_E = [263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249];
const OLHO_D = [33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7];
const SOBR_E = [[336,296,334,293,300],[285,295,282,283,276]];
const SOBR_D = [[107,66,105,63,70],[55,65,52,53,46]];
const LABIOS = {
  fs: [[0,0],[37,267],[39,269],[40,270],[185,409],[61,291]],
  ds: [[13,13],[82,312],[81,311],[80,310],[191,415],[78,308]],
  di: [[14,14],[87,317],[178,402],[88,318],[95,324],[78,308]],
  fi: [[17,17],[84,314],[181,405],[91,321],[146,375],[61,291]],
};

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const cruz = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const r4 = v => Math.round(v * 1e4) / 1e4;

/** Endireita o rosto e devolve as medidas simetricas (so a metade do rosto). */
export function medir(lm, w, h) {
  const P = lm.map(p => [p.x * w, -p.y * h, -p.z * w]);
  let X = norm(sub(P[454], P[234]).map((v, i) => v + P[263][i] - P[33][i]));
  let Y = sub(P[10], P[152]);
  const k = dot(X, Y);
  Y = norm(Y.map((v, i) => v - k * X[i]));
  const Z = cruz(X, Y);
  const meio = P[10].map((v, i) => (v + P[152][i] + P[234][i] + P[454][i]) / 4);
  let Q = P.map(p => { const d = sub(p, meio); return [dot(d, X), dot(d, Y), dot(d, Z)]; });
  const larg = Q[454][0] - Q[234][0], alt = Q[10][1] - Q[152][1], u = Math.sqrt(larg * alt);
  const cx = (Q[168][0] + Q[6][0] + Q[152][0] + Q[10][0]) / 4, cy = (Q[10][1] + Q[152][1]) / 2;
  Q = Q.map(p => [(p[0] - cx) / u, (p[1] - cy) / u, p[2] / u]);
  const par = (d, e) => [r4((Q[e][0] - Q[d][0]) / 2), r4((Q[e][1] + Q[d][1]) / 2)];
  const oval = [];
  for (let i = 0; i <= 18; i++) oval.push(i % 18 ? par(OVAL[36 - i], OVAL[i]) : [0, r4(Q[OVAL[i]][1])]);
  const zb = (Q[50][2] + Q[280][2]) / 2;
  return {
    oval,
    olho: OLHO_E.map((e, i) => par(OLHO_D[i], e)),
    sob: [0, 1].map(j => SOBR_E[j].map((e, i) => par(SOBR_D[j][i], e))),
    boca: Object.fromEntries(Object.entries(LABIOS).map(([n, l]) => [n, l.map(([d, e]) => par(d, e))])),
    nariz: [ // largura, y da base, y da ponta, saliencia da ponta, largura da ponte, saliencia da ponte
      par(129, 358)[0], r4(Q[2][1]), r4(Q[4][1]), r4(Q[4][2] - zb), par(193, 417)[0], r4(Q[6][2] - zb)],
  };
}

// ---- cores ----
const mediana = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const luz = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
function corDe(px) { return px.length ? [0, 1, 2].map(i => mediana(px.map(p => p[i]))) : null; }

function hsv([r, g, b]) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
  let H = 0;
  if (d) H = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [H * 60, M ? d / M : 0, M / 255];
}

export const OLHOS = { preto: '#2b1a12', castanho: '#5b3216', mel: '#9a6223', verde: '#5f8a4a', azul: '#3f82b8', cinza: '#7b8a94' };

/** Le cores, cabelo, oculos e barba. mascara: Float32Array do tamanho mw x mh. */
export function observar(img, lm, mascara, mw, mh) {
  const { width: W, height: H, data } = img;
  const pix = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return null; const i = (y * W + x) * 4; return [data[i], data[i+1], data[i+2]]; };
  const L = i => [lm[i].x * W, lm[i].y * H];
  const topo = L(10), queixo = L(152), alt = Math.hypot(topo[0]-queixo[0], topo[1]-queixo[1]);
  const Y = [(topo[0]-queixo[0]) / alt, (topo[1]-queixo[1]) / alt], X = [-Y[1], Y[0]];
  const centro = [(topo[0]+queixo[0]) / 2, (topo[1]+queixo[1]) / 2];
  // coordenadas do rosto: y=+0.5 no alto da testa, y=-0.5 no queixo, x cresce para a direita da imagem
  const em = (x, y) => [centro[0] + (x*X[0] + y*Y[0]) * alt, centro[1] + (x*X[1] + y*Y[1]) * alt];
  const cab = (x, y) => { const [a, b] = em(x, y); const i = a / W * mw | 0, j = b / H * mh | 0; return a < 0 || b < 0 || i >= mw || j >= mh ? -1 : mascara[j * mw + i]; };
  const mancha = (cx, cy, r, out = []) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const p = pix(cx + x, cy + y); if (p) out.push(p); } return out; };
  const raio = Math.max(2, alt * .025 | 0);

  // pele: bochechas, testa e nariz; fica com a parte bem iluminada
  let pele = [];
  for (const i of [50, 280, 101, 330, 205, 425, 151, 108, 337, 5]) { const [x, y] = L(i); if (mascara[(y / H * mh | 0) * mw + (x / W * mw | 0)] < .4) mancha(x, y, raio, pele); }
  if (!pele.length) pele = mancha(...L(5), raio);
  pele.sort((a, b) => luz(a) - luz(b));
  const corPele = corDe(pele.slice(pele.length * .35 | 0, Math.max(1, pele.length * .85 | 0)));
  const lp = luz(corPele);

  // labios
  const labio = [];
  for (const i of [37, 267, 84, 314, 17, 0, 181, 405]) { const j = { 37: 82, 267: 312, 84: 87, 314: 317, 17: 14, 0: 13, 181: 178, 405: 402 }[i]; const a = L(i), b = L(j); mancha((a[0]+b[0]) / 2, (a[1]+b[1]) / 2, 1, labio); }
  const corLabio = corDe(labio);

  // sobrancelha
  const sob = [];
  for (const [a, b] of [[66,65],[105,52],[63,53],[296,295],[334,282],[293,283]]) { const p = L(a), q = L(b); for (let t = .2; t < .9; t += .15) mancha(p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t, 1, sob); }
  sob.sort((a, b) => luz(a) - luz(b));
  const corSob = corDe(sob.slice(0, sob.length * .4 | 0));

  // iris: tira pupila (escuro) e brilho (claro)
  const iris = [];
  for (const [c, a, b] of [[468, 469, 471], [473, 474, 476]]) {
    const p = L(c), r = Math.hypot(L(a)[0]-L(b)[0], L(a)[1]-L(b)[1]) / 2;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y) / r; if (d > .45 && d < .85 && y > -r * .35 && y < r * .6) { const q = pix(p[0]+x, p[1]+y); if (q) iris.push(q); } }
  }
  iris.sort((a, b) => luz(a) - luz(b));
  const ci = corDe(iris.slice(iris.length * .2 | 0, iris.length * .75 | 0)) || [70, 45, 30];
  const [h, s, v] = hsv(ci);
  const nomeOlho = v < .26 ? 'preto' : (h >= 160 && h <= 270 && s > .16) ? 'azul' : (h > 62 && h < 160 && s > .12) ? 'verde' : s < .17 && v > .33 ? 'cinza' : (v > .5 && s > .4) ? 'mel' : v < .36 ? 'preto' : 'castanho';

  // cabelo
  const mp = [], linhas = [];
  let grad = [0, 0, 0], nG = 0;
  const passo = Math.max(1, alt / 220);
  for (let y = 1.1; y > -1.4; y -= .02) {
    let n = 0, esq = 0, dir = 0, me = 0, md = 0;
    for (let x = -1.3; x <= 1.3; x += .02) {
      if (cab(x, y) < .6) continue;
      n++; if (x < 0) { esq++; me = Math.max(me, -x); } else { dir++; md = Math.max(md, x); }
      const [a, b] = em(x, y), p = pix(a, b); if (p) mp.push(p);
    }
    linhas.push([y, n, esq, dir, me, md]);
  }
  const meia = Math.hypot(L(234)[0]-L(454)[0], L(234)[1]-L(454)[1]) / alt / 2;
  let topoCab = null;
  for (const l of linhas) if (l[1] > 6) { topoCab = l[0]; break; }
  // linha do cabelo no meio e nos lados da testa
  const linhaEm = x => { let ult = null, vazio = 0; for (let y = topoCab ?? .5; y > -.2; y -= .01) { if (cab(x, y) > .5) { ult = y; vazio = 0; } else if (ult !== null && ++vazio > 4) break; } return ult ?? .8; };
  const testa = [-.22, -.12, 0, .12, .22].map(linhaEm);
  const linha = mediana([...testa]);
  // comprimento: ate onde o cabelo desce ao lado do rosto
  const ate = i => { let r = .6, buraco = 0; for (const l of linhas) { if (l[0] > .3) continue; if (l[i] >= 3) { r = l[0]; buraco = 0; } else if (++buraco > 4) break; } return r; };
  const fe = ate(2), fd = ate(3), desce = Math.min(fe, fd) * .6 + Math.max(fe, fd) * .4;
  const faixa = (a, b) => { const v = linhas.filter(l => l[0] <= a && l[0] >= b).map(l => (l[4] + l[5]) / 2); return v.length ? Math.max(...v) / meia : 0; };
  const volAlto = faixa(.75, .3), volLado = faixa(.2, -.3);
  let area = 0; for (const l of linhas) if (l[0] > .25) area += l[1];
  area *= .0004;
  // textura: nos lisos os fios seguem a mesma direcao; nos crespos, nao
  let coer = 0, nc = 0, forca = 0;
  for (let y = 1; y > -.6; y -= .06) for (let x = -1; x <= 1; x += .06) {
    if ([[0,0],[.05,0],[-.05,0],[0,.05],[0,-.05]].some(d => cab(x+d[0], y+d[1]) < .85)) continue;
    let gx2 = 0, gy2 = 0, gxy = 0, lum = 0, nn = 0;
    for (let j = -.045; j <= .045; j += .01) for (let i = -.045; i <= .045; i += .01) {
      const [a, b] = em(x + i, y + j), p = pix(a - passo, b), q = pix(a + passo, b), r = pix(a, b - passo), t = pix(a, b + passo);
      if (!p || !q || !r || !t) continue;
      const gx = luz(q) - luz(p), gy = luz(t) - luz(r); gx2 += gx*gx; gy2 += gy*gy; gxy += gx*gy; lum += luz(p); nn++;
    }
    const e = gx2 + gy2; if (e / nn < 3) continue;
    coer += Math.hypot(gx2 - gy2, 2 * gxy) / e; forca += Math.sqrt(e / nn) / (lum / nn + 12); nc++;
  }
  coer = nc ? coer / nc : 0; forca = nc ? forca / nc : 0;
  // contorno: cabelo cacheado e crespo tem borda irregular
  mp.sort((a, b) => luz(a) - luz(b));
  const corCab = corDe(mp.slice(mp.length * .25 | 0, mp.length * .8 | 0));
  const acima = mediana([-.12, -.06, 0, .06, .12].map(x => { const c = corDe(mancha(...em(x, .56), raio)); return c ? Math.hypot(...c.map((v, i) => v - corPele[i])) : 0; }));

  // oculos: procura a armacao na ponte do nariz e embaixo dos olhos
  const degrau = (a, b, n) => { let mx = 0, ant = null; const vs = []; for (let i = 0; i <= n; i++) { const p = pix(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n); if (p) vs.push(luz(p)); } const s = [...vs].sort((x, y) => x - y), md = s[s.length >> 1]; return (md - s[1]) / (md + 10); };
  const mix = (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
  const ponte = [-.018, 0, .018].map(d => { const a = L(9), b = L(195); const e = [X[0]*d*alt, X[1]*d*alt]; return degrau([a[0]+e[0], a[1]+e[1]], [b[0]+e[0], b[1]+e[1]], 40); }).sort((a, b) => a - b)[1];
  const baixo = [[145, 50], [374, 280], [153, 101], [380, 330]].map(([a, b]) => degrau(mix(L(a), L(b), .3), mix(L(a), L(b), 1.05), 30)).sort((a, b) => a - b);
  const oculos = { ponte: r4(ponte), baixo: r4((baixo[1] + baixo[2]) / 2) };

  // barba: queixo e buco mais escuros ou mais texturizados que a bochecha
  const zona = ids => { const v = []; for (const i of ids) mancha(...L(i), raio * .8 | 0, v); const c = corDe(v), m = v.reduce((s, p) => s + luz(p), 0) / v.length; return { c, dp: Math.sqrt(v.reduce((s, p) => s + (luz(p) - m) ** 2, 0) / v.length) / (m + 10), esc: (lp - luz(c)) / lp }; };
  const zq = zona([199, 200, 175, 208, 428]), zb = zona([167, 393, 92, 322]), zl = zona([172, 397, 136, 365, 214, 434]), zf = zona([50, 280]);

  // roupa: abaixo do queixo, nos ombros
  const roupa = [];
  for (const x of [-.75, -.6, .6, .75]) for (const y of [-1.02, -1.12]) if (cab(x, y) < .3 && cab(x, y) >= 0) mancha(...em(x, y), raio, roupa);

  return {
    pele: corPele, labio: corLabio, sob: corSob, iris: ci, nomeOlho, cab: corCab, roupa: corDe(roupa),
    c: { topo: r4((topoCab ?? .5) - .5), linha: r4(linha), testa: testa.map(r4), desce: r4(desce), volAlto: r4(volAlto), volLado: r4(volLado), area: r4(area), coer: r4(coer), forca: r4(forca), acima: r4(acima), meia: r4(meia) },
    oculos, barba: { q: [r4(zq.esc), r4(zq.dp)], b: [r4(zb.esc), r4(zb.dp)], l: [r4(zl.esc), r4(zl.dp)], f: [r4(zf.esc), r4(zf.dp)], cor: zq.c },
  };
}

/** Faz tudo: acha o rosto, mede, le as cores. */
export async function analisar(canvas) {
  const ia = await carregarIA();
  const res = ia.pontos.detect(canvas);
  const n = res.faceLandmarks.length;
  if (!n) return { erro: 'nenhum' };
  // com mais de um rosto, usa o maior
  const tam = l => Math.abs(l[454].x - l[234].x);
  const lm = res.faceLandmarks.sort((a, b) => tam(b) - tam(a))[0];
  const seg = ia.mechas.segment(canvas);
  const m = seg.confidenceMasks[seg.confidenceMasks.length - 1];
  const mascara = m.getAsFloat32Array().slice(), mw = m.width, mh = m.height;
  seg.close();
  const img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  const { width: W, height: H } = canvas;
  const giro = Math.abs((lm[4].x - lm[234].x) / (lm[454].x - lm[234].x) - .5);
  return { pontos: lm, muitos: n > 1, deLado: giro > .23, pequeno: tam(lm) * W < 60,
    medidas: medir(lm, W, H), visto: observar(img, lm, mascara, mw, mh), mascara, mw, mh };
}
export { hex, luz, hsv };
