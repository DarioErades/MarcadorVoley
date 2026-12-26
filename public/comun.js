const DEFECTO = {
  titulo: '', subtitulo: '',
  equipos: [
    { nombre: 'Local', corto: 'LOC', color: '#e11d48', texto: '#ffffff', logo: null },
    { nombre: 'Visitante', corto: 'VIS', color: '#2563eb', texto: '#ffffff', logo: null },
  ],
  reglas: { puntosSet: 25, puntosTie: 15, mejorDe: 5 },
  estilo: {
    plantilla: 'tv', fuente: 'Oswald', fondo: '#0b1120', opacidad: 92, texto: '#ffffff', acento: '#facc15',
    radio: 10, sombra: true, degradado: true, mayusculas: true, usarCorto: false, formaLogo: 'circulo',
    escala: 130, posicion: 'top-left', margen: 40,
  },
  mostrar: { titulo: true, logos: true, sets: true, historial: true, saque: true, tiempos: true, setBall: true, franja: true, numeroSet: true },
  descanso: {
    activo: true, enTiempos: true, enSets: true, enFinal: true, durTiempo: 40, durSet: 120,
    diseno: 'clasica',
    fondo: '#0b1120', fondo2: '#1e3a8a', direccion: 'diagonal', opacidadFondo: 85, opacidadGeneral: 100,
    imagenFondo: null, desenfoque: 0, kenBurns: false, patron: 'ninguno', opacidadPatron: 12, vineta: true, fondoAnimado: false,
    fuente: '', texto: '#ffffff', acento: '', tamTitulo: 100, mostrarTitulo: true, mostrarCompeticion: true,
    textoTiempo: 'TIEMPO MUERTO', textoSet: 'FIN DEL SET', textoFinal: 'FINAL DEL PARTIDO', textoManual: 'DESCANSO',
    estiloMarcador: 'tarjetas', escalaMarcador: 70, mostrarLogos: true, mostrarSets: true, mostrarParciales: true, mostrarSaque: true,
    mostrarCuenta: true, estiloCuenta: 'barra', tamCuenta: 100,
    mostrarRacha: false, estiloRacha: 'fichas', maxRacha: 24, tamRacha: 100,
    sponsors: [], sponsorsTitulo: 'PATROCINADORES', alturaSponsors: 45, fondoSponsors: 'blanco', colorSponsors: '#ffffff',
    rotacion: 6, transicionSponsors: 'fundido',
    cinta: '', cintaFondo: '#facc15', cintaTexto: '#111111', cintaVelocidad: 25,
    entrada: 'deslizar', escalonado: true,
  },
  animaciones: { entrada: 'deslizar', punto: 'flip', banners: true, velocidad: 1 },
};

const FUENTES = {
  'Oswald': 'wght@400;600;700', 'Bebas Neue': '', 'Anton': '', 'Teko': 'wght@400;600;700',
  'Barlow Condensed': 'wght@500;700;800', 'Roboto Condensed': 'wght@400;700;800', 'Montserrat': 'wght@500;700;800;900',
  'Inter': 'wght@500;700;800;900', 'Rajdhani': 'wght@500;600;700', 'Russo One': '', 'Orbitron': 'wght@500;700;900',
};

function mezclar(base, extra) {
  // Listas: los equipos (misma longitud) se mezclan uno a uno; el resto (sponsors…) se toma tal cual
  if (Array.isArray(extra)) return Array.isArray(base) && base.length === extra.length ? base.map((b, i) => mezclar(b, extra[i])) : extra;
  if (base && typeof base === 'object' && !Array.isArray(base)) {
    const r = { ...base };
    for (const k in extra || {}) r[k] = k in base ? mezclar(base[k], extra[k]) : extra[k];
    return r;
  }
  return extra === undefined ? base : extra;
}

function cargarFuente(nombre) {
  if (!(nombre in FUENTES) || document.querySelector(`link[data-fuente="${nombre}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.dataset.fuente = nombre;
  l.href = `https://fonts.googleapis.com/css2?family=${nombre.replace(/ /g, '+')}${FUENTES[nombre] ? ':' + FUENTES[nombre] : ''}&display=swap`;
  document.head.appendChild(l);
}

// Recarga la página si el servidor se ha actualizado (las fuentes de OBS/Streamlabs no se recargan solas)
let versionVista = null;
const comprobarVersion = (v) => {
  if (!v) return;
  if (versionVista && v !== versionVista) location.reload();
  versionVista = v;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const idMarcador = () => location.pathname.split('/').pop();
