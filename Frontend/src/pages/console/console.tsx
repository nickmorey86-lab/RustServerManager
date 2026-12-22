import "./console.css";

import {
  useEffect,
  useRef,
  useState
} from "react";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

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

// -------------------------------------------------------
// CONSTANTS
// -------------------------------------------------------

const MAX_DISPLAY_ENTRIES = 5000;

// -------------------------------------------------------
// COMPONENT
// -------------------------------------------------------

export function Console() {

  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);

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

  const canSend =
    serverStatus?.state === "running" &&
    rconStatus.state === "connected";

  // ---------------------------------------------------
  // RENDER
  // ---------------------------------------------------

  return (

    <div className="console-page">
      <section className="rsm-section">
      <div className="rsm-section-header">
        Console
        <div className="console-status-group">
          <span>
            Server: {serverStatus?.state ?? "unknown"}
          </span>
          <span>
            RCON: {rconStatus.state}
          </span>
        </div>
      </div>
      </section>

      
      <div className="console-output-panel">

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

      </div>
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

      {feedback && (

        <div className="console-feedback" role="alert">
          {feedback}
        </div>

      )}

    </div>
  );
}