import "./settings.css";

import { SettingsTabs } from "./settingsTabs/settingsTabs";

export function Settings() {

    return (

        <div className="rsm-main-page rsm-settings-page">

            <div className="rsm-main-container">

                <div className="rsm-inner-container">

                    <section className="rsm-section">

                        <div className="rsm-section-header">
                            Settings
                        </div>

                    </section>

                    <SettingsTabs />

                </div>

            </div>

        </div>

    );
}