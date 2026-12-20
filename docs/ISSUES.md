# Open Issues

1. **Desktop Runtime Verification Pending (Inline Taskbar Bar & Lock Screen Widget)**
   - Restart `yarn start` and verify the inline `taskbar-bar` aligns cleanly to the left of `^` on Windows 11, hides during fullscreen/auto-hide, and opens the hover `flyout` card smoothly (volume slider, wavy seek bar, transport controls, like/dislike, Up Next jump).
   - Windows 11 Lock Screen Small Widget MSIX registration (`.\src-tauri\lockscreen-widget\build-msix.ps1 -Sign`, trust `CN=BetterYTM` cert, `Add-AppxPackage`, pin **BetterYTM Now Playing** in Widgets Board & Lock Screen settings) remains to be exercised interactively on desktop.
