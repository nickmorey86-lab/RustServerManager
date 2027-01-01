import "./sidebar.css";
import { useTheme } from "../../pages/settings/settingsTabs/themes/themeContext";
import type { FrameworkType } from "../../pages/frameworkInstaller/frameworkInstaller";

interface SidebarProps {
  collapsed: boolean;
  activePage: string;
  installedFramework: FrameworkType;
  onNavigate: (page: string) => void;
  onToggleCollapse: () => void;
}

function themeVar(name: string) {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value.length > 0 ? value : undefined;
}


export function Sidebar({
  collapsed,
  activePage,
  installedFramework,
  onNavigate,
  onToggleCollapse
}: SidebarProps) {
  const { activeTheme } = useTheme();

  // -------------------------------------------------------
  // DYNAMIC FRAMEWORK NAVIGATION
  // -------------------------------------------------------

  const frameworkLabel =
    installedFramework === "carbon"
      ? "Carbon"
      : installedFramework === "umod"
        ? "uMod/Oxide"
        : "Framework";

  const frameworkIconKey =
    installedFramework === "carbon"
      ? "carbon"
      : installedFramework === "umod"
        ? "oxide"
        : "framework";

  // Fallback theme object to avoid crashes before load
  const theme = activeTheme ?? {
    name: "",
    logo: null,
    icons: {
      dashboard: null,
      servers: null,
      players: null,
      framework: null,
      carbon: null,
      oxide: null,
      autowipe: null,
      pluginmanager: null,
      serverinstaller: null,
      console: null,
      settings: null
    }
  };

  const icons: {
    dashboard: string | null;
    servers: string | null;
    players: string | null;
    carbon: string | null;
    oxide: string | null;
    framework: string | null;
    autowipe: string | null;
    pluginmanager: string | null;
    serverinstaller: string | null;
    console: string | null;
    settings: string | null;
  } = theme.icons ?? {
    dashboard: null,
    servers: null,
    players: null,
    carbon: null,
    oxide: null,
    pluginmanager: null,
    serverinstaller: null,
    console: null,
    settings: null
  };


  return (
    <aside className={collapsed ? "sidebar collapsed" : "sidebar"}>
      <div className="sidebar-header">
        <div className="sidebar-title">Rust Server Manager</div>

        {theme.logo && (
          <img
            src={themeVar("--theme-logo")}
            alt={theme.name}
            className="sidebar-logo"
          />

        )}
      </div>

      <nav className="sidebar-nav">
        <button
          type="button"
          className={`btn btn-nav ${activePage === "dashboard" ? "active" : ""}`}
          onClick={() => onNavigate("dashboard")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Dashboard</span>
            {icons.dashboard && (
              <img
                src={themeVar("--theme-icons-dashboard")}
                className="sidebar-icon"
                alt=""
              />

            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "servers" ? "active" : ""}`}
          onClick={() => onNavigate("servers")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Server Info</span>
            {icons.servers && (
              <img
                src={themeVar("--theme-icons-servers")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "players" ? "active" : ""}`}
          onClick={() => onNavigate("players")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Player Admin</span>
            {icons.players && (
              <img
                src={themeVar("--theme-icons-players")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "framework" ? "active" : ""}`}
          onClick={() => onNavigate("framework")}
        >
          <div className="sidebar-item-inner">
            <span className="label">{frameworkLabel}</span>
            {icons[frameworkIconKey] && (
              <img
                src={themeVar(`--theme-icons-${frameworkIconKey}`)}
                className="sidebar-icon"
                alt=""
              />
            )}

          </div>
        </button>


        <button
          type="button"
          className={`btn btn-nav ${activePage === "autowipe" ? "active" : ""}`}
          onClick={() => onNavigate("autowipe")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Auto Wipe</span>
            {icons.autowipe && (
              <img
                src={themeVar("--theme-icons-autowipe")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "serverinstaller" ? "active" : ""}`}
          onClick={() => onNavigate("serverinstaller")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Server Installer</span>
            {icons.serverinstaller && (
              <img
                src={themeVar("--theme-icons-serverinstaller")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "pluginmanager" ? "active" : ""}`}
          onClick={() => onNavigate("pluginmanager")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Plugin Manager</span>
            {icons.pluginmanager && (
              <img
                src={themeVar("--theme-icons-pluginmanager")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "console" ? "active" : ""}`}
          onClick={() => onNavigate("console")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Console</span>
            {icons.console && (
              <img
                src={themeVar("--theme-icons-console")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>

        <button
          type="button"
          className={`btn btn-nav ${activePage === "settings" ? "active" : ""}`}
          onClick={() => onNavigate("settings")}
        >
          <div className="sidebar-item-inner">
            <span className="label">Settings</span>
            {icons.settings && (
              <img
                src={themeVar("--theme-icons-settings")}
                className="sidebar-icon"
                alt=""
              />
            )}
          </div>
        </button>
      </nav>

      <button type="button" className="btn btn-collapse" onClick={onToggleCollapse}>
        <span>→</span>
      </button>
    </aside>
  );
}
