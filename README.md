<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" height="96" alt="BetterYTM logo" />

# BetterYTM

**A fast, lightweight, native Windows desktop client for YouTube Music**

Built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **Tailwind CSS v4** — Material 3 Expressive accents, real synced lyrics, native Windows taskbar & media-key isolation, and genuine YouTube Music playback.

![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-stable-000000?style=flat-square&logo=rust&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Windows_11-0078D4?style=flat-square&logo=windows&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)

</div>

---

> **Unofficial Desktop Client:** BetterYTM is an independent, open-source project built solely to deliver better desktop UX and native Windows features. It is **not affiliated with, endorsed by, or sponsored by Google or YouTube**.

## Why Was This Built?

Using YouTube Music in a browser tab feels limited on Windows: hardware media keys get stolen by random tabs or games, the queue resets or hides what plays next, there are no time-synced lyrics, and there's no taskbar or lock-screen integration.

**BetterYTM** was built to provide a lightweight, native-feeling Windows desktop client powered by **Tauri v2 + Rust**, keeping your real authenticated YouTube Music session underneath while adding an expressive UI and OS integration.

---

## Screenshots

| Home | Now Playing & Synced Lyrics |
| :---: | :---: |
| ![Home](docs/screenshots/1.png) | ![Now Playing](docs/screenshots/2.png) |

| Library & Pinned Playlists |
| :---: |
| ![Library](docs/screenshots/3.png) |

---

## Features

### Playback
- **Native YouTube Music engine** inside an isolated, silent `ytm-profile` WebView2 session (supports Google sign-in directly inside the official login page).
- **Wavy expressive seekbar** with smooth drag scrubbing, persistent volume, shuffle, repeat, like/dislike, and a **Sleep Timer** (`15m`, `30m`, `45m`, `60m`, or `End of track`).
- **Playback speed** from `0.5x` to `2x`, kept across tracks and never applied to ads.
- **Seamless Minibar → Full Player morph** with background view suspension (`content-visibility: hidden`) for lower CPU/GPU/RAM while listening and instant zero-reload return when closing.

### Persistent Queue, Lyrics & Related
- **Persistent Up Next queue** that locks your initial playlist + real YouTube Music **Auto-play** order (separated by an `AUTO-PLAY` divider) so clicking any song or pressing Previous/Next never wipes or scrambles your queue.
- **Auto-play toggle**, **Clear queue**, and **smooth pointer drag-and-drop** reordering with a floating drag silhouette and exact drop-guide bar.
- **Time-synced lyrics** via `LRCLIB` with auto-scroll, beat-aligned highlighting, click-to-seek lines, and automatic fallback to YouTube Music lyrics.
- **Auto-loaded Related tab** fetched automatically for every playing track.

### Home, Explore, Search, Library & History
- **YouTube Music Home** with mood filter chips, horizontal carousels, 4-row song mixes, clickable shelf headers, and infinite-scroll pagination.
- **Explore** (`New releases`, `Charts`, `Moods & genres`) and **History** views.
- **Smart Search** with live debounced suggestions dropdown (keyboard navigable), **List / Grid toggle**, stale-response guard, and category filter chips (`All`, `Songs`, `Videos`, `Albums`, `Artists`, `Community playlists`, `Featured playlists`).
- **Full Library management** with filter chips (`All`, `Playlists`, `Songs`, `Albums`, `Artists`), sort pills (`Recent`, `A–Z`, `Z–A`), **local playlist pinning**, and automatic background refresh (on tab switch, sign-in change, window focus, mutations, and a low-frequency 3-minute sync while visible, skipped if recently refreshed).
- **Artist hero pages** with full-bleed faded banner art, **`Shuffle`**, **`Mix`**, **`Subscribe / Subscribed`** (with subscriber count), and `⋮` menu (`Share`, `Pin`).
- **Filter box** inside long playlists and albums (searches the tracks already loaded).
- **Album / Playlist `Save` & full Playlist CRUD**: Create, Edit (title, description, privacy with metadata pre-fill), Delete (with confirmation), Add/Remove songs, and **drag-and-drop track reordering** (`ACTION_MOVE_VIDEO_BEFORE`).
- **Hover-expandable Navigation Rail** (`86px` icons → `288px` expanded overlay with zero layout shift) showing Home, Explore, Search, Library, History, `+ New playlist`, pinned badges, track counts, and hover Play/Menu controls.
- **Right-click & hover-hamburger context menus** for both **songs** (`Start mix`, `Play next`, `Add to queue`, `Like/Unlike`, `Save to playlist`, `Remove from playlist`, `Remove from queue`, `Go to album/artist`, `Share`, `Open in browser`) and **playlists** (`Shuffle play`, `Start mix`, `Edit`, `Play next`, `Add to queue`, `Pin/Unpin`, `Share`, `Open in browser`, `Delete`).
- **Clean desktop feel:** Native WebView2 browser right-click menu blocked everywhere outside text inputs.

### Settings & Windows Integration
- **Settings window** (`?` or the account menu): Dark / Light / System theme, taskbar bar, close to tray, track-change notifications, Discord, and a shortcut list.
- **Discord Rich Presence** (off by default): song, artist, artwork, and progress, sent only to the Discord app on your PC.
- **Close to tray** keeps music playing, and a second launch focuses the window that is already open.
- **Low-memory mode** for hidden and minimized windows.
- **Clickable account menu** in the title bar (`Library`, `History`, `New playlist`, `Refresh library`, `Switch account`, `Sign out`).
- **Audio Lock modal** (`TitleBar → Audio Lock`) managing all 4 global hardware media keys (`Play/Pause`, `Next`, `Previous`, `Stop`) with toggle/re-lock controls and SMTC suppression on UI windows.
- **System Tray + Inline Windows 11 Taskbar Bar** docked beside the notification tray with a rich **hover flyout card** (art, wavy seekbar, transport, volume, like/dislike, Up Next preview).
- **Native `ITaskbarList3` hover controls**, progress bar, and live tooltip.
- **Optional Lock Screen Small Widget companion** (`src-tauri/lockscreen-widget/`, pure Rust `IWidgetProvider` + Adaptive Card v1.6 + MSIX build script).

---

## Keyboard & Mouse Shortcuts

| Input | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `←` / `→` | Seek `-5s` / `+5s` |
| `↑` / `↓` | Volume `+5%` / `-5%` |
| `M` | Toggle Mute |
| `L` | Like / Unlike current track |
| `N` / `P` | Next / Previous track |
| `Ctrl+K` or `/` | Focus Search |
| `?` | Open Settings |
| `Esc` | Close full player / close menus |
| `Mouse Back / Forward` (`Alt+←/→`) | Navigate app history (tabs, pages, full player) |

---

## Coming Soon

- [ ] **Linux & macOS support** (cross-platform media keys & tray integration)
- [ ] **Auto-play mood filters** (`All` / `Familiar` / `Popular` / `Discover`) inside Up Next
- [ ] **Custom keyboard shortcut remapping**
- [ ] **Audio normalization options**
- [ ] **Hardware acceleration toggle**
- [ ] **Pre-built signed Windows installer releases** (`.msi` / `.exe` via GitHub Releases)
- [ ] **Theme presets** (pure AMOLED black, accent intensity slider)

---

## Architecture

```mermaid
flowchart LR
    UI["Main UI (React 19 + Tailwind v4)"]
    Widget["Taskbar Bar & Flyout"]
    Rust["Tauri v2 Backend (Rust)"]
    YTM["Isolated ytm WebView2 (music.youtube.com)"]
    Lock["Lock Screen Widget (MSIX)"]

    UI <-->|"Tauri IPC"| Rust
    Widget <-->|"Tauri IPC"| Rust
    Rust <-->|"eval + scoped ytm-bridge"| YTM
    Rust -->|"Named Pipe / State"| Lock
    Rust -.->|"Optional, local"| Discord["Discord desktop app"]
```

---

## Getting Started

### Prerequisites
- **Windows 10/11** (WebView2 Runtime installed)
- **Node.js 20+** and **npm / yarn**
- **Rust (stable)** via `rustup`. `rust-toolchain.toml` selects `stable-x86_64-pc-windows-gnu`.
- **MinGW-w64** ([WinLibs](https://winlibs.com/)) extracted to `C:\mingw64`, which provides `dlltool.exe` and `windres.exe`.

### Local build config
Create `.cargo/config.toml` in the project root. It is git-ignored because it is specific to your PC:

```toml
[target.x86_64-pc-windows-gnu]
rustflags = ["-Cdlltool=C:/mingw64/bin/dlltool.exe"]

# Optional: only needed for Discord Rich Presence
[env]
BETTERYTM_DISCORD_APP_ID = "your-discord-application-id"
```

For Discord, create an application in the [Discord Developer Portal](https://discord.com/developers/applications), copy its **Application ID**, and upload a Rich Presence art asset named `icon`. Never put a Client Secret or Bot Token here. Without an ID the app builds normally and the Discord switch does nothing.

### Development
```bash
npm install
npm start
```

### Production Build
App only (`src-tauri/target/release/`):
```bash
npx tauri build --no-bundle
```

App plus unsigned installers (`src-tauri/target/release/bundle/`):
```bash
npx tauri build --bundles nsis,msi
```

Locally signed installers (`installer-out/`, needs `signtool.exe` from the Windows SDK):
```powershell
.\scripts\build-signed-installer.ps1
```
> **Note:** Unsigned or self-signed builds may trigger a Windows SmartScreen prompt on first launch. `-TrustCert` adds the generated certificate to your user's trusted roots, so use it only on your own PC.

### Optional: Lock Screen Small Widget (Windows 11)
```powershell
.\src-tauri\lockscreen-widget\build-msix.ps1 -Sign
```
Trust the generated certificate and install the `.msix` package with `Add-AppxPackage`, then pin **BetterYTM Now Playing** in Widgets / Lock Screen settings.

---

## Project Structure

```text
betterytm/
├── public/                 # Bundled static app icon
├── scripts/                # Local installer build & signing script
├── src/
│   ├── components/         # Views, modals, context menus, transport bar, widgets
│   ├── hooks/              # Keyboard shortcuts & custom hooks
│   ├── services/           # Tauri IPC bridge & LRCLIB synced lyrics client
│   ├── theme/              # Dynamic Material 3 artwork color extractor
│   ├── types/              # Shared TypeScript interfaces
│   ├── utils/              # Innertube response parsers & formatters
│   └── App.tsx             # Main app state, history, queue & morphing player
└── src-tauri/
    ├── capabilities/       # Scoped Tauri v2 ACLs (default & ytm-bridge)
    ├── lockscreen-widget/  # Windows 11 Lock Screen Widget companion (MSIX)
    └── src/
        ├── discord_presence.rs # Optional Discord Rich Presence
        ├── lib.rs          # Tauri bootstrap, IPC commands & window management
        ├── media_keys.rs   # Global 4-key hardware media lock
        ├── state.rs        # Shared AppState & DTO structs
        ├── taskbar.rs      # ITaskbarList3 buttons, progress & tooltips
        ├── taskbar_dock.rs # Inline Windows 11 taskbar docking & hover flyout
        ├── webview_memory.rs   # Low-memory mode for hidden windows
        └── ytm_bridge.js   # Scoped bridge injected into music.youtube.com
```

---

## What BetterYTM Intentionally Won't Add

To keep this project respectful of creators, artists, and YouTube's Terms of Service — and sustainable as an open-source repository — BetterYTM **deliberately excludes**:

- **No offline audio/video downloading:** Extracting or saving copyrighted media streams bypasses rights protections, breaks constantly, and puts both users and maintainers at risk.
- **No DRM bypass or Premium feature spoofing:** Playback runs strictly through YouTube Music's real authenticated web engine using your own account entitlements.
- **No built-in ad stripping:** If you have YouTube Premium, you get ad-free playback automatically; if not, BetterYTM won't tamper with ad delivery.
- **No third-party credential handling or telemetry:** You sign in directly on Google's official login page inside an isolated local WebView2 profile (`ytm-profile`). Nothing is ever sent to any external BetterYTM server.

Focus stays strictly on **better UX, performance, queue reliability, synced lyrics, and native OS integration**.

---

## Disclaimer & Privacy

- **Unofficial Client:** BetterYTM is an independent, open-source project built purely for better desktop features and native Windows integration. It is **not affiliated with, endorsed by, or sponsored by Google or YouTube**. YouTube Music is a trademark of Google LLC.
- **No DRM Bypass / No Downloads:** BetterYTM streams audio strictly through the official authenticated `https://music.youtube.com` engine. It does **not** bypass DRM, strip ads, unlock paid features, or download copyrighted media.
- **Conservative Requests & Account Notice:** Background Library syncing is rate-limited to once every 3 minutes only while the window is visible and signed in (and skipped if recently refreshed). Because BetterYTM is an unofficial client, you use it at your own discretion; YouTube's internal web endpoints may change without notice.
- **Privacy First:** All authentication cookies and playback sessions stay strictly inside your local WebView2 profile directory (`ytm-profile`). BetterYTM collects **no telemetry or analytics**. Lyrics lookups send track metadata to `LRCLIB`, only while the full player is open. If you turn on Discord Rich Presence, the current song is shared with Discord and is visible to people who can see your profile.

---

## License

Released under the [MIT License](LICENSE).
