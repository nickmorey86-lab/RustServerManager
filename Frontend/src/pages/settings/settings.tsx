/* -------------------------------------------------------
   IMPORTS
------------------------------------------------------- */

import "./settings.css";
import { SettingsTabs } from "./settingsTabs/settingsTabs";

/* -------------------------------------------------------
   COMPONENT
------------------------------------------------------- */

export function Settings() {
  return (
    <div className="rsm-main-page">
      <div className="rsm-main-container">
        <SettingsTabs />
      </div>
    </div>
  );
}
