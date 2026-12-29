import { useTheme } from "../../settings/settingsTabs/themes/themeContext";

import { useState } from "react";
import { createPortal } from "react-dom";

import { ModalError } from "../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../components/notificationsModal/saveModal";


// -------------------------------------------------------
// PROPS
// -------------------------------------------------------

interface FrameworkInstallProps {
    onFrameworkInstalled: () => Promise<void>;
}



// -------------------------------------------------------
// FRAMEWORK INSTALLER
// -------------------------------------------------------

export function FrameworkInstall({
    onFrameworkInstalled
}: FrameworkInstallProps) {

    const { activeTheme } = useTheme();

    const carbonIcon = activeTheme?.icons?.carbon;

    const umodIcon = activeTheme?.icons?.oxide;

    // -------------------------------------------------------
    // INSTALLATION STATE
    // -------------------------------------------------------

    const [installing, setInstalling] =
        useState<"carbon" | "umod" | null>(null);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [saveTitle, setSaveTitle] =
        useState("Framework Installed");


    // -------------------------------------------------------
    // INSTALL CARBON
    // -------------------------------------------------------

    const handleInstallCarbon = async () => {

        if (installing) return;

        setInstalling("carbon");

        try {

            const result =
                await window.frameworkManager.installCarbon();

            if (!result.success) {
                throw new Error(result.error);
            }

            setSaveTitle("Carbon Installed");

            setSaveMessage(
                "Carbon has been installed successfully."
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Carbon installation failed."
            );

        } finally {

            setInstalling(null);

        }

    };

    // -------------------------------------------------------
    // INSTALL UMOD
    // -------------------------------------------------------

    const handleInstallUmod = async () => {

        if (installing) return;

        setInstalling("umod");

        try {

            const result =
                await window.frameworkManager.installUmod();

            if (!result.success) {
                throw new Error(result.error);
            }

            setSaveTitle("uMod Installed");

            setSaveMessage(
                "uMod/Oxide has been installed successfully."
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "uMod installation failed."
            );

        } finally {

            setInstalling(null);

        }



    };


    return (

        <>

            <div className="rsm-framework-install">

                {/* -----------------------------------------
                INTRODUCTION
            ----------------------------------------- */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Framework Installer
                    </div>

                    <div className="rsm-help-text">
                        Choose a framework for your Rust server.
                        Only one framework can be installed at a time.
                    </div>

                </section>


                {/* -----------------------------------------
                FRAMEWORK SELECTION
            ----------------------------------------- */}

                <div className="rsm-framework-cards">

                    {/* -------------------------------------
                    CARBON
                ------------------------------------- */}

                    <section className="rsm-section rsm-framework-card">

                        <div className="rsm-framework-card-accent" />

                        <div className="rsm-framework-card-logo">

                            {carbonIcon && (
                                <img
                                    src={carbonIcon}
                                    alt="Carbon"
                                />
                            )}

                        </div>

                        <div className="rsm-framework-card-title">
                            Carbon
                        </div>

                        <div className="rsm-framework-card-description">
                            A modern Rust modding framework with
                            advanced configuration and module management.
                        </div>

                        <div className="rsm-framework-card-features">

                            <span>Plugin Support</span>
                            <span>Framework Configuration</span>
                            <span>Carbon Modules</span>
                            <span>Module Configuration</span>

                        </div>

                        <div className="rsm-framework-card-action">

                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={installing !== null}
                                onClick={() => void handleInstallCarbon()}
                            >
                                {installing === "carbon"
                                    ? "Installing Carbon..."
                                    : "Install Carbon"}
                            </button>

                        </div>

                    </section>


                    {/* -------------------------------------
                    UMOD / OXIDE
                ------------------------------------- */}

                    <section className="rsm-section rsm-framework-card">

                        <div className="rsm-framework-card-accent" />

                        <div className="rsm-framework-card-logo">

                            {umodIcon && (
                                <img
                                    src={umodIcon}
                                    alt="uMod / Oxide"
                                />
                            )}

                        </div>

                        <div className="rsm-framework-card-title">
                            uMod / Oxide
                        </div>

                        <div className="rsm-framework-card-description">
                            An established Rust modding framework
                            offering plugin support and configuration management.
                        </div>

                        <div className="rsm-framework-card-features">

                            <span>Plugin Support</span>
                            <span>Plugin Configuration</span>
                            <span>Permissions Management</span>
                            <span>Plugin Ecosystem</span>

                        </div>

                        <div className="rsm-framework-card-action">

                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={installing !== null}
                                onClick={() => void handleInstallUmod()}
                            >
                                {installing === "umod"
                                    ? "Installing uMod..."
                                    : "Install uMod"}
                            </button>

                        </div>

                    </section>

                </div>

            </div>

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


            {/* -----------------------------------------
            SUCCESS NOTIFICATION
        ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title={saveTitle}
                    message={saveMessage}
                    onClose={() => {
                        setSaveMessage(null);
                        void onFrameworkInstalled();
                    }}
                />,

                document.body

            )}

        </>

    );

}
