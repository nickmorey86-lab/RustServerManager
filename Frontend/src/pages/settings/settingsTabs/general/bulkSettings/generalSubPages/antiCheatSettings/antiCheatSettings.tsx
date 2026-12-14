import "./antiCheatSettings.css"
import { useState, useEffect } from "react";
import {
    loadAntiCheatSettings,
    saveAntiCheatSettings
} from "../../../../../../../utils/antiCheatSettingsAPI";


interface AntiCheatSettings {

    autoKick: boolean;
    autoBan: boolean;
    banIP: boolean;
    banHours: number;
    banVoilations: boolean;
    banVioNo: number;
    banXbans: boolean;
    xBansHours: number;
    banVAC: boolean;
    vacBans: number;
    banGame: boolean;
    gamBanHours: number;
    daysSinceLast: boolean;
    lastBanHours: number;


}

interface AntiCheatSettingsProps {
    showSave: (message: string) => void;
}

export function AntiCheatSettings({
    showSave
}: AntiCheatSettingsProps) {
    const [settings, setSettings] = useState<AntiCheatSettings>({
        autoKick: false,
        autoBan: false,
        banIP: false,
        banHours: 0,
        banVoilations: false,
        banVioNo: 0,
        banXbans: false,
        xBansHours: 0,
        banVAC: false,
        vacBans: 0,
        banGame: false,
        gamBanHours: 0,
        daysSinceLast: false,
        lastBanHours: 0,

    })

    useEffect(() => {
        void (async () => {
            const loaded = await loadAntiCheatSettings();
            setSettings(loaded);
        })();
    }, []);

    const update = (updates: Partial<AntiCheatSettings>) => {
        setSettings((s) => ({ ...s, ...updates }));
    };

    const handleSave = () => {
        void (async () => {
            const res = await saveAntiCheatSettings(settings);
            if (res?.success) {
                showSave("Anti-cheat settings saved successfully");
                return;
            }
        })();
    };


    return (
        <div className="rsm-settings">
            <section className="rsm-section">
                <div className="rsm-section-header">
                    Anti-Cheat Settings
                </div>
                <div className="rsm-section-grid">
                    <div className="rsm-field">
                        <div className="cheat-grid">
                            <div className="rsm-inline">
                                <label>Auto kick players with no steam ID</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.autoKick}
                                    onChange={(e) => update({ autoKick: e.target.checked })} />
                            </div>
                            <div className="rsm-inline">
                                <label>
                                    Autoban players who kill at invalid range based on their used weapon
                                </label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.autoBan}
                                    onChange={(e) => update({ autoBan: e.target.checked })} />
                            </div>
                            <div className="rsm-inline">
                                <label>
                                    Ban IP of player for
                                </label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.banHours}
                                    onChange={(e) => update({ banHours: Number(e.target.value) })} />
                            </div>

                            <div className="rsm-inline">
                                <label>when they are banned from the server</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.banIP}
                                    onChange={(e) => update({ banIP: e.target.checked })} />
                            </div>


                            <div className="rsm-inline">
                                <label>Auto ban players with more than</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.banVioNo}
                                    onChange={(e) => update({ banVioNo: Number(e.target.value) })}
                                />
                            </div>


                            <div className="rsm-inline">
                                <label>violations</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.banVoilations}
                                    onChange={(e) => update({ banVoilations: e.target.checked })} />
                            </div>


                            <div className="rsm-inline">
                                <label>Auto ban players with</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.xBansHours}
                                    onChange={(e) => update({ xBansHours: Number(e.target.value) })}
                                />
                            </div>

                            <div className="rsm-inline">
                                <label>bans (VAC and Game bans)</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.banXbans}
                                    onChange={(e) => update({ banXbans: e.target.checked })}
                                />
                            </div>


                            <div className="rsm-inline">
                                <label>Auto ban players with</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.vacBans}
                                    onChange={(e) => update({ vacBans: Number(e.target.value) })}
                                />
                            </div>

                            <div className="rsm-inline">
                                <label>VAC bans</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.banVAC}
                                    onChange={(e) => update({ banVAC: e.target.checked })}
                                />
                            </div>


                            <div className="rsm-inline">
                                <label>Auto ban players with</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.gamBanHours}
                                    onChange={(e) => update({ gamBanHours: Number(e.target.value) })}
                                />
                            </div>

                            <div className="rsm-inline">
                                <label>game bans</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.banGame}
                                    onChange={(e) => update({ banGame: e.target.checked })}
                                />
                            </div>


                            <div className="rsm-inline">
                                <label>Auto ban players with</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={settings.lastBanHours}
                                    onChange={(e) => update({ lastBanHours: Number(e.target.value) })}
                                />
                            </div>

                            <div className="rsm-inline">
                                <label>game bans</label>
                            </div>
                            <div className="rsm-inline-num">
                                <input
                                    type="checkbox"
                                    checked={settings.daysSinceLast}
                                    onChange={(e) => update({ daysSinceLast: e.target.checked })}
                                />
                            </div>

                        </div>

                    </div>
                </div>

            </section >
            <section className="rsm-footer">
                <div className="rsm-inline">
                    <button className="btn btn-primary" onClick={handleSave}>
                        Save
                    </button>
                </div>
            </section>
        </div >
    );
}