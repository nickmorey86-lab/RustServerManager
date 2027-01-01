import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { ModalError } from "./components/notificationsModal/errorModal";
import { ModalSave } from "./components/notificationsModal/saveModal";
import { Sidebar } from "./components/sidebar/sidebar";
import { ServerInfo } from "./pages/serverinfo/serverInfo";
import { Dashboard } from "./pages/dashboard/dashboard";
import { Players } from "./pages/playeradmin/players";
import { Console } from "./pages/console/console";
import { Settings } from "./pages/settings/settings";
import { FrameworkInstaller } from "./pages/frameworkInstaller/frameworkInstaller";
import { AutoWipe } from "./pages/autoWipe/autoWipe";
import { PluginManager } from "./pages/pluginmanager/pluginManager";
import { ServerInstaller } from "./pages/serverinstaller/serverInstaller";
import type { Server } from "./types";
import type { ServerProcessStatus } from "./global";
import type { FrameworkType } from "./pages/frameworkInstaller/frameworkInstaller";

export default function App() {

  const [installedFramework, setInstalledFramework] =
    useState<FrameworkType>("vanilla");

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


  type PageTransition = "idle" | "exiting" | "entering";

  const [activePage, setActivePage] =
    useState("dashboard");

  const [displayedPage, setDisplayedPage] =
    useState("dashboard");

  const [pageTransition, setPageTransition] =
    useState<PageTransition>("idle");

  const pageAnimationTimer =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const pendingPage =
    useRef<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] =
    useState(false);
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

  // -------------------------------------------------------
  // APPLICATION FRAMEWORK STATUS
  // -------------------------------------------------------

  useEffect(() => {

    let active = true;

    const refreshFramework = async () => {

      try {

        const status =
          await window.frameworkManager.getStatus();

        if (active) {
          setInstalledFramework(status.framework);
        }

      } catch (error) {

        console.warn(
          "[RSM] Framework status unavailable:",
          error
        );

        if (active) {
          setInstalledFramework("missing");
        }

      }

    };

    const handleFrameworkChanged = (event: Event) => {

      const frameworkEvent =
        event as CustomEvent<{
          framework: FrameworkType;
        }>;

      if (active && frameworkEvent.detail) {
        setInstalledFramework(
          frameworkEvent.detail.framework
        );
      }

    };

    void refreshFramework();

    window.addEventListener(
      "rsm:framework-changed",
      handleFrameworkChanged
    );

    return () => {

      active = false;

      window.removeEventListener(
        "rsm:framework-changed",
        handleFrameworkChanged
      );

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

  const renderPage = (page: string) => {

    switch (page) {

      case "servers":
        return (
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
        );

      case "dashboard":
        return (
          <Dashboard
            processStatus={processStatus}
            processBusy={processBusy}
            onStartServer={() => void handleServerAction("start")}
            onStopServer={() => void handleServerAction("stop")}
            onRestartServer={() => void handleServerAction("restart")}
          />
        );

      case "players":
        return <Players />;

      case "framework":
        return <FrameworkInstaller />;

      case "autowipe":
        return <AutoWipe />;

      case "pluginmanager":
        return <PluginManager />;

      case "serverinstaller":
        return <ServerInstaller />;

      case "console":
        return (
          <Console
            servers={servers}
            onStartServer={() => void handleServerAction("start")}
            onStopServer={() => void handleServerAction("stop")}
            onRestartServer={() => void handleServerAction("restart")}
            processStatus={processStatus}
            processBusy={processBusy}
          />
        );

      case "settings":
        return <Settings />;

      default:
        return null;
    }
  };

  const handleNavigate = (page: string) => {

    if (
      page === activePage &&
      pageTransition === "idle"
    ) {
      return;
    }

    // Record the latest requested destination.

    pendingPage.current = page;
    setActivePage(page);

    // If already transitioning, don't restart it.

    if (pageTransition !== "idle") {
      return;
    }

    // Begin exiting the current page.

    setPageTransition("exiting");

    pageAnimationTimer.current = setTimeout(() => {

      const nextPage = pendingPage.current;

      if (!nextPage) {
        setPageTransition("idle");
        return;
      }

      // Replace the outgoing page only after
      // its exit animation has completed.

      setDisplayedPage(nextPage);

      // Begin the incoming page animation.

      setPageTransition("entering");

      pageAnimationTimer.current = setTimeout(() => {

        setPageTransition("idle");
        pendingPage.current = null;
        pageAnimationTimer.current = null;

      }, 400);

    }, 400);
  };

  useEffect(() => {

    return () => {

      if (pageAnimationTimer.current !== null) {
        clearTimeout(pageAnimationTimer.current);
      }

    };

  }, []);


  return (
    <div className="app-root">
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        installedFramework={installedFramework}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      <div className="main-content">

        <div className="main-page-transition">

          <div
            key={displayedPage}
            className={`page-wrapper page-${pageTransition}`}
          >
            {renderPage(displayedPage)}
          </div>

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




