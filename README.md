# EPUB to Audio

> **macOS only** — uses the built-in macOS text-to-speech engine (`say`)

Convert any EPUB ebook into an audiobook MP3 using your Mac's native voices. Audio generation is progressive: playback starts as soon as the first section is ready, while the rest continues generating in the background.

---

## Screenshots

<!-- Upload screen -->
_Upload screen_

![Upload screen](docs/screenshots/upload.png)

<!-- Player screen during generation -->
_Player — generating in progress_

![Player generating](docs/screenshots/player-generating.png)

<!-- Player screen complete with download button -->
_Player — generation complete_

![Player complete](docs/screenshots/player-complete.png)

---

## Features

- **Progressive playback** — start listening within seconds, before the full book is processed
- **37 voices across 4 language groups** — English (US), English (UK), Español (España), Español (México)
- **Adjustable speed** — 80 to 400 words per minute via a slider
- **Chapter navigation** — sidebar lets you jump to any chapter that has already been generated
- **MP3 download** — once generation finishes, download the complete audiobook as a single MP3
- **Drag & drop** — drop an EPUB file directly onto the upload area

## Requirements

| Requirement | Version |
|---|---|
| macOS | 12 Monterey or later (tested on macOS 15) |
| Python | 3.11 or later |
| ffmpeg | Any recent version (install via Homebrew) |

> The app uses the macOS `say` command, which is only available on macOS. It will not run on Linux or Windows.

## Installation

**1. Install ffmpeg** (if not already installed)

```bash
brew install ffmpeg
```

**2. Clone or download the project**

```bash
git clone <repo-url>
cd epub_reader
```

**3. Create a virtual environment and install dependencies**

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

## Running the App

```bash
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Then open your browser at [http://localhost:8000](http://localhost:8000).

To stop the server press `Ctrl+C`.

## How It Works

```
Browser                        FastAPI Backend
───────                        ──────────────
1. Upload EPUB + settings ──→  Parse chapters with ebooklib
                               Split text into ~500-word chunks

2. Connect via WebSocket  ──→  For each chunk:
                               │  macOS say → AIFF file
                               │  ffmpeg → MP3 file
                         ←──   Notify: chunk ready (URL)

   Play chunk MP3         ──→  Serve MP3 file
   (while next generates)

                         ←──   Notify: all done (download URL)

3. Download complete MP3  ──→  ffmpeg concatenates all chunks
                         ←──   Single MP3 file
```

Each text chunk is synthesized with the macOS `say` command, converted from AIFF to MP3 with ffmpeg, and immediately made available for playback. The browser queues chunks and plays them back-to-back with automatic resume if generation momentarily lags behind playback.

## Available Voices

Voices are grouped by language. Premium voices (larger download size in System Settings) produce noticeably better quality.

| Group | Notable voices |
|---|---|
| English (US) | Samantha, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| English (UK) | Daniel, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| Español (España) | **Marisol (Premium)**, Mónica, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| Español (México) | Paulina, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |

To add more voices, download them in **System Settings → Accessibility → Spoken Content → System Voice → Manage Voices…** and add them to `app/config.py`.

## Project Structure

```
epub_reader/
├── app/
│   ├── config.py          # Voice list, paths, constants
│   ├── epub_parser.py     # EPUB reading, chapter extraction, text chunking
│   ├── tts_engine.py      # Async say → AIFF → ffmpeg → MP3 pipeline
│   └── main.py            # FastAPI routes, WebSocket, session management
├── static/
│   ├── index.html         # Single-page UI
│   ├── style.css          # Styles
│   └── app.js             # Audio player queue, WebSocket client, upload logic
└── requirements.txt
```

## Limitations

- **macOS only** — depends on the `say` command and macOS speech synthesis
- **Siri voices are not available** — Apple does not expose Siri voices to third-party apps or the `say` command
- **Sessions are in-memory** — restarting the server clears all sessions; generated files in `/tmp/epub_reader/` are cleaned up after 1 hour
- **Large EPUBs** — a 10-hour audiobook generates ~500 MB of MP3 data temporarily on disk

---
---

# EPUB to Audio _(Español)_

> **Solo macOS** — usa el motor de texto a voz nativo de macOS (`say`)

Convierte cualquier libro EPUB en un audiolibro MP3 usando las voces nativas de tu Mac. La generación de audio es progresiva: la reproducción empieza en cuanto la primera sección está lista, mientras el resto se sigue generando en segundo plano.

---

## Capturas de pantalla

<!-- Pantalla de carga -->
_Pantalla de carga_

![Pantalla de carga](docs/screenshots/upload.png)

<!-- Pantalla del reproductor durante la generación -->
_Reproductor — generando_

![Reproductor generando](docs/screenshots/player-generating.png)

<!-- Pantalla del reproductor con descarga disponible -->
_Reproductor — generación completa_

![Reproductor completo](docs/screenshots/player-complete.png)

---

## Funcionalidades

- **Reproducción progresiva** — empieza a escuchar en segundos, antes de que el libro completo sea procesado
- **37 voces en 4 grupos de idioma** — English (US), English (UK), Español (España), Español (México)
- **Velocidad ajustable** — de 80 a 400 palabras por minuto mediante un control deslizante
- **Navegación por capítulos** — barra lateral para saltar a cualquier capítulo ya generado
- **Descarga en MP3** — al finalizar la generación, descarga el audiolibro completo como un único MP3
- **Arrastra y suelta** — puedes soltar un archivo EPUB directamente en el área de carga

## Requisitos

| Requisito | Versión |
|---|---|
| macOS | 12 Monterey o posterior (probado en macOS 15) |
| Python | 3.11 o posterior |
| ffmpeg | Cualquier versión reciente (instalar via Homebrew) |

> La app usa el comando `say` de macOS, que solo está disponible en macOS. No funcionará en Linux ni Windows.

## Instalación

**1. Instalar ffmpeg** (si no está instalado)

```bash
brew install ffmpeg
```

**2. Clonar o descargar el proyecto**

```bash
git clone <repo-url>
cd epub_reader
```

**3. Crear entorno virtual e instalar dependencias**

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

## Ejecutar la app

```bash
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Luego abre el navegador en [http://localhost:8000](http://localhost:8000).

Para detener el servidor pulsa `Ctrl+C`.

## Cómo funciona

```
Navegador                      Backend FastAPI
─────────                      ──────────────
1. Subir EPUB + ajustes   ──→  Parsear capítulos con ebooklib
                               Dividir texto en bloques de ~500 palabras

2. Conectar por WebSocket ──→  Por cada bloque:
                               │  macOS say → archivo AIFF
                               │  ffmpeg → archivo MP3
                          ←──  Notificar: bloque listo (URL)

   Reproducir bloque MP3  ──→  Servir archivo MP3
   (mientras el siguiente
    se genera)

                          ←──  Notificar: todo listo (URL de descarga)

3. Descargar MP3 completo ──→  ffmpeg concatena todos los bloques
                          ←──  Archivo MP3 único
```

Cada bloque de texto se sintetiza con el comando `say` de macOS, se convierte de AIFF a MP3 con ffmpeg y queda disponible para reproducirse de inmediato. El navegador encola los bloques y los reproduce de forma continua, reanudando automáticamente si la generación se retrasa respecto a la reproducción.

## Voces disponibles

Las voces se agrupan por idioma. Las voces premium (mayor tamaño de descarga en Ajustes del Sistema) producen una calidad notablemente superior.

| Grupo | Voces destacadas |
|---|---|
| English (US) | Samantha, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| English (UK) | Daniel, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| Español (España) | **Marisol (Premium)**, Mónica, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |
| Español (México) | Paulina, Eddy, Flo, Reed, Rocko, Sandy, Shelley, Grandma, Grandpa |

Para añadir más voces, descárgalas en **Ajustes del Sistema → Accesibilidad → Contenido hablado → Voz del sistema → Gestionar voces…** y agrégalas a `app/config.py`.

## Estructura del proyecto

```
epub_reader/
├── app/
│   ├── config.py          # Lista de voces, rutas, constantes
│   ├── epub_parser.py     # Lectura de EPUB, extracción de capítulos, división de texto
│   ├── tts_engine.py      # Pipeline async say → AIFF → ffmpeg → MP3
│   └── main.py            # Rutas FastAPI, WebSocket, gestión de sesiones
├── static/
│   ├── index.html         # Interfaz de una sola página
│   ├── style.css          # Estilos
│   └── app.js             # Cola de audio, cliente WebSocket, lógica de carga
└── requirements.txt
```

## Limitaciones

- **Solo macOS** — depende del comando `say` y del sistema de síntesis de voz de macOS
- **Las voces de Siri no están disponibles** — Apple no expone las voces de Siri a aplicaciones de terceros ni al comando `say`
- **Las sesiones son en memoria** — reiniciar el servidor borra todas las sesiones; los archivos generados en `/tmp/epub_reader/` se eliminan automáticamente tras 1 hora
- **EPUBs grandes** — un audiolibro de 10 horas genera ~500 MB de datos MP3 temporales en disco
