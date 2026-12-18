# Handover

All work is recorded in `docs/HANDOVER.md`, `docs/LEGACY.md`, and `docs/ISSUES.md` at the end of each task.

## Done
- **Phase 1 (Core Engine & IPC Bridge):** Tauri v2 + React 19 + TypeScript + Vite + Tailwind CSS v4 scaffold, isolated `main-profile` / `ytm-profile` / `widget-profile` data directories, hidden `ytm` WebView2 with desktop Chrome User-Agent override, `ytm_bridge.js` pre-parse fetch/mediaSession/`<video>` interceptor with `SAPISIDHASH` replay, and scoped `ytm-bridge` remote capability.
- **Phase 2 (Material 3 Expressive Main UI):** `SchemeExpressive` (`2025`) dynamic palette from 64x64 artwork quantization (`useDynamicTrackTheme`), local `.woff2` variable fonts, custom frameless `TitleBar`, `NavigationRail`, `ExpressivePlayButton` (capsule-to-squircle spring morph), `WavyProgressBar`, `NowPlayingView` (Up Next queue + synced/plain lyrics), `SearchView`, `BrowseView` (Home & Library), and `MiniTransportBar`.
- **Phase 3 (Taskbar Widget & Media Key Lock):**
  - Added frameless transparent always-on-top `widget` window (`skipTaskbar: true`, `widget-profile`, `--disable-features=HardwareMediaKeyHandling`), routed via `index.html?window=widget` to `WidgetMiniPlayer` supporting Tray Popover and Docked Floating Pill modes.
  - Added `tauri-plugin-positioner` (`tray-icon` feature) and System Tray (`TrayIconBuilder`).
  - Replaced `tauri-plugin-taskbar` (which failed GNU `ld` DLL export ordinal limit) with native `src-tauri/src/taskbar.rs` (`ITaskbarList3` COM via `windows` 0.62) + generated 32x32 `.ico` icons in `src-tauri/icons/taskbar/`.
  - Added `tauri-plugin-global-shortcut` for `MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`.
- **GNU Toolchain & Build Verification:** Installed `stable-x86_64-pc-windows-gnu` and `BrechtSanders.WinLibs.POSIX.UCRT`, pinned `rust-toolchain.toml`, added WinLibs `mingw64/bin` lookup in `src-tauri/build.rs`, and added `"start": "tauri dev"` to `package.json`. Verified both `cargo check`, `cargo build`, and `npm run build` pass with exit code 0.

## Left
- Live desktop runtime verification (`yarn start`) of Phases 1–3.
- Phase 4 (Optional): Windows 11 Lock Screen Companion (`AdaptiveCard` v1.6 via Windows App SDK).

## Next Steps
1. Run `yarn start` in a terminal to launch BetterYTM desktop windows.
2. Exercise Google sign-in, Widevine playback, tray popover, floating pill, `ITaskbarList3` hover buttons, and hardware media keys.
3. Decide whether to proceed with Phase 4 (Windows 11 Lock Screen Companion).

## Key File Paths
- Toolchain & scripts: `rust-toolchain.toml`, `package.json`
- Specification: `youtube_music_desktop_client_specification.md`
- Frontend: `src/main.tsx`, `src/App.tsx`, `src/components/WidgetMiniPlayer.tsx`, `src/components/TitleBar.tsx`, `src/components/NowPlayingView.tsx`, `src/components/WavyProgressBar.tsx`, `src/components/ExpressivePlayButton.tsx`, `src/theme/useDynamicTrackTheme.ts`, `src/services/ytmBridge.ts`
- Tauri backend: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/capabilities/ytm-bridge.json`, `src-tauri/src/lib.rs`, `src-tauri/src/state.rs`, `src-tauri/src/taskbar.rs`, `src-tauri/src/ytm_bridge.js`, `src-tauri/icons/taskbar/`
