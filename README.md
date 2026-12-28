<div align="center">

<img src="src-tauri/icons/128x128.png" width="96" height="96" alt="BetterYTM logo" />

# BetterYTM

**The YouTube Music desktop app Google never built — fast, native, Material 3 Expressive, zero telemetry.**

![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Rust](https://img.shields.io/badge/Rust-stable-000000?style=flat-square&logo=rust&logoColor=white)
![Platform](https://img.shields.io/badge/Platform-Windows-0078D4?style=flat-square&logo=windows&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)

</div>

BetterYTM runs the real YouTube Music engine in an isolated local WebView2 profile and wraps it in a snappy, artwork-themed **Material 3 Expressive** desktop experience with everything a browser tab can't do: instant global search, a floating karaoke lyrics bar, a 10-band equalizer, a live volume-independent spectrum visualizer, offline smart mixes, shareable lyric cards, command palette, custom global hotkeys, and native Windows taskbar controls — **with zero servers, zero telemetry, and zero extra requests to Google.**

| Home | Now Playing |
| :---: | :---: |
| ![Home](docs/screenshots/1.png) | ![Now Playing](docs/screenshots/2.png) |

## Why BetterYTM?

- **Quick Mini-Search Launcher (`Alt+Space`):** Spotlight-style floating Glass Command Deck with dynamic track theming, instant auto-search, live suggestions, Now Playing controls, Up Next queue, and **Offline Smart Mixes** — summon and play from anywhere without touching the main window.
- **Floating Karaoke Lyrics Overlay:** Always-on-top desktop lyric bar that stays cleanly above the taskbar with 5 styles (default **Karaoke Card** with smooth fill sweep & next-line preview), dynamic font sizing for long lines, click-through lock, and a subtle top-right hover unlock hotspot.
- **Shareable Lyric Cards:** Pick up to 6 lines and export crisp `1080×1350` PNG quote cards with BetterYTM branding — copy straight to clipboard or save.
- **Live Audio Visualizer (Volume-Independent):** Real-time 512-FFT, 24-band logarithmic Web Audio spectrum bars + ambient glow matching your song's dynamic palette — moves at full fidelity even at low volume.
- **10-Band Equalizer & Bass Boost:** Custom sliders, 9 built-in presets, and dedicated `85 Hz` bass boost (`0–10 dB`) processed locally via Web Audio.
- **Local Listening Stats & Offline Smart Mixes:** Total listening time, play counts, streaks, peak hour, 12-week activity heatmap, 24-hour chart, top tracks/artists, and auto-generated **100% Offline Smart Mixes** (*Heavy Rotation*, *Recent Offline Log*, *Forgotten Favorites*, *Longest Listens*) — **zero Google requests**.
- **Command Palette (`Ctrl+Shift+P`):** Fuzzy jump across navigation, playback, EQ presets, offline mixes, playlists, queue, Quick Launcher, lyrics overlay, lyric cards, and backup export.
- **Local Backup & Restore (One JSON File):** Export and restore all settings, pins, EQ presets, hotkeys, overlay settings, view modes, and listening stats locally — zero cloud accounts.
- **Playback Done Right:** Persistent Up Next queue that never scrambles when you click songs inside it, drag-and-drop queue & playlist reordering, `0.5x–2x` speed, sleep timer, and volume-independent Web Audio gain control.
- **Time-Synced Lyrics:** Powered by LRCLIB with click-to-seek lines, smooth auto-scroll, and clean unsynced fallback.
- **Full YouTube Music Browsing & Playlists:** Home, Explore, Search (with live suggestions & type filters), Library (with filters, sort, and playlist pinning), History, artist hero pages, Related tab, create/edit/delete playlists, and right-click/hover menus everywhere.
- **Built for Windows:** Inline taskbar mini-bar + hover flyout card, hardware media key lock with **Audio Lock** inspector, **11 rebindable custom global hotkeys**, system tray controls, track-change notifications, optional Discord Rich Presence, and an optional Windows 11 Lock Screen Small Widget.
- **Shared Lightweight UI Profile:** All 5 UI windows share a single WebView2 browser profile for lower RAM & process overhead while keeping the signed-in YouTube Music engine isolated in its own profile.

## Shortcuts

| Key | Action |
| :--- | :--- |
| `Alt+Space` | Quick Mini-Search Launcher (global, rebindable) |
| `Ctrl+Shift+P` | Command Palette |
| `Space` | Play / pause |
| `←` / `→` | Seek 5 seconds |
| `↑` / `↓` | Volume |
| `N` / `P` | Next / previous track |
| `M` / `L` | Mute / like |
| `Ctrl+K` or `/` | Search |
| `?` | Settings, custom global hotkeys & local backup |

*Global hotkeys for playback, volume, seek, like, mute, lyrics overlay, and Quick Search can all be customized in **Settings → Custom global hotkeys**.*

## Build

You need Windows 10/11 with WebView2, Node.js 20+, Rust via `rustup`, and [MinGW-w64](https://winlibs.com/) extracted to `C:\mingw64`.

1. Create `.cargo/config.toml` in the project root:

   ```toml
   [target.x86_64-pc-windows-gnu]
   rustflags = ["-Cdlltool=C:/mingw64/bin/dlltool.exe"]

   # Optional: only for Discord Rich Presence
   [env]
   BETTERYTM_DISCORD_APP_ID = "your-discord-application-id"
   ```

   For Discord, use the Application ID from the [Developer Portal](https://discord.com/developers/applications) and upload an art asset named `icon`. Never put a client secret or bot token here.

2. Run or build:

   ```bash
   npm install
   npm start                               # development
   npx tauri build --no-bundle             # app only: src-tauri/target/release/
   npx tauri build --bundles nsis,msi      # installers: src-tauri/target/release/bundle/
   ```

Installers are unsigned by default, so Windows may show a SmartScreen warning. To sign them locally, see `scripts/build-signed-installer.ps1`. The lock screen widget is built separately with `src-tauri/lockscreen-widget/build-msix.ps1 -Sign`.

## Privacy and limits

- You sign in directly on Google's own page. Cookies stay inside your isolated local `ytm-profile` WebView2 directory.
- No telemetry, no analytics server, no cloud storage. Listening stats, smart mixes, EQ presets, hotkeys, pins, and backups stay 100% on your PC.
- Lyrics lookups send track metadata to LRCLIB only when the full player or lyrics overlay is open. Discord Rich Presence is off by default; when enabled, it shares the active song on your Discord profile.
- BetterYTM will not download music, bypass DRM, unlock Premium features, or block ads.
- YouTube can change its site at any time and break things. Use at your own discretion.

BetterYTM is not affiliated with, endorsed by, or sponsored by Google or YouTube. YouTube Music is a trademark of Google LLC.

## License

[MIT](LICENSE)
