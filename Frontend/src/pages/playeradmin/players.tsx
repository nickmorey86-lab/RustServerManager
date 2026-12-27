import "./players.css";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { ConnectedPlayers } from "./adminPages/connectedPlayers";
import { DisconnectedPlayers } from "./adminPages/disconnectedPlayers";
import { BannedPlayers } from "./adminPages/bannedPlayers";

import { ModalError } from "../../components/notificationsModal/errorModal";
import { ModalSave } from "../../components/notificationsModal/saveModal";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

type PlayerAdminTab =
    | "connected"
    | "disconnected"
    | "banned";


// -------------------------------------------------------
// COMPONENT
// -------------------------------------------------------

export function Players() {

    const [activeTab, setActiveTab] =
        useState<PlayerAdminTab>("connected");

    const [prevTab, setPrevTab] =
        useState<PlayerAdminTab | null>(null);

    const [isAnimating, setIsAnimating] =
        useState(false);

    const animationTimer =
        useRef<ReturnType<typeof setTimeout> | null>(null);


    // ---------------------------------------------------
    // NOTIFICATIONS
    // ---------------------------------------------------

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const closeError = () => setErrorMessage(null);
    const closeSave = () => setSaveMessage(null);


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
    // CHANGE ACTIVE TAB
    // ---------------------------------------------------

    const handleTabChange = (tab: PlayerAdminTab) => {

        if (tab === activeTab) return;

        // Cancel any previous animation timer.
        if (animationTimer.current !== null) {
            clearTimeout(animationTimer.current);
        }

        setPrevTab(activeTab);
        setActiveTab(tab);
        setIsAnimating(true);

        animationTimer.current = setTimeout(() => {

            setPrevTab(null);
            setIsAnimating(false);
            animationTimer.current = null;

        }, 400);
    };


    // ---------------------------------------------------
    // RENDER TAB CONTENT
    // ---------------------------------------------------

    const renderTabContent = (tab: PlayerAdminTab) => {

        switch (tab) {

            case "connected":
                return <ConnectedPlayers />;

            case "disconnected":
                return <DisconnectedPlayers />;

            case "banned":
                return <BannedPlayers />;

            default:
                return null;
        }
    };


    return (

        <div className="rsm-settings">
            <div className="rsm-inner-container">


                <section className="rsm-section">
                    <div className="rsm-section-header">
                        Player Administration
                    </div>

                </section>


                <div className="rsm-general-tabs-sidebar">
                    <button
                        type="button"
                        className={`btn btn-tab ${activeTab === "connected"
                                ? "tab-active"
                                : ""
                            }`}
                        onClick={() =>
                            handleTabChange("connected")
                        }
                    >
                        Connected Players
                    </button>


                    <button
                        type="button"
                        className={`btn btn-tab ${activeTab === "disconnected"
                                ? "tab-active"
                                : ""
                            }`}
                        onClick={() =>
                            handleTabChange("disconnected")
                        }
                    >
                        Disconnected Players
                    </button>


                    <button
                        type="button"
                        className={`btn btn-tab ${activeTab === "banned"
                                ? "tab-active"
                                : ""
                            }`}
                        onClick={() =>
                            handleTabChange("banned")
                        }
                    >
                        Banned Players
                    </button>
                </div>


                {/* -----------------------------------------
                    ANIMATED TAB CONTENT
                ----------------------------------------- */}

                <div className="players-tab-content">

                    {isAnimating && prevTab && (

                        <div className="tab-wrapper tab-exit">

                            {renderTabContent(prevTab)}

                        </div>

                    )}


                    <div
                        key={activeTab}
                        className={`tab-wrapper ${isAnimating
                                ? "tab-enter animating"
                                : ""
                            }`}
                    >

                        {renderTabContent(activeTab)}

                    </div>

                </div>

            </div>


            {/* -----------------------------------------
                ERROR NOTIFICATION
            ----------------------------------------- */}

            {errorMessage && createPortal(

                <ModalError
                    message={errorMessage}
                    onClose={closeError}
                />,

                document.body

            )}


            {/* -----------------------------------------
                SAVE NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="Player Administration"
                    message={saveMessage}
                    onClose={closeSave}
                />,

                document.body

            )}

        </div>
    );
}