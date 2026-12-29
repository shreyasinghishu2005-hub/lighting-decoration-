# SmartGlow Flutter Companion App

Connects directly to the SmartGlow Raspberry Pi 5 FastAPI & WebSocket server over local Wi-Fi (or local host during PC testing).

## Running with Flutter
```bash
cd mobile-app
flutter pub get
# Local PC emulator (pointed at localhost:8000):
flutter run --dart-define=SMARTGLOW_API_URL=http://10.0.2.2:8000
# Physical phone on Raspberry Pi LAN:
flutter run --dart-define=SMARTGLOW_API_URL=http://192.168.10.10:8000
```
