import "./frameworkInstaller.css";
import "./frameworkPages/frameworkOverview.css";

import { createPortal } from "react-dom";

import { ModalSave } from "../../components/notificationsModal/saveModal";

import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import { FrameworkInstall } from "./frameworkPages/frameworkInstall";

import { CarbonOverview } from "./frameworkPages/carbonOverview";
import { CarbonConfiguration } from "./frameworkPages/carbonConfiguration";
import { CarbonModules } from "./frameworkPages/carbonModules";

import { UmodOverview } from "./frameworkPages/umodOverview";
import { UmodConfiguration } from "./frameworkPages/umodConfiguration";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type FrameworkType =
    | "vanilla"
    | "carbon"
    | "umod"
    | "conflict"
    | "incomplete"
    | "missing";


export interface FrameworkStatus {
    framework: FrameworkType;
    serverPath: string;
    rustPresent: boolean;
    carbonDetected: boolean;
    umodDetected: boolean;
    message: string;
}


type FrameworkTab =
    | "install"
    | "carbonOverview"
    | "carbonConfiguration"
    | "carbonModules"
    | "umodOverview"
    | "umodConfiguration"
    | "status";


// -------------------------------------------------------
// FRAMEWORK MANAGER
// -------------------------------------------------------

export function FrameworkInstaller() {

    // ---------------------------------------------------
    // FRAMEWORK DETECTION
    // ---------------------------------------------------

    const [frameworkStatus, setFrameworkStatus] =
        useState<FrameworkStatus | null>(null);

    const [loading, setLoading] = useState(true);

    const [detectionError, setDetectionError] =
        useState<string | null>(null);

    // -------------------------------------------------------
    // FRAMEWORK NOTIFICATIONS
    // -------------------------------------------------------

    const [frameworkSaveMessage, setFrameworkSaveMessage] =
        useState<string | null>(null);

    // ---------------------------------------------------
    // ACTIVE PAGE
    // ---------------------------------------------------

    const [activeTab, setActiveTab] =
        useState<FrameworkTab>("status");


    // ---------------------------------------------------
    // SUBPAGE ANIMATION
    // ---------------------------------------------------

    const [prevTab, setPrevTab] =
        useState<FrameworkTab | null>(null);

    const [isAnimating, setIsAnimating] =
        useState(false);

    const animationTimer =
        useRef<ReturnType<typeof setTimeout> | null>(null);


    // ---------------------------------------------------
    // DETECT FRAMEWORK
    // ---------------------------------------------------

    const detectFramework = useCallback(async () => {

        setLoading(true);
        setDetectionError(null);

        try {

            const status =
                await window.frameworkManager.getStatus();

            setFrameworkStatus(status);

            window.dispatchEvent(
                new CustomEvent("rsm:framework-changed", {
                    detail: status
                })
            );

        } catch (error) {

            setFrameworkStatus(null);

            setDetectionError(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setLoading(false);

        }

    }, []);


    // ---------------------------------------------------
    // INITIAL DETECTION
    // ---------------------------------------------------

    useEffect(() => {

        void detectFramework();

    }, [detectFramework]);


    // ---------------------------------------------------
    // CLEAN UP ANIMATION TIMER
    // ---------------------------------------------------

    useEffect(() => {

        return () => {

            if (animationTimer.current !== null) {
                clearTimeout(animationTimer.current);
            }

        };

    }, []);

    // -------------------------------------------------------
    // CARBON UNINSTALL COMPLETED
    // -------------------------------------------------------

    const handleCarbonUninstalled = async (
        backupPath: string
    ) => {

        // Refresh the parent framework state.

        await detectFramework();

        // Display the notification from the parent.

        setFrameworkSaveMessage(
            "Carbon was uninstalled successfully.\n\n" +
            "Your Carbon files, plugins, configuration and data " +
            "have been preserved at:\n" +
            backupPath
        );

    };

    // -------------------------------------------------------
    // FRAMEWORK SWITCH COMPLETED
    // -------------------------------------------------------

    const handleFrameworkSwitched = async (
        backupPath: string,
        preservedData: boolean
    ) => {

        // Refresh framework detection.

        await detectFramework();

        // Display notification from the parent.

        setFrameworkSaveMessage(
            "Framework switched successfully from Carbon to uMod/Oxide.\n\n" +
            (
                preservedData
                    ? "Your Carbon files have been backed up and the selected " +
                    "plugin, configuration and data folders have been transferred.\n\n"
                    : "The old Carbon framework data was removed as requested.\n\n"
            ) +
            "Recovery backup location:\n" +
            backupPath
        );

    };

    // -------------------------------------------------------
    // UMOD UNINSTALL COMPLETED
    // -------------------------------------------------------

    const handleUmodUninstalled = async (
        backupPath: string
    ) => {

        await detectFramework();

        setFrameworkSaveMessage(
            "uMod/Oxide was uninstalled successfully.\n\n" +
            "Your framework backup is located at:\n" +
            backupPath
        );

    };


    // -------------------------------------------------------
    // UMOD TO CARBON SWITCH COMPLETED
    // -------------------------------------------------------

    const handleUmodToCarbonSwitched = async (
        backupPath: string,
        preservedData: boolean
    ) => {

        await detectFramework();

        setFrameworkSaveMessage(
            "Framework switched successfully from uMod/Oxide to Carbon.\n\n" +
            (
                preservedData
                    ? "Your Oxide data was preserved and compatible files were transferred.\n\n"
                    : "The old Oxide data was removed as requested.\n\n"
            ) +
            "Framework backup location:\n" +
            backupPath
        );

    };

    // ---------------------------------------------------
    // AVAILABLE NAVIGATION
    // ---------------------------------------------------

    const getAvailableTabs = (): {
        id: FrameworkTab;
        label: string;
    }[] => {

        if (loading || detectionError || !frameworkStatus) {

            return [
                { id: "status", label: "Framework Status" }
            ];

        }

        switch (frameworkStatus.framework) {

            case "vanilla":
                return [
                    { id: "install", label: "Framework Installer" }
                ];

            case "carbon":
                return [
                    { id: "carbonOverview", label: "Carbon Overview" },
                    { id: "carbonConfiguration", label: "Configuration" },
                    { id: "carbonModules", label: "Modules" }
                ];

            case "umod":
                return [
                    { id: "umodOverview", label: "uMod Overview" },
                    { id: "umodConfiguration", label: "Configuration" }
                ];

            default:
                return [
                    { id: "status", label: "Framework Status" }
                ];

        }

    };


    const availableTabs = getAvailableTabs();


    // ---------------------------------------------------
    // ENSURE ACTIVE PAGE IS AVAILABLE
    // ---------------------------------------------------

    const currentTab = availableTabs.some(
        tab => tab.id === activeTab
    )
        ? activeTab
        : availableTabs[0].id;


    // ---------------------------------------------------
    // CHANGE ACTIVE TAB
    // ---------------------------------------------------

    const handleTabChange = (tab: FrameworkTab) => {

        if (tab === currentTab) return;

        if (!availableTabs.some(item => item.id === tab)) {
            return;
        }

        if (animationTimer.current !== null) {
            clearTimeout(animationTimer.current);
        }

        setPrevTab(currentTab);
        setActiveTab(tab);
        setIsAnimating(true);

        animationTimer.current = setTimeout(() => {

            setPrevTab(null);
            setIsAnimating(false);
            animationTimer.current = null;

        }, 400);

    };


    // ---------------------------------------------------
    // RENDER FRAMEWORK STATUS
    // ---------------------------------------------------

    const renderFrameworkStatus = () => {

        let message = "Checking framework installation...";

        if (detectionError) {

            message =
                `Framework detection failed: ${detectionError}`;

        } else if (!loading && frameworkStatus) {

            switch (frameworkStatus.framework) {

                case "missing":
                    message =
                        "Rust Dedicated Server was not found. " +
                        "Please install Rust before installing a framework.";
                    break;

                case "incomplete":
                    message =
                        "An incomplete framework installation was detected. " +
                        "Resolve the installation before continuing.";
                    break;

                case "conflict":
                    message =
                        "Carbon and uMod installation files were both detected. " +
                        "Resolve the conflict before continuing.";
                    break;

                default:
                    message = frameworkStatus.message;
                    break;

            }

        }

        return (

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Framework Status
                </div>

                <div className="rsm-help-text">
                    {message}
                </div>

            </section>

        );

    };


    // ---------------------------------------------------
    // RENDER ACTIVE PAGE
    // ---------------------------------------------------

    const renderTabContent = (tab: FrameworkTab) => {

        switch (tab) {

            case "install":
                return (
                    <FrameworkInstall
                        onFrameworkInstalled={detectFramework}
                    />
                );

            case "carbonOverview":
                return (
                    <CarbonOverview
                        onCarbonUninstalled={handleCarbonUninstalled}
                        onFrameworkSwitched={handleFrameworkSwitched}
                    />
                );

            case "carbonConfiguration":
                return <CarbonConfiguration />;

            case "carbonModules":
                return <CarbonModules />;

            case "umodOverview":
                return (
                    <UmodOverview
                        onUmodUninstalled={handleUmodUninstalled}
                        onFrameworkSwitched={handleUmodToCarbonSwitched}
                    />
                );

            case "umodConfiguration":
                return <UmodConfiguration />;

            case "status":
            default:
                return renderFrameworkStatus();

        }

    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <div className="rsm-main-container">

            <div className="rsm-inner-container rsm-framework-installer">

                {/* PAGE HEADER */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Framework Manager
                    </div>

                </section>


                {/* FRAMEWORK NAVIGATION */}

                <div className="rsm-general-tabs-sidebar">

                    {availableTabs.map(tab => (

                        <button
                            key={tab.id}
                            type="button"
                            className={`btn btn-tab ${currentTab === tab.id
                                ? "tab-active"
                                : ""
                                }`}
                            onClick={() => handleTabChange(tab.id)}
                        >
                            {tab.label}
                        </button>

                    ))}

                </div>


                {/* -----------------------------------------
                    ANIMATED FRAMEWORK CONTENT
                ----------------------------------------- */}

                <div className="rsm-framework-content">

                    {isAnimating &&
                        prevTab &&
                        availableTabs.some(
                            tab => tab.id === prevTab
                        ) && (

                            <div className="tab-wrapper tab-exit">

                                {renderTabContent(prevTab)}

                            </div>

                        )}


                    <div
                        key={currentTab}
                        className={`tab-wrapper ${isAnimating &&
                            availableTabs.some(
                                tab => tab.id === prevTab
                            )
                            ? "tab-enter animating"
                            : ""
                            }`}
                    >

                        {renderTabContent(currentTab)}

                    </div>

                </div>

            </div>

            {/* -----------------------------------------
    FRAMEWORK SUCCESS NOTIFICATION
----------------------------------------- */}

            {frameworkSaveMessage && createPortal(

                <ModalSave
                    title="Carbon Framework"
                    message={frameworkSaveMessage}
                    onClose={() =>
                        setFrameworkSaveMessage(null)
                    }
                />,

                document.body

            )}

        </div>



    );

}