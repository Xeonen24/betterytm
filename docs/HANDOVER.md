# Handover

All work is recorded in `docs/HANDOVER.md`, `docs/LEGACY.md`, and `docs/ISSUES.md` at the end of each task.

## Done
- **Phase 1 (Core Engine & IPC Bridge):** Tauri v2 + React 19 + TypeScript + Vite + Tailwind CSS v4 scaffold, isolated `main-profile` / `ytm-profile` / `widget-profile` data directories, hidden `ytm` WebView2 with desktop Chrome User-Agent override, `ytm_bridge.js` pre-parse fetch/mediaSession/`<video>` interceptor with `SAPISIDHASH` replay, and scoped `ytm-bridge` remote capability.
- **Phase 2 (Material 3 Expressive Main UI):** `SchemeExpressive` (`2025`) dynamic palette from 64x64 artwork quantization (`useDynamicTrackTheme`), local `.woff2` variable fonts, custom frameless `TitleBar`, `NavigationRail`, `ExpressivePlayButton`, `WavyProgressBar`, `NowPlayingView` (Up Next queue + synced/plain lyrics), `SearchView`, `BrowseView`, and `MiniTransportBar`.
- **Phase 3 (Taskbar Widget & Media Key Lock):** Frameless transparent always-on-top `widget` window (`WidgetMiniPlayer`), `tauri-plugin-positioner` + System Tray, native `ITaskbarList3` COM hover buttons, and `tauri-plugin-global-shortcut` media keys.
- **Section 4 (Audio Isolation & Media Control Pipeline):**
  - Enforced `ytm` webview caller validation on `ytm_report_state` and `ytm_report_innertube` (`src-tauri/src/lib.rs`) alongside `ytm-bridge` remote capability; UI windows ignore Windows GSMTC.
  - Added `src-tauri/src/media_keys.rs` hooking all 4 hardware keys (`MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`, `MediaStop` -> explicit `"pause"` in `ytm_bridge.js`) with per-key lock status, `media_keys_set_enabled` / `media_keys_rebind` commands, tray menu toggle (`Toggle Media Key Lock`), and clean unregister on exit.
  - Verified `--disable-features=HardwareMediaKeyHandling` SMTC suppression on `main`, `widget`, and `taskbar-bar`.
  - Added `src/components/AudioIsolationModal.tsx` and `TitleBar` **Audio Lock** button showing live IPC lock, per-key hook state + toggle/re-lock, non-engine SMTC suppression, and one-click copy for `chrome://flags/#hardware-media-key-handling` and `edge://flags/#hardware-media-key-handling`.
- **Section 5 (Windows Taskbar & Lock Screen Integration):**
  - Hardened `src-tauri/src/taskbar.rs` (Explorer-restart persistence, disabled Prev/Next icons, `SetThumbnailTooltip`, `SetProgressState`/`SetProgressValue`), live tray tooltip, and SMTC `playbackState` sync.
  - Added inline Windows 11 taskbar bar (`src-tauri/src/taskbar_dock.rs`, `TaskbarMiniBar.tsx`) docked left of `TrayNotifyWnd` (`^`) + hover `flyout` card in `WidgetMiniPlayer.tsx` (68px art, wavy scrubber, shuffle/repeat/transport, volume + mute + %, like/dislike, clickable Up Next preview).
  - Added Tauri IPC bridge (`src-tauri/src/lockscreen.rs`) + pure-Rust Windows 11 Lock Screen Small Widget companion (`src-tauri/lockscreen-widget/` with `IWidgetProvider`, `AdaptiveCard` v1.6, MSIX `Package.appxmanifest`, `build-msix.ps1`).
- **Build Verification:** Verified `cargo test` (lockscreen-widget), `build-msix.ps1`, `cargo build` (Tauri), and `npm run build` (`tsc && vite build`, 2748 modules) all exit 0.

## Left
- Interactive desktop runtime verification of Section 4 (4-key hardware lock + conflict/re-lock + browser game isolation), inline taskbar bar + hover flyout, and optional Lock Screen Small Widget MSIX install.

## Next Steps
1. Restart `yarn start` and click **Audio Lock** in the title bar to verify all 4 hardware media keys (`Play/Pause`, `Next`, `Previous`, `Stop`) report `Locked`, and test keys while unfocused or playing a browser/WebView2 game.
2. Verify the inline taskbar bar left of `^` and its hover flyout card.
3. Optionally sign/trust/install `BetterYTM.LockScreenWidget.msix` for the Windows 11 Lock Screen Small Widget.

## Key File Paths
- Toolchain & scripts: `rust-toolchain.toml`, `package.json`, `.gitignore`
- Frontend: `src/main.tsx`, `src/App.tsx`, `src/components/TitleBar.tsx`, `src/components/AudioIsolationModal.tsx`, `src/components/TaskbarMiniBar.tsx`, `src/components/WidgetMiniPlayer.tsx`, `src/components/NowPlayingView.tsx`, `src/services/ytmBridge.ts`, `src/types/player.ts`
- Tauri backend: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/capabilities/ytm-bridge.json`, `src-tauri/src/lib.rs`, `src-tauri/src/state.rs`, `src-tauri/src/media_keys.rs`, `src-tauri/src/taskbar.rs`, `src-tauri/src/taskbar_dock.rs`, `src-tauri/src/lockscreen.rs`, `src-tauri/src/ytm_bridge.js`
- Lock Screen Companion: `src-tauri/lockscreen-widget/Cargo.toml`, `src-tauri/lockscreen-widget/src/main.rs`, `src-tauri/lockscreen-widget/src/widgets_abi.rs`, `src-tauri/lockscreen-widget/src/cards.rs`, `src-tauri/lockscreen-widget/src/ipc.rs`, `src-tauri/lockscreen-widget/msix/Package.appxmanifest`, `src-tauri/lockscreen-widget/build-msix.ps1`
