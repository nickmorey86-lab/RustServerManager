import "./console.css";
import type { ServerProcessStatus } from "../../global";
import type { Server } from "../../types";
import {
  useEffect,
  useRef,
  useState
} from "react";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface ServerProps {
  servers: Server[];

  onStartServer: (id: number) => void;
  onStopServer: (id: number) => void;
  onRestartServer: (id: number) => void;

  processStatus: ServerProcessStatus | null;
  processBusy: boolean;
}

type ConsoleEntry = {
  id: number;
  timestamp: string;
  source: "stdout" | "stderr" | "rcon" | "system";
  message: string;
};

type RconStatus = {
  state: "disconnected" | "connecting" | "connected" | "failed";
  message: string;
};

type ServerStatus = {
  state: string;
  pid: number | null;
  startedAt: string | null;
  lastExitCode: number | null;
  message: string;
};

type ServerStatistics = {
  Hostname: string;
  MaxPlayers: number;
  Players: number;
  Sleepers: number;
  EntityCount: number;
  GameTime: string;
  Uptime: number;
  Map: string;
  Framerate: number;
  Collections: number;
  NetworkIn: number;
  NetworkOut: number;
  MemoryUsageSystem: number;
};

// -------------------------------------------------------
// CONSTANTS
// -------------------------------------------------------

const MAX_DISPLAY_ENTRIES = 5000;

// -------------------------------------------------------
// COMPONENT
// -------------------------------------------------------

export function Console({
  servers,
  onStartServer,
  onStopServer,
  onRestartServer,
  processStatus,
  processBusy
}: ServerProps) {


  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);

  const [statistics, setStatistics] = useState<ServerStatistics | null>(null);

  const [rconStatus, setRconStatus] = useState<RconStatus>({
    state: "disconnected",
    message: "WebRCON disconnected."
  });

  const [command, setCommand] = useState("");
  const [chatMessage, setChatMessage] = useState("");

  const [commandBusy, setCommandBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);

  const [feedback, setFeedback] = useState("");

  const [autoScroll, setAutoScroll] = useState(true);

  const outputRef = useRef<HTMLDivElement>(null);

  // ---------------------------------------------------
  // LOAD HISTORY AND SUBSCRIBE TO OUTPUT
  // ---------------------------------------------------

  useEffect(() => {

    let active = true;
    let historyLoaded = false;

    const queuedEntries: ConsoleEntry[] = [];

    const appendEntry = (entry: ConsoleEntry) => {

      setLogs(previous => {

        if (previous.some(item => item.id === entry.id)) {
          return previous;
        }

        return [...previous, entry].slice(-MAX_DISPLAY_ENTRIES);
      });
    };

    const unsubscribeOutput = window.serverConsole.onOutput(entry => {

      if (!active) return;

      if (!historyLoaded) {
        queuedEntries.push(entry);
        return;
      }

      appendEntry(entry);
    });

    const unsubscribeCleared = window.serverConsole.onCleared(() => {

      if (!active) return;

      queuedEntries.length = 0;
      setLogs([]);
    });

    void window.serverConsole.getHistory()
      .then(history => {

        if (!active) return;

        const combined = new Map<number, ConsoleEntry>();

        for (const entry of history) {
          combined.set(entry.id, entry);
        }

        for (const entry of queuedEntries) {
          combined.set(entry.id, entry);
        }

        setLogs(
          [...combined.values()]
            .sort((a, b) => a.id - b.id)
            .slice(-MAX_DISPLAY_ENTRIES)
        );

        queuedEntries.length = 0;
        historyLoaded = true;
      })
      .catch(error => {

        console.error(
          "Failed to load console history:",
          error
        );

        historyLoaded = true;

        for (const entry of queuedEntries) {
          appendEntry(entry);
        }

        queuedEntries.length = 0;
      });

    return () => {
      active = false;
      unsubscribeOutput();
      unsubscribeCleared();
    };

  }, []);

  // ---------------------------------------------------
  // SERVER STATUS
  // ---------------------------------------------------

  useEffect(() => {

    let active = true;

    void window.serverProcess.getStatus().then(status => {

      if (active) {
        setServerStatus(status);
      }
    });

    const unsubscribe = window.serverProcess.onStatusChange(status => {

      if (active) {
        setServerStatus(status);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };

  }, []);

  // ---------------------------------------------------
  // RCON STATUS
  // ---------------------------------------------------

  useEffect(() => {

    let active = true;

    const refresh = async () => {

      try {

        const status = await window.serverConsole.getRconStatus();

        if (active) {
          setRconStatus(status);
        }

      } catch (error) {

        console.error(
          "Failed to retrieve RCON status:",
          error
        );
      }
    };

    void refresh();

    const interval = setInterval(() => {
      void refresh();
    }, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };

  }, []);

  // ---------------------------------------------------
  // LIVE SERVER STATISTICS
  // ---------------------------------------------------

  useEffect(() => {

    let active = true;
    let requestInProgress = false;

    const refreshStatistics = async () => {

      if (requestInProgress) {
        return;
      }

      requestInProgress = true;

      try {

        const result = await window.serverConsole.getStatistics();

        if (active) {
          setStatistics(result);
        }

      } catch (error) {

        if (active) {

          setStatistics(null);

          console.warn(
            "Failed to retrieve server statistics:",
            error
          );
        }

      } finally {
        requestInProgress = false;
      }
    };

    void refreshStatistics();

    const interval = setInterval(() => {
      void refreshStatistics();
    }, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };

  }, []);


  // ---------------------------------------------------
  // AUTO SCROLL
  // ---------------------------------------------------

  useEffect(() => {

    if (!autoScroll) return;

    const element = outputRef.current;

    if (element) {
      element.scrollTop = element.scrollHeight;
    }

  }, [logs, autoScroll]);

  // ---------------------------------------------------
  // EXECUTE COMMAND
  // ---------------------------------------------------

  const executeCommand = async () => {

    const value = command.trim();

    if (!value || commandBusy) return;

    setCommandBusy(true);
    setFeedback("");

    try {

      const result = await window.serverConsole.executeCommand(value);

      if (result.success) {
        setCommand("");
      } else {
        setFeedback(result.error ?? "Command failed.");
      }

    } catch (error) {

      setFeedback(
        error instanceof Error
          ? error.message
          : String(error)
      );

    } finally {
      setCommandBusy(false);
    }
  };

  // ---------------------------------------------------
  // SEND SERVER CHAT
  // ---------------------------------------------------

  const sendChat = async () => {

    const value = chatMessage.trim();

    if (!value || chatBusy) return;

    setChatBusy(true);
    setFeedback("");

    try {

      const result = await window.serverConsole.sendChat(value);

      if (result.success) {
        setChatMessage("");
      } else {
        setFeedback(result.error ?? "Failed to send chat message.");
      }

    } catch (error) {

      setFeedback(
        error instanceof Error
          ? error.message
          : String(error)
      );

    } finally {
      setChatBusy(false);
    }
  };

  // ---------------------------------------------------
  // CLEAR CONSOLE
  // ---------------------------------------------------

  const clearConsole = async () => {

    try {

      await window.serverConsole.clearHistory();

      setLogs([]);
      setFeedback("");

    } catch (error) {

      setFeedback(
        error instanceof Error
          ? error.message
          : String(error)
      );
    }
  };

  // ---------------------------------------------------
  // FORMAT OUTPUT
  // ---------------------------------------------------

  const formatTime = (timestamp: string) => {

    return new Date(timestamp).toLocaleTimeString("en-GB", {
      hour12: false
    });
  };

  const formatSource = (source: ConsoleEntry["source"]) => {

    switch (source) {

      case "stdout":
        return "RUST";

      case "stderr":
        return "ERROR";

      case "rcon":
        return "RCON";

      case "system":
        return "SYSTEM";
    }
  };

  // ---------------------------------------------------
  // STATISTICS FORMATTING
  // ---------------------------------------------------

  const formatNumber = (value: number | undefined) => {

    if (value === undefined || !Number.isFinite(value)) {
      return "—";
    }

    return value.toLocaleString("en-GB");
  };


  const formatUptime = (seconds: number | undefined) => {

    if (
      seconds === undefined ||
      !Number.isFinite(seconds) ||
      seconds < 0
    ) {
      return "—";
    }

    const total = Math.floor(seconds);

    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const remainingSeconds = total % 60;

    const parts: string[] = [];

    if (days > 0) {
      parts.push(`${days}d`);
    }

    if (hours > 0 || days > 0) {
      parts.push(`${hours}h`);
    }

    parts.push(`${minutes}m`);
    parts.push(`${remainingSeconds}s`);

    return parts.join(" ");
  };


  const formatGameTime = (value: string | undefined) => {

    if (!value) {
      return "—";
    }

    const match = value.match(
      /\b(\d{1,2}):(\d{2}):(\d{2})\b/
    );

    if (!match) {
      return "—";
    }

    return `${match[1].padStart(2, "0")}:${match[2]}`;
  };


  const formatNetwork = (value: number | undefined) => {

    if (
      value === undefined ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      return "—";
    }

    if (value >= 1048576) {
      return `${(value / 1048576).toFixed(2)} MB/s`;
    }

    if (value >= 1024) {
      return `${(value / 1024).toFixed(1)} KB/s`;
    }

    return `${Math.round(value)} B/s`;
  };


  const formatMemory = (value: number | undefined) => {

    if (
      value === undefined ||
      !Number.isFinite(value) ||
      value < 0
    ) {
      return "—";
    }

    return `${formatNumber(value)} MB`;
  };

  const canSend =
    serverStatus?.state === "running" &&
    rconStatus.state === "connected";

  // -------------------------------------------------------
  // STATUS DISPLAY
  // -------------------------------------------------------

  const displayServerState =
    serverStatus?.state ?? "unknown";

  const displayRconState =
    rconStatus.state;

  const formatStatus = (value: string) =>
    value.charAt(0).toUpperCase() + value.slice(1);

  // ---------------------------------------------------
  // RENDER
  // ---------------------------------------------------

  return (

    <div className="rsm-main-container">

      <div className="rsm-inner-container rsm-console-page">
        {/* -------------------------------------------------------
    CONSOLE HEADER
------------------------------------------------------- */}

        <section className="rsm-section">

          <div className="rsm-section-header console-page-header">

            <span>Console</span>

            <div className="console-status-group">

              {/* SERVER STATUS */}

              <span
                className={`console-status-badge console-status-${displayServerState}`}
              >

                <span className="console-status-dot" />

                Server: {formatStatus(displayServerState)}

              </span>


              {/* RCON STATUS */}

              <span
                className={`console-status-badge console-status-${displayRconState}`}
              >

                <span className="console-status-dot" />

                RCON: {formatStatus(displayRconState)}

              </span>

            </div>

          </div>

        </section>


        <section className="console-output-panel">

          <div className="console-toolbar">

            <span>Server Output</span>

            <div className="console-toolbar-actions">

              <label className="console-autoscroll">

                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={event =>
                    setAutoScroll(event.target.checked)
                  }
                />

                Auto-scroll

              </label>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={clearConsole}
              >
                Clear
              </button>

            </div>

          </div>

          <div
            ref={outputRef}
            className="console-output"
          >

            {logs.length === 0 ? (

              <div className="console-empty">
                No console output available.
              </div>

            ) : (

              logs.map(entry => (

                <div
                  key={entry.id}
                  className={`console-entry console-source-${entry.source}`}
                >

                  <span className="console-entry-time">
                    [{formatTime(entry.timestamp)}]
                  </span>

                  <span className="console-entry-source">
                    [{formatSource(entry.source)}]
                  </span>

                  <span className="console-entry-message">
                    {entry.message}
                  </span>

                </div>

              ))

            )}

          </div>



          <div className="console-statistics">

            <div className="console-statistics-grid">

              <div className="console-stat console-stat-wide">
                <span className="console-stat-label">
                  Server
                </span>
                <span
                  className="console-stat-value"
                  title={`${statistics?.Hostname ?? "—"} (${statistics?.Map ?? "—"})`}
                >
                  {statistics?.Hostname ?? "—"} ({statistics?.Map ?? "—"})
                </span>

              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Game Time
                </span>
                <span className="console-stat-value">
                  {formatGameTime(statistics?.GameTime)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Players
                </span>
                <span className="console-stat-value">
                  {statistics
                    ? `${formatNumber(statistics.Players)} / ${formatNumber(statistics.MaxPlayers)}`
                    : "—"}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Sleepers
                </span>
                <span className="console-stat-value">
                  {formatNumber(statistics?.Sleepers ?? undefined)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Server FPS
                </span>
                <span className="console-stat-value">
                  {formatNumber(statistics?.Framerate)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Entities
                </span>
                <span className="console-stat-value">
                  {formatNumber(statistics?.EntityCount)}
                </span>
              </div>
              <div className="console-stat">
                <span className="console-stat-label">
                  GC Collections
                </span>
                <span className="console-stat-value">
                  {formatNumber(statistics?.Collections)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Uptime
                </span>
                <span className="console-stat-value">
                  {formatUptime(statistics?.Uptime)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  System Memory
                </span>
                <span className="console-stat-value">
                  {formatMemory(statistics?.MemoryUsageSystem)}
                </span>
              </div>

              <div className="console-stat">
                <span className="console-stat-label">
                  Network In - out
                </span>
                <span className="console-stat-value">
                  {formatNetwork(statistics?.NetworkIn)} / {formatNetwork(statistics?.NetworkOut)}
                </span>
              </div>
            </div>

          </div>

        </section>
        <section className="rsm-section">

          <div className="console-controls">


            <div className="console-control-section">

              <h3>Server Command</h3>

              <div className="console-input-row">

                <input
                  type="text"
                  value={command}
                  placeholder="Enter server command..."
                  disabled={!canSend || commandBusy}
                  onChange={event =>
                    setCommand(event.target.value)
                  }
                  onKeyDown={event => {

                    if (event.key === "Enter") {
                      void executeCommand();
                    }
                  }}
                />

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canSend || commandBusy || !command.trim()}
                  onClick={() => void executeCommand()}
                >
                  Execute
                </button>

              </div>

            </div>

            <div className="console-control-section">

              <h3>Server Chat</h3>

              <div className="console-input-row">

                <input
                  type="text"
                  value={chatMessage}
                  placeholder="Message connected players..."
                  disabled={!canSend || chatBusy}
                  onChange={event =>
                    setChatMessage(event.target.value)
                  }
                  onKeyDown={event => {

                    if (event.key === "Enter") {
                      void sendChat();
                    }
                  }}
                />

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canSend || chatBusy || !chatMessage.trim()}
                  onClick={() => void sendChat()}
                >
                  Send
                </button>

              </div>

            </div>


          </div>
        </section>

        <section className="rsm-footer">

          {servers.map(server => {

            const state =
              processStatus?.state ?? "stopped";

            const isStopped =
              state === "stopped" ||
              state === "failed";

            const isRunning =
              state === "running";

            const canStart =
              isStopped && !processBusy;

            const canStop =
              isRunning && !processBusy;

            const canRestart =
              isRunning && !processBusy;

            return (

              <div
                key={server.id}
                className="console-server-actions"
              >

                {isStopped ? (

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!canStart}
                    onClick={() =>
                      onStartServer(server.id)
                    }
                  >
                    Start server
                  </button>

                ) : (

                  <button
                    type="button"
                    className="btn btn-del"
                    disabled={!canStop}
                    onClick={() =>
                      onStopServer(server.id)
                    }
                  >
                    Stop server
                  </button>

                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!canRestart}
                  onClick={() =>
                    onRestartServer(server.id)
                  }
                >
                  Restart server
                </button>

              </div>

            );
          })}

        </section>

        {
          feedback && (

            <div className="console-feedback" role="alert">
              {feedback}
            </div>

          )
        }


      </div >
    </div>
  );
}