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
            // Distinguish user pause from natural end
            if (!this.audio.ended) {
                this.userPaused = true;
            }
        });
        this.audio.addEventListener("play", () => {
            this.userPaused = false;
        });
    }

    addChunk(chunkInfo) {
        this.chunks.push(chunkInfo);

        // Auto-start on first chunk
        if (this.chunks.length === 1 && !this.userPaused) {
            this.playChunk(0);
            return;
        }

        // Resume if we were waiting for the next chunk
        if (this.waitingForNext && !this.userPaused) {
            this.waitingForNext = false;
            this.playChunk(this.chunks.length - 1);
            return;
        }

        // Preload if we're playing the chunk right before this one
        this._preloadNext();
    }

    playChunk(index) {
        if (index < 0 || index >= this.chunks.length) return;
        this.currentIndex = index;
        const chunk = this.chunks[index];
        this.audio.src = chunk.url;
        this.audio.play().catch(() => {
            // Autoplay blocked - user needs to click play
        });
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
            // Use link preload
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
            `(Part ${chunk.index + 1} of ${chunk.totalChunks})`;
        updateWaitingState(false);

        // Highlight active chapter in sidebar
        document.querySelectorAll("#chapters-ul li").forEach((li) => {
            li.classList.toggle("active", li.dataset.title === chunk.chapterTitle);
        });
    }
}

// ── Globals ─────────────────────────────────────────────────────────

let player = null;

// ── DOM helpers ─────────────────────────────────────────────────────

function showError(msg) {
    const area = document.getElementById("error-area");
    document.getElementById("error-message").textContent = msg;
    area.classList.remove("hidden");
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
            "Waiting for next section...";
    }
}

function showDownloadButton(url) {
    const area = document.getElementById("download-area");
    document.getElementById("download-link").href = url;
    area.classList.remove("hidden");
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
                        `Generating audio: chunk ${msg.chunk_index + 1} of ${msg.total_chunks} — ${msg.chapter_title}`
                    );
                } else if (msg.status === "concatenating") {
                    updateProgressText("Combining all audio into final MP3...");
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
                    `Ready: ${msg.chunk_index + 1} of ${msg.total_chunks} chunks — ${msg.chapter_title}`
                );
                break;

            case "complete":
                updateProgressBar(totalChunks, totalChunks);
                updateProgressText("Generation complete!");
                showDownloadButton(msg.download_url);
                break;

            case "error":
                showError(msg.message);
                break;
        }
    };

    ws.onerror = () => showError("WebSocket connection error.");
    ws.onclose = () => {
        // Only show error if not complete
        const progressText = document.getElementById("progress-text").textContent;
        if (!progressText.includes("complete")) {
            // Connection closed before completion — generation may still be in progress
        }
    };
}

// ── Upload handler ──────────────────────────────────────────────────

document.getElementById("upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError();

    const fileInput = document.getElementById("epub-file");
    const voiceId = document.getElementById("voice-select").value;
    const btn = document.getElementById("convert-btn");

    if (!fileInput.files.length) {
        showError("Please select an EPUB file.");
        return;
    }

    const formData = new FormData();
    formData.append("file", fileInput.files[0]);
    formData.append("voice_id", voiceId);
    formData.append("rate", document.getElementById("rate-slider").value);

    btn.disabled = true;
    btn.textContent = "Uploading...";

    try {
        const resp = await fetch("/api/upload", {
            method: "POST",
            body: formData,
        });
        const data = await resp.json();

        if (data.error) {
            showError(data.error);
            btn.disabled = false;
            btn.textContent = "Convert to Audio";
            return;
        }

        // Switch to player view
        document.getElementById("upload-section").classList.add("hidden");
        document.getElementById("player-section").classList.remove("hidden");

        // Setup player
        player = new AudioChunkPlayer(document.getElementById("audio-player"));

        // Populate chapter list
        populateChapterList(data.chapters);

        // Start generation via WebSocket
        startGeneration(data.session_id, data.total_chunks);
    } catch (err) {
        showError("Upload failed: " + err.message);
        btn.disabled = false;
        btn.textContent = "Convert to Audio";
    }
});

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

fileInput.addEventListener("change", () => {
    if (fileInput.files.length) {
        fileNameDisplay.textContent = fileInput.files[0].name;
        fileNameDisplay.classList.remove("hidden");
        document.querySelector(".drop-text").classList.add("hidden");
        convertBtn.disabled = !document.getElementById("voice-select").value;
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
        const groups = await resp.json();
        const select = document.getElementById("voice-select");
        select.innerHTML = "";

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.disabled = true;
        placeholder.selected = true;
        placeholder.textContent = "Select a voice...";
        select.appendChild(placeholder);

        for (const group of groups) {
            const optgroup = document.createElement("optgroup");
            optgroup.label = group.group;
            for (const v of group.voices) {
                const option = document.createElement("option");
                option.value = v.id;
                option.textContent = v.label;
                optgroup.appendChild(option);
            }
            select.appendChild(optgroup);
        }

        select.addEventListener("change", () => {
            convertBtn.disabled = !fileInput.files.length || !select.value;
        });
    } catch {
        showError("Failed to load voices from server.");
    }
});
