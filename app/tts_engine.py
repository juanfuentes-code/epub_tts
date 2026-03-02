import asyncio
from pathlib import Path

from app.config import SAY_PATH, FFMPEG_PATH

# Limit concurrent say invocations (macOS shares a single speech synthesizer)
_say_semaphore = asyncio.Semaphore(2)


async def generate_chunk_audio(
    text: str,
    voice: str,
    rate: int,
    chunk_index: int,
    session_dir: Path,
) -> Path:
    """Generate an MP3 file from a text chunk using macOS say + ffmpeg.

    Returns the path to the generated MP3 file.
    """
    aiff_path = session_dir / f"chunk_{chunk_index:04d}.aiff"
    mp3_path = session_dir / f"chunk_{chunk_index:04d}.mp3"
    txt_path = session_dir / f"chunk_{chunk_index:04d}.txt"

    # Write text to file (say -f avoids shell escaping issues)
    txt_path.write_text(text, encoding="utf-8")

    async with _say_semaphore:
        # Step 1: say -> AIFF
        proc = await asyncio.create_subprocess_exec(
            SAY_PATH, "-v", voice, "-r", str(rate),
            "-o", str(aiff_path), "-f", str(txt_path),
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await proc.communicate()
        if proc.returncode != 0:
            raise RuntimeError(
                f"say failed for chunk {chunk_index}: {stderr.decode()}"
            )

    # Step 2: AIFF -> MP3 (outside semaphore, ffmpeg is fast)
    proc = await asyncio.create_subprocess_exec(
        FFMPEG_PATH, "-y", "-i", str(aiff_path),
        "-codec:a", "libmp3lame", "-q:a", "2",
        str(mp3_path),
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(
            f"ffmpeg failed for chunk {chunk_index}: {stderr.decode()}"
        )

    # Clean up intermediate files
    aiff_path.unlink(missing_ok=True)
    txt_path.unlink(missing_ok=True)

    return mp3_path


async def concatenate_mp3s(mp3_paths: list[Path], output_path: Path) -> Path:
    """Concatenate multiple MP3 files into one using ffmpeg concat demuxer."""
    concat_list = output_path.parent / "concat_list.txt"
    concat_list.write_text(
        "\n".join(f"file '{p}'" for p in mp3_paths),
        encoding="utf-8",
    )

    proc = await asyncio.create_subprocess_exec(
        FFMPEG_PATH, "-y",
        "-f", "concat", "-safe", "0",
        "-i", str(concat_list),
        "-codec:a", "libmp3lame", "-q:a", "2",
        str(output_path),
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    concat_list.unlink(missing_ok=True)

    if proc.returncode != 0:
        raise RuntimeError(f"MP3 concatenation failed: {stderr.decode()}")

    return output_path
