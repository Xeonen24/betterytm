# Open Issues

1. **Desktop Runtime Verification Pending (Sections 4 & 5)**
   - Restart `yarn start` and exercise:
     - **Section 4 (Audio Isolation):** Open **Audio Lock** in the title bar, confirm all 4 hardware media keys (`Play/Pause`, `Next`, `Previous`, `Stop`) report `Locked`, test Toggle/Re-Lock, test hardware keys while BetterYTM is minimized or while playing audio in a browser/WebView2 game, and confirm UI windows never register separate Windows SMTC sessions.
     - **Section 5 (Inline Taskbar Bar & Hover Flyout):** Confirm the inline `taskbar-bar` aligns left of `^`, hides on fullscreen/auto-hide, and opens the hover `flyout` card cleanly.
     - **Section 5 (Lock Screen Small Widget MSIX):** Run `.\src-tauri\lockscreen-widget\build-msix.ps1 -Sign`, trust `CN=BetterYTM` cert, `Add-AppxPackage`, and pin **BetterYTM Now Playing** on Widgets Board & Lock Screen settings.
