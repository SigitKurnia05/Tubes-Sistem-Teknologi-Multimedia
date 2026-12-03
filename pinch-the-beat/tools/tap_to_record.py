"""Skrip bantu rekam ketukan tombol 1–4 ke assets/beatmaps/song1.json sambil memutar bgm.wav."""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
BGM_PATH = BASE_DIR / "assets" / "audio" / "bgm.wav"
OUTPUT_BEATMAP_PATH = BASE_DIR / "assets" / "beatmaps" / "song1.json"


def record_beatmap(
    bgm_path: Path = BGM_PATH,
    output_path: Path = OUTPUT_BEATMAP_PATH,
) -> None:
    """Putar bgm.wav dan rekam input ketukan jalur 1–4 ke file JSON beatmap."""
    _ = (bgm_path, output_path)
    raise NotImplementedError("TODO (Anggota 3): Implementasi Tap-to-Record beatmap")


if __name__ == "__main__":
    record_beatmap()
