import "./carbonModules.css";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ModalSave } from "../../../components/notificationsModal/saveModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";

import { CarbonModuleConfigModal } from "./carbonModuleConfigModal";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface CarbonModule {
    name: string;
    enabled: boolean;
}

interface ModuleGroup {
    title: string;
    modules: string[];
}


// -------------------------------------------------------
// MODULE GROUPS
// -------------------------------------------------------

const MODULE_GROUPS: ModuleGroup[] = [

    {
        title: "Administration & Moderation",
        modules: [
            "Admin",
            "AdminExtensions",
            "SelectiveEAC",
            "Vanish",
            "Whitelist"
        ]
    },

    {
        title: "Gameplay & Server Management",
        modules: [
            "AutoWipe",
            "GatherManager",
            "Hammer",
            "StackManager"
        ]
    },

    {
        title: "Interface & Utilities",
        modules: [
            "ColorPicker",
            "DatePicker",
            "File",
            "ImageDatabase",
            "Modal"
        ]
    }

];


// -------------------------------------------------------
// MODULE DISPLAY NAMES
// -------------------------------------------------------

const MODULE_NAMES: Record<string, string> = {

    Admin: "Admin",
    AdminExtensions: "Admin Extensions",
    AutoWipe: "Auto Wipe",
    ColorPicker: "Colour Picker",
    DatePicker: "Date Picker",
    File: "File",
    GatherManager: "Gather Manager",
    Hammer: "Hammer",
    ImageDatabase: "Image Database",
    Modal: "Modal",
    SelectiveEAC: "Selective EAC",
    StackManager: "Stack Manager",
    Vanish: "Vanish",
    Whitelist: "Whitelist"

};


// -------------------------------------------------------
// CARBON MODULES
// -------------------------------------------------------

export function CarbonModules() {

    // ---------------------------------------------------
    // STATE
    // ---------------------------------------------------

    const [modules, setModules] =
        useState<CarbonModule[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [selectedModule, setSelectedModule] =
        useState<string | null>(null);

    const [serverRunning, setServerRunning] =
        useState(true);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // LOAD MODULES
    // ---------------------------------------------------

    const loadModules = async () => {

        setLoading(true);

        try {

            const result =
                await window.frameworkManager.listCarbonModules();

            if (!result.success) {
                throw new Error(result.error);
            }

            setModules(result.modules);

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setLoading(false);

        }

    };


    // ---------------------------------------------------
    // INITIAL LOAD
    // ---------------------------------------------------

    useEffect(() => {

        void loadModules();

    }, []);


    // ---------------------------------------------------
    // SERVER STATUS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const checkStatus = async () => {

            try {

                const status =
                    await window.serverProcess.getStatus();

                if (!active) return;

                setServerRunning(
                    status.state !== "stopped" &&
                    status.state !== "failed"
                );

            } catch {

                if (active) {
                    setServerRunning(true);
                }

            }

        };

        void checkStatus();

        const unsubscribe =
            window.serverProcess.onStatusChange(
                status => {

                    if (!active) return;

                    setServerRunning(
                        status.state !== "stopped" &&
                        status.state !== "failed"
                    );

                }
            );

        return () => {

            active = false;
            unsubscribe();

        };

    }, []);


    // ---------------------------------------------------
    // MODULE SAVED
    // ---------------------------------------------------

    const handleModuleSaved = async (
        moduleName: string
    ) => {

        setSelectedModule(null);

        await loadModules();

        setSaveMessage(
            `${MODULE_NAMES[moduleName] ?? moduleName} configuration ` +
            "saved successfully. Start or restart your Rust " +
            "server to apply the changes."
        );

    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <div className="rsm-settings carbon-modules">

            {/* -----------------------------------------
                INFORMATION
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Carbon Modules
                </div>

                <div className="rsm-section-body">

                    <p className="rsm-help-text">

                        Select a module to view its purpose,
                        enable or disable it, and manage
                        its configuration.

                    </p>

                    <p className="rsm-help-text">

                        The Rust server must be stopped
                        before making changes. Start or
                        restart the server afterwards
                        to apply them.

                    </p>

                </div>

            </section>


            {/* -----------------------------------------
                LOADING
            ----------------------------------------- */}

            {loading && (

                <section className="rsm-section">

                    <div className="rsm-section-body">
                        Loading Carbon modules...
                    </div>

                </section>

            )}


            {/* -----------------------------------------
                MODULE GROUPS
            ----------------------------------------- */}

            {!loading && MODULE_GROUPS.map(group => (

                <section
                    key={group.title}
                    className="rsm-section"
                >

                    <div className="rsm-section-header">
                        {group.title}
                    </div>

                    <div className="rsm-section-body">

                        <div className="carbon-module-grid">

                            {group.modules.map(moduleName => {

                                const module = modules.find(
                                    item => item.name === moduleName
                                );

                                if (!module) {
                                    return null;
                                }

                                return (

                                    <button
                                        key={moduleName}
                                        type="button"
                                        className={
                                            "carbon-module-card " +
                                            (
                                                module.enabled
                                                    ? "carbon-module-enabled"
                                                    : "carbon-module-disabled"
                                            )
                                        }
                                        onClick={() =>
                                            setSelectedModule(moduleName)
                                        }
                                    >

                                        <span className="carbon-module-name">
                                            {MODULE_NAMES[moduleName] ?? moduleName}
                                        </span>

                                        <span
                                            className="carbon-module-icon-area"
                                            aria-hidden="true"
                                        />


                                    </button>

                                );

                            })}

                        </div>

                    </div>

                </section>

            ))}


            {/* -----------------------------------------
                CONFIGURATION MODAL
            ----------------------------------------- */}

            {selectedModule && (

                <CarbonModuleConfigModal
                    moduleName={selectedModule}
                    serverRunning={serverRunning}
                    onClose={() => setSelectedModule(null)}
                    onSaved={() => {
                        void handleModuleSaved(selectedModule);
                    }}
                    showError={setErrorMessage}
                />

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="Carbon Modules"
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