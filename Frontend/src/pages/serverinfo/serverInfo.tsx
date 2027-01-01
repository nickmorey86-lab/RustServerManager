// Replace the contents of your existing serverInfo.tsx with this file.
// The status buttons retain the App.tsx callbacks; they are NOT yet real process control.
import "./serverInfo.css";
import type { Server } from "../../types";
import type { ServerProcessStatus } from "../../global";
import { useEffect, useState } from "react";

interface ServerInfoProps {
  servers: Server[];

  onStartServer: (id: number) => void;
  onStopServer: (id: number) => void;
  onRestartServer: (id: number) => void;

  processStatus: ServerProcessStatus | null;
  processBusy: boolean;

  showError: (message: string) => void;
  showSave: (message: string) => void;
}

interface CustomServerVariable {
  name: string;
  value: string;
}
interface ServerConfig {
  customVariables: CustomServerVariable[];
  serverName: string; serverTags: string[]; serverDescription: string;
  serverURL: string; serverBannerURL: string; rustPlusLogo: string;
  serverMap: string; customMapURL: string; mapSize: number; mapSeed: number;
  maxPlayers: number; gameMode: string; serverIP: string; rconIP: string;
  appIP: string; serverPort: number; rconPort: number; appPort: number;
  queryPort: number; rconPassword: string; appPubIP: string;
  favListendpoint: string;
  showNativeConsole: boolean;
}
const INITIAL: ServerConfig = {
  customVariables: [],
  serverName: "", serverTags: [], serverDescription: "", serverURL: "",
  serverBannerURL: "", rustPlusLogo: "", serverMap: "Procedural Map",
  customMapURL: "", mapSize: 4000, mapSeed: 1234, maxPlayers: 50,
  gameMode: "", serverIP: "0.0.0.0", rconIP: "127.0.0.1", appIP: "",
  serverPort: 28015, rconPort: 28016, appPort: 28082, queryPort: 28017,
  rconPassword: "", appPubIP: "", favListendpoint: "", showNativeConsole: false
};

export function ServerInfo({
  servers,
  onStartServer,
  onStopServer,
  onRestartServer,
  processStatus,
  processBusy,
  showError,
  showSave
}: ServerInfoProps) {
  const [serv, setServ] = useState<ServerConfig>({ ...INITIAL });
  const [serverTagsText, setServerTagsText] = useState("");
  const [revision, setRevision] = useState("");
  const [rconPasswordConfigured, setRconPasswordConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await window.serverInfo.load();
        if (!active) return;
        if (!response.success) { showError(response.error); return; }
        setServ(response.serv);
        setRevision(response.revision);
        setServerTagsText(response.serv.serverTags.join(", "));
        setRconPasswordConfigured(response.rconPasswordConfigured);
      } catch (error) {
        if (active) showError(error instanceof Error ? error.message : String(error));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [showError]);

  const setText = (key: keyof ServerConfig, value: string) => {
    setServ(previous => ({ ...previous, [key]: value }));
  };
  const setNumber = (key: keyof ServerConfig, value: string) => {
    setServ(previous => ({ ...previous, [key]: value === "" ? 0 : Number(value) }));
  };

  // -------------------------------------------------------
  // ADD CUSTOM VARIABLE
  // -------------------------------------------------------

  const addCustomVariable = () => {

    setServ(previous => ({
      ...previous,

      customVariables: [
        ...previous.customVariables,
        {
          name: "",
          value: ""
        }
      ]
    }));

  };


  // -------------------------------------------------------
  // UPDATE CUSTOM VARIABLE
  // -------------------------------------------------------

  const updateCustomVariable = (
    index: number,
    field: keyof CustomServerVariable,
    value: string
  ) => {

    setServ(previous => ({
      ...previous,

      customVariables: previous.customVariables.map(
        (variable, variableIndex) =>

          variableIndex === index
            ? {
              ...variable,
              [field]: value
            }
            : variable
      )
    }));

  };


  // -------------------------------------------------------
  // REMOVE CUSTOM VARIABLE
  // -------------------------------------------------------

  const removeCustomVariable = (index: number) => {

    setServ(previous => ({
      ...previous,

      customVariables: previous.customVariables.filter(
        (_, variableIndex) =>
          variableIndex !== index
      )
    }));

  };

  async function handleSave() {
    if (saving || loading) return;
    const parsedTags = serverTagsText.split(",").map(t => t.trim()).filter(Boolean);
    const values = { ...serv, serverTags: parsedTags };
    setSaving(true);
    try {
      const response = await window.serverInfo.save(values, revision);
      if (!response.success) { showError(response.error); return; }
      setServ(response.serv); // Password is intentionally blank after secure save.
      setServerTagsText(response.serv.serverTags.join(", "));
      setRevision(response.revision);
      setRconPasswordConfigured(response.rconPasswordConfigured);
      showSave("Server configuration saved to Rust's server.cfg and RSM's startup configuration.");
    } catch (error) {
      showError(error instanceof Error ? error.message : String(error));
    } finally { setSaving(false); }
  }

  return (
    <div className="rsm-main-container">
      <div className="rsm-inner-container serv-settings">
        <section className="rsm-section">

          <div className="rsm-section-header">
            Server Info
          </div>

        </section>

        <section className="rsm-section">

          <div className="rsm-section-header">
            Server Status
          </div>

          <table className="rsm-table">

            <thead>
              <tr>
                <th>Name</th>

                <th className="cent">
                  Status
                </th>

                <th className="cent">
                  Start / Stop
                </th>

                <th className="cent">
                  Restart
                </th>
              </tr>
            </thead>

            <tbody>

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

                  <tr
                    key={server.id}
                    className="server-row"
                  >

                    <td className="server-name">

                      {server.name}

                    </td>

                    <td className="cent">

                      <span
                        className={`server-info-status server-info-status-${state}`}
                      >

                        <span className="server-info-status-dot" />

                        {processStatus === null
                          ? "Checking..."
                          : state.charAt(0).toUpperCase() + state.slice(1)}

                      </span>

                    </td>

                    <td style={{ textAlign: "center" }}>

                      {isStopped ? (

                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!canStart}
                          onClick={() =>
                            onStartServer(server.id)
                          }
                        >
                          Start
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
                          Stop
                        </button>

                      )}

                    </td>

                    <td style={{ textAlign: "center" }}>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={!canRestart}
                        onClick={() =>
                          onRestartServer(server.id)
                        }
                      >
                        Restart
                      </button>

                    </td>

                  </tr>

                );

              })}

            </tbody>

          </table>

          {processStatus && (

            <div className="server-info-process-details">

              <div className="rsm-help-text">
                {processStatus.message}
              </div>

              {processStatus.pid !== null && (

                <div className="rsm-help-text">
                  Process ID: {processStatus.pid}
                </div>

              )}

            </div>

          )}

        </section>

        {loading && (

          <section className="rsm-section">

            <div className="rsm-help-text">
              Loading server configuration...
            </div>

          </section>

        )}
        <section className="rsm-section">
          <div className="rsm-section-header">Server details</div>
          <div className="rsm-section-grid">
            <div className="rsm-field"><label>Server Name</label>
              <input type="text" value={serv.serverName} onChange={e => setText("serverName", e.target.value)} placeholder="My Server Name" />
            </div>
            <div className="rsm-field"><label>Server Tags</label>
              <textarea className="rsm-textarea" value={serverTagsText} onChange={e => setServerTagsText(e.target.value)} placeholder="pve,monthly" />
            </div>
            <div className="rsm-field"><label>Server Description</label>
              <textarea className="rsm-textarea" value={serv.serverDescription} onChange={e => setText("serverDescription", e.target.value)} placeholder="Describe your server" />
            </div>
            <div className="rsm-field"><label>Game mode</label>
              <select value={serv.gameMode} onChange={e => setText("gameMode", e.target.value)}>
                <option value="">Vanilla / survival (default)</option>
                <option value="softcore">Softcore</option><option value="hardcore">Hardcore</option>
                <option value="weapontest">Weapon Test</option><option value="primitive">Primitive</option>
              </select>
            </div>
          </div>
        </section>

        <section className="rsm-section">
          <div className="rsm-section-header">Server URLs</div>
          <div className="rsm-section-subtitle">Website and image URLs</div>
          <div className="rsm-section-grid">
            <div className="rsm-field"><label>Server URL</label>
              <input type="url" value={serv.serverURL} onChange={e => setText("serverURL", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Banner URL</label>
              <input type="url" value={serv.serverBannerURL} onChange={e => setText("serverBannerURL", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Rust+ app logo URL</label>
              <input type="url" value={serv.rustPlusLogo} onChange={e => setText("rustPlusLogo", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rsm-section">
          <div className="rsm-section-header">Map Configuration</div>
          <div className="rsm-section-grid">
            <div className="rsm-field"><label>Map type</label>
              <select value={serv.serverMap} onChange={e => setText("serverMap", e.target.value)}>
                <option value="Procedural Map">Procedural Map</option>
                <option value="Barren" disabled>Barren (retired)</option>
                <option value="Craggy Island" disabled>Craggy Island (not yet verified)</option>
                <option value="Custom Map">Custom Map</option>
              </select>
            </div>
            <div className="rsm-field"><label>Custom map URL</label>
              <input type="url" value={serv.customMapURL} disabled={serv.serverMap !== "Custom Map"}
                onChange={e => setText("customMapURL", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Map size</label>
              <input type="number" min={1000} max={6000} step={1} value={serv.mapSize}
                disabled={serv.serverMap === "Custom Map"} onChange={e => setNumber("mapSize", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Map seed</label>
              <input type="number" min={0} max={2147483647} step={1} value={serv.mapSeed}
                disabled={serv.serverMap === "Custom Map"} onChange={e => setNumber("mapSeed", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Max players</label>
              <input type="number" min={1} step={1} value={serv.maxPlayers} onChange={e => setNumber("maxPlayers", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rsm-section">
          <div className="rsm-section-header">Network Configuration</div>
          <div className="rsm-section-grid">
            <div className="rsm-field"><label>Server IP</label>
              <input type="text" value={serv.serverIP} onChange={e => setText("serverIP", e.target.value)} />
            </div>
            <div className="rsm-field"><label>RCON IP</label>
              <input type="text" value={serv.rconIP} onChange={e => setText("rconIP", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Application IP</label>
              <input type="text" value={serv.appIP} onChange={e => setText("appIP", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Server Port</label>
              <input type="number" min={1} max={65535} value={serv.serverPort} onChange={e => setNumber("serverPort", e.target.value)} />
            </div>
            <div className="rsm-field"><label>RCON port</label>
              <input type="number" min={1} max={65535} value={serv.rconPort} onChange={e => setNumber("rconPort", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Application port</label>
              <input type="number" min={10000} max={65535} value={serv.appPort} onChange={e => setNumber("appPort", e.target.value)} />
            </div>
            <div className="rsm-field"><label>Query port</label>
              <input type="number" min={1} max={65535} value={serv.queryPort} onChange={e => setNumber("queryPort", e.target.value)} />
            </div>
            <div className="rsm-field"><label>App public IP</label>
              <input type="text" value={serv.appPubIP} onChange={e => setText("appPubIP", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="rsm-section">
          <div className="rsm-section-header">RCON Configuration</div>
          <div className="rsm-field"><label>Password</label>
            <input type="password" autoComplete="new-password" value={serv.rconPassword}
              onChange={e => setText("rconPassword", e.target.value)} placeholder={rconPasswordConfigured ? "Leave blank to keep saved password" : "Enter a new RCON password"} />
            <small>{rconPasswordConfigured ? "Password securely stored. Leave blank to keep it." : "A password is required before saving."}</small>
          </div>
        </section>

        <section className="rsm-section">

          <div className="rsm-section-header">
            Console Options
          </div>

          <div className="rsm-field">

            <label className="rsm-inline">

              <input
                type="checkbox"
                checked={serv.showNativeConsole}
                onChange={event =>
                  setServ(previous => ({
                    ...previous,
                    showNativeConsole: event.target.checked
                  }))
                }
              />

              Show Native Rust Console on Startup

            </label>

            <div className="rsm-help-text">
              Opens the native Windows console when starting
              Rust Dedicated Server. This preference takes
              effect on the next server startup.
            </div>

          </div>

        </section>

        <section className="rsm-section">
          <div className="rsm-section-header">Favourites List Endpoint</div>
          <div className="rsm-field"><label>Address (DNS hostname)</label>
            <input type="text" value={serv.favListendpoint} onChange={e => setText("favListendpoint", e.target.value)} placeholder="play.example.com" />
          </div>
        </section>

        {/* -----------------------------------------
    CUSTOM SERVER VARIABLES
----------------------------------------- */}

        <section className="rsm-section">

          <div className="rsm-section-header">
            Custom Server Variables
          </div>

          <div className="rsm-section-body">

            <p className="rsm-help-text">
              Add additional Rust server configuration variables.
              These settings are saved to server.cfg and applied
              when the Rust server starts.
            </p>

            {serv.customVariables.length === 0 && (

              <p className="rsm-help-text">
                No custom server variables configured.
              </p>

            )}

            {serv.customVariables.length > 0 && (

              <table className="rsm-table">

                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>Value</th>
                    <th className="cent">Actions</th>
                  </tr>
                </thead>

                <tbody>

                  {serv.customVariables.map(
                    (variable, index) => (

                      <tr key={index}>

                        <td>

                          <input
                            type="text"
                            value={variable.name}
                            placeholder="decay.scale"
                            disabled={loading || saving}
                            onChange={event =>
                              updateCustomVariable(
                                index,
                                "name",
                                event.target.value
                              )
                            }
                          />

                        </td>

                        <td>

                          <input
                            type="text"
                            value={variable.value}
                            placeholder="0.5"
                            disabled={loading || saving}
                            onChange={event =>
                              updateCustomVariable(
                                index,
                                "value",
                                event.target.value
                              )
                            }
                          />

                        </td>

                        <td className="cent">

                          <button
                            type="button"
                            className="btn btn-del"
                            disabled={loading || saving}
                            onClick={() =>
                              removeCustomVariable(index)
                            }
                          >
                            Remove
                          </button>

                        </td>

                      </tr>

                    )
                  )}

                </tbody>

              </table>

            )}

            <div className="rsm-topper">

              <button
                type="button"
                className="btn btn-secondary"
                disabled={loading || saving}
                onClick={addCustomVariable}
              >
                Add Variable
              </button>

            </div>

          </div>

        </section>

        <section className="rsm-footer"><div className="rsm-inline">
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={loading || saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </div></section>
      </div>
    </div>
  );
}
