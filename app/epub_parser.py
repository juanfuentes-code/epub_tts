import re

import ebooklib
from ebooklib import epub
from bs4 import BeautifulSoup

from app.config import CHUNK_WORD_TARGET


def parse_epub(file_path: str) -> list[dict]:
    """Parse an EPUB file and return chapters with text chunks.

    Returns a list of dicts:
        [{"title": str, "chunks": [str, ...]}, ...]
    """
    book = epub.read_epub(file_path)

    # Get items in spine (reading) order
    spine_ids = [item_id for item_id, _ in book.spine]
    items_by_id = {
        item.id: item
        for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT)
    }
    ordered_items = [items_by_id[sid] for sid in spine_ids if sid in items_by_id]

    chapters = []
    for item in ordered_items:
        soup = BeautifulSoup(item.get_content(), "lxml")
        text = soup.get_text(separator=" ", strip=True)
        text = re.sub(r"\s+", " ", text).strip()

        if len(text.split()) < 10:
            continue

        title = _extract_title(soup) or item.get_name()
        text = _sanitize_for_tts(text)
        chunks = _split_into_chunks(text, CHUNK_WORD_TARGET)

        if chunks:
            chapters.append({"title": title, "chunks": chunks})

    if not chapters:
        raise ValueError("No readable content found in the EPUB file.")

    return chapters


def _extract_title(soup: BeautifulSoup) -> str | None:
    """Try to extract a chapter title from heading tags."""
    for tag in ("h1", "h2", "h3"):
        heading = soup.find(tag)
        if heading:
            title = heading.get_text(strip=True)
            if title:
                return title
    return None


def _sanitize_for_tts(text: str) -> str:
    """Clean text for better TTS output."""
    # Remove residual HTML tags
    text = re.sub(r"<[^>]+>", "", text)
    # Replace URLs
    text = re.sub(r"https?://\S+", "link", text)
    # Replace email addresses
    text = re.sub(r"\S+@\S+\.\S+", "email", text)
    # Normalize whitespace
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _split_into_chunks(text: str, target_words: int = 500) -> list[str]:
    """Split text into chunks of approximately target_words at sentence boundaries."""
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks = []
    current_chunk: list[str] = []
    current_word_count = 0

    for sentence in sentences:
        word_count = len(sentence.split())
        if current_word_count + word_count > target_words and current_word_count > 0:
            chunks.append(" ".join(current_chunk))
            current_chunk = [sentence]
            current_word_count = word_count
        else:
            current_chunk.append(sentence)
            current_word_count += word_count

    if current_chunk:
        tail = " ".join(current_chunk)
        # Merge tiny trailing chunk into previous
        if len(tail.split()) < 50 and chunks:
            chunks[-1] += " " + tail
        else:
            chunks.append(tail)

    return chunks
