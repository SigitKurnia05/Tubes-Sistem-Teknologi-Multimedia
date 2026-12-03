"""Entry point Pinch The Beat: inisialisasi modul, stream audio, kamera, dan main loop (~30 FPS)."""

from pathlib import Path

from src.audio import AudioEngine, BeatAnalyzer
from src.filter import OverlayRenderer, TileEngine
from src.tracking import HandTracker, PinchDetector

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "assets" / "models" / "hand_landmarker.task"
BGM_PATH = BASE_DIR / "assets" / "audio" / "bgm.wav"
SFX_HIT_PATH = BASE_DIR / "assets" / "audio" / "sfx_hit.wav"
SFX_MISS_PATH = BASE_DIR / "assets" / "audio" / "sfx_miss.wav"
BEATMAP_PATH = BASE_DIR / "assets" / "beatmaps" / "song1.json"

CAMERA_INDEX = 0
FRAME_WIDTH = 1280
FRAME_HEIGHT = 720
TARGET_FPS = 30


def main() -> None:
    """Inisialisasi Modul 1, 2, 3, kamera OpenCV, dan jalankan main loop."""
    # Modul 1: Hand Tracking & Pinch Detector
    hand_tracker = HandTracker(MODEL_PATH)
    pinch_detector = PinchDetector()

    # Modul 3: Audio Engine & Beat Analyzer
    audio_engine = AudioEngine(BGM_PATH, SFX_HIT_PATH, SFX_MISS_PATH)
    beat_analyzer = BeatAnalyzer()

    # Modul 2: Tile Engine (state awal = "START_SCREEN") & Overlay Renderer
    tile_engine = TileEngine(BEATMAP_PATH)
    overlay_renderer = OverlayRenderer()

    # TODO: Panggil load_audio_assets(), load_beatmap(), buka cv2.VideoCapture(CAMERA_INDEX)
    #       set resolusi FRAME_WIDTH x FRAME_HEIGHT, lalu jalankan loop ~TARGET_FPS.
    _ = (hand_tracker, pinch_detector, audio_engine, beat_analyzer, tile_engine, overlay_renderer)
    raise NotImplementedError("TODO: Implementasi inisialisasi & main loop di main.py")


if __name__ == "__main__":
    main()
