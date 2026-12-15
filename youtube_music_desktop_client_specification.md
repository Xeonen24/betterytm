# Project Specification: Standalone YouTube Music Desktop Client (Material 3 Expressive)

## 1. Executive Summary & Performance Targets
A standalone Windows desktop client built on **Tauri v2 (Rust)** and **React**, engineered to replace browser-based YouTube Music playback with an Android 17 Material 3 Expressive interface, an isolated taskbar mini-player, and locked hardware media controls.

| Metric / Attribute | Target Specification | Notes |
|---|---|---|
| **Target OS** | Windows 10 (1903+) & Windows 11 (22H2–25H2+) | Leverages built-in Microsoft Edge WebView2 runtime |
| **Binary / Installer Size** | ~5–15 MB | Excludes bundled Chromium; relies on system WebView2 |
| **Cold Launch Time** | ~200–300 ms (UI first paint) | Local React shell renders immediately; `ytm` webview loads asynchronously |
| **Runtime Memory** | ~90–140 MB total | Typically 60–75% lower than a dedicated Chrome/Edge browser session |
| **DRM & Account Auth** | Native Widevine DRM + persistent cookies | Uses standard desktop Chrome User-Agent override to prevent Google login blocks |
| **Audio Session Isolation** | Direct Rust IPC (bypasses Windows GSMTC) | Prevents browser or WebView2 games from hijacking the taskbar widget |

---

## 2. Window Topology & IPC Architecture
The application separates rendering, taskbar controls, and audio streaming across three isolated WebView2 instances coordinated by the Rust backend:

| Window Label | Window Configuration | Role & Data Source |
|---|---|---|
| **`main`** | Frameless desktop window (`decorations: false`, custom drag titlebar) | Full Material 3 Expressive player (Now Playing, queue, search, lyrics, library views). |
| **`widget`** | Frameless, transparent, always-on-top (`skip_taskbar: true`, `transparent: true`) | Compact taskbar mini-player (tray-anchored popover or docked floating pill). |
| **`ytm`** | Hidden background window (`visible: false`, separate user data directory) | Loads `https://music.youtube.com` directly; handles Google auth, Widevine audio playback, and internal API requests. |

### Data & Command Flow
* **Telemetry (Engine → UI):** An initialization script injected before document parse inside `ytm` reads `navigator.mediaSession.metadata`, `<video>` timestamps, and cloned `/youtubei/v1/*` JSON payloads (`next`, `search`, `browse`), sending structured state to Rust via scoped IPC (`ytm-bridge` capability). Rust broadcasts state exclusively to `main` and `widget`.
* **Commands (UI → Engine):** Play/pause, next, previous, seek, and track selection actions invoke Rust commands that execute targeted DOM/MediaSession actions inside `ytm`.

---

## 3. Frontend & Material 3 Expressive UI Specification

| Layer | Technology Choice | Functional Specification |
|---|---|---|
| **Core Framework** | React 19 + TypeScript + Vite | Fast bundling and local asset serving via `tauri://localhost`. |
| **Styling Engine** | Tailwind CSS + CSS Custom Properties | Zero-runtime CSS variables updated live on track change for instant theme transitions. |
| **Dynamic Color** | `@material/material-color-utilities` | Quantizes album artwork on an offscreen 64×64 canvas to generate Android 17 tonal palettes (`surfaceContainer`, `primary`, `secondaryContainer`). |
| **Motion & Physics** | Motion (`motion/react`) | GPU-composited spring physics (`stiffness: 420, damping: 26`) for tactile button presses and shape transitions. |
| **Typography** | Local Variable Fonts (`Google Sans Flex` / `Plus Jakarta Sans`) | Bundled locally as `.woff2` assets for zero network latency and smooth weight interpolation. |

### Key Material 3 Expressive Visual Components
* **Dynamic Shape Morphing:** Play/Pause control morphs smoothly between a full capsule pill (`border-radius: 999px`) when paused and a rounded squircle (`border-radius: 16px`) during active playback.
* **Wavy Progress Indicator:** Animated SVG sine-wave track for elapsed playback paired with a flat muted track for remaining duration, supporting click-and-drag scrubbing.
* **Spatial Squircle Artwork:** `20px–28px` corner-radius album art container with subtle scale response on play/pause state changes.

---

## 4. Audio Isolation & Media Control Pipeline
To keep browser tabs or WebView2 games from stealing controls or overwriting track metadata:

* **Direct IPC State Lock:** Both `main` and `widget` ignore Windows' global `GlobalSystemMediaTransportControls` (GSMTC) aggregator and bind solely to Tauri events emitted by the `ytm` window.
* **Global Hardware Media Key Hook:** `tauri-plugin-global-shortcut` registers `MediaPlayPause`, `MediaTrackNext`, and `MediaTrackPrevious` at the OS level and routes keypresses directly to the `ytm` webview, even when minimized or unfocused.
* **Non-Engine SMTC Suppression:** The `main` and `widget` WebView2 instances launch with `--disable-features=HardwareMediaKeyHandling` so UI interaction sounds never register competing Windows media sessions.
* **Browser Game Mitigation:** Disabling `Hardware Media Key Handling` in Chrome/Edge flags (`chrome://flags/#hardware-media-key-handling`) prevents browser games from claiming Windows' native lock screen media card while preserving normal game audio.

---

## 5. Windows Taskbar & Lock Screen Integration

| Surface | Implementation Mechanism | Capabilities & Constraints |
|---|---|---|
| **Taskbar Mini-Player (Primary)** | Tauri `widget` window + `tauri-plugin-positioner` + System Tray icon | Renders full Material 3 Expressive pill/popover with dynamic album art, wavy progress bar, and transport buttons; isolated from game audio hijacking. |
| **Taskbar Hover Preview** | Windows `ITaskbarList3` COM interface (`tauri-plugin-taskbar`) | Adds native Previous, Play/Pause, and Next thumbnail toolbar buttons inside the Windows taskbar hover preview. |
| **Lock Screen Media Card** | Automatic via WebView2 + Windows SMTC | Displays album art, track info, and playback controls natively on the Windows lock screen whenever `ytm` is the active Windows media session. |
| **Lock Screen Small Widget** | Optional Windows App SDK companion (`AdaptiveCard` v1.6) | Pins a persistent small YouTube Music card under *Settings > Personalization > Lock screen* (Windows 11 25H2+), updated via local IPC/JSON from Tauri. |

---

## 6. Build Milestones
1. **Phase 1 — Core Engine & IPC Bridge:** Initialize the Tauri v2 workspace, spawn the hidden `ytm` WebView2 with a desktop Chrome User-Agent override, add a settings toggle to show `ytm` for initial Google sign-in, and verify `ytm-state` event streaming.
2. **Phase 2 — Material 3 Expressive Main UI:** Build the frameless React player, album-art dynamic color extractor, wavy progress scrubber, queue/lyrics views (via `/youtubei/v1/*` fetch interception), and `ytm_control` commands.
3. **Phase 3 — Taskbar Widget & Media Key Lock:** Add the transparent `widget` window, tray popover / docked pill positioning, `ITaskbarList3` taskbar hover buttons, and `tauri-plugin-global-shortcut` media key overrides.
4. **Phase 4 — Windows 11 Lock Screen Companion (Optional):** Package a lightweight Windows App SDK widget provider if persistent lock screen card placement is desired alongside native SMTC controls.