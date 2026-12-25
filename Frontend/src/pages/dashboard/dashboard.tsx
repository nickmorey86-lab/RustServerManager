import "./dashboard.css";
import { useEffect, useState } from "react";
import type { ServerProcessStatus } from "../../global";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface DashboardStat {
  id: string;
  label: string;
  value: string;
  detail: string;
}

interface DashboardProps {
  processStatus: ServerProcessStatus | null;
  processBusy: boolean;

  onStartServer: () => void;
  onStopServer: () => void;
  onRestartServer: () => void;
}

// -------------------------------------------------------
// DASHBOARD STATISTICS
// -------------------------------------------------------

type DashboardStatistics =
  Awaited<ReturnType<typeof window.serverConsole.getStatistics>>;


// -------------------------------------------------------
// FORMAT SERVER UPTIME
// -------------------------------------------------------

function formatUptime(seconds: number): string {

  if (!Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const total = Math.floor(seconds);

  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${minutes}m`;
  }

  return `${total}s`;
}


// -------------------------------------------------------
// FORMAT IN-GAME TIME
// -------------------------------------------------------

function formatGameTime(value: string): string {

  const match = value.match(
    /\b(\d{1,2}):(\d{2}):\d{2}\b/
  );

  if (!match) {
    return "—";
  }

  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

// -------------------------------------------------------
// DASHBOARD COMPONENT
// -------------------------------------------------------

export function Dashboard({
  processStatus,
  processBusy,
  onStartServer,
  onStopServer,
  onRestartServer
}: DashboardProps) {

  const state = processStatus?.state ?? "stopped";

  const isStopped =
    state === "stopped" ||
    state === "failed";

  const isRunning = state === "running";

  const canStart =
    isStopped &&
    !processBusy &&
    processStatus !== null;

  // -------------------------------------------------------
  // LIVE SERVER STATISTICS
  // -------------------------------------------------------

  const [statistics, setStatistics] =
    useState<DashboardStatistics>(null);

  // -------------------------------------------------------
  // CONFIGURED SERVER NAME
  // -------------------------------------------------------

  const [configuredServerName, setConfiguredServerName] =
    useState<string>("");

  // -------------------------------------------------------
  // LOAD CONFIGURED SERVER NAME
  // -------------------------------------------------------

  useEffect(() => {

    let active = true;

    const loadServerName = async () => {

      try {

        const response = await window.serverInfo.load();

        if (!active) return;

        if (!response.success) {

          console.warn(
            "[RSM Dashboard] Could not load server name:",
            response.error
          );

          return;
        }

        setConfiguredServerName(
          response.serv.serverName?.trim() ?? ""
        );

      } catch (error) {

        console.warn(
          "[RSM Dashboard] Failed to load server name:",
          error
        );
      }
    };

    void loadServerName();

    return () => {
      active = false;
    };

  }, []);

  // -------------------------------------------------------
  // REFRESH SERVER STATISTICS
  // -------------------------------------------------------

  useEffect(() => {

    let active = true;
    let requestInProgress = false;

    const refreshStatistics = async () => {

      if (requestInProgress) {
        return;
      }

      requestInProgress = true;

      try {

        const result =
          await window.serverConsole.getStatistics();

        if (active) {
          setStatistics(result);
        }

      } catch (error) {

        console.warn(
          "[RSM Dashboard] Statistics unavailable:",
          error
        );

        if (active) {
          setStatistics(null);
        }

      } finally {

        requestInProgress = false;
      }
    };

    if (state !== "running") {

      setStatistics(null);

      return;
    }

    void refreshStatistics();

    const timer = setInterval(() => {
      void refreshStatistics();
    }, 5000);

    return () => {

      active = false;
      clearInterval(timer);
    };

  }, [state]);

  // -------------------------------------------------------
  // DASHBOARD STATISTIC CARDS
  // -------------------------------------------------------

  const dashboardStats: DashboardStat[] = [

    {
      id: "players",
      label: "Online Players",
      value: statistics
        ? `${statistics.Players} / ${statistics.MaxPlayers}`
        : "— / —",
      detail: ""
    },

    {
      id: "sleepers",
      label: "Sleeping Players",
      value: statistics?.Sleepers != null
        ? String(statistics.Sleepers)
        : "—",
      detail: ""
    },

    {
      id: "fps",
      label: "Server FPS",
      value: statistics
        ? String(Math.round(statistics.Framerate))
        : "—",
      detail: ""
    },

    {
      id: "memory",
      label: "RAM Usage",
      value: statistics
        ? `${statistics.MemoryUsageSystem.toLocaleString("en-GB")} MB`
        : "—",
      detail: ""
    },

    {
      id: "time",
      label: "Game Time",
      value: statistics
        ? formatGameTime(statistics.GameTime)
        : "—",
      detail: ""
    },

    {
      id: "plugins",
      label: "Installed Plugins",
      value: "Not Available",
      detail: ""
    }

  ];

  const canStop =
    isRunning &&
    !processBusy;

  const canRestart =
    isRunning &&
    !processBusy;

  return (

    <div className="rsm-main-container">
      <div className="rsm-inner-container">

        {/* ---------------------------------------------------
                PAGE HEADER
            --------------------------------------------------- */}

        <section className="rsm-section">

          <div className="rsm-section-header">
            Dashboard
          </div>

        </section>


        {/* ---------------------------------------------------
                SERVER OVERVIEW
            --------------------------------------------------- */}

        <section className="rsm-section">

          <div className="rsm-section-header">
            Server Overview
          </div>

          <div className="dashboard-overview">

            <div className="dashboard-server-details">

              <div className="rsm-section-title">
                {statistics?.Hostname?.trim() ||
                  configuredServerName ||
                  "Server Name Unavailable"}
              </div>

              <div className="dashboard-server-meta">

                <span className="dashboard-status">
                  <span className="dashboard-status-dot" />

                  {processStatus === null
                    ? "Checking Server..."
                    : state.charAt(0).toUpperCase() + state.slice(1)}
                </span>

                <span className="dashboard-uptime">
                  Uptime: {statistics
                    ? formatUptime(statistics.Uptime)
                    : "—"}
                </span>

              </div>

            </div>

            <div className="dashboard-controls">

              {/* ---------------------------------------------------
        COMBINED START / STOP CONTROL
    --------------------------------------------------- */}

              {isStopped ? (

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canStart}
                  onClick={onStartServer}
                >
                  Start Server
                </button>

              ) : (

                <button
                  type="button"
                  className="btn btn-del"
                  disabled={!canStop}
                  onClick={onStopServer}
                >
                  {state === "starting"
                    ? "Starting..."
                    : state === "stopping"
                      ? "Stopping..."
                      : state === "restarting"
                        ? "Restarting..."
                        : "Stop Server"}
                </button>

              )}


              {/* ---------------------------------------------------
        RESTART CONTROL
    --------------------------------------------------- */}

              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canRestart}
                onClick={onRestartServer}
              >
                Restart Server
              </button>

            </div>

          </div>

        </section>


        {/* ---------------------------------------------------
                SERVER STATISTICS
            --------------------------------------------------- */}

        <section className="rsm-section">

          <div className="rsm-section-header">
            Server Statistics
          </div>

          <div className="dashboard-stats-grid">

            {dashboardStats.map(stat => (

              <div
                key={stat.id}
                className="dashboard-stat-card"
              >

                <div className="dashboard-stat-label">
                  {stat.label}
                </div>

                <div className="dashboard-stat-value">
                  {stat.value}
                </div>

                <div className="dashboard-stat-detail">
                  {stat.detail}
                </div>

              </div>

            ))}

          </div>

        </section>

      </div>
    </div>
  );
}