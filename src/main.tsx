import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import LyricsOverlayWindow from "./components/LyricsOverlayWindow";
import QuickLauncherWindow from "./components/QuickLauncherWindow";
import TaskbarMiniBar from "./components/TaskbarMiniBar";
import WidgetMiniPlayer from "./components/WidgetMiniPlayer";
import "./index.css";

const windowParam = new URLSearchParams(window.location.search).get("window");
const isWidgetWindow = windowParam === "widget";
const isTaskbarWindow = windowParam === "taskbar";
const isLyricsWindow = windowParam === "lyrics";
const isLauncherWindow = windowParam === "launcher";

if (isWidgetWindow || isTaskbarWindow || isLyricsWindow || isLauncherWindow) {
  document.documentElement.classList.add("widget-window");
}

// Block the native WebView2 browser menu while keeping text-input menus and custom React menus
document.addEventListener("contextmenu", (event) => {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
  ) {
    return;
  }
  event.preventDefault();
});

const renderRootView = (): React.ReactNode => {
  if (isLauncherWindow) {
    return <QuickLauncherWindow />;
  }
  if (isLyricsWindow) {
    return <LyricsOverlayWindow />;
  }
  if (isTaskbarWindow) {
    return <TaskbarMiniBar />;
  }
  if (isWidgetWindow) {
    return <WidgetMiniPlayer />;
  }
  return <App />;
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{renderRootView()}</React.StrictMode>
);
