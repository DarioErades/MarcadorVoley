const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PUERTO = process.env.PORT || 3470;
const VERSION = String(Date.now()); // cambia en cada arranque (cada despliegue)
const CLAVE = process.env.PASSWORD || '';
if (!CLAVE && require.main === module) {
  console.error('Falta la variable de entorno PASSWORD (contraseña del panel)');
  process.exit(1);
}
const DIR_DATOS = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB = path.join(DIR_DATOS, 'db.json');
const PUBLICO = path.join(__dirname, 'public');

// ---------- Lógica de voleibol ----------
const estadoInicial = () => ({
  puntos: [0, 0], sets: [], saque: null, tiempos: [0, 0],
  visible: true, lados: false, terminado: false, evento: null, descanso: null,
  jugadas: [], jugadasSets: [], // quién ganó cada punto, en orden (set actual y sets terminados)
});

const EXTRA_TIEMPO = 8000;
const setsGanados = (sets) => sets.reduce((g, [a, b]) => (a > b ? g[0]++ : g[1]++, g), [0, 0]);

// ds = config.descanso: cuándo sale la pantalla completa de sponsors y cuánto dura
function aplicar(est, accion, reglas, hist, ds = {}) {
  const { tipo, equipo: e } = accion;
  if (tipo === 'deshacer') return hist.length ? hist.pop() : est;
  const previo = JSON.stringify(est);
  const n = JSON.parse(previo);
  const id = Date.now();
  const auto = ds.activo !== false;
  // cuenta = cuando la cuenta atrás llega a 0:00; fin = cuando se quita (tiempos muertos: 8 s más con el 0:00 parpadeando)
  const extra = (t) => (t === 'tiempo' ? EXTRA_TIEMPO : 0);
  const descanso = (t, seg) => {
    const cuenta = seg ? id + seg * 1000 : null;
    return { tipo: t, equipo: e, cuenta, fin: cuenta && cuenta + extra(t), id };
  };
  if (tipo === 'punto') {
    if (n.terminado) return est;
    n.descanso = null;
    n.puntos[e]++;
    n.jugadas = [...(n.jugadas || []), e];
    n.saque = e;
    const tie = n.sets.length === reglas.mejorDe - 1;
    const obj = tie ? reglas.puntosTie : reglas.puntosSet;
    if (n.puntos[e] >= obj && n.puntos[e] - n.puntos[1 - e] >= 2) {
      n.sets.push([...n.puntos]);
      n.jugadasSets = [...(n.jugadasSets || []), n.jugadas];
      n.jugadas = [];
      n.puntos = [0, 0];
      n.tiempos = [0, 0];
      n.evento = { tipo: 'set', equipo: e, id };
      if (auto && ds.enSets !== false) n.descanso = descanso('set', ds.durSet ?? 120);
      if (setsGanados(n.sets)[e] === Math.ceil(reglas.mejorDe / 2)) {
        n.terminado = true;
        n.evento = { tipo: 'partido', equipo: e, id };
        n.descanso = auto && ds.enFinal !== false ? descanso('final', 0) : null;
      }
    }
  } else if (tipo === 'restar') {
    if (!n.puntos[e]) return est;
    n.puntos[e]--;
    const j = (n.jugadas || []).lastIndexOf(e);
    if (j >= 0) n.jugadas.splice(j, 1);
  } else if (tipo === 'saque') n.saque = e;
  else if (tipo === 'tiempo') {
    n.tiempos[e]++;
    n.evento = { tipo: 'tiempo', equipo: e, id };
    if (auto && ds.enTiempos !== false) n.descanso = descanso('tiempo', ds.durTiempo ?? 40);
  } else if (tipo === 'descanso') n.descanso = descanso('manual', 0);
  else if (tipo === 'ajustarDescanso') {
    // Sumar o restar segundos al tiempo que queda (sin límite → empieza a contar desde ahora)
    const seg = Number(accion.segundos);
    if (!n.descanso || !Number.isFinite(seg) || Math.abs(seg) > 3600) return est;
    n.descanso.cuenta = Math.max(id + 1000, (n.descanso.cuenta ?? n.descanso.fin ?? id) + seg * 1000);
    n.descanso.fin = n.descanso.cuenta + extra(n.descanso.tipo);
  } else if (tipo === 'finDescanso') {
    if (!n.descanso) return est;
    n.descanso = null;
  } else if (tipo === 'quitarTiempo') n.tiempos[e] = Math.max(0, n.tiempos[e] - 1);
  else if (tipo === 'visible') n.visible = !n.visible;
  else if (tipo === 'lados') n.lados = !n.lados;
  else if (tipo === 'reiniciar') Object.assign(n, estadoInicial(), { visible: n.visible });
  else return est;
  hist.push(JSON.parse(previo));
  if (hist.length > 300) hist.shift();
  return n;
}

// ---------- Persistencia ----------
fs.mkdirSync(DIR_DATOS, { recursive: true });
let db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : {};
const FICHERO_ACTIVO = path.join(DIR_DATOS, 'activo.json');
let activo = fs.existsSync(FICHERO_ACTIVO) ? JSON.parse(fs.readFileSync(FICHERO_ACTIVO, 'utf8')).id : null;
// Patrocinadores comunes a todos los marcadores
const FICHERO_PATROS = path.join(DIR_DATOS, 'patrocinadores.json');
let patros = fs.existsSync(FICHERO_PATROS) ? JSON.parse(fs.readFileSync(FICHERO_PATROS, 'utf8'))
  : { lista: [], duraciones: { 1: 9, 2: 6, 3: 4 }, porGrupo: 3 };
const resolver = (id) => (id === 'activo' ? activo : id);
const historiales = {}; // ponytail: el deshacer vive en memoria, se pierde al reiniciar el servidor
function guardar() {
  fs.writeFileSync(DB + '.tmp', JSON.stringify(db));
  fs.renameSync(DB + '.tmp', DB);
}

const emision = require('./emision')(DIR_DATOS);

const ficheroSecreto = path.join(DIR_DATOS, 'secreto');
if (!fs.existsSync(ficheroSecreto)) fs.writeFileSync(ficheroSecreto, crypto.randomBytes(32).toString('hex'));
const TOKEN = crypto.createHmac('sha256', fs.readFileSync(ficheroSecreto, 'utf8')).update(CLAVE).digest('hex');

// ---------- Tiempo real (SSE) ----------
const oyentes = {};
const paquete = (m) => `data: ${JSON.stringify(m ? { id: m.id, config: m.config, estado: m.estado, ahora: Date.now(), patrocinadores: patros, version: VERSION } : { vacio: true, version: VERSION })}\n\n`;
function emitir(id) {
  const datos = paquete(db[id]);
  for (const res of oyentes[id] || []) res.write(datos);
  if (id === activo) for (const res of oyentes.activo || []) res.write(datos);
}
setInterval(() => Object.values(oyentes).forEach((s) => s.forEach((r) => r.write(': ping\n\n'))), 20000).unref();

// ---------- HTTP ----------
const autenticado = (req) => {
  const c = /(?:^|;\s*)sesion=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return !!c && crypto.timingSafeEqual(Buffer.from(c[1]), Buffer.from(TOKEN));
};
const json = (res, codigo, obj) => {
  res.writeHead(codigo, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};
const leerCuerpo = (req) => new Promise((ok, mal) => {
  let t = '';
  req.on('data', (c) => { t += c; if (t.length > 8e6) { mal(new Error('demasiado grande')); req.destroy(); } });
  req.on('end', () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { mal(e); } });
});
const leerBinario = async (req) => {
  const partes = [];
  let total = 0;
  for await (const c of req) { total += c.length; if (total > 2e7) throw new Error('demasiado grande'); partes.push(c); }
  return Buffer.concat(partes);
};
const enviarHtml = (res, f) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(PUBLICO, f)).pipe(res);
};
const DIR_IMG = path.join(DIR_DATOS, 'img');
fs.mkdirSync(DIR_IMG, { recursive: true });
const imagenValida = (u) => u == null || (typeof u === 'string' && /^\/img\/[a-f0-9]{40}\.(png|jpg|webp)$/.test(u));
const logoValido = (l) => l == null || (typeof l === 'string' && /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/.test(l));
const configValida = (c) => c && Array.isArray(c.equipos) && c.equipos.length === 2 && c.equipos.every((q) => logoValido(q.logo)) && c.reglas && c.estilo
  && (Array.isArray(c.descanso?.sponsors) ? c.descanso.sponsors.length <= 12 && c.descanso.sponsors.every((u) => imagenValida(u) && u) : imagenValida(c.descanso?.sponsors))
  && imagenValida(c.descanso?.imagenFondo);

async function manejar(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  let m;

  if (req.method === 'GET') {
    if (p === '/') return enviarHtml(res, 'admin.html');
    if (/^\/control\/[\w-]+$/.test(p)) return enviarHtml(res, 'control.html');
    if (/^\/emitir\/[\w-]+$/.test(p)) return enviarHtml(res, 'emitir.html');
    if (/^\/m\/[\w-]+$/.test(p) || p === '/preview' || p === '/live') return enviarHtml(res, 'overlay.html');
    if ((m = /^\/img\/([a-f0-9]{40}\.(png|jpg|webp))$/.exec(p))) {
      const f = path.join(DIR_IMG, m[1]);
      if (!fs.existsSync(f)) return json(res, 404, { error: 'No existe' });
      res.writeHead(200, { 'Content-Type': { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable' });
      return fs.createReadStream(f).pipe(res);
    }
    if (p === '/comun.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(path.join(PUBLICO, 'comun.js')).pipe(res);
    }
  }

  if (p === '/api/login' && req.method === 'POST') {
    const { password } = await leerCuerpo(req);
    const a = crypto.createHash('sha256').update(String(password)).digest();
    const b = crypto.createHash('sha256').update(CLAVE).digest();
    if (!crypto.timingSafeEqual(a, b)) return json(res, 401, { error: 'Contraseña incorrecta' });
    const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `sesion=${TOKEN}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${seguro}`);
    return json(res, 200, { ok: true });
  }
  if (p === '/api/logout') {
    res.setHeader('Set-Cookie', 'sesion=; Path=/; Max-Age=0');
    return json(res, 200, { ok: true });
  }

  // Público: datos y stream para la fuente de OBS
  if ((m = /^\/api\/marcadores\/([\w-]+)\/(datos|stream)$/.exec(p)) && req.method === 'GET') {
    const mar = db[resolver(m[1])];
    if (!mar && m[1] !== 'activo') return json(res, 404, { error: 'No existe' });
    if (m[2] === 'datos') return json(res, 200, mar || { vacio: true });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(paquete(mar));
    (oyentes[m[1]] ||= new Set()).add(res);
    req.on('close', () => oyentes[m[1]].delete(res));
    return;
  }

  if (!p.startsWith('/api/')) return json(res, 404, { error: 'No encontrado' });
  if (p === '/api/sesion') return json(res, 200, { ok: autenticado(req) });
  if (!autenticado(req)) return json(res, 401, { error: 'No autorizado' });

  if (p === '/api/emision' && req.method === 'GET') return json(res, 200, emision.estado());
  if (p === '/api/emision/empezar' && req.method === 'POST') return json(res, 200, await emision.empezar(await leerCuerpo(req)));
  if (p === '/api/emision/parar' && req.method === 'POST') { await emision.parar(); return json(res, 200, { ok: true }); }
  if (p === '/api/emision/trozo' && req.method === 'POST') {
    const { codigo, ...r } = await emision.trozo(url.searchParams.get('sesion'), Number(url.searchParams.get('n')), await leerBinario(req));
    return json(res, codigo, r);
  }
  if (p === '/api/youtube/clave' && req.method === 'PUT') { emision.guardarClave((await leerCuerpo(req)).clave); return json(res, 200, emision.estado()); }
  if (p === '/api/youtube/desconectar' && req.method === 'POST') { emision.desconectar(); return json(res, 200, emision.estado()); }
  if (p === '/api/youtube/conectar' && req.method === 'GET') {
    if (!emision.estado().configurado) return json(res, 400, { error: 'Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor' });
    const origen = `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`;
    const volver = url.searchParams.get('volver') || '';
    res.writeHead(302, { Location: emision.urlConexion(origen, /^\/emitir\/[\w-]+$/.test(volver) ? volver : '/') });
    return res.end();
  }
  if (p === '/api/youtube/vuelta' && req.method === 'GET') {
    res.writeHead(302, { Location: await emision.completarConexion(url.searchParams) });
    return res.end();
  }

  if (p === '/api/subir' && req.method === 'POST') {
    const { imagen } = await leerCuerpo(req);
    const d = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(imagen || '');
    if (!d) return json(res, 400, { error: 'Imagen no válida' });
    const buf = Buffer.from(d[2], 'base64');
    const nombre = crypto.createHash('sha1').update(buf).digest('hex') + '.' + (d[1] === 'jpeg' ? 'jpg' : d[1]);
    fs.writeFileSync(path.join(DIR_IMG, nombre), buf);
    return json(res, 200, { url: '/img/' + nombre });
  }
  if (p === '/api/patrocinadores' && req.method === 'GET') return json(res, 200, patros);
  if (p === '/api/patrocinadores' && req.method === 'PUT') {
    const { lista, duraciones, porGrupo } = await leerCuerpo(req);
    const seg = (v) => Number.isFinite(+v) && +v >= 1 && +v <= 120;
    const ok = Array.isArray(lista) && lista.length <= 60 && lista.every((x) => x && typeof x.nombre === 'string' && x.nombre.length <= 60
      && imagenValida(x.logo) && [1, 2, 3].includes(x.nivel)) && duraciones && [1, 2, 3].every((n) => seg(duraciones[n]))
      && Number.isInteger(porGrupo) && porGrupo >= 1 && porGrupo <= 6;
    if (!ok) return json(res, 400, { error: 'Datos de patrocinadores no válidos' });
    patros = { lista: lista.map(({ nombre, logo, nivel, activo }) => ({ nombre, logo: logo || null, nivel, activo: activo !== false })),
      duraciones: { 1: +duraciones[1], 2: +duraciones[2], 3: +duraciones[3] }, porGrupo };
    fs.writeFileSync(FICHERO_PATROS, JSON.stringify(patros));
    Object.keys(db).forEach(emitir);
    return json(res, 200, patros);
  }
  if (p === '/api/marcadores' && req.method === 'GET') {
    return json(res, 200, { activo, marcadores: Object.values(db).sort((a, b) => b.creado - a.creado) });
  }
  if ((m = /^\/api\/marcadores\/([\w-]+)\/activar$/.exec(p)) && req.method === 'POST') {
    if (!db[m[1]]) return json(res, 404, { error: 'No existe' });
    activo = m[1];
    fs.writeFileSync(FICHERO_ACTIVO, JSON.stringify({ id: activo }));
    emitir(activo);
    return json(res, 200, { activo });
  }
  if (p === '/api/marcadores' && req.method === 'POST') {
    const { nombre, config } = await leerCuerpo(req);
    if (!configValida(config)) return json(res, 400, { error: 'Configuración no válida' });
    const id = crypto.randomBytes(6).toString('base64url');
    db[id] = { id, nombre: String(nombre || 'Marcador').slice(0, 80), config, estado: estadoInicial(), creado: Date.now() };
    guardar();
    if (!activo) {
      activo = id;
      fs.writeFileSync(FICHERO_ACTIVO, JSON.stringify({ id }));
      emitir(id);
    }
    return json(res, 200, db[id]);
  }
  if ((m = /^\/api\/marcadores\/([\w-]+)$/.exec(p))) {
    const mar = db[m[1]];
    if (!mar) return json(res, 404, { error: 'No existe' });
    if (req.method === 'GET') return json(res, 200, mar);
    if (req.method === 'DELETE') {
      delete db[m[1]];
      guardar();
      if (activo === m[1]) {
        activo = null;
        fs.writeFileSync(FICHERO_ACTIVO, JSON.stringify({ id: null }));
        for (const r of oyentes.activo || []) r.write(paquete(null));
      }
      return json(res, 200, { ok: true });
    }
    if (req.method === 'PUT') {
      const { nombre, config } = await leerCuerpo(req);
      if (!configValida(config)) return json(res, 400, { error: 'Configuración no válida' });
      mar.nombre = String(nombre || mar.nombre).slice(0, 80);
      mar.config = config;
      guardar();
      emitir(m[1]);
      return json(res, 200, mar);
    }
  }
  if ((m = /^\/api\/marcadores\/([\w-]+)\/accion$/.exec(p)) && req.method === 'POST') {
    const mar = db[m[1]];
    if (!mar) return json(res, 404, { error: 'No existe' });
    const accion = await leerCuerpo(req);
    if (accion.equipo !== undefined && ![0, 1].includes(accion.equipo)) return json(res, 400, { error: 'Equipo no válido' });
    mar.estado = aplicar(mar.estado, accion, mar.config.reglas, (historiales[m[1]] ||= []), mar.config.descanso);
    guardar();
    emitir(m[1]);
    return json(res, 200, mar.estado);
  }
  json(res, 404, { error: 'No encontrado' });
}

if (require.main === module) {
  http.createServer((req, res) => manejar(req, res).catch((e) => json(res, 400, { error: e.message })))
    .listen(PUERTO, () => console.log(`Marcador en http://localhost:${PUERTO}`));
}

module.exports = { aplicar, estadoInicial, setsGanados };
