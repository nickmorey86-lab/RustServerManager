import "./frameworkInstaller.css";

import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import { FrameworkOverview } from "./frameworkPages/frameworkOverview";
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
// FRAMEWORK INSTALLER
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
    // DETECT / REFRESH FRAMEWORK
    // ---------------------------------------------------

    const detectFramework = useCallback(async () => {

        setLoading(true);
        setDetectionError(null);

        try {

            const status =
                await window.frameworkManager.getStatus();

            setFrameworkStatus(status);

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


    // ---------------------------------------------------
    // AVAILABLE NAVIGATION
    // ---------------------------------------------------

    const getAvailableTabs = (): {
        id: FrameworkTab;
        label: string;
    }[] => {

        switch (frameworkStatus?.framework) {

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
                return <CarbonOverview />;

            case "carbonConfiguration":
                return <CarbonConfiguration />;

            case "carbonModules":
                return <CarbonModules />;

            case "umodOverview":
                return <UmodOverview />;

            case "umodConfiguration":
                return <UmodConfiguration />;

            case "status":
            default:
                return (
                    <FrameworkOverview
                        status={frameworkStatus}
                        loading={loading}
                        error={detectionError}
                        onRefresh={detectFramework}
                    />
                );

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
                        availableTabs.some(tab => tab.id === prevTab) && (

                            <div className="tab-wrapper tab-exit">

                                {renderTabContent(prevTab)}

                            </div>

                        )}


                    <div
                        key={currentTab}
                        className={`tab-wrapper ${isAnimating &&
                            availableTabs.some(tab => tab.id === prevTab)
                            ? "tab-enter animating"
                            : ""
                            }`}
                    >

                        {renderTabContent(currentTab)}

                    </div>

                </div>

            </div>

        </div>

    );

}