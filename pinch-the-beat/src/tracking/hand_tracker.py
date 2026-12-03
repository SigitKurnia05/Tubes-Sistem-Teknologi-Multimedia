"""Akuisisi kamera, flip horizontal, dan ekstraksi 21 landmark MediaPipe."""

from pathlib import Path


class HandTracker:
    """Wrapper MediaPipe Hand Landmarker (Tasks API) untuk pelacakan 21 landmark."""

    def __init__(self, model_path: str | Path) -> None:
        """Muat model `hand_landmarker.task` dan siapkan landmarker MediaPipe."""
        self.model_path = Path(model_path)
        self.landmarker = None

    def process_frame(self, frame):
        """Flip horizontal frame BGR dan deteksi 21 landmark tangan."""
        raise NotImplementedError("TODO (Anggota 1): Implementasi HandTracker.process_frame")

    def close(self) -> None:
        """Lepaskan resource MediaPipe landmarker."""
        if self.landmarker is not None:
            self.landmarker.close()
            self.landmarker = None
