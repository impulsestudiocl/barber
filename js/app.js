import { CampoPelo, PanelDegradado, Busto, mascaraTexto } from './pelo.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Datos del local
// ---------------------------------------------------------------------------
const TELEFONO = '56986489811';
const linkWa = (texto) => `https://wa.me/${TELEFONO}?text=${encodeURIComponent(texto)}`;
// Minutos desde medianoche, de domingo (0) a sábado (6).
const HORARIO = [[660, 930], [630, 1200], [630, 1200], [630, 1200], [630, 1200], [630, 1200], [630, 1200]];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// ---------------------------------------------------------------------------
// Capacidad del equipo: se ajusta la densidad del pelo para no castigar equipos modestos.
// ---------------------------------------------------------------------------
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const punteroFino = matchMedia('(hover: hover) and (pointer: fine)').matches;
const nucleos = navigator.hardwareConcurrency || 4;
const memoria = navigator.deviceMemory || 4;
const ahorro = !!(navigator.connection && navigator.connection.saveData);
let nivel = ahorro || nucleos <= 2 || memoria <= 2 ? 0 : nucleos <= 4 || memoria <= 4 ? 1 : 2;
if (!punteroFino && nivel > 1) nivel = 1;
const dpr = (topes) => Math.min(window.devicePixelRatio || 1, topes[nivel]);

// ---------------------------------------------------------------------------
// Bucle de animación compartido: sólo corre mientras alguien lo necesita.
// ---------------------------------------------------------------------------
const tareas = new Set();
let enMarcha = false;
function bucle(t) {
  for (const f of tareas) if (f(t) === false) tareas.delete(f);
  if (tareas.size) requestAnimationFrame(bucle);
  else enMarcha = false;
}
function correr(f) {
  tareas.add(f);
  if (!enMarcha) {
    enMarcha = true;
    requestAnimationFrame(bucle);
  }
}

// ---------------------------------------------------------------------------
// Sonido de máquina, sintetizado (no descarga archivos). Parte apagado.
// ---------------------------------------------------------------------------
class Zumbido {
  constructor() {
    this.ac = null;
    this.activo = false;
  }
  iniciar() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ac = (this.ac = new AC());
    const salida = (this.salida = ac.createGain());
    salida.gain.value = 0;
    salida.connect(ac.destination);
    const filtro = ac.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 1700;
    filtro.connect(salida);
    const o1 = ac.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 118;
    const o2 = ac.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 236;
    o2.detune.value = 9;
    const g2 = ac.createGain();
    g2.gain.value = 0.3;
    o1.connect(filtro);
    o2.connect(g2).connect(filtro);
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ruido = ac.createBufferSource();
    ruido.buffer = buf;
    ruido.loop = true;
    const agudo = ac.createBiquadFilter();
    agudo.type = 'highpass';
    agudo.frequency.value = 2600;
    this.gCorte = ac.createGain();
    this.gCorte.gain.value = 0;
    ruido.connect(agudo).connect(this.gCorte).connect(ac.destination);
    o1.start();
    o2.start();
    ruido.start();
    return true;
  }
  alternar() {
    if (!this.ac && !this.iniciar()) return false;
    this.activo = !this.activo;
    if (this.activo) this.ac.resume();
    else {
      this.motor(0);
      setTimeout(() => !this.activo && this.ac.suspend(), 200);
    }
    return this.activo;
  }
  motor(v) {
    if (!this.ac) return;
    this.salida.gain.setTargetAtTime(this.activo ? v * 0.07 : 0, this.ac.currentTime, 0.03);
  }
  corte(n) {
    if (!this.ac || !this.activo || !n) return;
    const t = this.ac.currentTime, g = this.gCorte.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.min(0.045, 0.003 * n), t);
    g.setTargetAtTime(0, t + 0.02, 0.05);
  }
}
const zumbido = new Zumbido();

// ---------------------------------------------------------------------------
// La máquina que sigue al cursor (o al dedo).
// ---------------------------------------------------------------------------
const maquina = $('.maquina');
const posMaquina = { x: -300, y: -300, a: 0 };
function moverMaquina(x, y) {
  const dx = x - posMaquina.x, dy = y - posMaquina.y;
  if (dx * dx + dy * dy > 4) {
    const meta = Math.atan2(dy, dx) + Math.PI / 2;
    let dif = meta - posMaquina.a;
    dif = Math.atan2(Math.sin(dif), Math.cos(dif));
    posMaquina.a += dif * 0.3;
  }
  posMaquina.x = x;
  posMaquina.y = y;
  maquina.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${posMaquina.a}rad)`;
}

// Convierte una zona (portada, pie) en pelo que se puede rapar.
function hacerRapable(zona, campo, radio) {
  const est = { cola: [], presionado: false, ult: null, ultCrecer: 0, visible: false, corriendo: false, extra: null, encima: false, vibro: 0 };
  const rel = (e) => {
    const r = campo.c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const interactivo = (e) => e.target.closest('a, button, input, label');
  const permitido = (e) => e.pointerType === 'mouse' || zona.classList.contains('con-maquina');

  zona.addEventListener('pointerdown', (e) => {
    if (interactivo(e) || !permitido(e) || e.button !== 0 || !campo.n) return;
    est.presionado = true;
    zona.setPointerCapture(e.pointerId);
    const p = rel(e);
    est.ult = p;
    est.cola.push([p.x, p.y, p.x, p.y]);
    moverMaquina(e.clientX, e.clientY);
    maquina.classList.add('maquina--visible', 'maquina--activa');
    zumbido.motor(1);
    e.preventDefault();
    despertar();
  });
  zona.addEventListener('pointermove', (e) => {
    if (!permitido(e)) return;
    if (e.pointerType === 'mouse' && !est.presionado) {
      const sobre = !interactivo(e);
      maquina.classList.toggle('maquina--visible', sobre);
    }
    moverMaquina(e.clientX, e.clientY);
    if (!est.presionado) return;
    const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of lista.length ? lista : [e]) {
      const p = rel(ev);
      est.cola.push([est.ult.x, est.ult.y, p.x, p.y]);
      est.ult = p;
    }
    despertar();
  });
  const soltar = (e) => {
    if (!est.presionado) return;
    est.presionado = false;
    maquina.classList.remove('maquina--activa');
    if (e.pointerType !== 'mouse') maquina.classList.remove('maquina--visible');
    zumbido.motor(0);
  };
  zona.addEventListener('pointerup', soltar);
  zona.addEventListener('pointercancel', soltar);
  zona.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    est.encima = true;
    zona.classList.add('cursor-maquina');
    moverMaquina(e.clientX, e.clientY);
    maquina.classList.add('maquina--visible');
  });
  zona.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    est.encima = false;
    if (!est.extra) maquina.classList.remove('maquina--visible');
  });

  function tick(ahora) {
    if (!est.visible) {
      est.corriendo = false;
      return false;
    }
    let n = 0;
    for (const s of est.cola) n += campo.cortar(s[0], s[1], s[2], s[3], radio, ahora);
    est.cola.length = 0;
    if (n) {
      zumbido.corte(n);
      if (zumbido.activo && navigator.vibrate && !punteroFino && ahora - est.vibro > 120) {
        navigator.vibrate(8);
        est.vibro = ahora;
      }
    }
    if (est.extra) est.extra(ahora);
    if (ahora - est.ultCrecer > 50) {
      campo.crecer(ahora);
      est.ultCrecer = ahora;
    }
    campo.volcar();
    const sigue = est.presionado || !!est.extra || campo.ocupado();
    if (!sigue) est.corriendo = false;
    return sigue;
  }
  function despertar() {
    if (!est.corriendo && est.visible) {
      est.corriendo = true;
      correr(tick);
    }
  }
  new IntersectionObserver(([en]) => {
    est.visible = en.isIntersecting;
    if (est.visible) despertar();
  }).observe(zona);
  est.despertar = despertar;
  return est;
}

// ---------------------------------------------------------------------------
// Portada: el nombre rapado en el pelo.
// ---------------------------------------------------------------------------
const portada = {
  zona: $('.portada'),
  lienzo: $('.portada__lienzo'),
  campo: null,
  est: null,
  caja: null,
  vertical: false,
};

function marcarPortada() {
  const { campo } = portada;
  const W = campo.W, H = campo.H;
  const vertical = (portada.vertical = H / W > 1.25);
  const m = mascaraTexto(W, H, 'Gangzta', '"Grenze Gotisch", "Old English Text MT", serif', 900, {
    ancho: 0.8,
    altoMax: 0.48,
    centroY: vertical ? 0.39 : 0.46,
    largoVertical: 0.54,
    grosor: W < 720 ? 0.02 : 0.008,
    vertical,
  });
  campo.aplicarMascara(m);
  portada.caja = m.caja;
}

function iniciarPortada() {
  const campo = (portada.campo = new CampoPelo(portada.lienzo, {
    dpr: dpr([1, 1.25, 1.5]),
    objetivo: [22000, 40000, 68000][nivel],
    sMin: punteroFino ? 4.2 : 3.5,
    largo: 4.4,
    semilla: 7,
    remolino: [0.8, 0.06],
    luz: [0.32, 0.3],
  }));
  const t0 = performance.now();
  campo.configurar();
  marcarPortada();
  campo.pintarTodo();
  // Si el equipo tardó mucho en dibujar, el resto del sitio usa menos pelo.
  if (performance.now() - t0 > 240 && nivel > 0) nivel--;
  portada.est = hacerRapable(portada.zona, campo, punteroFino ? 26 : 22);
}

function introPortada() {
  const { campo, est, caja, vertical, lienzo } = portada;
  if (reducido) {
    campo.barrer(Infinity);
    est.despertar();
    return;
  }
  const dur = 1700, t0 = performance.now();
  maquina.classList.add('maquina--visible');
  est.extra = (ahora) => {
    const k = Math.min(1, (ahora - t0) / dur);
    const r = lienzo.getBoundingClientRect();
    let x, y;
    if (vertical) {
      const yv = caja.y1 + 20 - (caja.y1 - caja.y0 + 60) * k;
      campo.barrer(campo.H - yv);
      y = yv;
      x = (caja.x0 + caja.x1) / 2 + Math.sin(k * Math.PI * 12) * (caja.x1 - caja.x0) * 0.45;
    } else {
      x = caja.x0 - 20 + (caja.x1 - caja.x0 + 60) * k;
      campo.barrer(x);
      y = (caja.y0 + caja.y1) / 2 + Math.sin(k * Math.PI * 12) * (caja.y1 - caja.y0) * 0.45;
    }
    moverMaquina(r.left + x, r.top + y);
    if (k >= 1) {
      campo.barrer(Infinity);
      est.extra = null;
      if (!est.encima) maquina.classList.remove('maquina--visible');
    }
  };
  est.despertar();
}

// Modo máquina en pantallas táctiles: sin esto, deslizar el dedo hace scroll.
function iniciarModoTactil() {
  const boton = $('[data-modo]');
  const pista = $('[data-pista]');
  if (punteroFino) return;
  pista.textContent = 'Toca el botón y pasa el dedo por el pelo.';
  boton.addEventListener('click', () => {
    const on = !portada.zona.classList.contains('con-maquina');
    portada.zona.classList.toggle('con-maquina', on);
    boton.setAttribute('aria-pressed', String(on));
    boton.textContent = on ? 'Soltar la máquina' : 'Tomar la máquina';
    pista.textContent = on ? 'Pasa el dedo para rapar. Suelta la máquina para seguir bajando.' : 'Toca el botón y pasa el dedo por el pelo.';
  });
}

// ---------------------------------------------------------------------------
// Degradado: las cinco pasadas, armadas con el scroll.
// ---------------------------------------------------------------------------
function iniciarDegradado() {
  const sec = $('.degradado');
  const lienzo = $('.degradado__panel canvas');
  const linea = $('.degradado__linea');
  const guia = $('.degradado__guia');
  const pasos = $$('.pasos li');
  const detalle = $('.degradado__detalle');
  const panel = new PanelDegradado(lienzo, { dpr: dpr([1, 1.25, 1.5]), objetivo: [12000, 20000, 30000][nivel], sMin: punteroFino ? 3.8 : 3.4 });
  if (reducido) sec.classList.add('degradado--estatico');
  let listo = false, pAnt = -1, pasoAnt = -1, pedido = false;

  const pintar = () => {
    if (!listo) return;
    let p = 1;
    if (!reducido) {
      const r = sec.getBoundingClientRect();
      p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    }
    if (Math.abs(p - pAnt) < 0.0004) return;
    pAnt = p;
    const info = panel.dibujar(p);
    if (info.lineaY != null) {
      linea.style.transform = `translate3d(0, ${info.lineaY}px, 0)`;
      linea.classList.add('degradado__linea--on');
      guia.textContent = info.guia;
    } else linea.classList.remove('degradado__linea--on');
    if (info.paso !== pasoAnt) {
      pasoAnt = info.paso;
      pasos.forEach((li, k) => li.toggleAttribute('data-activo', k === info.paso));
      detalle.textContent = $('p', pasos[info.paso]).textContent;
    }
  };
  const alScroll = () => {
    if (pedido) return;
    pedido = true;
    requestAnimationFrame(() => {
      pedido = false;
      pintar();
    });
  };
  const preparar = () => {
    listo = false;
    panel.configurar();
    panel.preparar(() => {
      listo = true;
      pAnt = -1;
      pintar();
    });
  };
  new IntersectionObserver(
    ([en]) => {
      if (en.isIntersecting) {
        if (!panel.W) preparar();
        addEventListener('scroll', alScroll, { passive: true });
        alScroll();
      } else removeEventListener('scroll', alScroll);
    },
    { rootMargin: '80% 0px' }
  ).observe(sec);
  detalle.textContent = $('p', pasos[0]).textContent;
  pasos[0].setAttribute('data-activo', '');
  return {
    redimensionar() {
      if (panel.W) preparar();
    },
  };
}

// ---------------------------------------------------------------------------
// Cortes: el mismo tipo, otro corte.
// ---------------------------------------------------------------------------
function iniciarCortes() {
  const sec = $('.cortes');
  const lienzo = $('.cortes__busto canvas');
  const nombre = $('.cortes__nombre');
  const botones = $$('.carta__item');
  const chkBarba = $('[data-barba]');
  const reservar = $('[data-reservar-corte]');
  const fotos = $$('[data-foto]');
  const credito = $('[data-credito]');
  const busto = new Busto(lienzo, { dpr: dpr([1, 1.5, 2]), sp: [8.5, 7, 5.8][nivel], reducido });
  const pasoBusto = (t) => busto.paso(t);
  let elegido = botones[0], interactuo = false, demo = 0, visible = false, listo = false;

  function aplicar() {
    const barba = chkBarba.checked;
    botones.forEach((b) => b.setAttribute('aria-pressed', String(b === elegido)));
    const texto = elegido.dataset.nombre;
    nombre.textContent = barba ? `${texto} con barba` : texto;
    const corte = elegido.dataset.corte;
    let foto = null;
    fotos.forEach((f) => {
      const on = f.dataset.foto === corte;
      f.toggleAttribute('data-activa', on);
      if (on) foto = f;
    });
    if (foto) {
      foto.loading = 'eager';
      credito.textContent = foto.dataset.autor;
      credito.href = foto.dataset.fuente;
    }
    if (busto.cambiar(elegido.dataset.corte, barba)) correr(pasoBusto);
  }
  function detenerDemo() {
    clearInterval(demo);
    demo = 0;
  }
  function iniciarDemo() {
    if (reducido || interactuo || demo || !visible) return;
    demo = setInterval(() => {
      elegido = botones[(botones.indexOf(elegido) + 1) % botones.length];
      aplicar();
    }, 3400);
  }
  botones.forEach((b) =>
    b.addEventListener('click', () => {
      interactuo = true;
      detenerDemo();
      elegido = b;
      aplicar();
    })
  );
  chkBarba.addEventListener('change', () => {
    interactuo = true;
    detenerDemo();
    aplicar();
  });
  reservar.addEventListener('click', () => {
    detenerDemo();
    reserva?.elegir(elegido.dataset.corte, chkBarba.checked);
  });
  // Precarga las fotos cuando la sección se acerca, para que el cambio sea inmediato.
  new IntersectionObserver(
    ([en], io) => {
      if (!en.isIntersecting) return;
      fotos.forEach((f) => (f.loading = 'eager'));
      io.disconnect();
    },
    { rootMargin: '100% 0px' }
  ).observe(sec);
  new IntersectionObserver(
    ([en]) => {
      if (en.isIntersecting && !listo) {
        listo = true;
        busto.configurar();
      }
    },
    { rootMargin: '60% 0px' }
  ).observe(sec);
  new IntersectionObserver(
    ([en]) => {
      visible = en.isIntersecting;
      if (visible) iniciarDemo();
      else detenerDemo();
    },
    { threshold: 0.35 }
  ).observe(lienzo);
  aplicar();
  return {
    redimensionar() {
      if (listo) busto.configurar();
    },
  };
}

// ---------------------------------------------------------------------------
// Reserva: corte, día y hora. Arma el mensaje y abre WhatsApp.
// ---------------------------------------------------------------------------
const CORTES = {
  lowfade: { nombre: 'Low fade peinado atrás', precio: 10000 },
  crop: { nombre: 'Mid fade con crop y raya', precio: 11000 },
  buzz: { nombre: 'Buzz cut', precio: 7000 },
  taper: { nombre: 'Taper a tijera', precio: 12000 },
  mullet: { nombre: 'Mullet con burst fade', precio: 11000 },
  nino: { nombre: 'Corte niño', precio: 8000 },
};
const PRECIO_BARBA = 5000;
const INTERVALO = 30; // minutos entre horas disponibles
const DIAS_RESERVA = 14;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const pesos = (n) => '$' + n.toLocaleString('es-CL');
const fmtFecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' });

function iniciarReserva() {
  const form = $('[data-reserva]');
  if (!form) return null;
  const cajaDias = $('[data-r-dias]', form);
  const cajaHoras = $('[data-r-horas]', form);
  const aviso = $('[data-r-aviso]', form);
  const resumen = $('[data-r-resumen]', form);
  const total = $('[data-r-total]', form);
  const error = $('[data-r-error]', form);
  const chkBarba = $('[data-r-barba]', form);
  const nombre = $('[data-r-nombre]', form);
  const nota = $('[data-r-nota]', form);
  let dia = null, hora = null;

  // Días a partir de hoy, según la fecha en Chile.
  function dias() {
    const [y, m, d] = fmtFecha.format(new Date()).split('-').map(Number);
    const lista = [];
    for (let k = 0; k < DIAS_RESERVA; k++) {
      const f = new Date(Date.UTC(y, m - 1, d + k));
      lista.push({ k, sem: f.getUTCDay(), dia: f.getUTCDate(), mes: f.getUTCMonth(), clave: f.toISOString().slice(0, 10) });
    }
    return lista;
  }
  function horas(d) {
    const [abre, cierra] = HORARIO[d.sem];
    const minimo = d.k === 0 ? horaChile().min + 30 : 0;
    const lista = [];
    for (let t = abre; t + INTERVALO <= cierra; t += INTERVALO) if (t >= minimo) lista.push(t);
    return lista;
  }
  const etiquetaDia = (d) => (d.k === 0 ? 'Hoy' : d.k === 1 ? 'Mañana' : DIAS_CORTOS[d.sem]);
  const fraseDia = (d) => `${d.k === 0 ? 'hoy ' : d.k === 1 ? 'mañana ' : ''}${DIAS[d.sem]} ${d.dia} de ${MESES[d.mes]}`;

  function pintarDias() {
    const lista = dias();
    cajaDias.replaceChildren(
      ...lista.map((d) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip chip--dia';
        b.dataset.clave = d.clave;
        const sinHoras = !horas(d).length;
        b.disabled = sinHoras;
        b.setAttribute('aria-pressed', String(dia?.clave === d.clave));
        b.innerHTML = `<span class="chip__arriba"></span><span class="chip__num"></span>`;
        b.firstChild.textContent = etiquetaDia(d);
        b.lastChild.textContent = String(d.dia);
        b.setAttribute('aria-label', `${fraseDia(d)}${sinHoras ? ', sin horas disponibles' : ''}`);
        b.addEventListener('click', () => {
          dia = d;
          hora = null;
          pintarDias();
          pintarHoras();
          actualizar();
        });
        return b;
      })
    );
    if (!dia) {
      const primero = lista.find((d) => horas(d).length);
      if (primero) {
        dia = primero;
        pintarDias();
      }
    }
  }
  function pintarHoras() {
    if (!dia) return cajaHoras.replaceChildren();
    const lista = horas(dia);
    aviso.hidden = lista.length > 0;
    if (!lista.length) aviso.textContent = 'Ya no quedan horas para este día. Elige otro.';
    cajaHoras.replaceChildren(
      ...lista.map((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = hhmm(t);
        b.setAttribute('aria-pressed', String(hora === t));
        b.addEventListener('click', () => {
          hora = t;
          $$('.chip', cajaHoras).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          error.hidden = true;
          actualizar();
        });
        return b;
      })
    );
  }
  const corteElegido = () => CORTES[form.elements.corte.value] || CORTES.lowfade;
  function actualizar() {
    const c = corteElegido();
    const barba = chkBarba.checked;
    total.textContent = pesos(c.precio + (barba ? PRECIO_BARBA : 0));
    const que = `${c.nombre}${barba ? ' con barba' : ''}`;
    resumen.textContent = dia && hora != null ? `${que}, ${fraseDia(dia)} a las ${hhmm(hora)}.` : `${que}. Falta elegir ${dia ? 'la hora' : 'el día y la hora'}.`;
  }
  form.addEventListener('change', actualizar);
  const enviar = $('[data-r-enviar]', form);
  function mensaje() {
    const c = corteElegido();
    const barba = chkBarba.checked;
    const extra = nota.value.trim();
    return (
      `Hola Gangzta, soy ${nombre.value.trim()}. Quiero reservar hora:\n` +
      `• Corte: ${c.nombre}${barba ? ' + barba perfilada' : ''}\n` +
      `• Día: ${fraseDia(dia)}\n` +
      `• Hora: ${hhmm(hora)}\n` +
      `• Total referencial: ${pesos(c.precio + (barba ? PRECIO_BARBA : 0))}` +
      (extra ? `\n• Comentario: ${extra}` : '') +
      `\n¿Me confirman si está disponible?`
    );
  }
  const falta = () => (!dia || hora == null ? 'Elige un día y una hora.' : !nombre.value.trim() ? 'Escribe tu nombre para la reserva.' : '');
  // El botón es un enlace real a WhatsApp: su dirección se actualiza con cada cambio.
  function actualizarEnlace() {
    enviar.href = falta() ? '#reservar' : linkWa(mensaje());
  }
  form.addEventListener('input', actualizarEnlace);
  form.addEventListener('change', actualizarEnlace);
  form.addEventListener('click', () => setTimeout(actualizarEnlace));
  enviar.addEventListener('click', (e) => {
    actualizarEnlace();
    const f = falta();
    if (!f) {
      error.hidden = true;
      return;
    }
    e.preventDefault();
    error.textContent = f;
    error.hidden = false;
    if (f.includes('nombre')) nombre.focus();
    else cajaHoras.scrollIntoView({ block: 'center', behavior: reducido ? 'auto' : 'smooth' });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    enviar.click();
  });

  pintarDias();
  pintarHoras();
  actualizar();
  actualizarEnlace();
  // Si la página queda abierta, las horas de hoy se van cerrando.
  setInterval(() => {
    const clave = dia?.clave;
    dia = dias().find((d) => d.clave === clave && horas(d).length) || null;
    if (hora != null && (!dia || !horas(dia).includes(hora))) hora = null;
    pintarDias();
    pintarHoras();
    actualizar();
    actualizarEnlace();
  }, 60000);

  return {
    elegir(corte, barba) {
      const r = form.querySelector(`input[name="corte"][value="${corte}"]`);
      if (r) r.checked = true;
      chkBarba.checked = !!barba;
      actualizar();
      actualizarEnlace();
    },
  };
}
let reserva = null;

// ---------------------------------------------------------------------------
// Pie: el pelo vuelve a crecer.
// ---------------------------------------------------------------------------
function iniciarPie() {
  const zona = $('.pie');
  const campo = new CampoPelo($('.pie__lienzo'), {
    dpr: dpr([1, 1.25, 1.5]),
    objetivo: [16000, 30000, 52000][nivel],
    sMin: punteroFino ? 4.4 : 3.8,
    largo: 4.6,
    semilla: 19,
    remolino: [0.16, 0.96],
    luz: [0.62, 0.18],
  });
  const est = hacerRapable(zona, campo, 26);
  let creado = false, crecio = false;
  new IntersectionObserver(
    ([en]) => {
      if (!en.isIntersecting) return;
      if (!creado) {
        creado = true;
        campo.configurar();
        if (reducido) {
          campo.pintarTodo();
          crecio = true;
        } else campo.raparTodo();
      }
      if (!crecio) {
        crecio = true;
        campo.programarCrecimiento(performance.now() + 150, 1900);
        est.despertar();
      }
    },
    { threshold: 0.2 }
  ).observe(zona);
  return {
    redimensionar() {
      if (!creado) return;
      campo.configurar();
      campo.pintarTodo();
    },
  };
}

// ---------------------------------------------------------------------------
// Horario en vivo (hora de Chile).
// ---------------------------------------------------------------------------
const fmtChile = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Santiago', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const CLAVE_DIA = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function horaChile() {
  const p = Object.fromEntries(fmtChile.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: CLAVE_DIA[p.weekday] ?? new Date().getDay(), min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const duracion = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

function actualizarEstado() {
  const { dia, min } = horaChile();
  const [abre, cierra] = HORARIO[dia];
  let e;
  if (min >= abre && min < cierra) {
    e = { abierto: true, corto: `Abierto hasta las ${hhmm(cierra)}`, largo: `Hoy atendemos hasta las ${hhmm(cierra)}. Quedan ${duracion(cierra - min)}.` };
  } else if (min < abre) {
    e = { abierto: false, corto: `Abrimos hoy a las ${hhmm(abre)}`, largo: `Abrimos hoy a las ${hhmm(abre)}. Escríbenos y te guardamos hora.` };
  } else {
    const sig = (dia + 1) % 7;
    e = { abierto: false, corto: `Abrimos mañana a las ${hhmm(HORARIO[sig][0])}`, largo: `Por hoy cerramos. El ${DIAS[sig]} abrimos a las ${hhmm(HORARIO[sig][0])}.` };
  }
  $$('[data-estado-corto]').forEach((el) => (el.textContent = e.corto));
  const palabra = $('[data-estado-palabra]');
  if (palabra) palabra.textContent = e.abierto ? 'Abierto' : 'Cerrado';
  const det = $('[data-estado-detalle]');
  if (det) det.textContent = e.largo;
  $$('.horario tr[data-dia]').forEach((tr) => tr.toggleAttribute('data-hoy', Number(tr.dataset.dia) === dia));
  document.documentElement.classList.toggle('esta-abierto', e.abierto);
}

// ---------------------------------------------------------------------------
// Cargador: el peine baja de 12 mm a cero.
// ---------------------------------------------------------------------------
function contar(cargador) {
  const num = $('[data-mm]', cargador);
  return new Promise((listo) => {
    const t0 = performance.now(), dur = 1050;
    const paso = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      num.textContent = String(Math.round(12 * (1 - k * k)));
      if (k < 1) requestAnimationFrame(paso);
      else setTimeout(listo, 160);
    };
    requestAnimationFrame(paso);
  });
}

function iniciarSonido() {
  const boton = $('.sonido');
  boton.addEventListener('click', () => {
    const on = zumbido.alternar();
    boton.setAttribute('aria-pressed', String(on));
  });
}

function iniciarFlotante() {
  const flot = $('.flotante');
  const vis = new Map();
  const io = new IntersectionObserver((ents) => {
    for (const en of ents) vis.set(en.target, en.isIntersecting);
    const tapado = [...vis.values()].some(Boolean);
    flot.classList.toggle('flotante--visible', !tapado);
  });
  $$('.portada, .reserva, .visita, .pie').forEach((el) => io.observe(el));
}

async function arrancar() {
  actualizarEstado();
  setInterval(actualizarEstado, 30000);
  iniciarSonido();
  iniciarFlotante();
  iniciarModoTactil();
  reserva = iniciarReserva();

  const cargador = $('.cargador');
  let visto = false;
  try {
    visto = sessionStorage.getItem('gz-visto') === '1';
    sessionStorage.setItem('gz-visto', '1');
  } catch (_) {}
  const conCarga = cargador && !reducido && !visto;
  if (!conCarga && cargador) cargador.remove();
  const cuenta = conCarga ? contar(cargador) : Promise.resolve();

  const fuente = document.fonts ? document.fonts.load('900 100px "Grenze Gotisch"').catch(() => {}) : Promise.resolve();
  await Promise.race([fuente, esperar(2400)]);

  iniciarPortada();
  const deg = iniciarDegradado();
  const cortes = iniciarCortes();
  const pie = iniciarPie();

  await cuenta;
  if (conCarga) {
    cargador.classList.add('cargador--fuera');
    setTimeout(() => cargador.remove(), 1000);
    await esperar(420);
  }
  introPortada();

  let ancho = innerWidth, alto = innerHeight, espera = 0;
  addEventListener('resize', () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const cambioAncho = innerWidth !== ancho;
      const cambioAlto = Math.abs(innerHeight - alto) > 140;
      if (!cambioAncho && !cambioAlto) return;
      ancho = innerWidth;
      alto = innerHeight;
      portada.campo.configurar();
      marcarPortada();
      portada.campo.barrer(Infinity);
      portada.campo.pintarTodo();
      deg.redimensionar();
      cortes.redimensionar();
      pie.redimensionar();
    }, 220);
  });
}

arrancar();
