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
// COMPARE CARBON VERSIONS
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
// CARBON OVERVIEW PROPS
// -------------------------------------------------------

interface CarbonOverviewProps {
    onCarbonUninstalled: (backupPath: string) => Promise<void>;

    onFrameworkSwitched: (
        backupPath: string,
        preservedData: boolean
    ) => Promise<void>;
}


// -------------------------------------------------------
// CARBON OVERVIEW
// -------------------------------------------------------

export function CarbonOverview({
    onCarbonUninstalled,
    onFrameworkSwitched
}: CarbonOverviewProps) {


    // ---------------------------------------------------
    // FRAMEWORK STATUS
    // ---------------------------------------------------


    const [frameworkStatus, setFrameworkStatus] =
        useState<FrameworkStatus | null>(null);


    const [loading, setLoading] =
        useState(true);


    const [error, setError] =
        useState<string | null>(null);

    // -------------------------------------------------------
    // INSTALLED CARBON VERSION
    // -------------------------------------------------------


    const [installedVersion, setInstalledVersion] =
        useState<string | null>(null);


    const [versionLoading, setVersionLoading] =
        useState(true);


    const [versionError, setVersionError] =
        useState<string | null>(null);

    // -------------------------------------------------------
    // LATEST STABLE CARBON VERSION
    // -------------------------------------------------------

    const [latestVersion, setLatestVersion] =
        useState<string | null>(null);

    const [latestVersionLoading, setLatestVersionLoading] =
        useState(true);

    const [latestVersionError, setLatestVersionError] =
        useState<string | null>(null);

    // -------------------------------------------------------
    // CARBON MANAGEMENT
    // -------------------------------------------------------

    const [confirmUpdate, setConfirmUpdate] =
        useState(false);

    const [updating, setUpdating] =
        useState(false);

    // -------------------------------------------------------
    // CARBON UNINSTALL
    // -------------------------------------------------------

    const [confirmUninstall, setConfirmUninstall] =
        useState(false);

    const [uninstalling, setUninstalling] =
        useState(false);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    // -------------------------------------------------------
    // FRAMEWORK SWITCHING
    // -------------------------------------------------------

    const [confirmSwitch, setConfirmSwitch] =
        useState(false);

    const [confirmSwitchData, setConfirmSwitchData] =
        useState(false);

    const [checkingSwitch, setCheckingSwitch] =
        useState(false);

    const [switching, setSwitching] =
        useState(false);

    // ---------------------------------------------------
    // LOAD FRAMEWORK STATUS
    // ---------------------------------------------------


    useEffect(() => {


        let active = true;


        const loadFrameworkStatus = async () => {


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


        void loadFrameworkStatus();


        return () => {
            active = false;
        };


    }, []);

    // -------------------------------------------------------
    // LOAD INSTALLED CARBON VERSION
    // -------------------------------------------------------


    useEffect(() => {


        let active = true;


        const loadInstalledVersion = async () => {


            try {


                const result =
                    await window.frameworkManager.getCarbonInstalledVersion();


                if (!active) return;


                setInstalledVersion(
                    result.success ? result.version : null
                );


                setVersionError(
                    result.success
                        ? null
                        : result.error ??
                        "Unable to determine installed Carbon version."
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


        void loadInstalledVersion();


        return () => {
            active = false;
        };


    }, []);

    // -------------------------------------------------------
    // LOAD LATEST STABLE CARBON VERSION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadLatestVersion = async () => {

            try {

                const result =
                    await window.frameworkManager.getCarbonLatestVersion();

                if (!active) return;

                setLatestVersion(
                    result.success ? result.version : null
                );

                setLatestVersionError(
                    result.success
                        ? null
                        : result.error ??
                        "Unable to retrieve latest Carbon version."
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


    const carbonInstalled =
        frameworkStatus?.framework === "carbon";


    const installationLabel =
        loading
            ? "Checking..."
            : error
                ? "Unable to Check"
                : carbonInstalled
                    ? "Installed"
                    : "Not Detected";

    // -------------------------------------------------------
    // CARBON UPDATE STATUS
    // -------------------------------------------------------

    const updateChecking =
        versionLoading || latestVersionLoading;

    const versionComparison =
        installedVersion && latestVersion
            ? compareVersions(installedVersion, latestVersion)
            : null;

    const updateAvailable =
        versionComparison !== null && versionComparison < 0;

    const updateStatus =
        updateChecking
            ? "Checking..."
            : versionComparison === null
                ? "Unable to Check"
                : updateAvailable
                    ? "Update Available"
                    : versionComparison > 0
                        ? "Newer Version Installed"
                        : "Up to Date";

    // -------------------------------------------------------
    // UPDATE CARBON
    // -------------------------------------------------------

    const handleUpdateCarbon = async () => {

        if (updating || !updateAvailable) {
            return;
        }

        setUpdating(true);
        setConfirmUpdate(false);

        try {

            const result =
                await window.frameworkManager.updateCarbon();

            if (!result.success) {

                throw new Error(result.error);

            }

            setSaveMessage(
                "Carbon was updated successfully. Restart your Rust server to load the updated framework."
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
    // REQUEST CARBON UNINSTALL
    // -------------------------------------------------------

    const requestUninstallCarbon = async () => {

        if (uninstalling || updating || !carbonInstalled) {
            return;
        }

        try {

            const status =
                await window.serverProcess.getStatus();

            if (status.state !== "stopped") {

                setErrorMessage(
                    "Please stop your Rust server and wait for shutdown " +
                    "to complete before uninstalling Carbon."
                );

                return;
            }

            // Server is stopped. Show confirmation.

            setConfirmUninstall(true);

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to check the Rust server status."
            );

        }

    };

    // -------------------------------------------------------
    // UNINSTALL CARBON
    // -------------------------------------------------------

    const handleUninstallCarbon = async () => {

        if (uninstalling || updating || !carbonInstalled) {
            return;
        }

        setUninstalling(true);
        setConfirmUninstall(false);

        try {

            const result =
                await window.frameworkManager.uninstallCarbon();

            if (!result.success) {
                throw new Error(result.error);
            }

            // Parent handles both navigation and notification.

            await onCarbonUninstalled(result.backupPath);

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

        if (
            updating ||
            uninstalling ||
            checkingSwitch ||
            !carbonInstalled
        ) {
            return;
        }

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
                    : "Unable to check the Rust server status."
            );

        } finally {

            setCheckingSwitch(false);

        }

    };


    // -------------------------------------------------------
    // CONTINUE TO DATA OPTIONS
    // -------------------------------------------------------

    const continueFrameworkSwitch = () => {

        setConfirmSwitch(false);
        setConfirmSwitchData(true);

    };


    // -------------------------------------------------------
    // CANCEL FRAMEWORK SWITCH
    // -------------------------------------------------------

    const cancelFrameworkSwitch = () => {

        setConfirmSwitch(false);
        setConfirmSwitchData(false);

    };


    // -------------------------------------------------------
    // SELECT FRAMEWORK DATA HANDLING
    // -------------------------------------------------------

    // -------------------------------------------------------
    // SWITCH CARBON TO UMOD
    // -------------------------------------------------------

    const selectFrameworkDataOption = async (
        preserveData: boolean
    ) => {

        if (
            switching ||
            updating ||
            uninstalling ||
            !carbonInstalled
        ) {
            return;
        }

        setSwitching(true);
        setConfirmSwitchData(false);

        try {

            const result =
                await window.frameworkManager.switchCarbonToUmod(
                    preserveData
                );

            if (!result.success) {

                throw new Error(result.error);

            }

            // Parent handles navigation and success notification.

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
                    Carbon Framework
                </div>

                <div className="framework-overview-details">

                    <div className="framework-overview-name">
                        Carbon
                    </div>

                    <div className="framework-overview-meta">

                        <span
                            className={`framework-overview-status ${carbonInstalled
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
                        className={`framework-version-card ${updateAvailable
                            ? "framework-update-available"
                            : ""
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

                    {/* UPDATE CARBON */}

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                            updating ||
                            uninstalling ||
                            switching ||
                            checkingSwitch ||
                            confirmSwitch ||
                            confirmSwitchData ||
                            !carbonInstalled ||
                            !updateAvailable
                        }
                        onClick={() => setConfirmUpdate(true)}
                    >
                        {updating
                            ? "Updating..."
                            : "Update Carbon"}
                    </button>


                    {/* UNINSTALL CARBON */}

                    <button
                        type="button"
                        className="btn btn-del"
                        disabled={
                            updating ||
                            uninstalling ||
                            switching ||
                            checkingSwitch ||
                            confirmSwitch ||
                            confirmSwitchData ||
                            !carbonInstalled
                        }
                        onClick={() => {
                            void requestUninstallCarbon();
                        }}
                    >
                        {uninstalling
                            ? "Uninstalling..."
                            : "Uninstall Carbon"}
                    </button>


                    {/* SWITCH FRAMEWORK */}

                    <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={
                            updating ||
                            uninstalling ||
                            switching ||
                            checkingSwitch ||
                            confirmSwitch ||
                            confirmSwitchData ||
                            !carbonInstalled
                        }
                        onClick={() => {
                            void requestFrameworkSwitch();
                        }}
                    >
                        {switching
                            ? "Switching..."
                            : checkingSwitch
                                ? "Checking..."
                                : "Switch to uMod/Oxide"}
                    </button>

                </div>

                <p className="rsm-help-text">
                    Install the latest stable Carbon release while preserving
                    your existing plugins, configuration and data.
                </p>

            </section>


            {/* -----------------------------------------
                FRAMEWORK SWITCH CONFIRMATION
            ----------------------------------------- */}

            {confirmSwitch && createPortal(

                <ModalWarn
                    title="Switch Framework"
                    message={
                        "Are you sure you want to switch from Carbon to uMod/Oxide?\n\n" +
                        "Carbon will be removed from the active server installation " +
                        "and replaced with uMod/Oxide.\n\n" +
                        "You will be able to choose what happens to your existing " +
                        "Carbon plugins, configuration and data before proceeding."
                    }
                    confirmLabel="Continue"
                    cancelLabel="Cancel"
                    onCancel={cancelFrameworkSwitch}
                    onConfirm={continueFrameworkSwitch}
                />,

                document.body

            )}


            {/* -----------------------------------------
                FRAMEWORK DATA CONFIRMATION
            ----------------------------------------- */}

            {confirmSwitchData && (

                <FrameworkSwitchDataModal

                    frameworkName="Carbon"
                    destinationName="uMod/Oxide"

                    onPreserve={() => {
                        void selectFrameworkDataOption(true);
                    }}

                    onRemove={() => {
                        void selectFrameworkDataOption(false);
                    }}

                    onClose={cancelFrameworkSwitch}

                />

            )}


            {/* -----------------------------------------
                UNINSTALL CONFIRMATION
            ----------------------------------------- */}

            {confirmUninstall && createPortal(

                <ModalWarn
                    title="Uninstall Carbon"
                    message={
                        "Are you sure you want to uninstall Carbon?\n\n" +
                        "Carbon will be removed from your active server installation. " +
                        "Your plugins, configuration and data will be preserved " +
                        "in a backup.\n\n" +
                        "Your Rust server configuration and player data " +
                        "will remain untouched."
                    }
                    confirmLabel="Uninstall Carbon"
                    cancelLabel="Cancel"
                    onCancel={() => {

                        if (!uninstalling) {
                            setConfirmUninstall(false);
                        }

                    }}
                    onConfirm={() => {
                        void handleUninstallCarbon();
                    }}
                />,

                document.body

            )}


            {/* -----------------------------------------
                UPDATE CONFIRMATION
            ----------------------------------------- */}

            {confirmUpdate && createPortal(

                <ModalWarn
                    title="Update Carbon"
                    message={
                        "Are you sure you want to update Carbon? " +
                        "The Rust server must be stopped before updating."
                    }
                    confirmLabel="Update"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmUpdate(false)}
                    onConfirm={() => {
                        void handleUpdateCarbon();
                    }}
                />,

                document.body

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="Carbon Framework"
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