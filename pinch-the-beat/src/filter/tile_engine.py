"""Logika beatmap, posisi Y tuts dari PCM time, hit-window, skor, dan state UI."""

from dataclasses import dataclass
from pathlib import Path


@dataclass
class Note:
    """Representasi satu not pada beatmap 4 jalur."""

    time: float
    lane: int
    status: str = "PENDING"


class TileEngine:
    """Pengelola state permainan, parsing beatmap, posisi Y tuts, hit-window, dan skor."""

    def __init__(self, beatmap_path: str | Path) -> None:
        """Parse file beatmap JSON menjadi daftar Note dan set state awal START_SCREEN."""
        self.beatmap_path = Path(beatmap_path)
        self.state: str = "START_SCREEN"
        self.notes: list[Note] = []
        self.score: int = 0

    def load_beatmap(self) -> list[Note]:
        """Muat daftar objek Note (time, lane, status) dari file JSON."""
        raise NotImplementedError("TODO (Anggota 2): Implementasi TileEngine.load_beatmap")

    def update(self, current_time: float, pinch_states: dict[int, bool]) -> None:
        """Perbarui posisi Y tuts, evaluasi hit-window, dan hitung skor."""
        raise NotImplementedError("TODO (Anggota 2): Implementasi TileEngine.update")
