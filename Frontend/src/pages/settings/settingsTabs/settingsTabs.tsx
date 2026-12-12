/* -------------------------------------------------------
   IMPORTS
------------------------------------------------------- */

import { useState } from "react";
import "./settingsTabs.css";
import { GeneralSettings } from "./general/generalSettings";
import { Themes } from "./themes/themes";
import { ServerMessages } from "./serverMessages/serverMessages";
import { AdminWhitelist } from "./adminWhitelist/adminWhitelist";

/* -------------------------------------------------------
   COMPONENT
------------------------------------------------------- */

export function SettingsTabs() {
  const [activeTab, setActiveTab] = useState("general");
  const [isAnimating, setIsAnimating] = useState(false);
  const [displayedTab, setDisplayedTab] = useState("general");

  const handleTabChange = (tab: string) => {
    if (tab === activeTab) return;

    setIsAnimating(true);

    setTimeout(() => {
      setDisplayedTab(tab);
      setIsAnimating(false);
    }, 200); // match CSS animation duration

    setActiveTab(tab);
  };

  return (
    <div className="rsm-main-tabs">
      <div className="rsm-main-tabs-sidebar">
        <button
          className={`btn btn-tab ${activeTab === "general" ? "tab-active" : ""}`}
          onClick={() => handleTabChange("general")}
        >
          General
        </button>

        <button
          className={`btn btn-tab ${activeTab === "serverMessages" ? "tab-active" : ""}`}
          onClick={() => handleTabChange("serverMessages")}
        >
          Server Messages
        </button>

        <button
          className={`btn btn-tab ${activeTab === "adminwhitelist" ? "tab-active" : ""}`}
          onClick={() => handleTabChange("adminwhitelist")}
        >
          Admin and Whitelist
        </button>

        <button
          className={`btn btn-tab ${activeTab === "themes" ? "tab-active" : ""}`}
          onClick={() => handleTabChange("themes")}
        >
          Themes
        </button>
      </div>

      <div className="rsm-main-content">
        <div className={`rsm-main-tab-wrapper ${isAnimating ? "tab-exit" : "tab-enter"}`}>
          {displayedTab === "general" && <GeneralSettings />}
          {displayedTab === "serverMessages" && <ServerMessages />}
          {displayedTab === "adminwhitelist" && <AdminWhitelist />}
          {displayedTab === "themes" && <Themes />}
        </div>
      </div>
    </div>
  );
}
