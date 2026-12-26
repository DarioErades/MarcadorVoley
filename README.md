<div align="center">

# 🏐 Marcador Voley

**Marcador de voleibol en directo para OBS y Streamlabs, controlado desde el móvil.**

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)
![Sin dependencias](https://img.shields.io/badge/dependencias-0-facc15)
![Docker](https://img.shields.io/badge/Docker-listo-2496ED?logo=docker&logoColor=white)

[Ver en producción](https://marcador.darioerades.es) · [Empezar](#-empezar) · [Usarlo en OBS](#-usarlo-en-obs-o-streamlabs)

<img src="docs/emision.jpg" alt="Marcador superpuesto en la emisión de un partido" width="850">

</div>

## ✨ Qué hace

- **Se maneja desde el móvil**: un toque por punto, con deshacer, saque, tiempos muertos y cambio de lado.
- **Conoce las reglas**: cierra los sets por diferencia de dos, detecta el tie-break y avisa de set point y match point.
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

**Con Node.js 18 o superior** (no hay que instalar nada más)

```bash
PASSWORD=tu-clave npm start
```

Abre <http://localhost:3470>.

### Configuración

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `PASSWORD` | Contraseña del panel | **obligatoria** |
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
    S -->|en vivo, por SSE| O["🎥 OBS / Streamlabs"]
    S -->|en vivo, por SSE| M
    S <--> D[("data/")]
```

```text
server.js             Reglas, API, sesiones y tiempo real
test.js               Pruebas de las reglas
public/
├── admin.html        Panel y editor
├── control.html      Control del partido
├── overlay.html      Lo que se ve en la emisión
└── comun.js          Valores por defecto y utilidades
```

Las pruebas se ejecutan con `npm test`.

---

<div align="center">
Hecho por <a href="https://github.com/DarioErades">DarioErades</a> · Los equipos y patrocinadores de las capturas son ficticios.
</div>
