import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import WidgetMiniPlayer from "./components/WidgetMiniPlayer";
import "./index.css";

const windowParam = new URLSearchParams(window.location.search).get("window");
const isWidgetWindow = windowParam === "widget";

if (isWidgetWindow) {
  document.documentElement.classList.add("widget-window");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isWidgetWindow ? <WidgetMiniPlayer /> : <App />}
  </React.StrictMode>
);
