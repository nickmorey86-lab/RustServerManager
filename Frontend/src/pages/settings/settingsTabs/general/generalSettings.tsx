import "./generalSettings.css";
import { BulkSettings } from "./bulkSettings/bulkSettings";

export function GeneralSettings() {
  return (
    <div className="rsm-general-page">
      <div className="rsm-general-container">
        <BulkSettings />
      </div>
    </div>
  );
}