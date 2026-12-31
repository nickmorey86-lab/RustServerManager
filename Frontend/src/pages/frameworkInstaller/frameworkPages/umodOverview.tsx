import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ModalWarn } from "../../../components/notificationsModal/warningModal";
import { ModalSave } from "../../../components/notificationsModal/saveModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";
import { FrameworkSwitchDataModal } from "./frameworkSwitchModal/frameworkSwitchDataModal";

import type {
    FrameworkStatus
} from "../frameworkInstaller";


// -------------------------------------------------------
// UMOD OVERVIEW PROPS
// -------------------------------------------------------

interface UmodOverviewProps {

    onUmodUninstalled: (backupPath: string) => Promise<void>;

    onFrameworkSwitched: (
        backupPath: string,
        preservedData: boolean
    ) => Promise<void>;

}

// -------------------------------------------------------
// COMPARE UMOD VERSIONS
// -------------------------------------------------------

function compareVersions(
    installed: string,
    latest: string
): number {

    const installedParts = installed.split(".").map(Number);
    const latestParts = latest.split(".").map(Number);

    const length = Math.max(
        installedParts.length,
        latestParts.length
    );

    for (let i = 0; i < length; i++) {

        const installedPart = installedParts[i] ?? 0;
        const latestPart = latestParts[i] ?? 0;

        if (installedPart < latestPart) return -1;
        if (installedPart > latestPart) return 1;

    }

    return 0;

}

// -------------------------------------------------------
// UMOD OVERVIEW
// -------------------------------------------------------

export function UmodOverview({
    onUmodUninstalled,
    onFrameworkSwitched
}: UmodOverviewProps) {

    // ---------------------------------------------------
    // FRAMEWORK STATUS
    // ---------------------------------------------------

    const [frameworkStatus, setFrameworkStatus] =
        useState<FrameworkStatus | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // VERSION INFORMATION
    // ---------------------------------------------------

    const [installedVersion, setInstalledVersion] =
        useState<string | null>(null);

    const [versionLoading, setVersionLoading] =
        useState(true);

    const [versionError, setVersionError] =
        useState<string | null>(null);

    const [latestVersion, setLatestVersion] =
        useState<string | null>(null);

    const [latestVersionLoading, setLatestVersionLoading] =
        useState(true);

    const [latestVersionError, setLatestVersionError] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // MANAGEMENT STATE
    // ---------------------------------------------------

    const [confirmUpdate, setConfirmUpdate] =
        useState(false);

    const [updating, setUpdating] =
        useState(false);

    const [uninstalling, setUninstalling] =
        useState(false);

    const [switching, setSwitching] =
        useState(false);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [confirmUninstall, setConfirmUninstall] =
        useState(false);

    const [confirmSwitch, setConfirmSwitch] =
        useState(false);

    const [confirmSwitchData, setConfirmSwitchData] =
        useState(false);

    const [checkingSwitch, setCheckingSwitch] =
        useState(false);


    // ---------------------------------------------------
    // LOAD FRAMEWORK STATUS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadStatus = async () => {

            try {

                const status =
                    await window.frameworkManager.getStatus();

                if (!active) return;

                setFrameworkStatus(status);
                setError(null);

            } catch (error) {

                if (!active) return;

                setError(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

            } finally {

                if (active) {
                    setLoading(false);
                }

            }

        };

        void loadStatus();

        return () => {
            active = false;
        };

    }, []);


    // ---------------------------------------------------
    // LOAD INSTALLED VERSION
    // ---------------------------------------------------

    // -------------------------------------------------------
    // LOAD INSTALLED UMOD VERSION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadVersion = async () => {

            try {

                const result =
                    await window.frameworkManager.getUmodInstalledVersion();

                if (!active) return;

                setInstalledVersion(
                    result.success ? result.version : null
                );

                setVersionError(
                    result.success
                        ? null
                        : result.error ??
                        "Unable to retrieve the installed uMod version."
                );

            } catch (error) {

                if (!active) return;

                setInstalledVersion(null);

                setVersionError(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

            } finally {

                if (active) {
                    setVersionLoading(false);
                }

            }

        };

        void loadVersion();

        return () => {
            active = false;
        };

    }, []);

    // -------------------------------------------------------
    // LOAD LATEST UMOD VERSION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadLatestVersion = async () => {

            try {

                const result =
                    await window.frameworkManager.getUmodLatestVersion();

                if (!active) return;

                setLatestVersion(
                    result.success ? result.version : null
                );

                setLatestVersionError(
                    result.success
                        ? null
                        : result.error ??
                        "Unable to retrieve the latest uMod version."
                );

            } catch (error) {

                if (!active) return;

                setLatestVersion(null);

                setLatestVersionError(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

            } finally {

                if (active) {
                    setLatestVersionLoading(false);
                }

            }

        };

        void loadLatestVersion();

        return () => {
            active = false;
        };

    }, []);


    // ---------------------------------------------------
    // INSTALLATION STATUS
    // ---------------------------------------------------

    const umodInstalled =
        frameworkStatus?.framework === "umod";

    const installationLabel =
        loading
            ? "Checking..."
            : error
                ? "Unable to Check"
                : umodInstalled
                    ? "Installed"
                    : "Not Detected";

    // -------------------------------------------------------
    // UPDATE STATUS
    // -------------------------------------------------------

    const versionComparison =
        installedVersion && latestVersion
            ? compareVersions(installedVersion, latestVersion)
            : null;

    const updateAvailable =
        versionComparison !== null &&
        versionComparison < 0;

    const updateStatus =
        versionLoading || latestVersionLoading
            ? "Checking..."
            : versionComparison === null
                ? "Unable to Check"
                : updateAvailable
                    ? "Update Available"
                    : versionComparison > 0
                        ? "Newer Version Installed"
                        : "Up to Date";


    // -------------------------------------------------------
    // MANAGEMENT AVAILABILITY
    // -------------------------------------------------------

    const busy =
        updating ||
        uninstalling ||
        switching ||
        checkingSwitch;

    // -------------------------------------------------------
    // UPDATE UMOD
    // -------------------------------------------------------

    const handleUpdateUmod = async () => {

        if (busy || !umodInstalled || !updateAvailable) {
            return;
        }

        setConfirmUpdate(false);
        setUpdating(true);

        try {

            const result =
                await window.frameworkManager.updateUmod();

            if (!result.success) {
                throw new Error(result.error);
            }

            const installed =
                await window.frameworkManager.getUmodInstalledVersion();

            if (installed.success) {
                setInstalledVersion(installed.version);
            }

            setSaveMessage(
                "uMod/Oxide was updated successfully. " +
                "Restart Rust to load the updated framework."
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setUpdating(false);

        }

    };


    // -------------------------------------------------------
    // REQUEST UMOD UNINSTALL
    // -------------------------------------------------------

    const requestUninstallUmod = async () => {

        if (busy || !umodInstalled) return;

        try {

            const status =
                await window.serverProcess.getStatus();

            if (status.state !== "stopped") {

                setErrorMessage(
                    "Please stop your Rust server and wait for shutdown " +
                    "to complete before uninstalling uMod/Oxide."
                );

                return;
            }

            setConfirmUninstall(true);

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        }

    };


    // -------------------------------------------------------
    // UNINSTALL UMOD
    // -------------------------------------------------------

    const handleUninstallUmod = async () => {

        if (busy || !umodInstalled) return;

        setConfirmUninstall(false);
        setUninstalling(true);

        try {

            const result =
                await window.frameworkManager.uninstallUmod();

            if (!result.success) {
                throw new Error(result.error);
            }

            await onUmodUninstalled(result.backupPath);

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setUninstalling(false);

        }

    };


    // -------------------------------------------------------
    // REQUEST FRAMEWORK SWITCH
    // -------------------------------------------------------

    const requestFrameworkSwitch = async () => {

        if (busy || !umodInstalled) return;

        setCheckingSwitch(true);

        try {

            const status =
                await window.serverProcess.getStatus();

            if (status.state !== "stopped") {

                setErrorMessage(
                    "Please stop your Rust server and wait for shutdown " +
                    "to complete before switching frameworks."
                );

                return;
            }

            setConfirmSwitch(true);

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setCheckingSwitch(false);

        }

    };


    // -------------------------------------------------------
    // SWITCH UMOD TO CARBON
    // -------------------------------------------------------

    const handleSwitchUmodToCarbon = async (
        preserveData: boolean
    ) => {

        if (busy || !umodInstalled) return;

        setConfirmSwitchData(false);
        setSwitching(true);

        try {

            const result =
                await window.frameworkManager.switchUmodToCarbon(
                    preserveData
                );

            if (!result.success) {
                throw new Error(result.error);
            }

            await onFrameworkSwitched(
                result.backupPath,
                preserveData
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setSwitching(false);

        }

    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <div className="rsm-framework-overview">

            {/* -----------------------------------------
                FRAMEWORK OVERVIEW
            ----------------------------------------- */}

            <section className="rsm-section framework-overview-section">

                <div className="rsm-section-header">
                    uMod Framework
                </div>

                <div className="framework-overview-details">

                    <div className="framework-overview-name">
                        uMod/Oxide
                    </div>

                    <div className="framework-overview-meta">

                        <span
                            className={`framework-overview-status ${umodInstalled
                                ? "framework-installed"
                                : "framework-unavailable"
                                }`}
                        >

                            <span className="framework-status-dot" />

                            {installationLabel}

                        </span>

                        <span className="rsm-help-text">

                            {error
                                ? error
                                : frameworkStatus?.message ??
                                "Checking framework installation..."}

                        </span>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                VERSION INFORMATION
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Version Information
                </div>

                <div className="framework-version-grid">

                    {/* INSTALLED VERSION */}

                    <div
                        className={`framework-version-card ${updateAvailable ? "framework-update-available" : ""
                            }`}
                    >

                        <div className="framework-version-label">
                            Installed Version
                        </div>

                        <div
                            className="framework-version-value"
                            title={versionError ?? undefined}
                        >
                            {versionLoading
                                ? "Checking..."
                                : installedVersion ?? "Not Available"}
                        </div>

                    </div>


                    {/* LATEST STABLE VERSION */}

                    <div className="framework-version-card">

                        <div className="framework-version-label">
                            Latest Stable Version
                        </div>

                        <div
                            className="framework-version-value"
                            title={latestVersionError ?? undefined}
                        >
                            {latestVersionLoading
                                ? "Checking..."
                                : latestVersion ?? "Not Available"}
                        </div>

                    </div>


                    {/* UPDATE STATUS */}

                    <div className="framework-version-card">

                        <div className="framework-version-label">
                            Update Status
                        </div>

                        <div className="framework-version-value">
                            {updateStatus}
                        </div>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
    FRAMEWORK MANAGEMENT
----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Framework Management
                </div>

                <div className="rsm-topper">

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                            busy ||
                            !umodInstalled ||
                            !updateAvailable
                        }
                        onClick={() => setConfirmUpdate(true)}
                    >
                        {updating ? "Updating..." : "Update uMod"}
                    </button>

                    <button
                        type="button"
                        className="btn btn-del"
                        disabled={busy || !umodInstalled}
                        onClick={() => {
                            void requestUninstallUmod();
                        }}
                    >
                        {uninstalling
                            ? "Uninstalling..."
                            : "Uninstall uMod"}
                    </button>

                    <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || !umodInstalled}
                        onClick={() => {
                            void requestFrameworkSwitch();
                        }}
                    >
                        {switching
                            ? "Switching..."
                            : "Switch to Carbon"}
                    </button>

                </div>

                <p className="rsm-help-text">
                    Manage your installed uMod/Oxide framework while
                    preserving your Rust server configuration and player data.
                </p>

            </section>


            {confirmUninstall && createPortal(

                <ModalWarn
                    title="Uninstall uMod/Oxide"
                    message={
                        "Are you sure you want to uninstall uMod/Oxide?\n\n" +
                        "RSM will restore Vanilla Rust and remove the active " +
                        "Oxide framework files.\n\n" +
                        "Your Oxide plugins, configuration and data will be " +
                        "preserved in a backup."
                    }
                    confirmLabel="Uninstall uMod"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmUninstall(false)}
                    onConfirm={() => {
                        void handleUninstallUmod();
                    }}
                />,

                document.body

            )}

            {confirmSwitch && createPortal(

                <ModalWarn
                    title="Switch Framework"
                    message={
                        "Are you sure you want to switch from uMod/Oxide to Carbon?\n\n" +
                        "uMod/Oxide will be removed from the active installation " +
                        "and replaced with Carbon.\n\n" +
                        "You can choose whether to preserve your existing " +
                        "plugins, configuration and data before proceeding."
                    }
                    confirmLabel="Continue"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmSwitch(false)}
                    onConfirm={() => {

                        setConfirmSwitch(false);
                        setConfirmSwitchData(true);

                    }}
                />,

                document.body

            )}

            {confirmSwitchData && (

                <FrameworkSwitchDataModal
                    frameworkName="uMod/Oxide"
                    destinationName="Carbon"

                    onPreserve={() => {
                        void handleSwitchUmodToCarbon(true);
                    }}

                    onRemove={() => {
                        void handleSwitchUmodToCarbon(false);
                    }}

                    onClose={() => setConfirmSwitchData(false)}
                />

            )}


            {/* -----------------------------------------
                UPDATE CONFIRMATION
            ----------------------------------------- */}

            {confirmUpdate && createPortal(

                <ModalWarn
                    title="Update uMod"
                    message={
                        "Are you sure you want to update uMod/Oxide? " +
                        "The Rust server must be stopped before updating."
                    }
                    confirmLabel="Update"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmUpdate(false)}
                    onConfirm={() => {
                        void handleUpdateUmod();
                    }}
                />,

                document.body

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="uMod Framework"
                    message={saveMessage}
                    onClose={() => setSaveMessage(null)}
                />,

                document.body

            )}


            {/* -----------------------------------------
                ERROR NOTIFICATION
            ----------------------------------------- */}

            {errorMessage && createPortal(

                <ModalError
                    message={errorMessage}
                    onClose={() => setErrorMessage(null)}
                />,

                document.body

            )}

        </div>

    );

}