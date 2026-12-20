# Handover

All work is recorded in `docs/HANDOVER.md`, `docs/LEGACY.md`, and `docs/ISSUES.md` at the end of each task.

## Done
- **Phase 1 (Core Engine & IPC Bridge):** Tauri v2 + React 19 + TypeScript + Vite + Tailwind CSS v4 scaffold, isolated `main-profile` / `ytm-profile` / `widget-profile` data directories, hidden `ytm` WebView2 with desktop Chrome User-Agent override, `ytm_bridge.js` pre-parse fetch/mediaSession/`<video>` interceptor with `SAPISIDHASH` replay, and scoped `ytm-bridge` remote capability.
- **Phase 2 (Material 3 Expressive Main UI):** `SchemeExpressive` (`2025`) dynamic palette from 64x64 artwork quantization (`useDynamicTrackTheme`), local `.woff2` variable fonts, custom frameless `TitleBar`, `NavigationRail`, `ExpressivePlayButton`, `WavyProgressBar`, `NowPlayingView` (Up Next queue + synced/plain lyrics), `SearchView`, `BrowseView`, and `MiniTransportBar`.
- **Phase 3 (Taskbar Widget & Media Key Lock):** Frameless transparent always-on-top `widget` window (`WidgetMiniPlayer`), `tauri-plugin-positioner` + System Tray, native `ITaskbarList3` COM hover buttons, and `tauri-plugin-global-shortcut` media keys.
- **Section 5 / Phase 4 (Windows Taskbar & Lock Screen Integration):**
  - Hardened `src-tauri/src/taskbar.rs` (Explorer-restart state persistence, disabled Prev/Next icons when idle, `SetThumbnailTooltip`, `SetProgressState`/`SetProgressValue`, dev icon fallback), live tray tooltip (`lib.rs`), and SMTC `playbackState` sync (`ytm_bridge.js`).
  - Added Tauri-to-companion IPC bridge (`src-tauri/src/lockscreen.rs`) + pure-Rust Windows 11 Lock Screen Small Widget companion (`src-tauri/lockscreen-widget/` with `IWidgetProvider`, `AdaptiveCard` v1.6, MSIX `Package.appxmanifest`, `build-msix.ps1`).
  - **Inline Windows 11 Taskbar Mini-Bar + Hover Flyout:**
    - Added `src-tauri/src/taskbar_dock.rs` and transparent `taskbar-bar` window (`index.html?window=taskbar`, `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`) anchored inside `Shell_TrayWnd` right to the left of `TrayNotifyWnd` (`^`), DPI-aware, fullscreen/auto-hide aware, toggleable via tray menu (`Toggle Taskbar Bar`).
    - Added `src/components/TaskbarMiniBar.tsx` (28px art + playing pulse, title/artist, micro Prev/Play-Pause/Next, hover trigger).
    - Upgraded `src/components/WidgetMiniPlayer.tsx` with `flyout` mode hovering directly above `taskbar-bar`: 68px squircle art, title/artist/album + animated playing bars, `WavyProgressBar` seek, Shuffle / Prev / Expressive Play-Pause / Next / Repeat, Volume slider + Mute + %, Like/Dislike, and clickable **Up Next** track preview from `innertubeCache.next`.
- **Build Verification:** Verified `cargo test` (lockscreen-widget), `build-msix.ps1`, `cargo build` (Tauri), and `npm run build` (`tsc && vite build`) all exit 0.

## Left
- Interactive desktop verification of the inline taskbar bar, hover flyout, and optional Lock Screen Small Widget MSIX install.

## Next Steps
1. Restart `yarn start` (so new `taskbar-bar` window and Rust backend load) and verify the inline taskbar bar sits to the left of `^` and opens the rich hover flyout on mouseover.
2. Optionally sign/trust/install `BetterYTM.LockScreenWidget.msix` and pin **BetterYTM Now Playing** on Widgets Board and Lock Screen.

## Key File Paths
- Toolchain & scripts: `rust-toolchain.toml`, `package.json`, `.gitignore`
- Frontend: `src/main.tsx`, `src/App.tsx`, `src/components/TaskbarMiniBar.tsx`, `src/components/WidgetMiniPlayer.tsx`, `src/components/TitleBar.tsx`, `src/components/NowPlayingView.tsx`, `src/components/WavyProgressBar.tsx`, `src/components/ExpressivePlayButton.tsx`, `src/theme/useDynamicTrackTheme.ts`, `src/services/ytmBridge.ts`
- Tauri backend: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`, `src-tauri/src/state.rs`, `src-tauri/src/taskbar.rs`, `src-tauri/src/taskbar_dock.rs`, `src-tauri/src/lockscreen.rs`, `src-tauri/src/ytm_bridge.js`
- Lock Screen Companion: `src-tauri/lockscreen-widget/Cargo.toml`, `src-tauri/lockscreen-widget/src/main.rs`, `src-tauri/lockscreen-widget/src/widgets_abi.rs`, `src-tauri/lockscreen-widget/src/cards.rs`, `src-tauri/lockscreen-widget/src/ipc.rs`, `src-tauri/lockscreen-widget/msix/Package.appxmanifest`, `src-tauri/lockscreen-widget/build-msix.ps1`
