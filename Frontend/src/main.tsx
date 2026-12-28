import App from "./app";
import ReactDOM from "react-dom/client";
import React from "react";
import "./styles/index.css";
import "./styles/app.css";
import "./styles/core/navigationBars.css";
import "./styles/core/wrappers.css";
import "./styles/core/containers.css"
import "./styles/core/tabs.css";
import "./styles/core/scrollbars.css";
import "./styles/core/buttons.css";
import "./styles/core/layout.css";
import "./styles/core/forms.css";
import "./styles/core/notifications.css";
import "./styles/core/animations.css";
import "./styles/core/modals.css"


import { ThemeProvider } from "./pages/settings/settingsTabs/themes/themeContext";



ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>
);
