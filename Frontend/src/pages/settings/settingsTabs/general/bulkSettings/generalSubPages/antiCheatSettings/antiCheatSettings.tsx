import "./antiCheatSettings.css";

import { useEffect, useState } from "react";

import {
    loadAntiCheatSettings,
    saveAntiCheatSettings
} from "../../../../../../../utils/antiCheatSettingsAPI";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------


// Preserve the existing settings contract.
//
// Some legacy properties are no longer displayed,
// but remain available until the persistence layer
// is reviewed and migrated safely.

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

    showError: (message: string) => void;

    showSave: (message: string) => void;

}


// -------------------------------------------------------
// DEFAULT SETTINGS
// -------------------------------------------------------


const defaultSettings: AntiCheatSettings = {

    autoKick: false,

    autoBan: false,

    banIP: false,

    banHours: 0,

    banVoilations: false,

    banVioNo: 0,

    banXbans: false,

    xBansHours: 1,

    banVAC: false,

    vacBans: 1,

    banGame: false,

    gamBanHours: 1,

    daysSinceLast: false,

    lastBanHours: 0

};


// -------------------------------------------------------
// PLAYER PROTECTION SETTINGS
// -------------------------------------------------------


export function AntiCheatSettings({
    showError,
    showSave
}: AntiCheatSettingsProps) {


    // ---------------------------------------------------
    // STATE
    // ---------------------------------------------------


    const [settings, setSettings] =
        useState<AntiCheatSettings>(defaultSettings);


    const [loading, setLoading] =
        useState(true);


    const [saving, setSaving] =
        useState(false);


    // ---------------------------------------------------
    // LOAD SETTINGS
    // ---------------------------------------------------


    useEffect(() => {


        let active = true;


        const loadSettings = async () => {


            try {


                const loaded =
                    await loadAntiCheatSettings();


                if (!active) {
                    return;
                }


                setSettings({

                    ...defaultSettings,

                    ...loaded,

                    // Disable retired rules in the
                    // saved configuration.

                    autoKick: false,

                    autoBan: false,

                    banIP: false,

                    banVoilations: false,

                    daysSinceLast: false

                });


            } catch (error) {


                if (!active) {
                    return;
                }


                showError(
                    error instanceof Error
                        ? error.message
                        : "Unable to load player protection settings."
                );


            } finally {


                if (active) {
                    setLoading(false);
                }


            }


        };


        void loadSettings();


        return () => {
            active = false;
        };


    }, [showError]);


    // ---------------------------------------------------
    // UPDATE SETTINGS
    // ---------------------------------------------------


    const update = (
        changes: Partial<AntiCheatSettings>
    ) => {


        setSettings(current => ({

            ...current,

            ...changes

        }));


    };


    // ---------------------------------------------------
    // VALIDATE THRESHOLDS
    // ---------------------------------------------------


    const validateSettings = (): string | null => {


        const checks = [

            {
                enabled: settings.banXbans,
                value: settings.xBansHours,
                name: "Combined VAC and game bans"
            },

            {
                enabled: settings.banVAC,
                value: settings.vacBans,
                name: "VAC bans"
            },

            {
                enabled: settings.banGame,
                value: settings.gamBanHours,
                name: "Game bans"
            }

        ];


        for (const check of checks) {


            if (!check.enabled) {
                continue;
            }


            if (
                !Number.isSafeInteger(check.value) ||
                check.value < 1
            ) {


                return (
                    `${check.name} must have a ` +
                    "threshold of at least 1."
                );


            }


        }


        return null;


    };


    // ---------------------------------------------------
    // SAVE SETTINGS
    // ---------------------------------------------------


    const handleSave = async () => {


        if (saving || loading) {
            return;
        }


        const validationError =
            validateSettings();


        if (validationError) {


            showError(validationError);

            return;


        }


        setSaving(true);


        try {


            const result =
                await saveAntiCheatSettings(settings);


            if (!result?.success) {


                showError(
                    "Unable to save player protection settings."
                );


                return;


            }


            showSave(
                "Player protection settings saved successfully."
            );


        } catch (error) {


            showError(
                error instanceof Error
                    ? error.message
                    : "Unable to save player protection settings."
            );


        } finally {


            setSaving(false);


        }


    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------


    return (

        <div className="rsm-settings">


            {/* -----------------------------------------
                STEAM ACCOUNT RESTRICTIONS
            ----------------------------------------- */}


            <section className="rsm-section">


                <div className="rsm-section-header">
                    Steam Account Restrictions
                </div>


                <div className="rsm-section-body">


                    <div className="rsm-section-subtitle">

                        Configure automatic restrictions
                        based on a player's existing
                        Steam account ban history.

                    </div>


                    <div className="rsm-setting-stack">


                        {/* -----------------------------
                            COMBINED BANS
                        ----------------------------- */}


                        <div className="rsm-protection-rule">


                            <label className="rsm-checkbox-row">

                                <input
                                    type="checkbox"
                                    checked={settings.banXbans}
                                    disabled={loading || saving}
                                    onChange={e =>
                                        update({
                                            banXbans: e.target.checked
                                        })
                                    }
                                />

                                Automatically ban players with at least

                            </label>


                            <input
                                type="number"
                                className="rsm-number-input"
                                min={1}
                                step={1}
                                value={settings.xBansHours}
                                disabled={
                                    loading ||
                                    saving ||
                                    !settings.banXbans
                                }
                                aria-label="Combined ban threshold"
                                onChange={e =>
                                    update({
                                        xBansHours: Number(e.target.value)
                                    })
                                }
                            />


                            <span>
                                combined VAC and game bans.
                            </span>


                        </div>


                        {/* -----------------------------
                            VAC BANS
                        ----------------------------- */}


                        <div className="rsm-protection-rule">


                            <label className="rsm-checkbox-row">

                                <input
                                    type="checkbox"
                                    checked={settings.banVAC}
                                    disabled={loading || saving}
                                    onChange={e =>
                                        update({
                                            banVAC: e.target.checked
                                        })
                                    }
                                />

                                Automatically ban players with at least

                            </label>


                            <input
                                type="number"
                                className="rsm-number-input"
                                min={1}
                                step={1}
                                value={settings.vacBans}
                                disabled={
                                    loading ||
                                    saving ||
                                    !settings.banVAC
                                }
                                aria-label="VAC ban threshold"
                                onChange={e =>
                                    update({
                                        vacBans: Number(e.target.value)
                                    })
                                }
                            />


                            <span>
                                VAC bans.
                            </span>


                        </div>


                        {/* -----------------------------
                            GAME BANS
                        ----------------------------- */}


                        <div className="rsm-protection-rule">


                            <label className="rsm-checkbox-row">

                                <input
                                    type="checkbox"
                                    checked={settings.banGame}
                                    disabled={loading || saving}
                                    onChange={e =>
                                        update({
                                            banGame: e.target.checked
                                        })
                                    }
                                />

                                Automatically ban players with at least

                            </label>


                            <input
                                type="number"
                                className="rsm-number-input"
                                min={1}
                                step={1}
                                value={settings.gamBanHours}
                                disabled={
                                    loading ||
                                    saving ||
                                    !settings.banGame
                                }
                                aria-label="Game ban threshold"
                                onChange={e =>
                                    update({
                                        gamBanHours: Number(e.target.value)
                                    })
                                }
                            />


                            <span>
                                game bans.
                            </span>


                        </div>


                    </div>


                    <div className="rsm-help-text">

                        Steam ban information is account-wide.
                        A VAC or game ban does not necessarily
                        mean the player was banned from Rust.

                    </div>


                </div>


            </section>


            {/* -----------------------------------------
                RUST ANTI-CHEAT
            ----------------------------------------- */}


            <section className="rsm-section">


                <div className="rsm-section-header">
                    Rust Anti-Cheat
                </div>


                <div className="rsm-section-body">


                    <div className="rsm-section-subtitle">

                        Rust includes native anti-hack
                        detection and enforcement.

                    </div>


                    <div className="rsm-field">


                        <label>
                            Anti-Hack Configuration
                        </label>


                        <div className="rsm-help-text">

                            Native Rust anti-hack settings
                            are currently managed by the
                            Rust server.

                            RSM controls for these settings
                            have not yet been implemented.

                        </div>


                    </div>


                </div>


            </section>


            {/* -----------------------------------------
                SAVE
            ----------------------------------------- */}


            <section className="rsm-footer">


                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={loading || saving}
                    onClick={() => {
                        void handleSave();
                    }}
                >

                    {saving
                        ? "Saving..."
                        : "Save Settings"}

                </button>


            </section>


        </div>

    );

}