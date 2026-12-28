import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ModalError } from "../../components/notificationsModal/errorModal";
import { ModalSave } from "../../components/notificationsModal/saveModal";
import "./serverInstaller.css";

interface InstallationStatus {
    configured: boolean;
    workspacePath: string;
    serverName: string;
    steamCMDPath: string;
    rustServersPath: string;
    serverPath: string;
    userPreferencesPath: string;
    workspaceExists: boolean;
    steamCMDPresent: boolean;
    steamCMDInstalled: boolean;
    rustPresent: boolean;
    rustInstalled: boolean;
}

export function ServerInstaller() {
    const [status, setStatus] = useState<InstallationStatus | null>(null);
    const [selectedPath, setSelectedPath] = useState("");
    const [serverName, setServerName] = useState("Server1");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [installingSteamCMD, setInstallingSteamCMD] = useState(false);
    const [steamCMDProgress, setSteamCMDProgress] = useState({
        stage: "",
        message: "",
        percent: 0
    });
    const [installingRust, setInstallingRust] = useState(false);
    const [rustProgress, setRustProgress] = useState({
        stage: "",
        message: "",
        percent: 0
    });

    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        async function loadStatus() {
            try {
                const result = await window.serverInstaller.getStatus();
                if (cancelled) return;
                setStatus(result);
                setSelectedPath(result.configured ? result.workspacePath : "");
                setServerName(result.serverName);
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : String(err));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void loadStatus();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        const unsubscribe = window.serverInstaller.onSteamCMDProgress(
            (progress) => {
                setSteamCMDProgress(previous => ({
                    stage: progress.stage,
                    message: progress.message,
                    percent: progress.percent ?? previous.percent
                }));
            }
        );

        return unsubscribe;
    }, []);

    useEffect(() => {
        const unsubscribe = window.serverInstaller.onRustInstallProgress(
            (progress) => {
                setRustProgress(previous => ({
                    stage: progress.stage,
                    message: progress.message,
                    percent: progress.percent ?? previous.percent
                }));
            }
        );

        return unsubscribe;
    }, []);

    async function handleBrowse() {
        try {
            const directory = await window.serverInstaller.selectDirectory();
            if (directory) setSelectedPath(directory);
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        }
    }

    async function handleSave() {
        if (!selectedPath.trim()) {
            setError("Please select a workspace directory.");
            return;
        }
        if (!serverName.trim()) {
            setError("Please enter a server directory name.");
            return;
        }
        setSaving(true);
        try {
            const result = await window.serverInstaller.saveDirectory(selectedPath, serverName);
            if (!result.success) {
                setError(result.error);
                return;
            }
            setStatus(result.status);
            setSelectedPath(result.status.workspacePath);
            setServerName(result.status.serverName);
            setMessage("Workspace and server directory saved successfully.");
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setSaving(false);
        }
    }

    async function handleInstallSteamCMD() {

        if (!status?.configured || installingSteamCMD) {
            return;
        }

        setInstallingSteamCMD(true);

        setSteamCMDProgress({
            stage: "starting",
            message: "Preparing SteamCMD installation...",
            percent: 0
        });

        try {

            const result =
                await window.serverInstaller.installSteamCMD();

            const updatedStatus =
                await window.serverInstaller.getStatus();

            setStatus(updatedStatus);

            if (!result.success) {
                setError(result.error);
                return;
            }

            setMessage(
                "SteamCMD has been installed successfully."
            );

        } catch (err) {

            setError(
                err instanceof Error
                    ? err.message
                    : String(err)
            );

        } finally {

            setInstallingSteamCMD(false);

        }
    }

    async function handleInstallRust() {
        if (
            !status?.configured ||
            !status.steamCMDInstalled ||
            status.rustInstalled ||
            installingRust ||
            installingSteamCMD
        ) {
            return;
        }

        setInstallingRust(true);

        const recovering = status.rustPresent;

        setRustProgress({
            stage: "starting",
            message: recovering
                ? "Preparing to complete Rust Dedicated Server installation..."
                : "Preparing Rust Dedicated Server installation...",
            percent: 0
        });

        try {
            const result = await window.serverInstaller.installRustServer();

            const updatedStatus = await window.serverInstaller.getStatus();

            setStatus(updatedStatus);

            if (!result.success) {
                setError(result.error);
                return;
            }

            if (!updatedStatus.rustInstalled) {
                setError(
                    "SteamCMD completed, but RSM could not verify the Rust Dedicated Server installation."
                );
                return;
            }

            setMessage(
                recovering
                    ? "Rust Dedicated Server installation has been completed and verified successfully."
                    : "Rust Dedicated Server has been installed and verified successfully."
            );

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : String(err)
            );

        } finally {
            setInstallingRust(false);
        }
    }

    async function handleRefresh() {
        setRefreshing(true);
        try {
            const result = await window.serverInstaller.getStatus();
            setStatus(result);
            // Deliberately do not overwrite edited, unsaved form fields.
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
        } finally {
            setRefreshing(false);
        }
    }

    return (

        <div className="rsm-main-container">

            <div className="rsm-inner-container rsm-server-installer">

                <section className="rsm-section">
                    <div className="rsm-section-header">Server Installer</div>
                </section>

                <section className="rsm-section">
                    <div className="rsm-section-header">Installation Directory</div>
                    <div className="rsm-section-subtitle">
                        Choose where RSM will store SteamCMD and Rust server files.
                    </div>
                    <div className="rsm-field">
                        <label htmlFor="rsm-workspace-directory">Workspace Directory</label>
                        <input
                            id="rsm-workspace-directory"
                            type="text"
                            value={selectedPath}
                            placeholder="Select an installation directory"
                            readOnly
                        />
                    </div>
                    <div className="rsm-field">
                        <label htmlFor="rsm-server-directory-name">Server Directory Name</label>
                        <input
                            id="rsm-server-directory-name"
                            type="text"
                            value={serverName}
                            maxLength={64}
                            onChange={(e) => setServerName(e.target.value)}
                            placeholder="e.g. DevelopmentServer"
                        />
                    </div>

                    <div className="rsm-topper">

                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={handleBrowse}
                            disabled={
                                loading ||
                                saving ||
                                installingSteamCMD ||
                                installingRust
                            }
                        >
                            Browse
                        </button>

                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleSave}
                            disabled={
                                loading ||
                                saving ||
                                installingSteamCMD ||
                                installingRust
                            }
                        >
                            {saving ? "Saving..." : "Save Directory"}
                        </button>

                    </div>
                </section>

                {/* -----------------------------------------
    INSTALLATION STATUS
----------------------------------------- */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Installation Status
                    </div>

                    {loading ? (

                        <div className="rsm-help-text">
                            Checking installation directories...
                        </div>

                    ) : status ? (

                        <>

                            {/* WORKSPACE INFORMATION */}

                            <div className="rsm-section-grid">

                                <div className="rsm-field">

                                    <label>Workspace</label>

                                    <div className="rsm-installer-path">
                                        {status.configured
                                            ? status.workspacePath
                                            : "Not configured"}
                                    </div>

                                </div>

                                <div className="rsm-field">

                                    <label>Server Directory</label>

                                    <div className="rsm-installer-path">
                                        {status.serverName}
                                    </div>

                                </div>

                            </div>


                            {/* INSTALLATION STATUS CARDS */}

                            <div className="rsm-installer-status-grid">

                                {/* STEAMCMD */}

                                <div
                                    className={`rsm-installer-status-card ${status.steamCMDInstalled
                                        ? "installed"
                                        : status.steamCMDPresent
                                            ? "incomplete"
                                            : "missing"
                                        }`}
                                >

                                    <div className="rsm-installer-status-title">
                                        SteamCMD
                                    </div>

                                    <div className="rsm-installer-status-value">

                                        <span className="rsm-installer-status-dot" />

                                        {status.steamCMDInstalled
                                            ? "Installed"
                                            : status.steamCMDPresent
                                                ? "Requires Initialisation"
                                                : "Not Installed"}

                                    </div>

                                    <div className="rsm-installer-path">
                                        {status.steamCMDPath}
                                    </div>

                                </div>


                                {/* RUST SERVER */}

                                <div
                                    className={`rsm-installer-status-card ${status.rustInstalled
                                        ? "installed"
                                        : status.rustPresent
                                            ? "incomplete"
                                            : "missing"
                                        }`}
                                >

                                    <div className="rsm-installer-status-title">
                                        Rust Dedicated Server
                                    </div>

                                    <div className="rsm-installer-status-value">

                                        <span className="rsm-installer-status-dot" />

                                        {status.rustInstalled
                                            ? "Installed"
                                            : status.rustPresent
                                                ? "Requires Completion"
                                                : "Not Installed"}

                                    </div>

                                    <div className="rsm-installer-path">
                                        {status.serverPath}
                                    </div>

                                </div>

                            </div>


                            <div className="rsm-topper">

                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleRefresh}
                                    disabled={
                                        saving ||
                                        refreshing ||
                                        installingSteamCMD ||
                                        installingRust
                                    }
                                >
                                    {refreshing
                                        ? "Checking..."
                                        : "Refresh Status"}
                                </button>

                            </div>

                        </>

                    ) : (

                        <div className="rsm-help-text">
                            Installation information unavailable.
                        </div>

                    )
                    }

                </section >
                <section className="rsm-section">

                    <div className="rsm-section-header">
                        SteamCMD Installation
                    </div>

                    <div className="rsm-section-subtitle">
                        Download and install SteamCMD directly from Valve.
                    </div>

                    <div className="rsm-section-title">

                        <label>Installation Location</label>

                        <div className="rsm-field">
                            {status?.steamCMDPath ?? "Configure a workspace first"}
                        </div>

                    </div>

                    <div className="rsm-topper">

                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleInstallSteamCMD}
                            disabled={
                                !status?.configured ||
                                status.steamCMDInstalled ||
                                installingSteamCMD
                            }
                        >
                            {installingSteamCMD
                                ? "Initialising..."
                                : status?.steamCMDInstalled
                                    ? "SteamCMD Installed"
                                    : status?.steamCMDPresent
                                        ? "Complete SteamCMD Setup"
                                        : "Install SteamCMD"}
                        </button>

                    </div>

                    {/* -----------------------------------------
    STEAMCMD INSTALLATION PROGRESS
----------------------------------------- */}

                    {installingSteamCMD && (

                        <div className="rsm-installer-progress" role="status">

                            <div className="rsm-section-title">
                                Installation Progress
                            </div>

                            <progress
                                value={steamCMDProgress.percent}
                                max={100}
                            />

                            <div className="rsm-help-text">
                                {steamCMDProgress.message}
                            </div>

                        </div>

                    )}
                </section>

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Rust Dedicated Server Installation
                    </div>

                    <div className="rsm-section-subtitle">
                        Download and install Rust Dedicated Server using SteamCMD.
                    </div>

                    <div className="rsm-section-title">

                        <label>Installation Location</label>

                        <div className="rsm-field">
                            {status?.serverPath ?? "Configure a workspace first"}
                        </div>

                    </div>

                    <div className="rsm-topper">

                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleInstallRust}
                            disabled={
                                !status?.configured ||
                                !status.steamCMDInstalled ||
                                status.rustInstalled ||
                                installingRust ||
                                installingSteamCMD
                            }
                        >
                            {installingRust
                                ? "Installing Rust Server..."
                                : status?.rustInstalled
                                    ? "Rust Server Installed"
                                    : status?.rustPresent
                                        ? "Complete Installation"
                                        : "Install Rust Server"}
                        </button>

                    </div>

                    {/* -----------------------------------------
    RUST INSTALLATION PROGRESS
----------------------------------------- */}

                    {installingRust && (

                        <div className="rsm-installer-progress" role="status">

                            <div className="rsm-section-title">
                                Rust Installation Progress
                            </div>

                            <progress
                                value={rustProgress.percent}
                                max={100}
                            />

                            <div className="rsm-help-text">
                                {rustProgress.message}
                            </div>

                        </div>

                    )}

                </section>
                {
                    error && createPortal(
                        <ModalError
                            title="Server Installer Error"
                            message={error}
                            onClose={() => setError(null)}
                        />,
                        document.body
                    )
                }
                {
                    message && createPortal(
                        <ModalSave
                            title="Server Installer"
                            message={message}
                            onClose={() => setMessage(null)}
                        />,
                        document.body
                    )
                }
            </div >
        </div >
    );
}
