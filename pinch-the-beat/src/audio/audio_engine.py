"""Stream sounddevice, PCM clock (current_time), dan SFX mixer."""

from pathlib import Path


class AudioEngine:
    """Pengelola pemutaran BGM/SFX berbasis NumPy (44100 Hz) dan sounddevice."""

    TARGET_SAMPLE_RATE = 44100

    def __init__(
        self,
        bgm_path: str | Path,
        sfx_hit_path: str | Path,
        sfx_miss_path: str | Path,
    ) -> None:
        """Baca bgm.wav, sfx_hit.wav, sfx_miss.wav ke NumPy dan siapkan stream."""
        self.bgm_path = Path(bgm_path)
        self.sfx_hit_path = Path(sfx_hit_path)
        self.sfx_miss_path = Path(sfx_miss_path)
        self.stream = None
        self.current_time: float = 0.0

    def load_audio_assets(self) -> None:
        """Muat aset WAV ke array NumPy dan seragamkan ke 44100 Hz."""
        raise NotImplementedError("TODO (Anggota 3): Implementasi AudioEngine.load_audio_assets")

    def start(self) -> None:
        """Buka dan jalankan stream audio sounddevice."""
        raise NotImplementedError("TODO (Anggota 3): Implementasi AudioEngine.start")

    def trigger_hit(self) -> None:
        """Putar efek suara sfx_hit.wav."""
        raise NotImplementedError("TODO (Anggota 3): Implementasi AudioEngine.trigger_hit")

    def trigger_miss(self) -> None:
        """Putar efek suara sfx_miss.wav."""
        raise NotImplementedError("TODO (Anggota 3): Implementasi AudioEngine.trigger_miss")

    def stop(self) -> None:
        """Hentikan dan tutup stream audio sounddevice."""
        if self.stream is not None:
            self.stream.stop()
            self.stream.close()
            self.stream = None
