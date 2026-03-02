from pathlib import Path
import shutil

FFMPEG_PATH = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
SAY_PATH = "/usr/bin/say"
TEMP_BASE = Path("/tmp/epub_reader")
MAX_UPLOAD_SIZE_MB = 50
CHUNK_WORD_TARGET = 500
SAY_RATE = 175

# VOICE_GROUPS: shown in the UI dropdown as <optgroup> sections.
# Each voice has a unique `id` (sent by the form) and a `voice` name
# matching exactly what macOS `say -v` expects.
VOICE_GROUPS = [
    {
        "group": "English (US)",
        "voices": [
            {"id": "en_samantha",  "voice": "Samantha",            "label": "Samantha"},
            {"id": "en_eddy",      "voice": "Eddy (English (US))", "label": "Eddy"},
            {"id": "en_flo",       "voice": "Flo (English (US))",  "label": "Flo"},
            {"id": "en_reed",      "voice": "Reed (English (US))", "label": "Reed"},
            {"id": "en_rocko",     "voice": "Rocko (English (US))","label": "Rocko"},
            {"id": "en_sandy",     "voice": "Sandy (English (US))","label": "Sandy"},
            {"id": "en_shelley",   "voice": "Shelley (English (US))","label": "Shelley"},
            {"id": "en_grandma",   "voice": "Grandma (English (US))","label": "Grandma"},
            {"id": "en_grandpa",   "voice": "Grandpa (English (US))","label": "Grandpa"},
        ],
    },
    {
        "group": "English (UK)",
        "voices": [
            {"id": "en_gb_daniel", "voice": "Daniel",               "label": "Daniel"},
            {"id": "en_gb_eddy",   "voice": "Eddy (English (UK))",  "label": "Eddy"},
            {"id": "en_gb_flo",    "voice": "Flo (English (UK))",   "label": "Flo"},
            {"id": "en_gb_reed",   "voice": "Reed (English (UK))",  "label": "Reed"},
            {"id": "en_gb_rocko",  "voice": "Rocko (English (UK))", "label": "Rocko"},
            {"id": "en_gb_sandy",  "voice": "Sandy (English (UK))", "label": "Sandy"},
            {"id": "en_gb_shelley","voice": "Shelley (English (UK))","label": "Shelley"},
            {"id": "en_gb_grandma","voice": "Grandma (English (UK))","label": "Grandma"},
            {"id": "en_gb_grandpa","voice": "Grandpa (English (UK))","label": "Grandpa"},
        ],
    },
    {
        "group": "Español (España)",
        "voices": [
            {"id": "es_es_marisol","voice": "Marisol (Premium)",        "label": "Marisol (Premium)"},
            {"id": "es_es_monica", "voice": "Mónica",                   "label": "Mónica"},
            {"id": "es_es_eddy",   "voice": "Eddy (Spanish (Spain))",   "label": "Eddy"},
            {"id": "es_es_flo",    "voice": "Flo (Spanish (Spain))",    "label": "Flo"},
            {"id": "es_es_reed",   "voice": "Reed (Spanish (Spain))",   "label": "Reed"},
            {"id": "es_es_rocko",  "voice": "Rocko (Spanish (Spain))",  "label": "Rocko"},
            {"id": "es_es_sandy",  "voice": "Sandy (Spanish (Spain))",  "label": "Sandy"},
            {"id": "es_es_shelley","voice": "Shelley (Spanish (Spain))","label": "Shelley"},
            {"id": "es_es_grandma","voice": "Grandma (Spanish (Spain))","label": "Grandma"},
            {"id": "es_es_grandpa","voice": "Grandpa (Spanish (Spain))","label": "Grandpa"},
        ],
    },
    {
        "group": "Español (México)",
        "voices": [
            {"id": "es_mx_paulina","voice": "Paulina",                    "label": "Paulina"},
            {"id": "es_mx_eddy",  "voice": "Eddy (Spanish (Mexico))",    "label": "Eddy"},
            {"id": "es_mx_flo",   "voice": "Flo (Spanish (Mexico))",     "label": "Flo"},
            {"id": "es_mx_reed",  "voice": "Reed (Spanish (Mexico))",    "label": "Reed"},
            {"id": "es_mx_rocko", "voice": "Rocko (Spanish (Mexico))",   "label": "Rocko"},
            {"id": "es_mx_sandy", "voice": "Sandy (Spanish (Mexico))",   "label": "Sandy"},
            {"id": "es_mx_shelley","voice": "Shelley (Spanish (Mexico))","label": "Shelley"},
            {"id": "es_mx_grandma","voice": "Grandma (Spanish (Mexico))","label": "Grandma"},
            {"id": "es_mx_grandpa","voice": "Grandpa (Spanish (Mexico))","label": "Grandpa"},
        ],
    },
]

# Flat lookup: id -> say voice name (used by the backend)
VOICE_MAP = {
    v["id"]: v["voice"]
    for group in VOICE_GROUPS
    for v in group["voices"]
}
