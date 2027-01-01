import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ModalSave } from "../../../components/notificationsModal/saveModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface UmodConfigurationSettings {

    Options: {
        Modded: boolean;
        PluginWatchers: boolean;
        DefaultGroups: {
            Players: string;
            Administrators: string;
        };
        WebRequestIP: string;
    };

    Commands: {
        "Chat command prefixes": string[];
    };

    "Plugin Compiler": {
        "Shutdown on idle": boolean;
        "Seconds before idle": number;
        "Preprocessor directives": string[];
        "Enable Publicizer": boolean;
        "Ignored Publicizer References": string[];
    };

    OxideConsole: {
        Enabled: boolean;
        MinimalistMode: boolean;
        ShowStatusBar: boolean;
    };

    OxideRcon: {
        Enabled: boolean;
        Port: number;
        Password: string;
        ChatPrefix: string;
    };

    [key: string]: unknown;
}


// -------------------------------------------------------
// UMOD CONFIGURATION
// -------------------------------------------------------

export function UmodConfiguration() {

    // ---------------------------------------------------
    // STATE
    // ---------------------------------------------------

    const [settings, setSettings] =
        useState<UmodConfigurationSettings | null>(null);

    const [revision, setRevision] =
        useState<string | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [serverRunning, setServerRunning] =
        useState(true);

    const [missingMessage, setMissingMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [idleDraft, setIdleDraft] =
        useState("");

    const [portDraft, setPortDraft] =
        useState("");


    // ---------------------------------------------------
    // LOAD CONFIGURATION
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const load = async () => {

            try {

                const result =
                    await window.frameworkManager.loadUmodConfiguration();

                if (!active) return;

                if (!result.success) {
                    throw new Error(result.error);
                }

                if (!result.available) {

                    setSettings(null);
                    setRevision(null);
                    setMissingMessage(result.message);

                    return;
                }

                const config =
                    result.config as unknown as UmodConfigurationSettings;

                setSettings(config);
                setRevision(result.revision);

                setIdleDraft(
                    String(config["Plugin Compiler"]["Seconds before idle"])
                );

                setPortDraft(
                    String(config.OxideRcon.Port)
                );

                setMissingMessage(null);

            } catch (error) {

                if (!active) return;

                setSettings(null);
                setRevision(null);

                setErrorMessage(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

            } finally {

                if (active) {
                    setLoading(false);
                }

            }

        };

        void load();

        return () => {
            active = false;
        };

    }, []);


    // ---------------------------------------------------
    // SERVER STATUS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const updateStatus = (state: string) => {

            if (!active) return;

            setServerRunning(
                state !== "stopped" &&
                state !== "failed"
            );

        };

        const loadStatus = async () => {

            try {

                const status =
                    await window.serverProcess.getStatus();

                updateStatus(status.state);

            } catch {

                if (active) {
                    setServerRunning(true);
                }

            }

        };

        void loadStatus();

        const unsubscribe =
            window.serverProcess.onStatusChange(
                status => updateStatus(status.state)
            );

        return () => {

            active = false;
            unsubscribe();

        };

    }, []);


    // ---------------------------------------------------
    // UPDATE SECTION
    // ---------------------------------------------------

    const updateSection = <
        K extends keyof UmodConfigurationSettings
    >(
        section: K,
        changes: Partial<
            Extract<UmodConfigurationSettings[K], object>
        >
    ) => {

        setSettings(current => {

            if (!current) return current;

            return {
                ...current,
                [section]: {
                    ...(current[section] as object),
                    ...changes
                }
            };

        });

    };


    // ---------------------------------------------------
    // VALIDATION
    // ---------------------------------------------------

    const validateSettings = (): string | null => {

        if (!settings) {
            return "Oxide configuration is unavailable.";
        }

        const options = settings.Options;
        const compiler = settings["Plugin Compiler"];
        const rcon = settings.OxideRcon;

        if (
            !options.DefaultGroups.Players.trim() ||
            !options.DefaultGroups.Administrators.trim()
        ) {
            return "Default permission groups cannot be empty.";
        }

        if (!options.WebRequestIP.trim()) {
            return "Web Request IP cannot be empty.";
        }

        const prefixes =
            settings.Commands["Chat command prefixes"];

        if (
            prefixes.length === 0 ||
            prefixes.some(prefix => !prefix.trim())
        ) {
            return "At least one chat command prefix is required.";
        }

        if (
            idleDraft.trim() === "" ||
            !Number.isInteger(Number(idleDraft)) ||
            Number(idleDraft) <= 0
        ) {
            return "Compiler idle timeout must be a positive whole number.";
        }

        if (
            portDraft.trim() === "" ||
            !Number.isInteger(Number(portDraft)) ||
            Number(portDraft) < 1 ||
            Number(portDraft) > 65535
        ) {
            return "Oxide RCON port must be between 1 and 65535.";
        }

        if (
            rcon.Enabled &&
            !rcon.Password.trim()
        ) {
            return "An Oxide RCON password is required when RCON is enabled.";
        }

        if (
            !compiler["Preprocessor directives"].every(
                value => typeof value === "string"
            ) ||
            !compiler["Ignored Publicizer References"].every(
                value => typeof value === "string"
            )
        ) {
            return "Compiler lists must contain text values.";
        }

        return null;

    };


    // ---------------------------------------------------
    // SAVE
    // ---------------------------------------------------

    const handleSave = async () => {

        if (
            !settings ||
            !revision ||
            loading ||
            saving ||
            serverRunning
        ) {
            return;
        }

        const validationError = validateSettings();

        if (validationError) {

            setErrorMessage(validationError);
            return;

        }

        setSaving(true);

        try {

            const result =
                await window.frameworkManager.saveUmodConfiguration(
                    settings,
                    revision
                );

            if (!result.success) {
                throw new Error(result.error);
            }

            setRevision(result.revision);

            setSaveMessage(
                "uMod/Oxide configuration saved successfully. " +
                "Restart the Rust server to apply your changes."
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setSaving(false);

        }

    };


    // ---------------------------------------------------
    // RENDER HELPERS
    // ---------------------------------------------------

    const disabled =
        loading ||
        saving ||
        serverRunning;

    const checkbox = (
        label: string,
        checked: boolean,
        onChange: (value: boolean) => void
    ) => (

        <label className="rsm-checkbox-row" key={label}>
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={e => onChange(e.target.checked)}
            />
            {label}
        </label>

    );

    const field = (
        label: string,
        value: string,
        onChange: (value: string) => void,
        type = "text"
    ) => (

        <div className="rsm-field" key={label}>
            <label>{label}</label>
            <input
                type={type}
                value={value}
                disabled={disabled}
                onChange={e => onChange(e.target.value)}
            />
        </div>

    );

    const listField = (
        label: string,
        values: string[],
        onChange: (values: string[]) => void,
        help: string
    ) => (

        <div className="rsm-field" key={label}>
            <label>{label}</label>
            <textarea
                className="rsm-textarea"
                rows={4}
                value={values.join("\n")}
                disabled={disabled}
                onChange={e =>
                    onChange(
                        e.target.value
                            .split("\n")
                            .map(value => value.trim())
                            .filter(Boolean)
                    )
                }
            />
            <div className="rsm-help-text">
                {help}
            </div>
        </div>

    );


    // ---------------------------------------------------
    // LOADING
    // ---------------------------------------------------

    if (loading) {

        return (

            <section className="rsm-section">
                <div className="rsm-section-header">
                    uMod Configuration
                </div>
                <div className="rsm-section-body">
                    Loading Oxide configuration...
                </div>
            </section>

        );

    }


    // ---------------------------------------------------
    // MISSING CONFIGURATION
    // ---------------------------------------------------

    if (!settings) {

        return (

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Configuration Not Yet Available
                </div>

                <div className="rsm-section-body">
                    <p className="rsm-help-text">
                        {missingMessage ??
                            "Unable to load Oxide configuration."}
                    </p>
                </div>

                {errorMessage && createPortal(
                    <ModalError
                        message={errorMessage}
                        onClose={() => setErrorMessage(null)}
                    />,
                    document.body
                )}

            </section>

        );

    }


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <div className="rsm-settings">

            {/* GENERAL OPTIONS */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    General Options
                </div>

                <div className="rsm-section-body">

                    <div className="rsm-grid-2">

                        {field(
                            "Default Players Group",
                            settings.Options.DefaultGroups.Players,
                            value =>
                                updateSection("Options", {
                                    DefaultGroups: {
                                        ...settings.Options.DefaultGroups,
                                        Players: value
                                    }
                                })
                        )}

                        {field(
                            "Default Administrators Group",
                            settings.Options.DefaultGroups.Administrators,
                            value =>
                                updateSection("Options", {
                                    DefaultGroups: {
                                        ...settings.Options.DefaultGroups,
                                        Administrators: value
                                    }
                                })
                        )}

                        {field(
                            "Web Request IP",
                            settings.Options.WebRequestIP,
                            value =>
                                updateSection("Options", {
                                    WebRequestIP: value
                                })
                        )}

                    </div>

                    {checkbox(
                        "Modded Server",
                        settings.Options.Modded,
                        value =>
                            updateSection("Options", {
                                Modded: value
                            })
                    )}

                    {checkbox(
                        "Plugin Watchers",
                        settings.Options.PluginWatchers,
                        value =>
                            updateSection("Options", {
                                PluginWatchers: value
                            })
                    )}

                </div>

            </section>


            {/* COMMANDS */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Commands
                </div>

                <div className="rsm-section-body">

                    {listField(
                        "Chat Command Prefixes",
                        settings.Commands["Chat command prefixes"],
                        values =>
                            updateSection("Commands", {
                                "Chat command prefixes": values
                            }),
                        "Enter one chat command prefix per line."
                    )}

                </div>

            </section>


            {/* PLUGIN COMPILER */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Plugin Compiler
                </div>

                <div className="rsm-section-body">

                    <div className="rsm-grid-2">

                        {field(
                            "Seconds Before Idle",
                            idleDraft,
                            value => {

                                setIdleDraft(value);

                                const number = Number(value);

                                if (
                                    value.trim() !== "" &&
                                    Number.isFinite(number)
                                ) {
                                    updateSection("Plugin Compiler", {
                                        "Seconds before idle": number
                                    });
                                }

                            },
                            "number"
                        )}

                    </div>

                    {checkbox(
                        "Shutdown on Idle",
                        settings["Plugin Compiler"]["Shutdown on idle"],
                        value =>
                            updateSection("Plugin Compiler", {
                                "Shutdown on idle": value
                            })
                    )}

                    {checkbox(
                        "Enable Publicizer",
                        settings["Plugin Compiler"]["Enable Publicizer"],
                        value =>
                            updateSection("Plugin Compiler", {
                                "Enable Publicizer": value
                            })
                    )}

                    <div className="rsm-grid-2">

                        {listField(
                            "Preprocessor Directives",
                            settings["Plugin Compiler"]["Preprocessor directives"],
                            values =>
                                updateSection("Plugin Compiler", {
                                    "Preprocessor directives": values
                                }),
                            "Enter one preprocessor directive per line."
                        )}

                        {listField(
                            "Ignored Publicizer References",
                            settings["Plugin Compiler"]["Ignored Publicizer References"],
                            values =>
                                updateSection("Plugin Compiler", {
                                    "Ignored Publicizer References": values
                                }),
                            "Enter one ignored reference per line."
                        )}

                    </div>

                </div>

            </section>


            {/* OXIDE CONSOLE */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Oxide Console
                </div>

                <div className="rsm-section-body">

                    {checkbox(
                        "Enable Oxide Console",
                        settings.OxideConsole.Enabled,
                        value =>
                            updateSection("OxideConsole", {
                                Enabled: value
                            })
                    )}

                    {checkbox(
                        "Minimalist Mode",
                        settings.OxideConsole.MinimalistMode,
                        value =>
                            updateSection("OxideConsole", {
                                MinimalistMode: value
                            })
                    )}

                    {checkbox(
                        "Show Status Bar",
                        settings.OxideConsole.ShowStatusBar,
                        value =>
                            updateSection("OxideConsole", {
                                ShowStatusBar: value
                            })
                    )}

                </div>

            </section>


            {/* OXIDE RCON */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Oxide RCON
                </div>

                <div className="rsm-section-body">

                    <p className="rsm-help-text">
                        Oxide RCON is separate from the Rust server's
                        existing RCON configuration.
                    </p>

                    {checkbox(
                        "Enable Oxide RCON",
                        settings.OxideRcon.Enabled,
                        value =>
                            updateSection("OxideRcon", {
                                Enabled: value
                            })
                    )}

                    {settings.OxideRcon.Enabled && (

                        <div className="rsm-section-grid">

                            {field(
                                "Port",
                                portDraft,
                                value => {

                                    setPortDraft(value);

                                    const number = Number(value);

                                    if (
                                        value.trim() !== "" &&
                                        Number.isFinite(number)
                                    ) {
                                        updateSection("OxideRcon", {
                                            Port: number
                                        });
                                    }

                                },
                                "number"
                            )}

                            {field(
                                "Password",
                                settings.OxideRcon.Password,
                                value =>
                                    updateSection("OxideRcon", {
                                        Password: value
                                    }),
                                "password"
                            )}

                            {field(
                                "Chat Prefix",
                                settings.OxideRcon.ChatPrefix,
                                value =>
                                    updateSection("OxideRcon", {
                                        ChatPrefix: value
                                    })
                            )}

                        </div>

                    )}

                </div>

            </section>


            {/* SAVE */}

            <section className="rsm-footer">

                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={disabled}
                    onClick={() => void handleSave()}
                >
                    {saving ? "Saving..." : "Save Settings"}
                </button>

            </section>


            {/* NOTIFICATIONS */}

            {saveMessage && createPortal(
                <ModalSave
                    title="uMod Configuration"
                    message={saveMessage}
                    onClose={() => setSaveMessage(null)}
                />,
                document.body
            )}

            {errorMessage && createPortal(
                <ModalError
                    message={errorMessage}
                    onClose={() => setErrorMessage(null)}
                />,
                document.body
            )}

        </div>

    );

}