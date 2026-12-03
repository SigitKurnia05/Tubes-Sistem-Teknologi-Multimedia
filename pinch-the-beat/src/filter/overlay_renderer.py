"""Rendering 6 layer overlay OpenCV, efek spark/miss, dan HUD."""


class OverlayRenderer:
    """Renderer visual game di atas frame kamera OpenCV."""

    def render(self, frame, tile_engine, beat_energy: float = 0.0, hand_landmarks=None):
        """Gambar 6 layer overlay, efek spark/miss, dan HUD ke frame."""
        raise NotImplementedError("TODO (Anggota 2): Implementasi OverlayRenderer.render")
