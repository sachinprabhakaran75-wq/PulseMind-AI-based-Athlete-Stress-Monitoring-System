# PulseMind — Athlete Stress Monitoring System

A full-stack psychophysiological stress monitoring platform combining a **React Native (Expo)** mobile application, **on-device neural network inference**, **ESP32 wearable sensor telemetry**, and a **Firebase** real-time backend inside a **Turborepo** monorepo.

---

## Overview

PulseMind enables athletes and coaches to track, analyze, and respond to psychophysiological stress in real time:

- **Athlete Portal (`apps/mobile`):**
  - Live wearable telemetry integration or manual physiological check-ins
  - On-device stress classification (`LOW`, `MODERATE`, `HIGH`) with CSV/raw-window support
  - Assessment history, multi-metric trend tracking, personalized recovery recommendations, and athlete profile management
- **Coach / Admin Portal (`apps/mobile`):**
  - Team-wide overview dashboard and athlete roster directory
  - Real-time assessment logs, team analytics, and reporting views
- **On-Device ML Model (`V3_Combined_PhysioNet_QoL_Stress` + `aiModelV3.js`):**
  - PyTorch MLP (`Linear(27, 128) → ReLU → BatchNorm1d(128) → Linear(128, 64) → ReLU → Linear(64, 3) → Softmax`)
  - Trained with a **participant-level split** on the combined **PhysioNet Wearable Device Dataset** and **QoL_Stress** dataset (101 participants, 273 phase/stage rows, 27 derived physiological & motion features across ECG, PPG/BVP, heart rate, EDA, skin temperature, accelerometer, and gyroscope)
  - Baseline evaluation metrics: **45.12%** test accuracy / **45.39%** macro F1 (intended as a baseline research/prototype model, not a clinical diagnostic tool)
  - Exported to pure JavaScript/JSON (`v3_model_weights.js`) via `scripts/export_v3_model.py` for offline, zero-backend inference
- **ESP32 Wearable Sensor Node (`Arduino/PulseMind_ESP32_WiFi`):**
  - Reads 12-bit analog ECG (`GPIO 34`) with electrode lead-off detection (`GPIO 32`, `GPIO 33`)
  - Reads I2C **MPU6050** 6-axis accelerometer and gyroscope (`SDA: GPIO 21`, `SCL: GPIO 22`)
  - Exposes a Wi-Fi HTTP JSON endpoint (`GET /sensors` on port `80`) polled periodically by the mobile app
- **Firebase Cloud Backend (`packages/firebase`, `apps/mobile/firebase.js`):**
  - Email/Password authentication and Google Sign-In (`expo-auth-session`) with `AsyncStorage` persistence
  - Real-time Cloud Firestore subscriptions (`onSnapshot`) for athlete profiles and stress assessments, with local cache fallback

---

## Repository Structure

```text
.
├── apps/
│   ├── mobile/                          # Native React Native / Expo app (Athlete & Coach/Admin portals)
│   ├── client/                          # Legacy React + Vite athlete web prototype
│   └── admin/                           # Legacy React + Vite coach/admin web prototype
├── packages/
│   ├── firebase/                        # Shared Firebase configuration & Firestore data layer
│   └── ui/                              # Shared dark-theme glassmorphic UI components
├── Arduino/
│   └── PulseMind_ESP32_WiFi/            # ESP32 firmware (ECG + MPU6050 Wi-Fi JSON server)
├── V3_Combined_PhysioNet_QoL_Stress/    # Training scripts, dataset features, PyTorch checkpoint & metrics
├── scripts/                             # Model weight export & JS/PyTorch verification scripts
├── package.json                         # Root npm workspaces & Turborepo scripts
└── turbo.json                           # Turborepo task pipeline
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Mobile App** | React Native `0.79`, Expo `~53`, React `19`, `lucide-react-native`, `react-native-svg` |
| **Web Prototypes** | React `18`, Vite `5`, `lucide-react` |
| **Monorepo** | Turborepo `^2.1`, npm workspaces |
| **Backend & Auth** | Firebase Authentication (Email + Google OAuth), Cloud Firestore, `AsyncStorage` |
| **Machine Learning** | PyTorch, NumPy, on-device JS forward pass (`Float64Array`) |
| **IoT Hardware** | ESP32 (`WiFi.h`, `WebServer.h`, `Wire.h`), ECG analog front-end, MPU6050 IMU |

---

## Getting Started

### 1. Prerequisites

- **Node.js** (LTS) and **npm** (`10.x`)
- **Android Studio / Android SDK** (for running or building the native Android app)
- **Python 3 + PyTorch + NumPy** (optional, only needed to re-export or verify ML weights)
- **Arduino IDE** with ESP32 board support (optional, for flashing the wearable node)

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` (or `.env.local` for Vite apps) in each app you plan to run and fill in your Firebase Web App configuration:

- `apps/mobile/.env.example` (`EXPO_PUBLIC_FIREBASE_*`)
- `apps/client/.env.example` (`VITE_FIREBASE_*`)
- `apps/admin/.env.example` (`VITE_FIREBASE_*`)

> **Security Note:** Never commit `.env` files, Firebase Admin SDK service-account JSON credentials, or personal Wi-Fi passwords to version control.

### 4. Deploy Firestore Security Rules & Grant Admin Access

Deploy the strict security rules included in `firestore.rules` (which restrict athlete records to their owner and block client-side privilege escalation):

```bash
firebase deploy --only firestore:rules
```

Admin/Coach accounts must be granted the `admin` role server-side (via Firebase Auth Custom Claims `{ "admin": true }` using the Firebase Admin SDK, or by setting `role: "admin"` on the user's `athletes/{uid}` document in the Firebase Console).

### 5. Run the Mobile App (Android)

```bash
npm run mobile:android
```

Or build a debug APK:

```bash
npm run mobile:build
```

### 6. Run Legacy Web Prototypes

```bash
npm run dev
```

This launches the Vite dev servers via Turborepo (`apps/client` on port `5173` and `apps/admin` on port `5174`).

---

## ESP32 Hardware Setup

1. Open `Arduino/PulseMind_ESP32_WiFi/PulseMind_ESP32_WiFi.ino` in the Arduino IDE.
2. Update `WIFI_SSID` and `WIFI_PASSWORD` with your local network or mobile hotspot credentials.
3. Wire the sensors to the ESP32:
   - **ECG Output:** `GPIO 34` (`LO+` → `GPIO 32`, `LO-` → `GPIO 33`)
   - **MPU6050 I2C:** `SDA` → `GPIO 21`, `SCL` → `GPIO 22`
4. Flash the firmware, open the Serial Monitor (`115200` baud) to obtain the assigned ESP32 IP address, and enter that IP inside the PulseMind mobile app to stream live telemetry from `http://<ESP32_IP>/sensors`.

---

## ML Model Export & Verification

To re-export the PyTorch checkpoint (`v3_combined_model.pt`) and preprocessing statistics (`preprocess.npz`) into JavaScript/JSON weights across the workspace:

```bash
python scripts/export_v3_model.py
```

Verification scripts are also available in `scripts/verify_pytorch.py` and `scripts/test_js_inference.js`.
