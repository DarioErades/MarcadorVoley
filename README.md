<div align="center">

# 🏐 Marcador Voley

**Marcador de voleibol en directo. Emite a YouTube desde el móvil, sin apps, o úsalo en OBS y Streamlabs.**

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)
![Sin dependencias](https://img.shields.io/badge/dependencias-0-facc15)
![Docker](https://img.shields.io/badge/Docker-listo-2496ED?logo=docker&logoColor=white)

[Ver en producción](https://marcador.darioerades.es) · [Empezar](#-empezar) · [Emitir en YouTube](#-emitir-en-youtube-desde-el-móvil) · [Usarlo en OBS](#-usarlo-en-obs-o-streamlabs)

<img src="docs/emision.jpg" alt="Marcador superpuesto en la emisión de un partido" width="850">

</div>

## ✨ Qué hace

- **Emite a YouTube desde el navegador del móvil**, con el marcador y los descansos ya dentro del vídeo.
- **Se maneja desde el móvil**: un toque por punto, con deshacer, saque, tiempos muertos y cambio de lado.
- **Conoce las reglas**: cierra los sets por diferencia de dos, detecta el tie-break y avisa de set point y match point.
- **Se vincula con [VolleyStats](https://github.com/DarioErades/Volleystats)**: la app de estadísticas lleva los puntos, los sets y los tiempos.
- **Se actualiza al instante** en todas las pantallas conectadas.
- **Pantalla de descanso automática** en tiempos muertos y entre sets, con cuenta atrás, últimos puntos y patrocinadores.
- **Totalmente personalizable**: plantillas, colores, tipografías, logos, animaciones y reglas del partido.
- **Un enlace fijo** para la emisión: configuras OBS una vez y eliges desde el panel qué partido sale.

## 📱 Control del partido

<div align="center">
<img src="docs/control-vertical.png" alt="Control del partido en vertical" height="400">
&nbsp;
<img src="docs/control-horizontal.png" alt="Control del partido en horizontal" width="560">
</div>

También funciona con teclado: <kbd>A</kbd> o <kbd>←</kbd> suma al equipo de la izquierda, <kbd>L</kbd> o <kbd>→</kbd> al de la derecha y <kbd>Z</kbd> deshace.

## 🎨 Plantillas

| TV | Bloques |
|:---:|:---:|
| ![Plantilla TV](docs/plantilla-tv.png) | ![Plantilla Bloques](docs/plantilla-bloques.png) |
| **Barra** | **Neón** |
| ![Plantilla Barra](docs/plantilla-barra.png) | ![Plantilla Neón](docs/plantilla-neon.png) |
| **Mínimo** | |
| ![Plantilla Mínimo](docs/plantilla-minimal.png) | |

## 📺 Pantalla de descanso

Los patrocinadores se ordenan por niveles: los principales salen primero y se quedan más tiempo. Hay cinco diseños; estos son cuatro de ellos:

| Clásica | Lateral |
|:---:|:---:|
| ![Diseño clásico](docs/descanso-clasica.jpg) | ![Diseño lateral](docs/descanso-lateral.jpg) |
| **Faldón inferior** | **Sponsors protagonistas** |
| ![Diseño faldón](docs/descanso-faldon.jpg) | ![Diseño con sponsors protagonistas](docs/descanso-sponsors.jpg) |

## 🛠️ Panel y editor

| Partidos y patrocinadores | Editor con vista previa |
|:---:|:---:|
| ![Panel de marcadores](docs/panel.png) | ![Editor de marcador](docs/editor.png) |

## 🚀 Empezar

```bash
git clone https://github.com/DarioErades/MarcadorVoley.git
cd MarcadorVoley
```

**Con Docker**

```bash
cp .env.example .env   # cambia la contraseña
docker compose up -d --build
```

Abre <http://localhost:3000>.

**Con Node.js 18 o superior** (para emitir a YouTube hace falta también `ffmpeg`)

```bash
PASSWORD=tu-clave npm start
```

Abre <http://localhost:3470>.

### Configuración

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `PASSWORD` | Contraseña del panel | **obligatoria** |
| `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` | Conectar la cuenta de YouTube | sin definir |
| `PORT` | Puerto del servidor | `3470` (`3000` en Docker) |
| `DATA_DIR` | Carpeta donde se guardan los datos | `./data` |

Los partidos, logos y patrocinadores viven en `data/`. Para hacer una copia de seguridad basta con copiar esa carpeta.

<details>
<summary><b>Desplegar con Traefik y HTTPS</b></summary>

`docker-compose.traefik.yml` publica el marcador en tu dominio. Espera una red externa llamada `coolify`, los entrypoints `http` y `https`, el middleware `redirect-to-https` y un certresolver `letsencrypt`. Añade a `.env`:

```env
DOMINIO=marcador.ejemplo.com
COMPOSE_FILE=docker-compose.traefik.yml
```

Y arranca con `docker compose up -d --build`.

</details>

## 📡 Emitir en YouTube desde el móvil

1. En el panel, pulsa **Emitir en YouTube** en el partido y da permiso a la cámara y al micrófono.
2. Conecta tu cuenta de YouTube o pega tu clave de emisión.
3. Pon el móvil en horizontal y pulsa **Empezar directo**.

<div align="center">
<img src="docs/emitir.png" alt="Emisión en directo a YouTube desde el móvil" width="760">
</div>

Los puntos se suman desde la misma pantalla o, para no tocar el móvil que graba, desde otro con **Control del partido**.

> [!IMPORTANT]
> - La cámara solo funciona con **HTTPS** (o en `localhost`).
> - Mientras emites no salgas de la página ni bloquees el móvil: el vídeo se congela.
> - Tu canal debe tener [activadas las emisiones en directo](https://www.youtube.com/features). La primera vez puede tardar 24 horas.
> - Cada servidor admite una emisión a la vez.
> - La cinta de texto inferior sale quieta en este modo.

<details>
<summary><b>Activar el botón «Conectar con YouTube»</b></summary>

Sin esto puedes emitir con la clave. Conectando la cuenta, el directo se crea y se termina solo, con su título y visibilidad.

1. En [Google Cloud](https://console.cloud.google.com/), crea un proyecto y activa **YouTube Data API v3**.
2. Configura la pantalla de consentimiento como **externa** y publícala. En modo de prueba, la conexión caduca a los 7 días.
3. Crea un ID de cliente OAuth de tipo **aplicación web** con esta URI de redirección: `https://TU-DOMINIO/api/youtube/vuelta`
4. Añade a `.env` los valores `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, y reinicia.

Google avisará de que la aplicación no está verificada: es la tuya, así que puedes continuar.

</details>

## 📊 Llevarlo desde la app de estadísticas

En el panel, **App de estadísticas** muestra una dirección y un código. Con ellos, la app ve la lista de marcadores y lleva el resultado del que elijas. El código no da acceso al resto del panel y se puede cambiar cuando quieras.

<details>
<summary><b>API de vinculación</b></summary>

Todas las peticiones llevan `Authorization: Bearer <código>` y admiten CORS.

| Petición | Para qué sirve |
|---|---|
| `GET /api/vinculo/marcadores` | Lista de marcadores con sus equipos, reglas y resultado |
| `PUT /api/vinculo/marcadores/<id>/estado` | Envía el partido completo, tal como va ahora |

```json
{
  "puntos": [12, 10],
  "sets": [[25, 20]],
  "saque": 0,
  "tiempos": [1, 0],
  "tiempoEnCurso": 0,
  "reglas": { "mejorDe": 5, "puntosSet": 25, "puntosTie": 15 }
}
```

- Los equipos son `0` y `1`, en el orden del marcador. Solo `puntos` y `sets` son obligatorios.
- `sets` lleva los sets terminados; `puntos` y `tiempos`, los del set en juego.
- `tiempoEnCurso` es el equipo que ha pedido tiempo si aún no se ha jugado otro punto; si no, `null`.
- Se envía el estado y no acciones: repetir un envío no cambia nada, y para deshacer basta con enviar el estado anterior.
- El marcador cierra el set en cuanto se gana, sin esperar a que la app lo confirme.

</details>

## 🎥 Usarlo en OBS o Streamlabs

1. En el panel, crea un marcador y pulsa **Activar en el enlace fijo**.
2. Añade dos fuentes de navegador:

| Fuente | Dirección | Tamaño |
|---|---|---|
| Marcador | `/live?ajustar` | 700×200, donde quieras |
| Pantalla de descanso | `/live?descanso` | 1920×1080, encima de la cámara |

3. Abre **Control del partido** en el móvil y a jugar.

<details>
<summary><b>Otros enlaces</b></summary>

| Dirección | Muestra |
|---|---|
| `/live` | Marcador y descanso en una sola fuente |
| `/live?parte=1` … `4` | La pantalla de descanso en cuatro cuartos, para ganar nitidez en Streamlabs móvil |
| `/m/<id>` | Un marcador concreto, aunque no sea el activo |

</details>

## 🧩 Cómo funciona

```mermaid
flowchart LR
    M["📱 Control"] -->|puntos y acciones| S["Servidor Node.js"]
    P["🛠️ Panel"] -->|diseño y equipos| S
    V["📊 VolleyStats"] -->|estado del partido| S
    S -->|en vivo, por SSE| O["🎥 OBS / Streamlabs"]
    S -->|en vivo, por SSE| M
    C["📷 Emitir"] -->|vídeo con marcador| S
    S -->|ffmpeg, RTMP| Y["▶️ YouTube"]
    S <--> D[("data/")]
```

```text
server.js             Reglas, API, sesiones y tiempo real
emision.js            Envío a YouTube
test.js               Pruebas de las reglas
public/
├── admin.html        Panel y editor
├── control.html      Control del partido
├── emitir.html       Cámara y emisión a YouTube
├── overlay.html      Lo que se ve en la emisión
└── comun.js          Valores por defecto y utilidades
```

Las pruebas se ejecutan con `npm test`.

---

<div align="center">
Hecho por <a href="https://github.com/DarioErades">DarioErades</a> · Los equipos y patrocinadores de las capturas son ficticios.
</div>
