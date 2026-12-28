import {
    loadOtherStuff,
    saveOtherStuff
} from "../../../../../../../utils/otherStuffAPI";
import { useState, useEffect } from "react";

interface OtherStuff {
    enableHP: boolean;
    chatWarn: boolean;
    pingMax: number;
    warnNo: number;
    chatRegEx: string;
    regExForm: string[];
    invalCharName: boolean;
    invalNameReas: string;
    whenWipe: boolean;
    wipeInfo: string;
}

interface OtherStuffProps {
    showError: (message: string) => void;
    showSave: (message: string) => void;
}

export function OtherStuff({
    showError,
    showSave
}: OtherStuffProps) {
    const [settings, setSettings] = useState<OtherStuff>({
        enableHP: false,
        chatWarn: false,
        pingMax: 0,
        warnNo: 0,
        chatRegEx: "^\\[CHAT\\]\\s(?<sender>.+?)\\[([0-9]*?\\/)?(?<steamid>[0-9]{17})\\]\\s:\\s(?<message>.+)",
        regExForm: [
            "^\\[Carbon\\]\\s[0-9]{1,2}:[0-9]{1,2}\\s((A|P)M\\s)?\\[.*?\\]\\s\\[Better\\sChat\\]\\s\\[.*?\\]\\s(?<sender>.*?):\\s(?<message>.*) ^\\[Carbon\\]\\s[0-9]{2}:[0-9]{2}\\s\\[Info\\]\\s\\[Better\\sChat\\]\\s(?<sender>.*?):\\s(?<message>.*)"
        ],
        invalCharName: false,
        invalNameReas: "",
        whenWipe: false,
        wipeInfo: "",
    });

    useEffect(() => {
        void (async () => {
            const loaded = await loadOtherStuff();
            setSettings(loaded);
        })();
    }, []);

    const update = (updates: Partial<OtherStuff>) => {
        setSettings((s) => ({ ...s, ...updates }));
    };

    const handleSave = () => {
        const missing: string[] = [];

        // -------------------------------------------------------
        // HIGH PING VALIDATION
        // -------------------------------------------------------

        if (settings.enableHP) {

            if (
                !Number.isFinite(settings.pingMax) ||
                settings.pingMax <= 0
            ) {
                missing.push("Ping limit");
            }

            if (
                !Number.isFinite(settings.warnNo) ||
                settings.warnNo <= 0
            ) {
                missing.push("Warnings before kick");
            }

        }


        // -------------------------------------------------------
        // PLAYER NAME VALIDATION
        // -------------------------------------------------------

        if (
            settings.invalCharName &&
            !settings.invalNameReas.trim()
        ) {

            missing.push("Invalid player name kick reason");

        }

        if (settings.whenWipe) {
            if (!settings.wipeInfo) missing.push(" Wipe response");
        }
        if (missing.length > 0) {
            showError(`Cannot save: missing required fields:\n- ${missing.join("\n- ")}`);
            return;
        }

        void (async () => {

            const res = await saveOtherStuff(settings);

            if (res?.success) {
                showSave(
                    "Other settings were saved successfully."
                );
                return;
            }

            const errorText =
                typeof res?.error === "string" && res.error.trim().length > 0
                    ? res.error
                    : "Failed to save Other settings";

            console.error("Failed to save Other settings:", res?.error);
            showError(errorText);

        })();
    };

    return (

        <div className="rsm-settings">


            {/* -----------------------------------------
                HIGH PING PROTECTION
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    High Ping Protection
                </div>


                <div className="rsm-field">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={settings.enableHP}
                            onChange={(e) =>
                                update({
                                    enableHP: e.target.checked
                                })
                            }
                        />

                        Enable high-ping monitoring

                    </label>

                </div>


                {settings.enableHP && (

                    <div className="rsm-setting-stack">


                        {/* CHAT WARNING */}

                        <div className="rsm-field">

                            <label className="rsm-checkbox-row">

                                <input
                                    type="checkbox"
                                    checked={settings.chatWarn}
                                    onChange={(e) =>
                                        update({
                                            chatWarn: e.target.checked
                                        })
                                    }
                                />

                                Show high-ping warnings in chat

                            </label>

                        </div>


                        {/* PING LIMIT AND WARNINGS */}

                        <div className="rsm-section-grid">


                            <div className="rsm-field">

                                <label>Ping Limit (ms)</label>

                                <input
                                    type="number"
                                    className="rsm-number-input"
                                    min={1}
                                    step={1}
                                    value={settings.pingMax}
                                    onChange={(e) =>
                                        update({
                                            pingMax: Number(e.target.value)
                                        })
                                    }
                                />

                            </div>


                            <div className="rsm-field">

                                <label>Warnings Before Kick</label>

                                <input
                                    type="number"
                                    className="rsm-number-input"
                                    min={1}
                                    step={1}
                                    value={settings.warnNo}
                                    onChange={(e) =>
                                        update({
                                            warnNo: Number(e.target.value)
                                        })
                                    }
                                />

                            </div>


                        </div>

                    </div>

                )}

            </section>


            {/* -----------------------------------------
                PLAYER NAME VALIDATION
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Player Name Validation
                </div>


                <div className="rsm-field">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={settings.invalCharName}
                            onChange={(e) =>
                                update({
                                    invalCharName: e.target.checked
                                })
                            }
                        />

                        Kick players with invalid characters in their names

                    </label>

                </div>


                {settings.invalCharName && (

                    <div className="rsm-field">

                        <label>Kick Reason</label>

                        <input
                            type="text"
                            value={settings.invalNameReas}
                            onChange={(e) =>
                                update({
                                    invalNameReas: e.target.value
                                })
                            }
                            placeholder="Reason shown when the player is kicked"
                        />

                    </div>

                )}

            </section>


            {/* -----------------------------------------
                CHAT SETTINGS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Chat Settings
                </div>


                <div className="rsm-setting-stack">


                    {/* CHAT REGEX */}

                    <div className="rsm-field">

                        <label>Chat Regex</label>

                        <textarea
                            className="rsm-textarea"
                            value={settings.chatRegEx}
                            onChange={(e) =>
                                update({
                                    chatRegEx: e.target.value
                                })
                            }
                        />

                        <div className="rsm-help-text">
                            Advanced setting. Only modify this expression
                            if you understand Rust chat log formatting.
                        </div>

                    </div>


                    {/* BETTER CHAT REGEX */}

                    <div className="rsm-field">

                        <label>Better Chat Regex</label>

                        <textarea
                            className="rsm-textarea"
                            value={settings.regExForm?.[0] ?? ""}
                            onChange={(e) =>
                                update({
                                    regExForm: [e.target.value]
                                })
                            }
                        />

                        <div className="rsm-help-text">
                            Used when processing chat messages generated
                            through the Better Chat plugin.
                        </div>

                    </div>


                </div>

            </section>


            {/* -----------------------------------------
                WIPE RESPONSE
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Wipe Response
                </div>


                <div className="rsm-field">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={settings.whenWipe}
                            onChange={(e) =>
                                update({
                                    whenWipe: e.target.checked
                                })
                            }
                        />

                        Automatically respond when players ask
                        "when is wipe?"

                    </label>

                </div>


                {settings.whenWipe && (

                    <div className="rsm-field">

                        <label>Response Message</label>

                        <input
                            type="text"
                            value={settings.wipeInfo}
                            onChange={(e) =>
                                update({
                                    wipeInfo: e.target.value
                                })
                            }
                            placeholder="Enter the message sent to players"
                        />

                    </div>

                )}

            </section>


            {/* -----------------------------------------
                SAVE SETTINGS
            ----------------------------------------- */}

            <section className="rsm-footer">

                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSave}
                >
                    Save Settings
                </button>

            </section>


        </div>

    );
}
