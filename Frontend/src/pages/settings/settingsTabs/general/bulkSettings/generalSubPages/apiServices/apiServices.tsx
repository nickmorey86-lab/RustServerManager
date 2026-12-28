import { useEffect, useState } from "react";
import {
    loadApiServicesSettings,
    saveApiServicesSettings,
    openSteamKeyRegistration,
    testSteamApiKey
} from "../../../../../../../utils/apiServicesAPI";
import { ModalWarn } from "../../../../../../../components/notificationsModal/warningModal";
/*import { browseMapFile } from "../../../../../../../utils/apiServicesBrowseAPI";*/

interface rsmtings {
    steamKey: string;
    rustMapsKey: string;
    codeflingKey: string;
    umodLoggedIn: boolean;
}

{/*interface MapServerSettings {
    listenIp: string;
    port: string;
    mapFile: string;
}*/}

interface Rsmrsmtings {
    enabled: boolean;
    listenIp: string;
    port: string;
    apiKey: string;
    tlsEnabled: boolean;
    certFile: string;
    keyFile: string;
}

interface ManagerSettings {
    trayEnabled: boolean;
    trayTitle: string;
}

interface APIServicesProps {
    showError: (message: string) => void;
    showSave: (message: string) => void;
}

export function APIServices({
    showError,
    showSave
}: APIServicesProps) {

    const [steamKeyConfigured, setSteamKeyConfigured] =
        useState(false);

    const [steamCredentialAction, setSteamCredentialAction] =
        useState<"keep" | "replace" | "remove">("keep");

    const [testingSteamKey, setTestingSteamKey] =
        useState(false);

    // -------------------------------------------------------
    // STEAM KEY REMOVAL CONFIRMATION
    // -------------------------------------------------------

    const [confirmSteamKeyRemoval, setConfirmSteamKeyRemoval] =
        useState(false);


    const [api, setApi] = useState<rsmtings>({
        steamKey: "",
        rustMapsKey: "",
        codeflingKey: "",
        umodLoggedIn: false
    });

    /*const [mapServer, setMapServer] = useState<MapServerSettings>({
          listenIp: "0.0.0.0",
          port: "8080",
          mapFile: ""
      });  */

    const [rsmApi, setRsmApi] = useState<Rsmrsmtings>({
        enabled: false,
        listenIp: "0.0.0.0",
        port: "7744",
        apiKey: "",
        tlsEnabled: false,
        certFile: "",
        keyFile: ""
    });

    const [manager, setManager] = useState<ManagerSettings>({
        trayEnabled: true,
        trayTitle: "Rust Server Manager"
    });

    useEffect(() => {
        void (async () => {
            const loaded = await loadApiServicesSettings();

            setApi({
                ...loaded.api,
                steamKey: ""
            });

            setSteamKeyConfigured(
                loaded.api.steamKeyConfigured
            );

            setSteamCredentialAction("keep");
            {/*setMapServer(loaded.mapServer);*/ }
            setRsmApi(loaded.rsmApi);
            setManager(loaded.manager);
        })();
    }, []);

    /*  const handleBrowseMap = async () => {
          const current = mapServer.mapFile;
          const res = await browseMapFile(current || undefined);
          if (!res.success) {
              if (res.error) setErrorMessage(res.error);
              return;
          }
          if (!res.filePath) return;
          setMapServer(s => ({ ...s, mapFile: res.filePath! }));
      };  */



    /*  const handleStartMapServer = () => {
          // TODO: IPC to start map server
          console.log("Start map server (TODO)", mapServer);
      };  */

    const handleStartRsmApi = () => {
        // TODO: IPC to start RSM API
        console.log("Start RSM API (TODO)", rsmApi);
    };

    const handleGetSteamKey = async () => {

        try {

            const result = await openSteamKeyRegistration();

            if (!result.success) {
                showError(
                    result.error ||
                    "Unable to open Steam API key registration."
                );
            }

        } catch (error) {

            showError(
                error instanceof Error
                    ? error.message
                    : "Unable to open Steam API key registration."
            );

        }

    };

    // -------------------------------------------------------
    // TEST STEAM WEB API KEY
    // -------------------------------------------------------

    const handleTestSteamKey = async () => {

        if (testingSteamKey) {
            return;
        }

        if (!steamKeyConfigured) {

            showError(
                "Please save a Steam Web API key before testing."
            );

            return;

        }

        setTestingSteamKey(true);

        try {

            const result = await testSteamApiKey();

            if (result.success) {

                showSave(result.message);

            } else {

                showError(result.message);

            }

        } catch (error) {

            showError(
                error instanceof Error
                    ? error.message
                    : "Unable to test the Steam API connection."
            );

        } finally {

            setTestingSteamKey(false);

        }

    };

    const handleTestRustMapsKey = () => {
        // TODO: IPC to test Rust Maps key
        console.log("Test Rust Maps key (TODO)", api.rustMapsKey);
    };

    const handleTestCodeflingKey = () => {
        // TODO: IPC to test Codefling key
        console.log("Test Codefling key (TODO)", api.codeflingKey);
    };

    const handleUmodLogin = () => {
        // TODO: open WebView2 login helper via IPC
        console.log("uMod login (TODO)");
    };

    // -------------------------------------------------------
    // STEAM CREDENTIAL MANAGEMENT
    // -------------------------------------------------------

    const handleSteamKeyChange = (value: string) => {

        setApi(current => ({
            ...current,
            steamKey: value
        }));

        setSteamCredentialAction(
            value.trim() ? "replace" : "keep"
        );

    };


    // -------------------------------------------------------
    // REQUEST STEAM KEY REMOVAL
    // -------------------------------------------------------

    const handleRemoveSteamKey = () => {

        setConfirmSteamKeyRemoval(true);

    };


    // -------------------------------------------------------
    // CONFIRM STEAM KEY REMOVAL
    // -------------------------------------------------------

    const confirmRemoveSteamKey = () => {

        setApi(current => ({
            ...current,
            steamKey: ""
        }));

        setSteamCredentialAction("remove");

        setConfirmSteamKeyRemoval(false);

    };


    // -------------------------------------------------------
    // CANCEL STEAM KEY REMOVAL
    // -------------------------------------------------------

    const cancelRemoveSteamKey = () => {

        setConfirmSteamKeyRemoval(false);

    };

    // -------------------------------------------------------
    // UNDO PENDING STEAM KEY REMOVAL
    // -------------------------------------------------------

    const handleUndoSteamKeyRemoval = () => {

        setSteamCredentialAction("keep");

        setApi(current => ({
            ...current,
            steamKey: ""
        }));

    };

    const handleSave = () => {
        const missing: string[] = [];

        /*  if (!mapServer.listenIp.trim()) missing.push("Map Server Listen IP");
          if (!mapServer.port.trim()) missing.push("Map Server Port");
          if (!mapServer.mapFile.trim()) missing.push("Map File"); */

        if (rsmApi.enabled) {
            if (!rsmApi.listenIp.trim()) missing.push("RSM API Host IP");
            if (!rsmApi.port.trim()) missing.push("RSM API Port");
            if (!rsmApi.apiKey.trim()) missing.push("RSM API Key");

            if (rsmApi.tlsEnabled) {
                if (!rsmApi.certFile.trim()) missing.push("TLS Certificate File (.crt)");
                if (!rsmApi.keyFile.trim()) missing.push("TLS Key File (.key)");
            }
        }

        if (missing.length > 0) {
            showError(`Cannot save: missing required fields:\n- ${missing.join("\n- ")}`);
            return;
        }

        void (async () => {
            const settings = {

                api: {
                    ...api,
                    steamKey: ""
                },

                rsmApi,

                manager

            };

            const steamCredential =
                steamCredentialAction === "replace"
                    ? {
                        action: "replace" as const,
                        newKey: api.steamKey
                    }
                    : steamCredentialAction === "remove"
                        ? {
                            action: "remove" as const
                        }
                        : {
                            action: "keep" as const
                        };

            const res = await saveApiServicesSettings({
                settings,
                steamCredential
            });

            if (res?.success) {

                if (steamCredentialAction === "replace") {
                    setSteamKeyConfigured(true);
                }

                if (steamCredentialAction === "remove") {
                    setSteamKeyConfigured(false);
                }

                setSteamCredentialAction("keep");

                setApi(current => ({
                    ...current,
                    steamKey: ""
                }));

                showSave(
                    "API Services settings were saved successfully."
                );

                return;

            }

            const errorText =
                typeof res?.error === "string" && res.error.trim().length > 0
                    ? res.error
                    : "Failed to save apiServices settings";

            console.error("Failed to save apiServices settings:", res?.error);
            showError(errorText);
        })();
    };



    return (

        <div className="rsm-settings">
            <section className="rsm-section">
                <div className="rsm-section-header">
                    API Keys
                </div>
                <div className="rsm-section-grid">
                    <div className="rsm-field">

                        <label>Steam Web API Key</label>

                        {/* Steam API key input */}
                        <input
                            type="password"
                            value={api.steamKey}
                            onChange={e =>
                                handleSteamKeyChange(e.target.value)
                            }
                            placeholder={
                                steamKeyConfigured
                                    ? "Steam API key configured"
                                    : "Enter Steam Web API key"
                            }
                        />

                        {/* Steam API actions */}
                        <div className="rsm-form-actions">

                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleGetSteamKey}
                            >
                                Get Key
                            </button>

                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleTestSteamKey}
                                disabled={testingSteamKey || !steamKeyConfigured}
                            >
                                {testingSteamKey ? "Testing..." : "Test Key"}
                            </button>

                            {steamKeyConfigured && (
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleRemoveSteamKey}
                                >
                                    Remove Key
                                </button>
                            )}

                        </div>

                        {/* Pending credential removal */}
                        {steamCredentialAction === "remove" && (

                            <div className="rsm-field">

                                <div className="rsm-help-text">
                                    Steam API key removal is pending.
                                    Click Save to confirm the removal.
                                </div>

                                <div className="rsm-form-actions">

                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={handleUndoSteamKeyRemoval}
                                    >
                                        Undo Removal
                                    </button>

                                </div>

                            </div>

                        )}

                        <div className="rsm-help-text">
                            Used to retrieve Steam player profiles and ban information.
                        </div>

                    </div>

                    <div className="rsm-field">

                        <label>Rust Maps API Key</label>

                        <input
                            type="text"
                            value={api.rustMapsKey}
                            onChange={e =>
                                setApi(a => ({
                                    ...a,
                                    rustMapsKey: e.target.value
                                }))
                            }
                            placeholder="Enter Rust Maps API key"
                        />

                        <div className="rsm-form-actions">

                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleTestRustMapsKey}
                            >
                                Get Key
                            </button>

                        </div>

                        <div className="rsm-help-text">
                            Used to generate and view map previews.
                        </div>

                    </div>

                    {/* uMod login */}
                    <div className="rsm-field">
                        <label>uMod Account</label>
                        <div className="rsm-inline">
                            <button className="btn btn-secondary" onClick={handleUmodLogin}>
                                {api.umodLoggedIn ? "Re‑Login to uMod" : "Login to uMod"}
                            </button>
                        </div>
                        <div className="rsm-help-text">
                            Used to check for updates and install plugins via uMod, it also allows RSM to check for updates.
                        </div>
                    </div>

                    {/* Codefling API */}
                    <div className="rsm-field">

                        <label>Codefling API Key</label>

                        <input
                            type="text"
                            value={api.codeflingKey}
                            onChange={e =>
                                setApi(a => ({
                                    ...a,
                                    codeflingKey: e.target.value
                                }))
                            }
                            placeholder="Enter Codefling API key"
                        />

                        <div className="rsm-form-actions">

                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleTestCodeflingKey}
                            >
                                Get Key
                            </button>

                        </div>

                        <div className="rsm-help-text">
                            Used to check for updates and install plugins via Carbon.
                        </div>

                    </div>
                </div>
            </section>

            <section className="rsm-section">
                <div className="rsm-section-header">
                    Services
                </div>
                <div className="rsm-section-grid">

                    <div className="rsm-setting-stack">

                        <div className="rsm-section-title">
                            Map Server
                        </div>

                        <div className="rsm-help-text">
                            The integrated map server is currently under development and
                            will be available in a future release.
                        </div>


                        {/* Future Map Server implementation 

                            <label>Listen IP</label>
                            <div className="rsm-box">
                                <input
                                    type="text"
                                    value={mapServer.listenIp}
                                    onChange={e =>
                                        setMapServer(s => ({ ...s, listenIp: e.target.value }))
                                    }
                                    placeholder="0.0.0.0"
                                />
                            </div>
                            <label>Port</label>
                            <div className="rsm-box">
                                <input
                                    type="text"
                                    value={mapServer.port}
                                    onChange={e =>
                                        setMapServer(s => ({ ...s, port: e.target.value }))
                                    }
                                    placeholder="7744"
                                />
                            </div>
                            <label>Map File</label>
                            <div className="rsm-inline">
                                <input
                                    type="text"
                                    value={mapServer.mapFile}
                                    onChange={e =>
                                        setMapServer(s => ({ ...s, mapFile: e.target.value }))
                                    }
                                    placeholder="Select a .map file"
                                    readOnly
                                />
                                <button className="btn btn-secondary" onClick={handleBrowseMap}>
                                    Browse…
                                </button>
                            </div>
                            <div className="rsm-inline">
                                <button className="btn btn-primary" onClick={handleStartMapServer}>
                                    Start Map Server
                                </button>
                            </div>

                            <div className="rsm-help-text">
                                You will need to allow RSM through your firewall and also forward the port on your router.
                            </div>

                            */}

                    </div>

                    <div className="rsm-setting-stack">
                        <div className="rsm-section-title">
                            RSM API Settings
                        </div>

                        <div className="rsm-field">
                            <label className="rsm-checkbox-row">
                                <input
                                    type="checkbox"
                                    checked={rsmApi.enabled}
                                    onChange={e =>
                                        setRsmApi(s => ({
                                            ...s,
                                            enabled: e.target.checked
                                        }))
                                    }
                                />
                                Enable RSM API
                            </label>
                        </div>
                        {rsmApi.enabled && (
                            <div className="rsm-section-grid">
                                <div className="rsm-field">
                                    <label>Host IP</label>
                                    <input
                                        type="text"
                                        value={rsmApi.listenIp}
                                        onChange={e =>
                                            setRsmApi(s => ({ ...s, listenIp: e.target.value }))
                                        }
                                        placeholder="0.0.0.0"
                                    />
                                </div>

                                <div className="rsm-field">
                                    <label>Port</label>
                                    <input
                                        type="text"
                                        value={rsmApi.port}
                                        onChange={e =>
                                            setRsmApi(s => ({ ...s, port: e.target.value }))
                                        }
                                        placeholder="7744"
                                    />
                                </div>
                            </div>)}
                        {rsmApi.enabled && (
                            <div className="rsm-field">
                                <label>API Key</label>
                                <input
                                    type="text"
                                    value={rsmApi.apiKey}
                                    onChange={e =>
                                        setRsmApi(s => ({ ...s, apiKey: e.target.value }))
                                    }
                                    placeholder="Auto‑generated or custom API key"
                                />
                            </div>)}
                        {rsmApi.enabled && (
                            <div className="rsm-setting-stack">
                                <div className="rsm-section-title">
                                    TLS Certificate Settings
                                </div>


                                <div className="rsm-field">
                                    <label className="rsm-checkbox-row">
                                        <input
                                            type="checkbox"
                                            checked={rsmApi.tlsEnabled}
                                            onChange={e =>
                                                setRsmApi(s => ({
                                                    ...s,
                                                    tlsEnabled: e.target.checked
                                                }))
                                            }
                                        />
                                        Enable TLS
                                    </label>
                                </div>
                            </div>)}

                        {rsmApi.enabled && rsmApi.tlsEnabled && (

                            <div className="rsm-setting-stack">

                                <div className="rsm-field">

                                    <label>TLS Certificate File (.crt)</label>

                                    <input
                                        type="text"
                                        value={rsmApi.certFile}
                                        onChange={e =>
                                            setRsmApi(s => ({
                                                ...s,
                                                certFile: e.target.value
                                            }))
                                        }
                                        placeholder="Path to certificate file"
                                    />

                                </div>

                                <div className="rsm-field">

                                    <label>TLS Key File (.key)</label>

                                    <input
                                        type="text"
                                        value={rsmApi.keyFile}
                                        onChange={e =>
                                            setRsmApi(s => ({
                                                ...s,
                                                keyFile: e.target.value
                                            }))
                                        }
                                        placeholder="Path to key file"
                                    />

                                </div>

                            </div>

                        )}
                        {rsmApi.enabled && (
                            <div className="rsm-inline">
                                <button className="btn btn-secondary" onClick={handleStartRsmApi}>
                                    Start RSM Server
                                </button>
                            </div>
                        )}
                    </div>

                </div>
            </section >

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Server Manager Settings
                </div>

                <div className="rsm-section-grid">

                    {/* TRAY ICON */}

                    <div className="rsm-field">

                        <label>Tray Icon</label>

                        <label className="rsm-checkbox-row">

                            <input
                                type="checkbox"
                                checked={manager.trayEnabled}
                                onChange={e =>
                                    setManager(s => ({
                                        ...s,
                                        trayEnabled: e.target.checked
                                    }))
                                }
                            />

                            Enable tray icon (minimise to tray)

                        </label>

                    </div>


                    {/* TRAY HOVER TITLE */}

                    <div className="rsm-field">

                        <label>Tray Hover Title</label>

                        <input
                            type="text"
                            value={manager.trayTitle}
                            onChange={e =>
                                setManager(s => ({
                                    ...s,
                                    trayTitle: e.target.value
                                }))
                            }
                            placeholder="Rust Server Manager"
                        />

                    </div>

                </div>

            </section>
            <section className="rsm-footer">
                <div className="rsm-inline">
                    <button className="btn btn-primary" onClick={handleSave}>
                        Save
                    </button>
                </div>

            </section>

            {/* -------------------------------------------------------
    STEAM API KEY REMOVAL CONFIRMATION
------------------------------------------------------- */}

            {confirmSteamKeyRemoval && (
                <ModalWarn
                    title="Remove Steam API Key"
                    message={
                        <>
                            <p>
                                Are you sure you want to remove the
                                configured Steam Web API key?
                            </p>

                            <p>
                                Removing this key will prevent RSM from
                                accessing Steam Web API features that
                                require authentication.
                            </p>

                            <p>
                                You can configure another key at any time.
                            </p>

                            <strong>
                                The key will only be removed when you
                                click Save.
                            </strong>
                        </>
                    }
                    confirmLabel="Remove Key"
                    cancelLabel="Cancel"
                    onCancel={cancelRemoveSteamKey}
                    onConfirm={confirmRemoveSteamKey}
                />
            )}

        </div >
    );
}
