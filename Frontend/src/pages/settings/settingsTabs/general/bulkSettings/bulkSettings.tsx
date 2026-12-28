import { useState } from "react";
import "./bulkSettings.css";
import { APIServices } from "./generalSubPages/apiServices/apiServices";
import { ChatRules } from "./generalSubPages/chatRules/chatRules";
import { AntiCheatSettings } from "./generalSubPages/antiCheatSettings/antiCheatSettings";
import { OtherStuff } from "./generalSubPages/otherStuff/otherStuff";
import { LanguageFilter } from "./generalSubPages/languageFilter/languageFilter"
import { ModalError } from "../../../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../../../components/notificationsModal/saveModal";

export function BulkSettings() {
    const [activeTab, setActiveTab] = useState("apiServices");
    const [prevTab, setPrevTab] = useState<string | null>(null);
    const [isAnimating, setIsAnimating] = useState(false);

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const closeError = () => setErrorMessage(null);
    const closeSave = () => setSaveMessage(null);

    const handleTabChange = (tab: string) => {
        if (tab === activeTab) return;

        setPrevTab(activeTab);
        setActiveTab(tab);
        setIsAnimating(true);

        setTimeout(() => {
            setPrevTab(null);
            setIsAnimating(false);
        }, 400);
    };

    const renderTabContent = (tab: string) => {
        switch (tab) {
            case "apiServices":
                return (
                    <APIServices
                        showError={setErrorMessage}
                        showSave={setSaveMessage}
                    />
                );
            case "chatRules":
                return (
                    <ChatRules
                        showError={setErrorMessage}
                        showSave={setSaveMessage}
                    />
                );
            case "languageFilter":
                return (
                    <LanguageFilter
                        showError={setErrorMessage}
                        showSave={setSaveMessage}
                    />
                );
            case "antiCheatSettings":
                return (
                    <AntiCheatSettings
                        showError={setErrorMessage}
                        showSave={setSaveMessage}
                    />
                );
            case "otherStuff":
                return (
                    <OtherStuff
                        showError={setErrorMessage}
                        showSave={setSaveMessage}
                    />
                );
            default:
                return null;
        }
    };

    return (
        <div className="rsm-general-tab">
            <div className="rsm-general-tabs-sidebar">
                <button
                    className={`btn btn-tab ${activeTab === "apiServices" ? "tab-active" : ""}`}
                    onClick={() => handleTabChange("apiServices")}
                >
                    API Services
                </button>
                <button
                    className={`btn btn-tab ${activeTab === "chatRules" ? "tab-active" : ""}`}
                    onClick={() => handleTabChange("chatRules")}
                >
                    Chat Rules
                </button>
                <button
                    className={`btn btn-tab ${activeTab === "languageFilter" ? "tab-active" : ""}`}
                    onClick={() => handleTabChange("languageFilter")}>
                    Language Filter

                </button>
                <button
                    className={`btn btn-tab ${activeTab === "antiCheatSettings" ? "tab-active" : ""}`}
                    onClick={() => handleTabChange("antiCheatSettings")}
                >
                    Anti-Cheat Settings
                </button>
                <button
                    className={`btn btn-tab ${activeTab === "otherStuff" ? "tab-active" : ""}`}
                    onClick={() => handleTabChange("otherStuff")}
                >
                    Other Stuff
                </button>
            </div>

            <div className="rsm-general-tabs-content">
                {isAnimating && prevTab && (
                    <div className="tab-wrapper tab-exit">
                        {renderTabContent(prevTab)}
                    </div>
                )}
                <div className={`tab-wrapper ${isAnimating ? "tab-enter animating" : ""}`}>
                    {renderTabContent(activeTab)}
                </div>
            </div>

            {errorMessage && (
                <ModalError message={errorMessage} onClose={closeError} />
            )}
            {saveMessage && (
                <ModalSave title="Settings Saved" message={saveMessage} onClose={closeSave} />
            )}
        </div>
    );
}