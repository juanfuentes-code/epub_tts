import asyncio
import shutil
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, File, Form, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import MAX_UPLOAD_SIZE_MB, TEMP_BASE, VOICE_GROUPS, VOICE_MAP
from app.epub_parser import parse_epub
from app.tts_engine import concatenate_mp3s, generate_chunk_audio

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")

# In-memory session store
sessions: dict[str, dict] = {}


# ── Routes ──────────────────────────────────────────────────────────


@app.get("/")
async def landing():
    return FileResponse("static/landing.html")


@app.get("/app")
async def index():
    return FileResponse("static/index.html")


@app.get("/api/voices")
async def get_voices():
    return VOICE_GROUPS


@app.post("/api/upload")
async def upload_epub(
    file: UploadFile = File(...),
    voice_id: str = Form("en_samantha"),
    rate: int = Form(175),
):
    rate = max(80, min(400, rate))
    language = voice_id  # keep variable name for downstream compatibility
    if voice_id not in VOICE_MAP:
        return JSONResponse(
            {"error": f"Unknown voice: {voice_id}"}, status_code=400
        )

    session_id = uuid.uuid4().hex
    session_dir = TEMP_BASE / session_id
    session_dir.mkdir(parents=True, exist_ok=True)

    # Save uploaded file
    epub_path = session_dir / "book.epub"
    content = await file.read()
    if len(content) > MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        shutil.rmtree(session_dir)
        return JSONResponse(
            {"error": f"File too large (max {MAX_UPLOAD_SIZE_MB}MB)"},
            status_code=400,
        )
    epub_path.write_bytes(content)

    # Parse EPUB
    try:
        chapters = parse_epub(str(epub_path))
    except Exception as e:
        shutil.rmtree(session_dir)
        return JSONResponse({"error": f"Failed to parse EPUB: {e}"}, status_code=400)

    # Flatten chunks with chapter info
    all_chunks: list[dict] = []
    chapter_info: list[dict] = []
    for ch in chapters:
        chapter_info.append(
            {
                "title": ch["title"],
                "chunk_count": len(ch["chunks"]),
                "start_index": len(all_chunks),
            }
        )
        for chunk_text in ch["chunks"]:
            all_chunks.append(
                {"text": chunk_text, "chapter_title": ch["title"]}
            )

    sessions[session_id] = {
        "language": language,
        "voice": VOICE_MAP[voice_id],
        "rate": rate,
        "session_dir": session_dir,
        "chunks": all_chunks,
        "chapter_info": chapter_info,
        "mp3_paths": [],
        "status": "ready",
        "created_at": time.time(),
    }

    return {
        "session_id": session_id,
        "total_chunks": len(all_chunks),
        "chapters": chapter_info,
    }


@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    await websocket.accept()

    session = sessions.get(session_id)
    if not session:
        await websocket.send_json({"type": "error", "message": "Invalid session"})
        await websocket.close()
        return

    session["status"] = "generating"

    try:
        mp3_paths: list[Path] = []
        chunks = session["chunks"]
        voice = session["voice"]
        rate = session["rate"]
        session_dir = session["session_dir"]

        for i, chunk_data in enumerate(chunks):
            # Notify: generating
            await websocket.send_json(
                {
                    "type": "progress",
                    "chunk_index": i,
                    "total_chunks": len(chunks),
                    "status": "generating",
                    "chapter_title": chunk_data["chapter_title"],
                }
            )

            # Generate audio
            mp3_path = await generate_chunk_audio(
                text=chunk_data["text"],
                voice=voice,
                rate=rate,
                chunk_index=i,
                session_dir=session_dir,
            )
            mp3_paths.append(mp3_path)

            # Notify: chunk ready
            await websocket.send_json(
                {
                    "type": "chunk_ready",
                    "chunk_index": i,
                    "total_chunks": len(chunks),
                    "chapter_title": chunk_data["chapter_title"],
                    "url": f"/api/audio/{session_id}/{mp3_path.name}",
                }
            )

        # All chunks done - concatenate
        await websocket.send_json(
            {
                "type": "progress",
                "chunk_index": len(chunks),
                "total_chunks": len(chunks),
                "status": "concatenating",
                "chapter_title": "",
            }
        )

        final_path = session_dir / "complete.mp3"
        await concatenate_mp3s(mp3_paths, final_path)

        session["mp3_paths"] = mp3_paths
        session["status"] = "complete"

        await websocket.send_json(
            {
                "type": "complete",
                "download_url": f"/api/download/{session_id}",
            }
        )

    except WebSocketDisconnect:
        session["status"] = "disconnected"
    except Exception as e:
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
        session["status"] = "error"


@app.get("/api/audio/{session_id}/{filename}")
async def serve_chunk_audio(session_id: str, filename: str):
    session = sessions.get(session_id)
    if not session:
        return JSONResponse({"error": "Invalid session"}, status_code=404)

    file_path = session["session_dir"] / filename
    if not file_path.exists():
        return JSONResponse({"error": "File not found"}, status_code=404)

    return FileResponse(file_path, media_type="audio/mpeg")


@app.get("/api/download/{session_id}")
async def download_complete(session_id: str):
    session = sessions.get(session_id)
    if not session or session["status"] != "complete":
        return JSONResponse({"error": "Audio not ready yet"}, status_code=404)

    file_path = session["session_dir"] / "complete.mp3"
    if not file_path.exists():
        return JSONResponse({"error": "File not found"}, status_code=404)

    return FileResponse(
        file_path,
        media_type="audio/mpeg",
        filename="audiobook.mp3",
    )


# ── Cleanup ─────────────────────────────────────────────────────────


@app.on_event("startup")
async def start_cleanup_task():
    asyncio.create_task(_cleanup_loop())


async def _cleanup_loop():
    """Remove sessions older than 1 hour."""
    while True:
        await asyncio.sleep(300)
        cutoff = time.time() - 3600
        expired = [
            sid
            for sid, s in sessions.items()
            if s.get("created_at", 0) < cutoff
        ]
        for sid in expired:
            session_dir = sessions[sid].get("session_dir")
            if session_dir and Path(session_dir).exists():
                shutil.rmtree(session_dir, ignore_errors=True)
            del sessions[sid]
