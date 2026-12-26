// Emisión a YouTube: recibe el vídeo del navegador a trozos, lo pasa por ffmpeg y lo envía por RTMP.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const { GOOGLE_CLIENT_ID: CLIENTE, GOOGLE_CLIENT_SECRET: SECRETO } = process.env;
const RTMP_URL = process.env.RTMP_URL || 'rtmps://a.rtmps.youtube.com:443/live2';
const CALIDADES = { 720: '3500k', 1080: '6000k' };
const SIN_VIDEO = 90000; // sin recibir nada durante este tiempo se corta el envío (el directo de YouTube sigue abierto)

module.exports = (dirDatos) => {
  const FICHERO = path.join(dirDatos, 'youtube.json');
  // { clave, refresh, canal, entrada: {id, url}, directo: {id} }
  let cuenta = fs.existsSync(FICHERO) ? JSON.parse(fs.readFileSync(FICHERO, 'utf8')) : {};
  const guardar = () => {
    fs.writeFileSync(FICHERO + '.tmp', JSON.stringify(cuenta), { mode: 0o600 });
    fs.renameSync(FICHERO + '.tmp', FICHERO);
  };

  // ---------- API de YouTube ----------
  let acceso = null, estados = new Map();
  const pedirToken = async (datos) => {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', body: new URLSearchParams({ client_id: CLIENTE, client_secret: SECRETO, ...datos }), signal: AbortSignal.timeout(15000),
    });
    const d = await r.json();
    if (d.error === 'invalid_grant') throw new Error('La conexión con YouTube ha caducado. Vuelve a conectar la cuenta.');
    if (!r.ok) throw new Error('Google: ' + (d.error_description || d.error));
    acceso = { token: d.access_token, caduca: Date.now() + (d.expires_in - 60) * 1000 };
    return d;
  };
  async function yt(metodo, recurso, parametros, cuerpo) {
    if (!acceso || acceso.caduca < Date.now()) await pedirToken({ grant_type: 'refresh_token', refresh_token: cuenta.refresh });
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${recurso}?${new URLSearchParams(parametros)}`, {
      method: metodo, headers: { Authorization: `Bearer ${acceso.token}`, 'Content-Type': 'application/json' },
      body: cuerpo && JSON.stringify(cuerpo), signal: AbortSignal.timeout(20000),
    });
    const d = r.status === 204 ? {} : await r.json();
    if (r.ok) return d;
    const motivo = d.error?.errors?.[0]?.reason;
    if (motivo === 'liveStreamingNotEnabled') throw new Error('Tu canal aún no puede emitir. Actívalo en youtube.com/features (tarda hasta 24 h).');
    throw new Error('YouTube: ' + (d.error?.message || r.status));
  }

  function urlConexion(origen, volver) {
    const estado = crypto.randomBytes(16).toString('hex');
    estados.set(estado, { volver, origen, caduca: Date.now() + 600000 });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: CLIENTE, redirect_uri: origen + '/api/youtube/vuelta', response_type: 'code', access_type: 'offline', prompt: 'consent',
      scope: 'https://www.googleapis.com/auth/youtube', state: estado,
    });
  }
  async function completarConexion(params) {
    const e = estados.get(params.get('state'));
    estados.delete(params.get('state'));
    if (!e || e.caduca < Date.now()) throw new Error('La conexión ha caducado, inténtalo otra vez');
    if (!params.get('code')) return e.volver;
    const d = await pedirToken({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: e.origen + '/api/youtube/vuelta' });
    cuenta = { clave: cuenta.clave, refresh: d.refresh_token };
    const c = await yt('GET', 'channels', { part: 'snippet', mine: true });
    if (!c.items?.length) throw new Error('Esa cuenta de Google no tiene canal de YouTube');
    cuenta.canal = c.items[0].snippet.title;
    guardar();
    return e.volver;
  }

  const estadoDirecto = async () => (await yt('GET', 'liveBroadcasts', { part: 'status', id: cuenta.directo.id })).items?.[0]?.status.lifeCycleStatus;

  // Devuelve la dirección de envío. Si hay un directo abierto (por un corte), sigue en él.
  async function prepararDirecto({ titulo, privacidad }) {
    if (cuenta.directo && [undefined, 'complete', 'revoked'].includes(await estadoDirecto())) cuenta.directo = null;
    if (!cuenta.entrada) {
      const s = await yt('POST', 'liveStreams', { part: 'snippet,cdn,contentDetails' }, {
        snippet: { title: 'Marcador Voley' }, cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' }, contentDetails: { isReusable: true },
      });
      const i = s.cdn.ingestionInfo;
      cuenta.entrada = { id: s.id, url: `${i.rtmpsIngestionAddress || i.ingestionAddress}/${i.streamName}` };
      guardar();
    }
    if (!cuenta.directo) {
      const b = await yt('POST', 'liveBroadcasts', { part: 'snippet,status,contentDetails' }, {
        snippet: { title: titulo, scheduledStartTime: new Date().toISOString() },
        status: { privacyStatus: privacidad, selfDeclaredMadeForKids: false },
        contentDetails: { enableAutoStart: true, enableAutoStop: false },
      });
      cuenta.directo = { id: b.id };
      guardar();
    }
    if (!cuenta.directo.unido) {
      await yt('POST', 'liveBroadcasts/bind', { part: 'id', id: cuenta.directo.id, streamId: cuenta.entrada.id });
      cuenta.directo.unido = true;
      guardar();
    }
    return cuenta.entrada.url;
  }
  async function cerrarDirecto() {
    if (!cuenta.directo) return;
    const e = await estadoDirecto();
    if (e === 'live') await yt('POST', 'liveBroadcasts/transition', { part: 'status', id: cuenta.directo.id, broadcastStatus: 'complete' });
    else if (e === 'created' || e === 'ready') await yt('DELETE', 'liveBroadcasts', { id: cuenta.directo.id }); // nunca llegó a salir
    else if (e && e !== 'complete' && e !== 'revoked') throw new Error('YouTube todavía está arrancando el directo. Espera unos segundos y vuelve a terminar.');
    cuenta.directo = null;
    guardar();
  }

  // ---------- Envío ----------
  let em = null; // ponytail: una emisión a la vez por servidor; un mapa por marcador si hacen falta varias
  function lanzar(destino, calidad) {
    const kb = CALIDADES[calidad];
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-analyzeduration', '2M', '-i', 'pipe:0',
      '-map', '0:v:0', '-map', '0:a:0', '-vf', `scale=-2:${calidad},fps=30,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '3', '-b:v', kb, '-maxrate', kb, '-bufsize', kb, '-g', '60', '-sc_threshold', '0',
      '-af', 'aresample=async=1', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-f', 'flv', destino]);
    const e = { sesion: crypto.randomBytes(12).toString('hex'), p, siguiente: 0, ultimo: Date.now(), emitiendo: false, error: null };
    e.fin = new Promise((ok) => p.on('close', ok));
    p.stdout.on('data', (d) => { if (/out_time_us=[1-9]/.test(d)) e.emitiendo = true; });
    // La clave de emisión nunca sale en los errores
    p.stderr.on('data', (d) => { e.error = String(d).split(destino).join('YouTube').trim().split('\n').pop().slice(0, 200); });
    p.stdin.on('error', () => {});
    p.on('error', (x) => { e.error = x.code === 'ENOENT' ? 'El servidor no tiene ffmpeg instalado' : x.message; e.muerto = true; });
    p.on('close', () => { e.muerto = true; });
    return e;
  }
  async function cortar() {
    const e = em;
    em = null;
    if (!e || e.muerto) return;
    e.p.stdin.end();
    const t = setTimeout(() => e.p.kill('SIGKILL'), 8000);
    await e.fin;
    clearTimeout(t);
  }
  setInterval(() => { if (em && Date.now() - em.ultimo > SIN_VIDEO) cortar(); }, 5000).unref();
  process.on('exit', () => em?.p.kill('SIGKILL'));

  let turno = Promise.resolve(); // empezar y parar, de uno en uno
  const enOrden = (f) => (turno = turno.catch(() => {}).then(f));

  return {
    estado: () => ({
      configurado: !!(CLIENTE && SECRETO), conectado: !!cuenta.refresh, canal: cuenta.canal || null, tieneClave: !!cuenta.clave,
      abierto: !!cuenta.directo, activa: !!em && !em.muerto,
    }),
    urlConexion, completarConexion,
    desconectar() { cuenta = { clave: cuenta.clave }; acceso = null; guardar(); },
    guardarClave(c) {
      if (c && !/^[\w-]{10,80}$/.test(c)) throw new Error('Esa clave de emisión no parece válida');
      cuenta.clave = c || undefined;
      guardar();
    },
    empezar: ({ titulo, privacidad, calidad }) => enOrden(async () => {
      if (!CALIDADES[calidad]) throw new Error('Calidad no válida');
      if (!['public', 'unlisted', 'private'].includes(privacidad)) throw new Error('Privacidad no válida');
      if (!cuenta.refresh && !cuenta.clave) throw new Error('Conecta YouTube o guarda tu clave de emisión');
      await cortar();
      const destino = cuenta.refresh
        ? await prepararDirecto({ titulo: String(titulo || 'Partido de voleibol').replace(/[<>]/g, '').slice(0, 100), privacidad })
        : `${RTMP_URL}/${cuenta.clave}`;
      em = lanzar(destino, calidad);
      return { sesion: em.sesion, enlace: cuenta.directo ? `https://youtu.be/${cuenta.directo.id}` : null };
    }),
    // Los trozos llegan numerados: uno repetido (reintento) se ignora y uno adelantado se rechaza
    async trozo(sesion, n, datos) {
      const e = em;
      if (!e || e.sesion !== sesion || e.muerto) return { codigo: 410, error: (e?.sesion === sesion && e.error) || 'La emisión se ha cortado' };
      if (n > e.siguiente || !Number.isInteger(n)) return { codigo: 409, error: 'Falta un trozo de vídeo' };
      e.ultimo = Date.now();
      if (n === e.siguiente) {
        e.siguiente++;
        if (!e.p.stdin.write(datos)) await Promise.race([new Promise((ok) => e.p.stdin.once('drain', ok)), e.fin]);
      }
      return { codigo: 200, emitiendo: e.emitiendo };
    },
    parar: () => enOrden(async () => { await cortar(); if (cuenta.refresh) await cerrarDirecto(); }),
  };
};
