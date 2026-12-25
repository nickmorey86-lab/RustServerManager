import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { ModalError } from "./components/notificationsModal/errorModal";
import { ModalSave } from "./components/notificationsModal/saveModal";
import { Sidebar } from "./components/sidebar/sidebar";
import { ServerInfo } from "./pages/serverinfo/serverInfo";
import { Dashboard } from "./pages/dashboard/dashboard";
import { Players } from "./pages/playeradmin/players";
import { Console } from "./pages/console/console";
import { Settings } from "./pages/settings/settings";
import { Carbon } from "./pages/carbonmod/carbon";
import { OxideInstaller } from "./pages/oxideinstaller/oxideinstaller";
import { PluginManager } from "./pages/pluginmanager/pluginManager";
import { ServerInstaller } from "./pages/serverinstaller/serverInstaller";
import type { Server } from "./types";
import type { ServerProcessStatus } from "./global";

export default function App() {
  const [servers, setServers] = useState<Server[]>([
    {
      id: 1,
      name: "Main Rust Server",
      description: "The primary production Rust server instance.",
      status: "offline"
    }
  ]);

  const [processStatus, setProcessStatus] =
    useState<ServerProcessStatus | null>(null);

  const [processBusy, setProcessBusy] = useState(false);

  const [activePage, setActivePage] = useState("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const showServerError = useCallback((message: string) => {
    setErrorMessage(message);
  }, []);


  useEffect(() => {

    let active = true;

    const update = (status: ServerProcessStatus) => {

      if (!active) return;

      setProcessStatus(status);

      setServers(previous =>
        previous.map(server =>
          server.id === 1
            ? {
              ...server,
              status:
                status.state === "running"
                  ? "online"
                  : "offline"
            }
            : server
        )
      );
    };

    const unsubscribe =
      window.serverProcess.onStatusChange(update);

    window.serverProcess.getStatus()
      .then(update)
      .catch(error => {
        if (active) {
          setErrorMessage(String(error));
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };

  }, []);

  async function handleServerAction(
    action: "start" | "stop" | "restart"
  ) {

    if (processBusy) return;

    setProcessBusy(true);

    try {

      const result =
        await window.serverProcess[action]();

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setProcessStatus(result.status);

    } catch (error) {

      setErrorMessage(
        error instanceof Error
          ? error.message
          : String(error)
      );

    } finally {

      setProcessBusy(false);

    }
  }


  return (
    <div className="app-root">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      <div className="main-content">

        <div key={activePage} className="page-wrapper">
          {activePage === "servers" && (
            <ServerInfo
              servers={servers}
              onStartServer={() => void handleServerAction("start")}
              onStopServer={() => void handleServerAction("stop")}
              onRestartServer={() => void handleServerAction("restart")}
              processStatus={processStatus}
              processBusy={processBusy}
              showError={showServerError}
              showSave={(message) => setSaveMessage(message)}
            />
          )}

          {activePage === "dashboard" && (
            <Dashboard
              processStatus={processStatus}
              processBusy={processBusy}
              onStartServer={() => void handleServerAction("start")}
              onStopServer={() => void handleServerAction("stop")}
              onRestartServer={() => void handleServerAction("restart")}
            />
          )}
          {activePage === "players" && <Players />}
          {activePage === "carbon" && <Carbon />}
          {activePage === "oxideinstaller" && <OxideInstaller />}
          {activePage === "pluginmanager" && <PluginManager />}
          {activePage === "serverinstaller" && <ServerInstaller />}
          {activePage === "console" && (
            <Console
              servers={servers}
              onStartServer={() => void handleServerAction("start")}
              onStopServer={() => void handleServerAction("stop")}
              onRestartServer={() => void handleServerAction("restart")}
              processStatus={processStatus}
              processBusy={processBusy}
            />
          )}
          {activePage === "settings" && <Settings />}
        </div>

      </div>

      {errorMessage && createPortal(
        <ModalError
          title="Server Info Error"
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />,
        document.body
      )}

      {saveMessage && createPortal(
        <ModalSave
          title="Server Info"
          message={saveMessage}
          onClose={() => setSaveMessage(null)}
        />,
        document.body
      )}

    </div>
  );
}




