import "./otherStuff.css"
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

        if (settings.enableHP) {
            if (!settings.pingMax) missing.push("Ping limit");
            if (!settings.warnNo) missing.push("Amoun of warnings before kick");

            if (settings.invalCharName) {
                if (!settings.invalNameReas.trim()) missing.push("Reason for kick");
            }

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
            <section className="rsm-section">
                <div className="rsm-section-header">
                    Players with high ping warning/kick
                </div>

                <div className="rsm-section-grid">
                    <div className="rsm-field">
                        <div className="rsm-inline">
                            <input
                                type="checkbox"
                                checked={settings.enableHP}
                                onChange={(e) => update({ enableHP: e.target.checked })} />
                            <label>Enable</label>
                        </div>

                        {settings.enableHP && (
                            <div className="rsm-field">
                                <div className="rsm-inline">
                                    <input
                                        type="checkbox"
                                        checked={settings.chatWarn}
                                        onChange={(e) => update({ chatWarn: e.target.checked })} />
                                    <label>Show ping warning in chat</label>
                                </div>
                            </div>
                        )}
                        {settings.enableHP && (
                            <div className="rsm-inline">
                                <label>Ping limit</label>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={settings.pingMax}
                                        onChange={(e) => update({ pingMax: Number(e.target.value) })} />
                                </div>
                            </div>
                        )}
                        {settings.enableHP && (
                            <div className="rsm-inline">
                                <label>Amount of warnings before kick</label>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={settings.warnNo}
                                        onChange={(e) => update({ warnNo: Number(e.target.value) })} />
                                </div>
                            </div>
                        )}
                    </div>
                    {settings.enableHP && (
                        <div className="rsm-field">
                            <div className="rsm-inline">
                                <label>Auto kick players with an invalid character in their name.</label>
                                <input
                                    type="checkbox"
                                    checked={settings.invalCharName}
                                    onChange={(e) => update({ invalCharName: e.target.checked })} />
                            </div>
                            {settings.invalCharName && (

                                <div className="rsm-field">
                                    <label> Reason for kick:</label>
                                </div>
                            )}
                            {settings.invalCharName && (
                                <div className="rsm-field">
                                    <input
                                        type="text"
                                        value={settings.invalNameReas}
                                        onChange={(e) => update({ invalNameReas: e.target.value })} />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </section>

            <section className="rsm-section">
                <div className="rsm-section-header">
                    Chat settings
                </div>

                <div className="rsm-field">
                    <div className="rsm-section-subtitle">Chat regex</div>

                    <label>Use this to set regex ONLY if you know what you're doing</label>
                    <div className="rsm-field">
                        <textarea
                            className="rsm-textarea"
                            value={settings.chatRegEx}
                            onChange={(e) => update({ chatRegEx: e.target.value })}
                        />
                    </div>

                    <label>Better chat regex</label>
                    <div className="rsm-field">
                        <textarea
                            className="rsm-textarea"

                            value={settings.regExForm?.[0] ?? ""}

                            onChange={(e) => update({ regExForm: [e.target.value] })}
                        />
                    </div>
                </div>

            </section>


            <section className="rsm-section">
                <div className="rsm-section-header">
                    Wipe response settings
                </div>
                <div className="rsm-field">
                    <div className="rsm-section-subtitle">Auto response to 'when is wipe?'</div>
                    <div className="rsm-inline">
                        <input
                            type="checkbox"
                            checked={settings.whenWipe}
                            onChange={(e) => update({ whenWipe: e.target.checked })} />
                        <label>Enable</label>

                    </div>

                    {settings.whenWipe && (
                        <div className="rsm-field">
                            <label>response:</label>
                        </div>
                    )}
                    {settings.whenWipe && (
                        <div className="rsm-field">
                            <input
                                type="text"
                                value={settings.wipeInfo}
                                onChange={(e) => update({ wipeInfo: e.target.value })} />
                        </div>
                    )}
                </div>
            </section>


            <section className="rsm-footer">
                <div className="rsm-inline">
                    <button className="btn btn-primary" onClick={handleSave}>
                        Save
                    </button>
                </div>
            </section>
        </div>
    );
}
