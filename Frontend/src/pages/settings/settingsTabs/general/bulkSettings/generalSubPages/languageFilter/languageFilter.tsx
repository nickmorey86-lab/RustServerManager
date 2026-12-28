import { useEffect, useMemo, useRef, useState } from "react";
import {
    loadLanguageFilterSettings,
    saveLanguageFilterSettings
} from "../../../../../../../utils/languageFilterAPI";

interface LanguageFilterSettings {

    enable: boolean;
    wordList: string[];
    kickReason: string;
    numWarnings: number;
}

interface LanguageFilterProps {
    showError: (message: string) => void;
    showSave: (message: string) => void;
}

export function LanguageFilter({
    showError,
    showSave
}: LanguageFilterProps) {
    const [settings, setSettings] = useState<LanguageFilterSettings>({
        enable: true,
        wordList: [],
        kickReason: "",
        numWarnings: 0
    });

    const wordListText = useMemo(() => settings.wordList.join("\n"), [settings.wordList]);

    // Guard against async load races during mount/unmount churn (tab animations).
    const didLoadRef = useRef(false);

    useEffect(() => {
        if (didLoadRef.current) return;
        didLoadRef.current = true;

        void (async () => {
            const loaded = await loadLanguageFilterSettings();
            setSettings((prev) => {
                // Avoid redundant state updates.
                if (JSON.stringify(prev) === JSON.stringify(loaded)) return prev;
                return loaded;
            });
        })();
    }, []);


    const update = (updates: Partial<LanguageFilterSettings>) => {
        setSettings((s) => ({ ...s, ...updates }));
    };

    const parseWordListFromText = (text: string) => {
        return text
            .split(/\r?\n/g)
            .filter((l) => l.trim().length > 0);
    };

    const handleSave = () => {
        const missing: string[] = [];

        if (settings.enable) {
            if (settings.wordList.length === 0) missing.push("Word list");
            if (!settings.kickReason.trim()) missing.push("Kick reason");
            if (!Number.isFinite(settings.numWarnings) || settings.numWarnings <= 0)
                missing.push("Number of warnings (must be > 0)");
        }

        if (missing.length > 0) {
            showError(
                `Cannot save: missing required fields:\n- ${missing.join("\n- ")}`);
            return;
        }

        void (async () => {
            const res = await saveLanguageFilterSettings(settings);

            if (res?.success) {
                showSave("Langauage Filter settings were saved successfully")
                return;
            }

            const errorText =
                typeof res?.error === "string" && res.error.trim().length > 0
                    ? res.error
                    : "Failed to save language filter settings";

            console.error("Failed to save languageFilter settings:", res?.error);
            showError(errorText);
        })();
    };

    return (
        <div className="rsm-settings">
            <section className="rsm-section">
                <div className="rsm-section-header">
                    Language Filter
                </div>

                <div className="rsm-field">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={settings.enable}
                            onChange={(e) =>
                                update({
                                    enable: e.target.checked
                                })
                            }
                        />

                        Enable Language Filter

                    </label>

                </div>
                {settings.enable && (
                    <div className="rsm-field">
                        <label>Word List (one word or phrase per line)</label>

                        <textarea
                            className="rsm-textarea"
                            value={wordListText}
                            onChange={(e) =>
                                update({ wordList: parseWordListFromText(e.target.value) })
                            }
                            placeholder="badword1\nbadword2"
                            disabled={!settings.enable}
                        />
                        <div className="rsm-help-text">
                            Add words/phrases that should trigger the language filter.
                        </div>
                    </div>
                )}
            </section>
            {/* -----------------------------------------
                LANGUAGE FILTER ACTION SETTINGS
            ----------------------------------------- */}

            {settings.enable && (

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Filter Actions
                    </div>

                    <div className="rsm-section-grid">

                        {/* KICK REASON */}

                        <div className="rsm-field">

                            <label>Kick Reason</label>

                            <input
                                type="text"
                                value={settings.kickReason}
                                onChange={(e) =>
                                    update({
                                        kickReason: e.target.value
                                    })
                                }
                                placeholder="Reason shown when the player is kicked"
                            />

                        </div>


                        {/* NUMBER OF WARNINGS */}

                        <div className="rsm-field">

                            <label>Number of Warnings Before Kick</label>

                            <input
                                type="number"
                                className="rsm-number-input"
                                min={1}
                                step={1}
                                value={settings.numWarnings}
                                onChange={(e) => {

                                    const raw = e.target.value;

                                    const value =
                                        raw === ""
                                            ? 0
                                            : Number(raw);

                                    update({
                                        numWarnings: value
                                    });

                                }}
                            />

                        </div>

                    </div>

                </section>

            )}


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

