// ── Audio Chunk Player ──────────────────────────────────────────────

class AudioChunkPlayer {
    constructor(audioElement) {
        this.audio = audioElement;
        this.chunks = [];
        this.currentIndex = -1;
        this.isPlaying = false;
        this.userPaused = false;
        this.waitingForNext = false;

        this.audio.addEventListener("ended", () => this._onChunkEnded());
        this.audio.addEventListener("pause", () => {
            if (!this.audio.ended) this.userPaused = true;
        });
        this.audio.addEventListener("play", () => {
            this.userPaused = false;
        });
    }

    addChunk(chunkInfo) {
        this.chunks.push(chunkInfo);

        if (this.chunks.length === 1 && !this.userPaused) {
            this.playChunk(0);
            return;
        }

        if (this.waitingForNext && !this.userPaused) {
            this.waitingForNext = false;
            this.playChunk(this.chunks.length - 1);
            return;
        }

        this._preloadNext();
    }

    playChunk(index) {
        if (index < 0 || index >= this.chunks.length) return;
        this.currentIndex = index;
        const chunk = this.chunks[index];
        this.audio.src = chunk.url;
        this.audio.play().catch(() => {});
        this.isPlaying = true;
        this.waitingForNext = false;
        this._updateNowPlaying(chunk);
        this._preloadNext();
    }

    _onChunkEnded() {
        const nextIndex = this.currentIndex + 1;
        if (nextIndex < this.chunks.length) {
            this.playChunk(nextIndex);
        } else {
            this.isPlaying = false;
            this.waitingForNext = true;
            updateWaitingState(true);
        }
    }

    _preloadNext() {
        const nextIndex = this.currentIndex + 1;
        if (nextIndex < this.chunks.length) {
            const existing = document.querySelector(
                `link[data-preload-chunk="${nextIndex}"]`
            );
            if (!existing) {
                const link = document.createElement("link");
                link.rel = "prefetch";
                link.href = this.chunks[nextIndex].url;
                link.dataset.preloadChunk = nextIndex;
                document.head.appendChild(link);
            }
        }
    }

    _updateNowPlaying(chunk) {
        document.getElementById("chapter-label").textContent = chunk.chapterTitle;
        document.getElementById("chunk-label").textContent =
            `Parte ${chunk.index + 1} de ${chunk.totalChunks}`;
        updateWaitingState(false);

        document.querySelectorAll("#chapters-ul li").forEach((li) => {
            li.classList.toggle("active", li.dataset.title === chunk.chapterTitle);
        });
    }
}

// ── Globals ─────────────────────────────────────────────────────────

let player = null;
let voiceGroups = [];

const GROUP_FLAGS = {
    "English (US)":     "🇺🇸",
    "English (UK)":     "🇬🇧",
    "Español (España)": "🇪🇸",
    "Español (México)": "🇲🇽",
};

// ── DOM helpers ─────────────────────────────────────────────────────

function showError(msg) {
    document.getElementById("error-message").textContent = msg;
    document.getElementById("error-area").classList.remove("hidden");
}

function hideError() {
    document.getElementById("error-area").classList.add("hidden");
}

function updateProgressBar(current, total) {
    const pct = total > 0 ? (current / total) * 100 : 0;
    document.getElementById("progress-fill").style.width = `${pct}%`;
}

function updateProgressText(msg) {
    document.getElementById("progress-text").textContent = msg;
}

function updateWaitingState(waiting) {
    if (waiting) {
        document.getElementById("chunk-label").textContent =
            "Esperando siguiente sección...";
    }
}

function showDownloadButton(url) {
    document.getElementById("download-link").href = url;
    document.getElementById("download-area").classList.remove("hidden");
}

function populateChapterList(chapters) {
    const ul = document.getElementById("chapters-ul");
    ul.innerHTML = "";
    for (const ch of chapters) {
        const li = document.createElement("li");
        li.textContent = ch.title;
        li.dataset.title = ch.title;
        li.dataset.startIndex = ch.start_index;
        li.addEventListener("click", () => {
            if (player && ch.start_index < player.chunks.length) {
                player.playChunk(ch.start_index);
            }
        });
        ul.appendChild(li);
    }
}

// ── WebSocket generation ────────────────────────────────────────────

function startGeneration(sessionId, totalChunks) {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${location.host}/ws/${sessionId}`);

    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        switch (msg.type) {
            case "progress":
                if (msg.status === "generating") {
                    updateProgressText(
                        `Generando audio: bloque ${msg.chunk_index + 1} de ${msg.total_chunks} — ${msg.chapter_title}`
                    );
                } else if (msg.status === "concatenating") {
                    updateProgressText("Combinando todo el audio en el MP3 final...");
                }
                break;

            case "chunk_ready":
                player.addChunk({
                    url: msg.url,
                    chapterTitle: msg.chapter_title,
                    index: msg.chunk_index,
                    totalChunks: msg.total_chunks,
                });
                updateProgressBar(msg.chunk_index + 1, msg.total_chunks);
                updateProgressText(
                    `Listo: ${msg.chunk_index + 1} de ${msg.total_chunks} bloques — ${msg.chapter_title}`
                );
                break;

            case "complete":
                updateProgressBar(totalChunks, totalChunks);
                updateProgressText("¡Generación completada!");
                showDownloadButton(msg.download_url);
                break;

            case "error":
                showError(msg.message);
                break;
        }
    };

    ws.onerror = () => showError("Error de conexión WebSocket.");
}

// ── Upload handler ──────────────────────────────────────────────────

document.getElementById("upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError();

    const voiceId = document.getElementById("voice-select").value;
    const btn = document.getElementById("convert-btn");

    if (!fileInput.files.length) {
        showError("Por favor, selecciona un archivo EPUB.");
        return;
    }

    const formData = new FormData();
    formData.append("file", fileInput.files[0]);
    formData.append("voice_id", voiceId);
    formData.append("rate", document.getElementById("rate-slider").value);

    btn.disabled = true;
    btn.innerHTML = `<svg class="btn-icon spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> Subiendo...`;

    try {
        const resp = await fetch("/api/upload", { method: "POST", body: formData });
        const data = await resp.json();

        if (data.error) {
            showError(data.error);
            resetBtn();
            return;
        }

        document.getElementById("upload-section").classList.add("hidden");
        document.getElementById("player-section").classList.remove("hidden");

        player = new AudioChunkPlayer(document.getElementById("audio-player"));
        populateChapterList(data.chapters);
        startGeneration(data.session_id, data.total_chunks);

    } catch (err) {
        showError("Error al subir el archivo: " + err.message);
        resetBtn();
    }
});

function resetBtn() {
    const btn = document.getElementById("convert-btn");
    btn.disabled = false;
    btn.innerHTML = `<svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2l1.09 3.26L16.5 4l-1.85 3.03L18 9l-3.41.28L12 12l-2.59-2.72L6 9l3.35-1.97L7.5 4l3.41 1.26L12 2z"/>
        <path d="M5 17l.73 2.18L8 18.5l-1.23 2.02L9 22l-2.27.19L5 24l-1.73-1.81L1 22l2.23-1.31L2 18.5l2.27.68L5 17z" opacity=".6"/>
    </svg> Convertir a Audio`;
}

// ── Language → Voice filter ─────────────────────────────────────────

function populateVoicesForGroup(groupName) {
    const voiceSelect = document.getElementById("voice-select");
    voiceSelect.innerHTML = "";
    voiceSelect.disabled = false;

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.selected = true;
    placeholder.textContent = "Seleccionar...";
    voiceSelect.appendChild(placeholder);

    const group = voiceGroups.find((g) => g.group === groupName);
    if (!group) return;

    for (const v of group.voices) {
        const option = document.createElement("option");
        option.value = v.id;
        option.textContent = v.label;
        voiceSelect.appendChild(option);
    }

    // Reset convert button
    convertBtn.disabled = true;
}

// ── Speed slider UX ─────────────────────────────────────────────────

const rateSlider = document.getElementById("rate-slider");
const rateDisplay = document.getElementById("rate-display");
rateSlider.addEventListener("input", () => {
    rateDisplay.textContent = rateSlider.value;
});

// ── File input UX ───────────────────────────────────────────────────

const fileInput = document.getElementById("epub-file");
const dropZone = document.getElementById("drop-zone");
const fileNameDisplay = document.getElementById("file-name");
const convertBtn = document.getElementById("convert-btn");

function updateConvertBtn() {
    const hasFile = fileInput.files.length > 0;
    const hasVoice = document.getElementById("voice-select").value !== "";
    convertBtn.disabled = !(hasFile && hasVoice);
}

fileInput.addEventListener("change", () => {
    if (fileInput.files.length) {
        fileNameDisplay.textContent = fileInput.files[0].name;
        fileNameDisplay.classList.remove("hidden");
        document.querySelector(".drop-title").textContent = "Archivo seleccionado";
        updateConvertBtn();
    }
});

dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files.length) {
        fileInput.files = e.dataTransfer.files;
        fileInput.dispatchEvent(new Event("change"));
    }
});

// ── Load voices on page load ────────────────────────────────────────

window.addEventListener("DOMContentLoaded", async () => {
    try {
        const resp = await fetch("/api/voices");
        voiceGroups = await resp.json();

        const langSelect = document.getElementById("language-select");

        for (const group of voiceGroups) {
            const option = document.createElement("option");
            option.value = group.group;
            const flag = GROUP_FLAGS[group.group] || "";
            option.textContent = `${flag}  ${group.group}`;
            langSelect.appendChild(option);
        }

        langSelect.addEventListener("change", () => {
            populateVoicesForGroup(langSelect.value);
        });

        document.getElementById("voice-select").addEventListener("change", () => {
            updateConvertBtn();
        });

    } catch {
        showError("Error al cargar las voces del servidor.");
    }
});

// ── Spinner style injected for loading state ─────────────────────────

const style = document.createElement("style");
style.textContent = `
@keyframes spin { to { transform: rotate(360deg); } }
.spin { animation: spin 0.8s linear infinite; }
`;
document.head.appendChild(style);
