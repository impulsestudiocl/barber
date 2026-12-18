// Motor de pelo procedural de Gangzta Barbershop.
// Cada hebra es una curva cuadrática dibujada con Canvas 2D. Las hebras se agrupan por
// tono (un solo trazo por tono) y por celda (sólo se redibuja lo que cambia), así que
// corre fluido sin WebGL ni librerías, también en notebooks y celulares modestos.

export const TONOS = ['#070403', '#0d0806', '#140d0a', '#1b130e', '#251a13', '#31231a', '#413023', '#58412f', '#76583f'];
const NT = TONOS.length;
const GROSOR = [1.3, 1.25, 1.2, 1.15, 1.1, 1.05, 1, 0.95, 0.85];
export const BASE = '#070403';
const AZUL = '#0B6FC6';
const AZUL_HONDO = '#07508F';
const AT = Math.PI / 2;

export const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const limitar = (x, a, b) => (x < a ? a : x > b ? b : x);
const vaiven = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Orden por clave (counting sort): devuelve los índices agrupados y dónde empieza cada grupo.
function ordenarPorClave(n, claves, nClaves) {
  const inicio = new Int32Array(nClaves + 1);
  for (let i = 0; i < n; i++) inicio[claves[i] + 1]++;
  for (let k = 1; k <= nClaves; k++) inicio[k] += inicio[k - 1];
  const pos = inicio.slice(0, nClaves);
  const orden = new Int32Array(n);
  for (let i = 0; i < n; i++) orden[pos[claves[i]]++] = i;
  return { orden, inicio };
}

// Brillo anisótropo: el pelo refleja la luz en bandas según hacia dónde apunta la hebra.
function tonoDe(a, x, y, W, H, r, luz) {
  const brillo = 0.5 + 0.5 * Math.sin(a * 2 + ruido(x * 0.004 + 31, y * 0.004) * 5.5);
  const dl = Math.hypot(x / W - luz[0], y / H - luz[1]);
  const v = 0.06 + 0.62 * brillo * brillo + (r - 0.5) * 0.42 + 0.28 - dl * 0.42;
  return limitar((v * NT) | 0, 0, NT - 1);
}

// Malla hexagonal con algo de desorden, para que no se note la grilla.
function malla(W, H, s, rnd, margen) {
  const fy = s * 0.866;
  const cols = Math.ceil((W + 2 * margen) / s) + 1;
  const filas = Math.ceil((H + 2 * margen) / fy) + 1;
  const n = cols * filas;
  const X = new Float32Array(n), Y = new Float32Array(n);
  let i = 0;
  for (let f = 0; f < filas; f++) {
    for (let k = 0; k < cols; k++, i++) {
      X[i] = -margen + (k + (f & 1) * 0.5 + (rnd() - 0.5) * 0.8) * s;
      Y[i] = -margen + (f + (rnd() - 0.5) * 0.8) * fy;
    }
  }
  return { n, X, Y };
}

// Máscara de texto: dónde la máquina tiene que dejar la marca rapada.
export function mascaraTexto(W, H, texto, familia, peso, op = {}) {
  const { ancho = 0.82, altoMax = 0.46, centroY = 0.45, grosor = 0.01, vertical = false, largoVertical = 0.64 } = op;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = `${peso} 100px ${familia}`;
  let m = g.measureText(texto);
  const alto100 = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 100;
  let tam;
  if (vertical) {
    tam = (100 * H * largoVertical) / m.width;
    if (tam * alto100 > W * 0.86) tam = (W * 0.86) / alto100;
  } else {
    tam = (100 * W * ancho) / m.width;
    if (tam * alto100 > H * altoMax) tam = (H * altoMax) / alto100;
  }
  g.font = `${peso} ${tam}px ${familia}`;
  m = g.measureText(texto);
  const asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent, w = m.width;
  g.fillStyle = g.strokeStyle = '#000';
  g.lineJoin = 'round';
  g.lineWidth = tam * grosor;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let caja;
  if (vertical) {
    const cx = W / 2, cy = H * centroY;
    g.translate(cx, cy);
    g.rotate(-AT);
    g.fillText(texto, 0, (asc - desc) / 2);
    if (grosor) g.strokeText(texto, 0, (asc - desc) / 2);
    const th = asc + desc;
    caja = { x0: cx - th / 2, x1: cx + th / 2, y0: cy - w / 2, y1: cy + w / 2 };
  } else {
    const y = H * centroY + (asc - desc) / 2;
    g.fillText(texto, W / 2, y);
    if (grosor) g.strokeText(texto, W / 2, y);
    caja = { x0: W / 2 - w / 2, x1: W / 2 + w / 2, y0: y - asc, y1: y + desc };
  }
  const d = g.getImageData(0, 0, W, H).data;
  const alfa = new Uint8Array(W * H);
  for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3];
  return { alfa, w: W, h: H, caja, vertical };
}

// ---------------------------------------------------------------------------
// Campo de pelo a pantalla completa: se puede rapar con el mouse o el dedo y vuelve a crecer.
// ---------------------------------------------------------------------------
export class CampoPelo {
  constructor(lienzo, op = {}) {
    this.c = lienzo;
    this.ctx = lienzo.getContext('2d');
    this.op = Object.assign({ dpr: 1, objetivo: 40000, sMin: 4, largo: 4.3, semilla: 7, remolino: [0.76, 0.1], luz: [0.35, 0.3], grosor: 1 }, op);
    this.n = 0;
    this.listaSucia = [];
    this.celdasCortadas = new Set();
    this.porMarcar = [];
    this.ptrMarca = 0;
    this.gen = 1;
  }

  configurar() {
    const r = this.c.getBoundingClientRect();
    const W = (this.W = Math.max(1, Math.round(r.width)));
    const H = (this.H = Math.max(1, Math.round(r.height)));
    const dpr = this.op.dpr;
    this.c.width = Math.round(W * dpr);
    this.c.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.generar();
  }

  generar() {
    const { W, H, op } = this;
    const s = (this.s = Math.max(op.sMin, Math.sqrt((W * H) / op.objetivo)));
    const rnd = azar(op.semilla);
    const { n, X, Y } = malla(W, H, s, rnd, s * 1.2);
    const DX = new Float32Array(n), DY = new Float32Array(n);
    const L0 = new Float32Array(n), L = new Float32Array(n), TRIM = new Float32Array(n);
    const CURVA = new Float32Array(n), REC = new Float32Array(n);
    const TONO = new Uint8Array(n), EST = new Uint8Array(n), MARCA = new Uint8Array(n);
    const wx = op.remolino[0] * W, wy = op.remolino[1] * H;
    const base = s * op.largo;
    for (let i = 0; i < n; i++) {
      const x = X[i], y = Y[i];
      // Remolino de coronilla: el pelo gira en espiral alrededor de un punto.
      const a = Math.atan2(y - wy, x - wx) + 1.3 + (ruido(x * 0.005 + 9, y * 0.005) - 0.5) * 1.6 + (rnd() - 0.5) * 0.32;
      DX[i] = Math.cos(a);
      DY[i] = Math.sin(a);
      const l = base * (0.7 + rnd() * 0.6) * (0.8 + 0.4 * ruido(x * 0.012 + 3, y * 0.012));
      L0[i] = L[i] = TRIM[i] = l;
      CURVA[i] = (rnd() - 0.5) * 0.3 + (ruido(x * 0.02 + 40, y * 0.02) - 0.5) * 0.7;
      TONO[i] = tonoDe(a, x, y, W, H, rnd(), op.luz);
    }
    const maxL = base * 1.3 * 1.2 + 2;
    const cs = (this.cs = Math.max(40, Math.ceil(maxL)));
    const cc = (this.cc = Math.ceil(W / cs)), cf = (this.cf = Math.ceil(H / cs));
    const nc = (this.nc = cc * cf);
    const CEL = new Int32Array(n), claves = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const cx = limitar(Math.floor(X[i] / cs), 0, cc - 1);
      const cy = limitar(Math.floor(Y[i] / cs), 0, cf - 1);
      CEL[i] = cy * cc + cx;
      claves[i] = CEL[i] * NT + TONO[i];
    }
    const { orden, inicio } = ordenarPorClave(n, claves, nc * NT);
    Object.assign(this, { n, X, Y, DX, DY, L0, L, TRIM, CURVA, REC, TONO, EST, MARCA, CEL, orden, inicio });
    this.stub = Math.max(1.1, s * 0.3);
    this.todas = Array.from({ length: nc }, (_, k) => k);
    this.marca = new Uint16Array(nc);
    this.sucia = new Uint8Array(nc);
    this.listaSucia = [];
    this.celdasCortadas.clear();
    this.porMarcar = [];
    this.ptrMarca = 0;
    this.sinCortes = true;
  }

  pintarTodo() {
    if (this.n) this.pintar(this.todas, null);
  }

  pintar(celdas, sucias) {
    const { ctx, X, Y, DX, DY, L, CURVA, orden, inicio, cs, cc } = this;
    ctx.save();
    if (sucias) {
      ctx.beginPath();
      for (let j = 0; j < sucias.length; j++) {
        const c = sucias[j];
        ctx.rect((c % cc) * cs, ((c / cc) | 0) * cs, cs, cs);
      }
      ctx.clip();
      for (let j = 0; j < sucias.length; j++) {
        const c = sucias[j];
        ctx.clearRect((c % cc) * cs, ((c / cc) | 0) * cs, cs, cs);
      }
    } else {
      ctx.clearRect(0, 0, this.W, this.H);
    }
    const umbral = this.stub * 2.2;
    // Capa base oscura bajo el pelo largo: donde se rapa, aparece la "piel" azul.
    ctx.fillStyle = BASE;
    if (!sucias && this.sinCortes) {
      ctx.fillRect(0, 0, this.W, this.H);
    } else {
      // La base sigue la dirección del pelo: los bordes rapados quedan orgánicos, no en escalera.
      const atras = this.s * 0.35, adelante = this.s * 0.95;
      ctx.beginPath();
      for (let j = 0; j < celdas.length; j++) {
        const c = celdas[j];
        for (let k = inicio[c * NT], fin = inicio[c * NT + NT]; k < fin; k++) {
          const i = orden[k];
          const l = L[i];
          if (l <= umbral) continue;
          const a = l * 0.5 < adelante ? l * 0.5 : adelante;
          ctx.moveTo(X[i] - DX[i] * atras, Y[i] - DY[i] * atras);
          ctx.lineTo(X[i] + DX[i] * a, Y[i] + DY[i] * a);
        }
      }
      ctx.strokeStyle = BASE;
      ctx.lineWidth = this.s * 1.2;
      ctx.stroke();
      // Barba de tres días donde ya pasó la máquina.
      ctx.beginPath();
      for (let j = 0; j < celdas.length; j++) {
        const c = celdas[j];
        for (let k = inicio[c * NT], fin = inicio[c * NT + NT]; k < fin; k++) {
          const i = orden[k];
          const l = L[i];
          if (l <= umbral) {
            ctx.moveTo(X[i], Y[i]);
            ctx.lineTo(X[i] + DX[i] * l, Y[i] + DY[i] * l);
          }
        }
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = BASE;
      ctx.lineWidth = 1.1 * this.op.grosor;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (let b = 0; b < NT; b++) {
      ctx.beginPath();
      for (let j = 0; j < celdas.length; j++) {
        const c = celdas[j];
        for (let k = inicio[c * NT + b], fin = inicio[c * NT + b + 1]; k < fin; k++) {
          const i = orden[k];
          const l = L[i];
          if (l <= umbral) continue;
          const x = X[i], y = Y[i], dx = DX[i], dy = DY[i], cb = CURVA[i] * l;
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + dx * l * 0.5 - dy * cb, y + dy * l * 0.5 + dx * cb, x + dx * l, y + dy * l);
        }
      }
      ctx.strokeStyle = TONOS[b];
      ctx.lineWidth = GROSOR[b] * this.op.grosor;
      ctx.stroke();
    }
    ctx.restore();
  }

  ensuciar(c) {
    if (!this.sucia[c]) {
      this.sucia[c] = 1;
      this.listaSucia.push(c);
    }
  }

  ensuciarVecinas(c) {
    const cc = this.cc, cf = this.cf;
    const cx = c % cc, cy = (c / cc) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= cf) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        if (x >= 0 && x < cc) this.ensuciar(y * cc + x);
      }
    }
  }

  // Redibuja sólo las celdas sucias (y lo que sus vecinas dejan caer encima).
  volcar() {
    const ls = this.listaSucia;
    if (!ls.length) return false;
    this.gen++;
    if (this.gen > 65000) {
      this.marca.fill(0);
      this.gen = 1;
    }
    const gen = this.gen, marca = this.marca, cc = this.cc, cf = this.cf;
    const dib = [];
    for (let j = 0; j < ls.length; j++) {
      const c = ls[j];
      const cx = c % cc, cy = (c / cc) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= cf) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= cc) continue;
          const v = y * cc + x;
          if (marca[v] !== gen) {
            marca[v] = gen;
            dib.push(v);
          }
        }
      }
    }
    this.pintar(dib, ls);
    for (let j = 0; j < ls.length; j++) this.sucia[ls[j]] = 0;
    ls.length = 0;
    return true;
  }

  // La máquina: corta las hebras cuya raíz queda bajo la cuchilla entre dos puntos.
  cortar(ax, ay, bx, by, r, ahora) {
    if (!this.n) return 0;
    const { cs, cc, cf, X, Y, L, EST, REC, orden, inicio } = this;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) / cs));
    const x1 = Math.min(cc - 1, Math.floor((Math.max(ax, bx) + r) / cs));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - r) / cs));
    const y1 = Math.min(cf - 1, Math.floor((Math.max(ay, by) + r) / cs));
    const vx = bx - ax, vy = by - ay, vv = vx * vx + vy * vy || 1e-6, r2 = r * r;
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cy * cc + cx;
        let hubo = false;
        for (let k = inicio[c * NT], fin = inicio[c * NT + NT]; k < fin; k++) {
          const i = orden[k];
          if (EST[i] !== 0) continue;
          const px = X[i] - ax, py = Y[i] - ay;
          let t = (px * vx + py * vy) / vv;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = px - vx * t, qy = py - vy * t;
          if (qx * qx + qy * qy < r2) {
            L[i] = this.stub;
            EST[i] = 1;
            REC[i] = ahora + 1700 + Math.random() * 1500;
            hubo = true;
            n++;
          }
        }
        if (hubo) {
          this.ensuciarVecinas(c);
          this.celdasCortadas.add(c);
        }
      }
    }
    if (n) this.sinCortes = false;
    return n;
  }

  // El pelo vuelve a crecer por tramos, celda por celda.
  crecer(ahora) {
    if (!this.celdasCortadas.size) return;
    const { L, L0, TRIM, EST, REC, orden, inicio } = this;
    for (const c of this.celdasCortadas) {
      let quedan = 0, cambio = false;
      for (let k = inicio[c * NT], fin = inicio[c * NT + NT]; k < fin; k++) {
        const i = orden[k];
        if (EST[i] !== 1) continue;
        if (ahora < REC[i]) {
          quedan++;
          continue;
        }
        const meta = L0[i] < TRIM[i] ? L0[i] : TRIM[i];
        L[i] += meta * 0.17;
        if (L[i] >= meta) {
          L[i] = meta;
          EST[i] = 0;
        } else quedan++;
        cambio = true;
      }
      if (cambio) this.ensuciarVecinas(c);
      if (!quedan) this.celdasCortadas.delete(c);
    }
  }

  ocupado() {
    return this.celdasCortadas.size > 0 || this.listaSucia.length > 0;
  }

  // Deja todo a ras (el pie de página parte así y después crece).
  raparTodo() {
    if (!this.n) return;
    this.L.fill(this.stub);
    this.EST.fill(1);
    this.sinCortes = false;
    this.pintarTodo();
  }

  programarCrecimiento(desde, dur) {
    const { n, Y, EST, REC, H } = this;
    for (let i = 0; i < n; i++) if (EST[i] === 1) REC[i] = desde + (1 - Y[i] / H) * dur + Math.random() * 260;
    for (const c of this.todas) this.celdasCortadas.add(c);
  }

  crecerYa() {
    const { n, L, L0, TRIM, EST } = this;
    for (let i = 0; i < n; i++) {
      if (EST[i] === 1) {
        L[i] = Math.min(L0[i], TRIM[i]);
        EST[i] = 0;
      }
    }
    this.celdasCortadas.clear();
    this.pintarTodo();
  }

  // Prepara la marca rapada: qué hebras se cortan a ras y cuáles se recortan en el borde.
  aplicarMascara(m) {
    const { n, X, Y, DX, DY, L0, TRIM, MARCA, CURVA } = this;
    const dentro = (x, y) => {
      x |= 0;
      y |= 0;
      return x >= 0 && y >= 0 && x < m.w && y < m.h && m.alfa[y * m.w + x] > 110;
    };
    const lista = [];
    for (let i = 0; i < n; i++) {
      const x = X[i], y = Y[i];
      if (dentro(x, y)) {
        MARCA[i] = 1;
        lista.push(i);
        continue;
      }
      const l = L0[i], dx = DX[i], dy = DY[i], cb = CURVA[i] * l;
      for (let t = 0.2; t <= 1.001; t += 0.2) {
        const curva = 2 * t * (1 - t);
        const px = x + dx * l * t - dy * cb * curva, py = y + dy * l * t + dx * cb * curva;
        if (dentro(px, py)) {
          TRIM[i] = Math.max(this.stub * 2.3, l * (t - 0.2));
          lista.push(i);
          break;
        }
      }
    }
    const H = this.H;
    const clave = m.vertical ? (i) => H - Y[i] : (i) => X[i];
    this.claveMarca = clave;
    lista.sort((a, b) => clave(a) - clave(b));
    this.porMarcar = lista;
    this.ptrMarca = 0;
  }

  // Avanza el rapado de la marca hasta "hasta" (eje x, o de abajo hacia arriba si es vertical).
  barrer(hasta) {
    const lista = this.porMarcar;
    if (!lista || this.ptrMarca >= lista.length) return;
    const { L, TRIM, EST, MARCA, CEL } = this;
    const clave = this.claveMarca;
    while (this.ptrMarca < lista.length && clave(lista[this.ptrMarca]) <= hasta) {
      const i = lista[this.ptrMarca++];
      if (MARCA[i]) {
        L[i] = this.stub;
        EST[i] = 2;
      } else if (EST[i] === 0 && L[i] > TRIM[i]) {
        L[i] = TRIM[i];
      }
      this.ensuciarVecinas(CEL[i]);
    }
    this.sinCortes = false;
  }
}

// ---------------------------------------------------------------------------
// Panel del degradado: cinco pasadas de máquina armadas con el scroll.
// Las capas se pre-renderizan una vez; al hacer scroll sólo se recortan y se pegan.
// ---------------------------------------------------------------------------
export const GUIAS = [
  { mm: 12, h: 0.86, etiqueta: 'Peine 4, 12 mm' },
  { mm: 9, h: 0.68, etiqueta: 'Peine 3, 9 mm' },
  { mm: 6, h: 0.5, etiqueta: 'Peine 2, 6 mm' },
  { mm: 3, h: 0.33, etiqueta: 'Peine 1, 3 mm' },
  { mm: 0, h: 0.17, etiqueta: 'Sin peine, a ras' },
];
const INI = 0.04, TRAMO = 0.148;
const PUNTOS_SUAVE = [[0, 0], [0.1, 0], [0.24, 3], [0.41, 6], [0.58, 9], [0.76, 12], [0.92, 40], [1, 40]];
function mmSuave(f) {
  for (let k = 1; k < PUNTOS_SUAVE.length; k++) {
    const [f1, m1] = PUNTOS_SUAVE[k];
    if (f <= f1) {
      const [f0, m0] = PUNTOS_SUAVE[k - 1];
      return m0 + (m1 - m0) * ((f - f0) / (f1 - f0));
    }
  }
  return 40;
}

export class PanelDegradado {
  constructor(lienzo, op = {}) {
    this.c = lienzo;
    this.ctx = lienzo.getContext('2d');
    this.op = Object.assign({ dpr: 1, objetivo: 22000, sMin: 3.8 }, op);
    this.W = 0;
    this.token = 0;
    this.capas = [];
  }

  configurar() {
    const r = this.c.getBoundingClientRect();
    const W = (this.W = Math.max(1, Math.round(r.width)));
    const H = (this.H = Math.max(1, Math.round(r.height)));
    const dpr = this.op.dpr;
    this.c.width = Math.round(W * dpr);
    this.c.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = (this.s = Math.max(this.op.sMin, Math.sqrt((W * H) / this.op.objetivo)));
    const rnd = azar(5);
    const { n, X, Y } = malla(W, H, s, rnd, s * 1.5);
    const DX = new Float32Array(n), DY = new Float32Array(n), J = new Float32Array(n), CV = new Float32Array(n);
    const TONO = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = X[i], y = Y[i];
      // Pelo de nuca: cae hacia abajo con un leve giro.
      const a = AT + 0.3 + (ruido(x * 0.006, y * 0.006) - 0.5) * 1.1 + (rnd() - 0.5) * 0.3;
      DX[i] = Math.cos(a);
      DY[i] = Math.sin(a);
      J[i] = 0.72 + rnd() * 0.56;
      CV[i] = (rnd() - 0.5) * 0.35 + (ruido(x * 0.02 + 7, y * 0.02) - 0.5) * 0.6;
      TONO[i] = tonoDe(a, x, y, W, H, rnd(), [0.3, 0.1]);
    }
    const { orden, inicio } = ordenarPorClave(n, TONO, NT);
    Object.assign(this, { n, X, Y, DX, DY, J, CV, orden, inicio });
    this.tmp = new Float32Array(n);
    this.largoMax = s * 5.6;
    this.stub = Math.max(1.1, s * 0.28);
    this.capas = [];
    this.larga = null;
    this.suave = null;
    this.token++;
  }

  largo(mm, j) {
    if (mm >= 30) return this.largoMax * j;
    return (this.stub + (this.largoMax * 0.62 - this.stub) * Math.pow(Math.min(mm, 30) / 12, 0.85)) * j;
  }

  cobertura(mm) {
    return mm >= 30 ? 1 : Math.pow(Math.min(1, mm / 14), 0.8) * 0.96;
  }

  capa(mmDe, y0, y1) {
    const { W, n, X, Y, DX, DY, J, CV, orden, inicio, tmp } = this;
    const dpr = this.op.dpr;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(W * dpr);
    cv.height = Math.max(1, Math.ceil((y1 - y0) * dpr));
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, -y0 * dpr);
    const lim0 = y0 - this.largoMax * 1.4, lim1 = y1 + 2;
    for (let i = 0; i < n; i++) if (Y[i] >= lim0 && Y[i] <= lim1) tmp[i] = mmDe(Y[i]);
    // Base en 12 niveles de opacidad: suficientes para que el difuminado no se vea en escalones.
    const NV = 12, atras = this.s * 0.35, adelante = this.s * 0.95;
    g.strokeStyle = BASE;
    g.lineWidth = this.s * 1.2;
    for (let nv = 1; nv <= NV; nv++) {
      g.beginPath();
      let hay = false;
      for (let i = 0; i < n; i++) {
        const y = Y[i];
        if (y < lim0 || y > lim1) continue;
        if (Math.round(this.cobertura(tmp[i]) * NV) !== nv) continue;
        g.moveTo(X[i] - DX[i] * atras, y - DY[i] * atras);
        g.lineTo(X[i] + DX[i] * adelante, y + DY[i] * adelante);
        hay = true;
      }
      if (hay) {
        g.globalAlpha = nv / NV;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    const corto = this.stub * 2.2;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const y = Y[i];
      if (y < lim0 || y > lim1) continue;
      const l = this.largo(tmp[i], J[i]);
      if (l > corto) continue;
      g.moveTo(X[i], y);
      g.lineTo(X[i] + DX[i] * l, y + DY[i] * l);
    }
    g.globalAlpha = 0.55;
    g.strokeStyle = BASE;
    g.lineWidth = 1.1;
    g.stroke();
    g.globalAlpha = 1;
    for (let b = 0; b < NT; b++) {
      g.beginPath();
      for (let k = inicio[b]; k < inicio[b + 1]; k++) {
        const i = orden[k];
        const y = Y[i];
        if (y < lim0 || y > lim1) continue;
        const l = this.largo(tmp[i], J[i]);
        if (l <= corto) continue;
        const x = X[i], dx = DX[i], dy = DY[i], cb = CV[i] * l;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + dx * l * 0.5 - dy * cb, y + dy * l * 0.5 + dx * cb, x + dx * l, y + dy * l);
      }
      g.strokeStyle = TONOS[b];
      g.lineWidth = GROSOR[b];
      g.stroke();
    }
    return cv;
  }

  // Renderiza las capas de a una por cuadro, para no trabar el scroll.
  async preparar(alAvanzar) {
    const tok = this.token, H = this.H;
    const cuadro = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    this.larga = this.capa(() => 40, 0, H);
    alAvanzar();
    for (let k = 0; k < GUIAS.length; k++) {
      await cuadro();
      if (tok !== this.token) return;
      const y0 = Math.floor(H * (1 - GUIAS[k].h));
      this.capas[k] = { cv: this.capa(() => GUIAS[k].mm, y0, H), y0 };
      alAvanzar();
    }
    await cuadro();
    if (tok !== this.token) return;
    this.suave = this.capa((y) => mmSuave(1 - y / H), 0, H);
    alAvanzar();
  }

  dibujar(p) {
    const { ctx, W, H } = this;
    const dpr = this.op.dpr;
    ctx.clearRect(0, 0, W, H);
    if (this.larga) ctx.drawImage(this.larga, 0, 0, W, H);
    let paso = 0, lineaY = null, guia = '';
    for (let k = 0; k < GUIAS.length; k++) {
      const ini = INI + k * TRAMO;
      const local = limitar((p - ini) / TRAMO, 0, 1);
      if (p >= ini) paso = k;
      if (local <= 0) continue;
      const e = vaiven(local) * GUIAS[k].h * H;
      const capa = this.capas[k];
      if (capa && e > 0.5) {
        const alto = H - capa.y0;
        const ee = Math.min(e, alto);
        ctx.clearRect(0, H - ee, W, ee);
        ctx.drawImage(capa.cv, 0, (alto - ee) * dpr, capa.cv.width, ee * dpr, 0, H - ee, W, ee);
      }
      if (local < 1) {
        lineaY = H - e;
        guia = GUIAS[k].etiqueta;
      }
    }
    if (p >= 0.79) paso = GUIAS.length;
    const mezcla = limitar((p - 0.8) / 0.14, 0, 1);
    if (mezcla > 0 && this.suave) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = mezcla;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.suave, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    return { paso, lineaY, guia };
  }
}

// ---------------------------------------------------------------------------
// Busto: el mismo tipo de perfil, con distintos cortes. El pelo se transforma hebra por hebra.
// Espacio de dibujo: 1000 x 1000, cabeza mirando a la izquierda.
// ---------------------------------------------------------------------------
const SIL = new Path2D(
  'M330 292 C314 336 300 392 300 436 C300 452 310 462 314 474 C300 514 266 556 248 582 ' +
  'C241 593 249 604 268 605 C280 606 287 612 285 621 C278 631 279 640 287 646 ' +
  'C281 653 281 664 290 672 C300 682 300 692 295 706 C288 734 297 762 330 773 ' +
  'C372 787 430 790 468 795 C470 860 476 930 470 1000 L770 1000 C752 900 742 790 758 700 ' +
  'C788 640 830 548 828 440 C826 268 706 134 560 134 C436 134 352 206 330 292 Z'
);
const OREJA = new Path2D(
  'M594 476 C604 454 642 446 658 470 C672 492 664 526 652 548 C642 566 640 586 626 598 ' +
  'C612 608 596 600 594 584 C592 568 600 556 596 540 C592 524 586 496 594 476 Z'
);
const OREJA_LINEA = new Path2D('M608 488 C622 472 644 478 646 500 C648 520 636 534 630 552 M612 530 C620 520 630 522 628 536');
const LIMITE_PELO = [
  [240, 60], [940, 60], [940, 640], [765, 668], [722, 640], [690, 600], [670, 560], [668, 500], [652, 462],
  [622, 446], [594, 452], [578, 472], [570, 500], [566, 560], [538, 566], [530, 500], [500, 428], [440, 372],
  [380, 330], [330, 292], [240, 282],
];
const LIMITE_BARBA = [
  [530, 540], [568, 548], [580, 620], [592, 690], [570, 760], [480, 805], [400, 806], [330, 782], [292, 752],
  [286, 712], [296, 690], [292, 676], [322, 664], [338, 654], [320, 640], [300, 630], [288, 618], [300, 610],
  [326, 612], [350, 628], [400, 640], [455, 618], [500, 580],
];
const CENTRO = [560, 430];
const UNIDAD = 2.3; // unidades de dibujo por milímetro de pelo

function dentroPoligono(pts, x, y) {
  let d = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
const mezclar = (a, b, t) => Math.atan2(Math.sin(a) * (1 - t) + Math.sin(b) * t, Math.cos(a) * (1 - t) + Math.cos(b) * t);
const normal = (x, y) => Math.atan2(y - CENTRO[1], x - CENTRO[0]);

// Cada estilo devuelve [milímetros, ángulo de la hebra, curvatura hacia afuera].
// Ángulos: n + AT apunta hacia la nuca siguiendo el cráneo, n - AT hacia la frente.
// Sumar hacia la nuca (o restar hacia la frente) mete la hebra contra la cabeza; la curva la apoya.
export const ESTILOS = {
  lowfade(x, y, r) {
    const n = normal(x, y);
    const lado = suave(385, 480, y);
    const fade = 13 * (1 - suave(475, 600, y));
    const frente = 1 - suave(330, 500, x);
    const arriba = 34 + 26 * frente;
    const mm = arriba * (1 - lado) + fade * lado;
    const aArriba = n + AT + 0.24 - 0.95 * frente;
    return [mm, mezclar(aArriba, 1.05, lado) + (r - 0.5) * 0.12, 0.26];
  },
  crop(x, y, r) {
    const n = normal(x, y);
    const lado = suave(350, 440, y);
    const fade = 10 * (1 - suave(425, 545, y));
    let mm = 24 * (1 - lado) + fade * lado;
    const raya = 418 + (x - 520) * 0.1;
    if (x > 470 && x < 790 && Math.abs(y - raya) < 6.5) mm = 0;
    return [mm, mezclar(n - AT - 0.3, 1.2, lado) + (r - 0.5) * 0.5, 0.2];
  },
  buzz(x, y, r) {
    const n = normal(x, y);
    const borde = suave(560, 650, y) * 0.4;
    return [3.6 * (1 - borde), n + AT - 0.45 + (r - 0.5) * 0.4, 0.04];
  },
  taper(x, y, r) {
    const n = normal(x, y);
    const lado = suave(375, 480, y);
    const borde = 1 - suave(560, 650, y);
    const frente = 1 - suave(330, 470, x);
    const mm = (32 + 8 * frente) * (1 - lado) + (5 + 12 * borde) * lado;
    return [mm, mezclar(n + AT + 0.2 - 0.45 * frente, 1.0, lado) + (r - 0.5) * 0.14, 0.24];
  },
  mullet(x, y, r) {
    const n = normal(x, y);
    const d = Math.hypot(x - 615, y - 525);
    const lado = suave(390, 470, y);
    const nuca = suave(650, 725, x) * suave(440, 520, y);
    const burst = 12 * suave(85, 185, d);
    let mm = 22 * (1 - lado) + burst * lado;
    let a = mezclar(n - 0.95 + (r - 0.5) * 0.55, 1.0, lado);
    mm = mm * (1 - nuca) + 62 * nuca;
    a = mezclar(a, AT - 0.08 + (r - 0.5) * 0.22, nuca);
    return [mm, a, 0.14];
  },
};
// Barba perfilada: corta en la mejilla, más llena en mentón y mandíbula.
function estiloBarba(x, y, r) {
  if (y < 640 && x < 360) return [3.5, AT + 0.2 + (r - 0.5) * 0.3, 0.05];
  const mm = 1.5 + 5.5 * suave(560, 740, y) + 1.5 * (1 - suave(300, 420, x));
  return [mm, AT + 0.3 + (r - 0.5) * 0.4, 0.1];
}
const SIN = [0, AT, 0];

export class Busto {
  constructor(lienzo, op = {}) {
    this.c = lienzo;
    this.ctx = lienzo.getContext('2d');
    this.op = Object.assign({ dpr: 1, sp: 6.5, reducido: false, estilo: 'lowfade' }, op);
    this.estilo = this.op.estilo;
    this.barba = false;
    this.n = 0;
    this.t = 9;
    this.animando = false;
  }

  generar() {
    const sp = this.op.sp, rnd = azar(23);
    const prueba = document.createElement('canvas').getContext('2d');
    const xs = [], ys = [], tipo = [], r1 = [], r2 = [], r3 = [];
    let fila = 0;
    for (let y = 70; y < 840; y += sp * 0.866, fila++) {
      for (let x = 220 + (fila & 1) * sp * 0.5; x < 900; x += sp) {
        const px = x + (rnd() - 0.5) * sp * 0.75, py = y + (rnd() - 0.5) * sp * 0.75;
        if (!prueba.isPointInPath(SIL, px, py)) continue;
        const pelo = dentroPoligono(LIMITE_PELO, px, py);
        const barba = !pelo && dentroPoligono(LIMITE_BARBA, px, py);
        if (!pelo && !barba) continue;
        xs.push(px); ys.push(py); tipo.push(barba ? 1 : 0);
        r1.push(rnd()); r2.push(rnd()); r3.push(rnd());
      }
    }
    const n = (this.n = xs.length);
    this.X = Float32Array.from(xs);
    this.Y = Float32Array.from(ys);
    this.TIPO = Uint8Array.from(tipo);
    this.J = Float32Array.from(r1, (r) => 0.78 + r * 0.44);
    this.R = Float32Array.from(r2);
    this.DEL = Float32Array.from(xs, (x) => limitar((x - 250) / 580, 0, 1) * 0.35);
    const tono = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const luz = 1 - suave(40, 300, Math.hypot(xs[i] - 470, ys[i] - 220));
      tono[i] = limitar(((0.02 + r3[i] * 0.46 + luz * 0.34 - tipo[i] * 0.06) * NT) | 0, 0, NT - 1);
    }
    const { orden, inicio } = ordenarPorClave(n, tono, NT);
    this.orden = orden;
    this.inicio = inicio;
    const juego = () => ({ mm: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), cv: new Float32Array(n) });
    this.A = juego();
    this.B = juego();
    this.ahora = juego();
  }

  evaluar(nombre, barba, d) {
    const f = ESTILOS[nombre] || ESTILOS.lowfade;
    const { n, X, Y, R, TIPO } = this;
    for (let i = 0; i < n; i++) {
      const x = X[i], y = Y[i];
      const [mm, a, curva] = TIPO[i] ? (barba ? estiloBarba(x, y, R[i]) : SIN) : f(x, y, R[i]);
      const vx = Math.cos(a), vy = Math.sin(a);
      const nx = x - CENTRO[0], ny = y - CENTRO[1];
      d.mm[i] = mm;
      d.vx[i] = vx;
      d.vy[i] = vy;
      d.cv[i] = curva * (-vy * nx + vx * ny >= 0 ? 1 : -1);
    }
  }

  configurar() {
    const r = this.c.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height), dpr = this.op.dpr;
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
    this.esc = Math.min(w, h) / 1000;
    this.ox = (w - 1000 * this.esc) / 2;
    this.oy = h - 1000 * this.esc;
    if (!this.n) {
      this.generar();
      this.evaluar(this.estilo, this.barba, this.A);
      this.evaluar(this.estilo, this.barba, this.B);
      this.t = 9;
    }
    this.dibujar();
  }

  calcular() {
    const { n, A, B, DEL, ahora } = this;
    const t = this.t;
    for (let i = 0; i < n; i++) {
      let e = t - DEL[i];
      e = e < 0 ? 0 : e > 1 ? 1 : e;
      e = vaiven(e);
      ahora.mm[i] = A.mm[i] + (B.mm[i] - A.mm[i]) * e;
      const vx = A.vx[i] + (B.vx[i] - A.vx[i]) * e, vy = A.vy[i] + (B.vy[i] - A.vy[i]) * e;
      const m = Math.hypot(vx, vy) || 1;
      ahora.vx[i] = vx / m;
      ahora.vy[i] = vy / m;
      ahora.cv[i] = A.cv[i] + (B.cv[i] - A.cv[i]) * e;
    }
  }

  cambiar(nombre, barba) {
    this.estilo = nombre;
    this.barba = barba;
    if (!this.n) return false;
    this.calcular();
    for (const k of ['mm', 'vx', 'vy', 'cv']) this.A[k].set(this.ahora[k]);
    this.evaluar(nombre, barba, this.B);
    if (this.op.reducido) {
      this.t = 9;
      this.animando = false;
      this.dibujar();
      return false;
    }
    this.t0 = performance.now();
    this.t = 0;
    this.animando = true;
    return true;
  }

  paso(ahora) {
    if (!this.animando) return false;
    this.t = (ahora - this.t0) / 760;
    if (this.t >= 1.36) {
      this.t = 9;
      this.animando = false;
    }
    this.dibujar();
    return this.animando;
  }

  dibujar() {
    if (!this.n) return;
    const { ctx, op } = this;
    const dpr = op.dpr, esc = this.esc;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    ctx.setTransform(dpr * esc, 0, 0, dpr * esc, dpr * this.ox, dpr * this.oy);
    ctx.fillStyle = AZUL;
    ctx.fill(SIL);
    this.calcular();
    const { n, X, Y, J, TIPO, orden, inicio } = this;
    const { mm: MM, vx: VX, vy: VY, cv: CV } = this.ahora;
    // Cobertura: el pelo corto deja ver la piel, así se ve la sombra del degradado.
    const NV = 8, atras = op.sp * 0.4, adelante = op.sp * 1.1;
    ctx.save();
    ctx.clip(SIL);
    ctx.strokeStyle = BASE;
    ctx.lineWidth = op.sp * 1.3;
    for (let nv = 1; nv <= NV; nv++) {
      ctx.beginPath();
      let hay = false;
      for (let i = 0; i < n; i++) {
        const mm = MM[i];
        if (mm < 0.4) continue;
        if (Math.round(Math.pow(Math.min(1, mm / 13), 0.75) * NV) !== nv) continue;
        ctx.moveTo(X[i] - VX[i] * atras, Y[i] - VY[i] * atras);
        ctx.lineTo(X[i] + VX[i] * adelante, Y[i] + VY[i] * adelante);
        hay = true;
      }
      if (hay) {
        ctx.globalAlpha = (nv / NV) * 0.94;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (MM[i] >= 0.6 || TIPO[i]) continue;
      ctx.moveTo(X[i], Y[i]);
      ctx.lineTo(X[i] + VX[i] * 2.6, Y[i] + VY[i] * 2.6);
    }
    ctx.strokeStyle = BASE;
    ctx.lineWidth = 1.1 / esc;
    ctx.stroke();
    ctx.restore();
    const lw = 1.1 / esc;
    for (let b = 0; b < NT; b++) {
      ctx.beginPath();
      for (let k = inicio[b]; k < inicio[b + 1]; k++) {
        const i = orden[k];
        const mm = MM[i];
        if (mm < 0.6) continue;
        const l = (2 + mm * UNIDAD) * J[i];
        const x = X[i], y = Y[i], vx = VX[i], vy = VY[i];
        ctx.moveTo(x, y);
        if (l < 7) ctx.lineTo(x + vx * l, y + vy * l);
        else {
          const cb = CV[i] * l;
          ctx.quadraticCurveTo(x + vx * l * 0.5 - vy * cb, y + vy * l * 0.5 + vx * cb, x + vx * l, y + vy * l);
        }
      }
      ctx.strokeStyle = TONOS[b];
      ctx.lineWidth = lw * GROSOR[b];
      ctx.stroke();
    }
    ctx.fillStyle = AZUL;
    ctx.fill(OREJA);
    ctx.strokeStyle = AZUL_HONDO;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.stroke(OREJA_LINEA);
  }
}
