// O palco: luz, fundo, camera, giro e animacao.
import { T, criarAvatar, soltar } from './avatar.js';
export const FUNDOS = { ceu: ['Céu','#3f8df0','#bfe3ff'], sol: ['Pôr do sol','#ff7a59','#ffd9a0'], roxo: ['Galáxia','#3b2a8c','#a983f0'], mata: ['Mata','#1d8f63','#c3efb4'], mar: ['Mar','#0f7fa8','#a5f0e6'], chiclete: ['Chiclete','#ee5fa7','#ffd3ea'] };

export class Palco {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputColorSpace = T.SRGBColorSpace;
    this.dpr = Math.min(2, devicePixelRatio || 1); r.setPixelRatio(this.dpr);
    const s = this.s = new T.Scene();
    s.add(new T.HemisphereLight('#ffffff', '#e6d3c8', 1.75));
    const k = this.k = new T.DirectionalLight('#fffaf2', 1.95); k.position.set(2.2, 5.4, 4.6); k.target.position.set(0, 1.6, 0); k.castShadow = true;
    k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -2.4, right: 2.4, top: 2.8, bottom: -2.4, near: 1, far: 12 }); k.shadow.normalBias = .035; k.shadow.bias = -.0006; k.shadow.radius = 5; s.add(k, k.target);
    const c = new T.DirectionalLight('#bcd8ff', .7); c.position.set(-4, 2.5, -3.5); s.add(c);
    this.cam = new T.PerspectiveCamera(26, 1, .1, 60);
    const b = this.base = new T.Group();
    const disco = new T.Mesh(new T.CylinderGeometry(1.28, 1.34, .2, 64), new T.MeshStandardMaterial({ color: '#f3b877', roughness: .7 })); disco.position.y = -.1; disco.receiveShadow = true;
    const aro = new T.Mesh(new T.TorusGeometry(1.3, .055, 12, 72), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .5 })); aro.rotation.x = Math.PI / 2; aro.position.y = -.02; aro.receiveShadow = true;
    b.add(disco, aro); s.add(b);
    this.giro = 0; this.alvoGiro = 0; this.foco = 'corpo'; this.f = { y: 1.7, d: 9.5 }; this.centro = [.5, .5]; this.nasceu = 1; this.t0 = performance.now(); this.pisca = 2; this.lento = 0;
    let ax = null;
    canvas.addEventListener('pointerdown', e => { ax = e.clientX; this.auto = false; canvas.setPointerCapture?.(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (ax === null) return; this.alvoGiro += (e.clientX - ax) * .011; ax = e.clientX; });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { ax = null; });
    this.calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.medir()).observe(canvas); this.medir();
    this.vivo = true; let ant = 0; const passo = t => { requestAnimationFrame(passo); if (!this.vivo || document.hidden || t - ant < 24) return; const dt = Math.min(.1, (t - ant) / 1000); ant = t; this.quadro(dt, t / 1000); };
    requestAnimationFrame(passo);
  }
  medir() { const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.r.setSize(w, h, false); this.cam.aspect = w / h; }
  /** Area livre da tela para o boneco, em fracoes: x, y, largura, altura. */
  area(x, y, w, h) { this.livre = [x, y, w, h]; }
  vestir(ficha) {
    const n = criarAvatar(ficha); if (this.av) { this.s.remove(this.av.raiz); soltar(this.av.raiz); }
    this.av = n; this.s.add(n.raiz); return n;
  }
  enquadra(dt) {
    const a = this.av, [x, y, w, h] = this.livre || [0, 0, 1, 1]; if (!a) return;
    const alt = a.topo + (this.folga || .42), rosto = this.foco === 'rosto', rh = a.topo - a.queixo;
    const cy = rosto ? a.queixo + rh * .5 : alt / 2 - .1, vh = rosto ? rh * 1.62 : alt + .35, vw = rosto ? 2.75 : 2.95;
    const k = this.pronto ? 1 - Math.exp(-dt * 7) : 1; this.pronto = true;
    const t = 2 * Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(vh / (t * h), vw / (t * this.cam.aspect * w));
    this.f.y += (cy - this.f.y) * k; this.f.d += (d - this.f.d) * k;
    this.cam.position.set(0, this.f.y + (rosto ? .12 : .5), this.f.d); this.cam.lookAt(0, this.f.y, 0);
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight; const ox = -(x + w / 2 - .5) * W, oy = -(y + h / 2 - .5) * H;
    this.off = this.off || [ox, oy]; this.off[0] += (ox - this.off[0]) * k; this.off[1] += (oy - this.off[1]) * k;
    this.cam.setViewOffset(W, H, this.off[0], this.off[1], W, H); this.cam.updateProjectionMatrix();
  }
  quadro(dt, t) {
    const a = this.av; if (!a) return; this.enquadra(dt);
    if (this.auto && !this.calmo) this.alvoGiro = Math.sin(t * .5) * .55;
    this.giro += (this.alvoGiro - this.giro) * (1 - Math.exp(-dt * 10));
    a.raiz.rotation.y = this.giro; this.base.rotation.y = this.giro;
    const q = this.calmo ? 0 : 1, resp = Math.sin(t * 2.1) * q;
    this.nasceu = Math.min(1, this.nasceu + dt / 1.1); const n = this.nasceu, el = n >= 1 || this.calmo ? 1 : 1 - Math.exp(-6 * n) * Math.cos(n * 11);
    a.raiz.scale.set(Math.max(.01, el * (2 - el) * .3 + el * .7), Math.max(.01, el), Math.max(.01, el * (2 - el) * .3 + el * .7));
    a.cab.rotation.set(resp * .014, Math.sin(t * .7) * .05 * q, Math.sin(t * .9) * .025 * q); a.cab.position.y = resp * .008;
    this.acena = Math.max(0, (this.acena || 0) - dt); const w = Math.min(1, this.acena * 2, (2.6 - this.acena) * 3) * (this.acena > 0 ? 1 : 0);
    a.bracos[0].rotation.z = .03 * resp + w * (2.35 + .25 * Math.sin(t * 11)); a.bracos[1].rotation.z = -.03 * resp; if (a.senta && !w) a.bracos[0].rotation.z = 0;
    this.pisca -= dt; if (this.pisca < 0) this.pisca = 2 + Math.random() * 3; const p = this.pisca < .16 && q ? Math.abs(this.pisca / .08 - 1) : 1; a.olhos.forEach(o => { o.scale.y = Math.max(.08, p); });
    const i = performance.now(); this.r.render(this.s, this.cam);
    // aparelho lento: baixa a resolucao aos poucos
    this.lento = dt > .06 ? this.lento + 1 : Math.max(0, this.lento - .5); if (this.lento > 25 && this.dpr > .75) { this.dpr *= .8; this.r.setPixelRatio(this.dpr); this.medir(); this.lento = 0; if (this.dpr < 1) this.k.shadow.map && this.r.shadowMap.enabled && (this.k.shadow.mapSize.set(512, 512), this.k.shadow.map.dispose(), this.k.shadow.map = null); }
    this.aoDesenhar?.(i);
  }
  /** Foto do boneco (nao da pessoa) em um canvas novo. */
  retrato(w, h, { foco = 'corpo', giro = 0, ficha = null, base = true, margem = 1 } = {}) {
    if (!this.alvo) { this.r2cam = new T.PerspectiveCamera(24, 1, .1, 60); }
    const av = ficha ? criarAvatar(ficha) : this.av, visiv = this.av?.raiz.visible, bv = this.base.visible;
    if (ficha) { if (this.av) this.av.raiz.visible = false; this.s.add(av.raiz); }
    this.base.visible = base; const rot = av.raiz.rotation.y, es = av.raiz.scale.clone(); av.raiz.rotation.y = giro; av.raiz.scale.set(1, 1, 1); const by = av.olhos.map(o => o.scale.y); av.olhos.forEach(o => o.scale.y = 1); if (!ficha) av.cab.rotation.set(0, 0, 0);
    const c = this.r2cam; c.aspect = w / h; const rh = av.topo - av.queixo, vh = (foco === 'rosto' ? rh * 1.62 : foco === 'tronco' ? 1.9 : av.topo + 1.2) * margem, vw = (foco === 'rosto' ? 2.5 : foco === 'tronco' ? 1.7 : 2.9) * margem;
    const cy = foco === 'rosto' ? av.queixo + rh * .5 : foco === 'tronco' ? av.queixo * .52 : av.topo / 2 - .14, t = 2 * Math.tan(c.fov * Math.PI / 360), d = Math.max(vh / t, vw / (t * c.aspect));
    c.position.set(0, cy + (foco === 'corpo' ? .45 : .1), d); c.lookAt(0, cy, 0); c.updateProjectionMatrix();
    const rt = new T.WebGLRenderTarget(w, h, { samples: 4, colorSpace: T.SRGBColorSpace }); const px = new Uint8Array(w * h * 4);
    const cor = this.r.getClearAlpha(); this.r.setClearAlpha(0); this.r.setRenderTarget(rt); this.r.clear(); this.r.render(this.s, c); this.r.readRenderTargetPixels(rt, 0, 0, w, h, px); this.r.setRenderTarget(null); this.r.setClearAlpha(cor); rt.dispose();
    this.base.visible = bv; av.raiz.rotation.y = rot; av.raiz.scale.copy(es); av.olhos.forEach((o, i) => o.scale.y = by[i]);
    if (ficha) { this.s.remove(av.raiz); soltar(av.raiz); if (this.av) this.av.raiz.visible = visiv; }
    const o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d'), im = x.createImageData(w, h);
    // o render sai com a cor multiplicada pela transparencia: desfaz
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const a = ((h - 1 - y) * w + i) * 4, b = (y * w + i) * 4, al = px[a + 3]; if (!al) continue; for (let k = 0; k < 3; k++) im.data[b + k] = Math.min(255, px[a + k] * 255 / al); im.data[b + 3] = al; }
    x.putImageData(im, 0, 0); return o;
  }
}
