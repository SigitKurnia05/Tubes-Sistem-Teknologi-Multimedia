"""Normalisasi jarak (palm_size), hysteresis 4 jari, dan closest-finger lock."""


class PinchDetector:
    """Detektor pinch 4 jari (telunjuk, tengah, manis, kelingking) terhadap ibu jari."""

    def __init__(
        self,
        pinch_on_threshold: float = 0.35,
        pinch_off_threshold: float = 0.45,
    ) -> None:
        """Inisialisasi threshold hysteresis dan status awal 4 jari."""
        self.pinch_on_threshold = pinch_on_threshold
        self.pinch_off_threshold = pinch_off_threshold
        self.finger_states: dict[int, bool] = {0: False, 1: False, 2: False, 3: False}

    def update(self, landmarks) -> dict[int, bool]:
        """Hitung palm_size, evaluasi hysteresis 4 jari, dan terapkan closest-finger lock."""
        raise NotImplementedError("TODO (Anggota 1): Implementasi PinchDetector.update")
