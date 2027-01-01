import "./carbonConfiguration.css";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ModalSave } from "../../../components/notificationsModal/saveModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface CarbonPrefix {
    Value: string;
    PrintToChat: boolean;
    PrintToConsole: boolean;
    SuggestionAuthLevel: number;
}

interface CarbonConfigurationSettings {

    DeveloperMode: boolean;
    IsModded: boolean;
    Rcon: boolean;
    Language: string;
    WebRequestIp: string | null;

    Prefixes: CarbonPrefix[];
    Aliases: Record<string, string>;

    Watchers: {
        ScriptWatchers: boolean;
        ZipScriptWatchers: boolean;
        ScriptWatcherOption: number;
    };

    Permissions: {
        PlayerDefaultGroup: string;
        AdminDefaultGroup: string;
        ModeratorDefaultGroup: string;
        AutoGrantPlayerGroup: boolean;
        AutoGrantAdminGroup: boolean;
        AutoGrantModeratorGroup: boolean;
        BypassAdminCooldowns: boolean;
        PermissionSerialization: number;
        SqlPermissionUserPreload: boolean;
    };

    Analytics: {
        Enabled: boolean;
    };

    SelfUpdating: {
        Enabled: boolean;
        HookUpdates: boolean;
        RedirectUri: string | null;
    };

    Debugging: {
        ScriptDebuggingOrigin: string;
        HookLagSpikeThreshold: number;
        TrackHookMemory: boolean;
        PreciseHookMemory: boolean;
    };

    Processors: {
        ScriptProcessingRate: number;
        ZipScriptProcessingRate: number;
    };

    Publicizer: {
        PublicizedAssemblies: string[];
        PublicizerMemberIgnores: string[];
    };

    Logging: {
        LogSplitSize: number;
        LogSeverity: number;
        LogFileMode: number;
        LogVerbosity: number;
        CommandSuggestions: boolean;
        ReducedLogging: boolean;
    };

    Profiler: {
        RecordingWarnings: boolean;
    };

    Compiler: {
        EnableProxy: boolean;
        CompileTestMode: boolean;
        UnloadOnFailure: boolean;
        GenerateInternalCallHookSourceOnFailure: boolean;
        ConditionalCompilationSymbols: string[];
    };

    Misc: {
        ShowConsoleInfo: boolean;
    };

    [key: string]: unknown;
}


// -------------------------------------------------------
// NUMBER INPUT
// -------------------------------------------------------

// Keeps the user's draft value while editing.
// Empty or invalid values are rejected before saving.

interface NumberInputProps {
    label: string;
    value: number;
    disabled: boolean;
    onChange: (value: number) => void;
    onValidityChange: (valid: boolean) => void;
    compact?: boolean;
}

function NumberInput({
    label,
    value,
    disabled,
    onChange,
    onValidityChange,
    compact = true
}: NumberInputProps) {

    const [draft, setDraft] = useState(String(value));

    useEffect(() => {
        setDraft(String(value));
    }, [value]);

    return (

        <div className="rsm-field">

            <label>{label}</label>

            <input
                type="number"
                step="any"
                className={
                    compact
                        ? "rsm-number-input"
                        : undefined
                }
                value={draft}
                disabled={disabled}
                aria-label={label}
                onChange={e => {

                    const raw = e.target.value;
                    setDraft(raw);

                    const number = Number(raw);

                    const valid =
                        raw.trim() !== "" &&
                        Number.isFinite(number);

                    onValidityChange(valid);

                    if (valid) {
                        onChange(number);
                    }

                }}
            />

        </div>

    );

}


// -------------------------------------------------------
// CARBON CONFIGURATION
// -------------------------------------------------------

export function CarbonConfiguration() {

    // ---------------------------------------------------
    // STATE
    // ---------------------------------------------------

    const [settings, setSettings] =
        useState<CarbonConfigurationSettings | null>(null);

    const [revision, setRevision] =
        useState<string | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [missingMessage, setMissingMessage] =
        useState<string | null>(null);

    const [serverRunning, setServerRunning] =
        useState(true);

    const [invalidNumbers, setInvalidNumbers] =
        useState<Record<string, boolean>>({});

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // LOAD SETTINGS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadSettings = async () => {

            try {

                const result =
                    await window.frameworkManager.loadCarbonConfiguration();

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

                setSettings(
                    result.config as unknown as CarbonConfigurationSettings
                );

                setRevision(result.revision);
                setMissingMessage(null);
                setInvalidNumbers({});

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

        void loadSettings();

        return () => {
            active = false;
        };

    }, []);


    // ---------------------------------------------------
    // SERVER STATUS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const updateStatus = (
            state: string
        ) => {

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
    // UPDATE SETTINGS
    // ---------------------------------------------------

    const update = (
        changes: Partial<CarbonConfigurationSettings>
    ) => {

        setSettings(current => {

            if (!current) return current;

            return {
                ...current,
                ...changes
            };

        });

    };


    // ---------------------------------------------------
    // UPDATE NESTED SECTION
    // ---------------------------------------------------

    const updateSection = <
        K extends keyof CarbonConfigurationSettings
    >(
        section: K,
        changes: Partial<
            Extract<CarbonConfigurationSettings[K], object>
        >
    ) => {

        setSettings(current => {

            if (!current) return current;

            return {
                ...current,
                [section]: {
                    ...(
                        current[section] as object
                    ),
                    ...changes
                }
            };

        });

    };


    // ---------------------------------------------------
    // NUMBER VALIDATION
    // ---------------------------------------------------

    const setNumberValidity = (
        name: string,
        valid: boolean
    ) => {

        setInvalidNumbers(current => ({
            ...current,
            [name]: !valid
        }));

    };


    // ---------------------------------------------------
    // VALIDATE SETTINGS
    // ---------------------------------------------------

    const validateSettings = (): string | null => {

        if (!settings) {
            return "Carbon configuration is not available.";
        }

        if (Object.values(invalidNumbers).some(Boolean)) {
            return "Please correct the invalid numeric fields.";
        }

        const requiredText = [
            ["Language", settings.Language],
            [
                "Player Default Group",
                settings.Permissions.PlayerDefaultGroup
            ],
            [
                "Admin Default Group",
                settings.Permissions.AdminDefaultGroup
            ],
            [
                "Moderator Default Group",
                settings.Permissions.ModeratorDefaultGroup
            ]
        ] as const;

        for (const [label, value] of requiredText) {

            if (!value.trim()) {
                return `${label} cannot be empty.`;
            }

        }

        for (const [name, command] of Object.entries(
            settings.Aliases
        )) {

            if (!name.trim() || !command.trim()) {
                return "Command aliases cannot be empty.";
            }

        }

        for (const prefix of settings.Prefixes) {

            if (!prefix.Value.trim()) {
                return "Command prefixes cannot be empty.";
            }

        }

        const numbers = [
            settings.Watchers.ScriptWatcherOption,
            settings.Permissions.PermissionSerialization,
            settings.Debugging.HookLagSpikeThreshold,
            settings.Processors.ScriptProcessingRate,
            settings.Processors.ZipScriptProcessingRate,
            settings.Logging.LogSplitSize,
            settings.Logging.LogSeverity,
            settings.Logging.LogFileMode,
            settings.Logging.LogVerbosity,
            ...settings.Prefixes.map(
                prefix => prefix.SuggestionAuthLevel
            )
        ];

        if (!numbers.every(Number.isFinite)) {
            return "All numeric settings must contain valid numbers.";
        }

        return null;

    };


    // ---------------------------------------------------
    // SAVE SETTINGS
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
                await window.frameworkManager.saveCarbonConfiguration(
                    settings,
                    revision
                );

            if (!result.success) {
                throw new Error(result.error);
            }

            setRevision(result.revision);

            setSaveMessage(
                "Carbon configuration saved successfully. " +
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
    // PAGE
    // ---------------------------------------------------

    const disabled =
        loading ||
        saving ||
        serverRunning;


    if (loading) {

        return (

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Carbon Configuration
                </div>

                <div className="rsm-section-body">
                    Loading Carbon configuration...
                </div>

            </section>

        );

    }


    if (!settings) {

        return (

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Configuration Not Yet Available
                </div>

                <div className="rsm-section-body">

                    <p className="rsm-help-text">
                        {missingMessage ??
                            "Unable to load Carbon configuration."}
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


    return (

        <div className="rsm-settings carbon-configuration">

            {/* -----------------------------------------
                GENERAL SETTINGS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    General Settings
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-two-column">

                        <div className="rsm-field">

                            <label>Language</label>

                            <input
                                type="text"
                                value={settings.Language}
                                disabled={disabled}
                                onChange={e =>
                                    update({
                                        Language: e.target.value
                                    })
                                }
                            />

                        </div>

                        <div className="rsm-field">

                            <label>Web Request IP</label>

                            <input
                                type="text"
                                value={settings.WebRequestIp ?? ""}
                                disabled={disabled}
                                placeholder="Automatic"
                                onChange={e =>
                                    update({
                                        WebRequestIp:
                                            e.target.value || null
                                    })
                                }
                            />

                        </div>

                    </div>

                    <div className="carbon-config-checkboxes">

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.DeveloperMode}
                                disabled={disabled}
                                onChange={e =>
                                    update({
                                        DeveloperMode: e.target.checked
                                    })
                                }
                            />
                            Developer Mode
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.IsModded}
                                disabled={disabled}
                                onChange={e =>
                                    update({
                                        IsModded: e.target.checked
                                    })
                                }
                            />
                            Modded Server
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Rcon}
                                disabled={disabled}
                                onChange={e =>
                                    update({
                                        Rcon: e.target.checked
                                    })
                                }
                            />
                            Enable RCON
                        </label>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                COMMAND PREFIXES
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Command Prefixes
                </div>

                <div className="rsm-section-body">

                    {settings.Prefixes.map((prefix, index) => (

                        <div
                            key={index}
                            className="carbon-config-prefix"
                        >

                            {settings.Prefixes.length > 1 && (
                                <div className="rsm-section-subtitle">
                                    Prefix {index + 1}
                                </div>
                            )}

                            <div className="carbon-config-compact-grid">

                                <div className="rsm-field">

                                    <label>Command Prefix</label>

                                    <input
                                        type="text"
                                        value={prefix.Value}
                                        disabled={disabled}
                                        onChange={e => {

                                            const prefixes =
                                                [...settings.Prefixes];

                                            prefixes[index] = {
                                                ...prefix,
                                                Value: e.target.value
                                            };

                                            update({
                                                Prefixes: prefixes
                                            });

                                        }}
                                    />

                                </div>

                                <NumberInput
                                    label="Suggestion Auth Level"
                                    value={prefix.SuggestionAuthLevel}
                                    disabled={disabled}
                                    onChange={value => {

                                        const prefixes =
                                            [...settings.Prefixes];

                                        prefixes[index] = {
                                            ...prefix,
                                            SuggestionAuthLevel: value
                                        };

                                        update({
                                            Prefixes: prefixes
                                        });

                                    }}
                                    onValidityChange={valid =>
                                        setNumberValidity(
                                            `Prefix.${index}.SuggestionAuthLevel`,
                                            valid
                                        )
                                    }
                                />

                            </div>

                            <div className="carbon-config-checkboxes">

                                <label className="rsm-checkbox-row">

                                    <input
                                        type="checkbox"
                                        checked={prefix.PrintToChat}
                                        disabled={disabled}
                                        onChange={e => {

                                            const prefixes =
                                                [...settings.Prefixes];

                                            prefixes[index] = {
                                                ...prefix,
                                                PrintToChat: e.target.checked
                                            };

                                            update({
                                                Prefixes: prefixes
                                            });

                                        }}
                                    />

                                    Print to Chat

                                </label>

                                <label className="rsm-checkbox-row">

                                    <input
                                        type="checkbox"
                                        checked={prefix.PrintToConsole}
                                        disabled={disabled}
                                        onChange={e => {

                                            const prefixes =
                                                [...settings.Prefixes];

                                            prefixes[index] = {
                                                ...prefix,
                                                PrintToConsole: e.target.checked
                                            };

                                            update({
                                                Prefixes: prefixes
                                            });

                                        }}
                                    />

                                    Print to Console

                                </label>

                            </div>

                        </div>

                    ))}

                </div>

            </section>


            {/* -----------------------------------------
                COMMAND ALIASES
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Command Aliases
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-two-column">

                        {Object.entries(settings.Aliases).map(
                            ([alias, command]) => (

                                <div
                                    className="rsm-field"
                                    key={alias}
                                >

                                    <label>{alias}</label>

                                    <input
                                        type="text"
                                        value={command}
                                        disabled={disabled}
                                        onChange={e => {

                                            updateSection(
                                                "Aliases",
                                                {
                                                    [alias]: e.target.value
                                                }
                                            );

                                        }}
                                    />

                                </div>

                            )
                        )}

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                PLUGIN WATCHERS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Plugin Watchers
                </div>

                <div className="rsm-section-body">

                    <NumberInput
                        label="Script Watcher Option"
                        value={settings.Watchers.ScriptWatcherOption}
                        disabled={disabled}
                        onChange={value =>
                            updateSection("Watchers", {
                                ScriptWatcherOption: value
                            })
                        }
                        onValidityChange={valid =>
                            setNumberValidity(
                                "Watchers.ScriptWatcherOption",
                                valid
                            )
                        }
                    />

                    <div className="carbon-config-checkboxes">

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Watchers.ScriptWatchers}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Watchers", {
                                        ScriptWatchers: e.target.checked
                                    })
                                }
                            />
                            Script Watchers
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Watchers.ZipScriptWatchers}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Watchers", {
                                        ZipScriptWatchers: e.target.checked
                                    })
                                }
                            />
                            ZIP Script Watchers
                        </label>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                PERMISSIONS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Permissions
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-three-column">

                        {([
                            ["PlayerDefaultGroup", "Player Default Group"],
                            ["AdminDefaultGroup", "Admin Default Group"],
                            ["ModeratorDefaultGroup", "Moderator Default Group"]
                        ] as const).map(([key, label]) => (

                            <div className="rsm-field" key={key}>

                                <label>{label}</label>

                                <input
                                    type="text"
                                    value={settings.Permissions[key]}
                                    disabled={disabled}
                                    onChange={e =>
                                        updateSection("Permissions", {
                                            [key]: e.target.value
                                        })
                                    }
                                />

                            </div>

                        ))}

                    </div>

                    <NumberInput
                        label="Permission Serialization"
                        value={settings.Permissions.PermissionSerialization}
                        disabled={disabled}
                        onChange={value =>
                            updateSection("Permissions", {
                                PermissionSerialization: value
                            })
                        }
                        onValidityChange={valid =>
                            setNumberValidity(
                                "Permissions.PermissionSerialization",
                                valid
                            )
                        }
                    />

                    <div className="carbon-config-checkboxes">

                        {([
                            ["AutoGrantPlayerGroup", "Auto Grant Player Group"],
                            ["AutoGrantAdminGroup", "Auto Grant Admin Group"],
                            ["AutoGrantModeratorGroup", "Auto Grant Moderator Group"],
                            ["BypassAdminCooldowns", "Bypass Admin Cooldowns"],
                            ["SqlPermissionUserPreload", "SQL Permission User Preload"]
                        ] as const).map(([key, label]) => (

                            <label
                                className="rsm-checkbox-row"
                                key={key}
                            >

                                <input
                                    type="checkbox"
                                    checked={settings.Permissions[key]}
                                    disabled={disabled}
                                    onChange={e =>
                                        updateSection("Permissions", {
                                            [key]: e.target.checked
                                        })
                                    }
                                />

                                {label}

                            </label>

                        ))}

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                ANALYTICS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Analytics
                </div>

                <div className="rsm-section-body">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={settings.Analytics.Enabled}
                            disabled={disabled}
                            onChange={e =>
                                updateSection("Analytics", {
                                    Enabled: e.target.checked
                                })
                            }
                        />

                        Enable Analytics

                    </label>

                </div>

            </section>


            {/* -----------------------------------------
                AUTOMATIC UPDATES
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Automatic Updates
                </div>

                <div className="rsm-section-body">

                    <div className="rsm-field">

                        <label>Redirect URI</label>

                        <input
                            type="text"
                            value={settings.SelfUpdating.RedirectUri ?? ""}
                            disabled={disabled}
                            placeholder="Default"
                            onChange={e =>
                                updateSection("SelfUpdating", {
                                    RedirectUri: e.target.value || null
                                })
                            }
                        />

                    </div>

                    <div className="carbon-config-checkboxes">

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.SelfUpdating.Enabled}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("SelfUpdating", {
                                        Enabled: e.target.checked
                                    })
                                }
                            />
                            Enable Self Updating
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.SelfUpdating.HookUpdates}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("SelfUpdating", {
                                        HookUpdates: e.target.checked
                                    })
                                }
                            />
                            Update Hooks
                        </label>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                DEBUGGING
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Debugging
                </div>

                <div className="rsm-section-body">

                    <div className="rsm-field">

                        <label>Script Debugging Origin</label>

                        <input
                            type="text"
                            value={settings.Debugging.ScriptDebuggingOrigin}
                            disabled={disabled}
                            onChange={e =>
                                updateSection("Debugging", {
                                    ScriptDebuggingOrigin: e.target.value
                                })
                            }
                        />

                    </div>

                    <NumberInput
                        label="Hook Lag Spike Threshold"
                        value={settings.Debugging.HookLagSpikeThreshold}
                        disabled={disabled}
                        onChange={value =>
                            updateSection("Debugging", {
                                HookLagSpikeThreshold: value
                            })
                        }
                        onValidityChange={valid =>
                            setNumberValidity(
                                "Debugging.HookLagSpikeThreshold",
                                valid
                            )
                        }
                    />

                    <div className="carbon-config-checkboxes">

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Debugging.TrackHookMemory}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Debugging", {
                                        TrackHookMemory: e.target.checked
                                    })
                                }
                            />
                            Track Hook Memory
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Debugging.PreciseHookMemory}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Debugging", {
                                        PreciseHookMemory: e.target.checked
                                    })
                                }
                            />
                            Precise Hook Memory
                        </label>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                PROCESSING
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Processing
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-compact-grid">

                        <NumberInput
                            label="Script Processing Rate"
                            value={settings.Processors.ScriptProcessingRate}
                            disabled={disabled}
                            onChange={value =>
                                updateSection("Processors", {
                                    ScriptProcessingRate: value
                                })
                            }
                            onValidityChange={valid =>
                                setNumberValidity(
                                    "Processors.ScriptProcessingRate",
                                    valid
                                )
                            }
                        />

                        <NumberInput
                            label="ZIP Script Processing Rate"
                            value={settings.Processors.ZipScriptProcessingRate}
                            disabled={disabled}
                            onChange={value =>
                                updateSection("Processors", {
                                    ZipScriptProcessingRate: value
                                })
                            }
                            onValidityChange={valid =>
                                setNumberValidity(
                                    "Processors.ZipScriptProcessingRate",
                                    valid
                                )
                            }
                        />

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                LOGGING
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Logging
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-compact-grid">

                        {([
                            ["LogSplitSize", "Log Split Size"],
                            ["LogSeverity", "Log Severity"],
                            ["LogFileMode", "Log File Mode"],
                            ["LogVerbosity", "Log Verbosity"]
                        ] as const).map(([key, label]) => (

                            <NumberInput
                                key={key}
                                label={label}
                                value={settings.Logging[key]}
                                disabled={disabled}
                                onChange={value =>
                                    updateSection("Logging", {
                                        [key]: value
                                    })
                                }
                                onValidityChange={valid =>
                                    setNumberValidity(
                                        `Logging.${key}`,
                                        valid
                                    )
                                }
                            />

                        ))}

                    </div>

                    <div className="carbon-config-checkboxes">

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Logging.CommandSuggestions}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Logging", {
                                        CommandSuggestions: e.target.checked
                                    })
                                }
                            />
                            Command Suggestions
                        </label>

                        <label className="rsm-checkbox-row">
                            <input
                                type="checkbox"
                                checked={settings.Logging.ReducedLogging}
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Logging", {
                                        ReducedLogging: e.target.checked
                                    })
                                }
                            />
                            Reduced Logging
                        </label>

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                PROFILER
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Profiler
                </div>

                <div className="rsm-section-body">

                    <label className="rsm-checkbox-row">
                        <input
                            type="checkbox"
                            checked={settings.Profiler.RecordingWarnings}
                            disabled={disabled}
                            onChange={e =>
                                updateSection("Profiler", {
                                    RecordingWarnings: e.target.checked
                                })
                            }
                        />
                        Recording Warnings
                    </label>

                </div>

            </section>


            {/* -----------------------------------------
                COMPILER
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Compiler
                </div>

                <div className="rsm-section-body">

                    <div className="rsm-field">

                        <label>Conditional Compilation Symbols</label>

                        <textarea
                            rows={4}
                            value={
                                settings.Compiler
                                    .ConditionalCompilationSymbols
                                    .join("\n")
                            }
                            disabled={disabled}
                            onChange={e =>
                                updateSection("Compiler", {
                                    ConditionalCompilationSymbols:
                                        e.target.value
                                            .split("\n")
                                            .map(value => value.trim())
                                            .filter(Boolean)
                                })
                            }
                        />

                        <div className="rsm-help-text">
                            Enter one compilation symbol per line.
                        </div>

                    </div>

                    <div className="carbon-config-checkboxes">

                        {([
                            ["EnableProxy", "Enable Proxy"],
                            ["CompileTestMode", "Compile Test Mode"],
                            ["UnloadOnFailure", "Unload on Failure"],
                            [
                                "GenerateInternalCallHookSourceOnFailure",
                                "Generate Hook Source on Failure"
                            ]
                        ] as const).map(([key, label]) => (

                            <label
                                key={key}
                                className="rsm-checkbox-row"
                            >

                                <input
                                    type="checkbox"
                                    checked={settings.Compiler[key]}
                                    disabled={disabled}
                                    onChange={e =>
                                        updateSection("Compiler", {
                                            [key]: e.target.checked
                                        })
                                    }
                                />

                                {label}

                            </label>

                        ))}

                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                ASSEMBLY PUBLICIZER
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Assembly Publicizer
                </div>

                <div className="rsm-section-body">

                    <div className="carbon-config-two-column">

                        <div className="rsm-field">

                            <label>Publicized Assemblies</label>

                            <textarea
                                rows={12}
                                value={
                                    settings.Publicizer
                                        .PublicizedAssemblies
                                        .join("\n")
                                }
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Publicizer", {
                                        PublicizedAssemblies:
                                            e.target.value
                                                .split("\n")
                                                .map(value => value.trim())
                                                .filter(Boolean)
                                    })
                                }
                            />

                        </div>

                        <div className="rsm-field">

                            <label>Publicizer Member Ignores</label>

                            <textarea
                                rows={12}
                                value={
                                    settings.Publicizer
                                        .PublicizerMemberIgnores
                                        .join("\n")
                                }
                                disabled={disabled}
                                onChange={e =>
                                    updateSection("Publicizer", {
                                        PublicizerMemberIgnores:
                                            e.target.value
                                                .split("\n")
                                                .map(value => value.trim())
                                                .filter(Boolean)
                                    })
                                }
                            />

                        </div>

                    </div>

                    <div className="rsm-help-text">
                        Advanced settings. Only modify these entries
                        when required by a plugin or extension.
                    </div>

                </div>

            </section>


            {/* -----------------------------------------
                MISCELLANEOUS
            ----------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Miscellaneous
                </div>

                <div className="rsm-section-body">

                    <label className="rsm-checkbox-row">
                        <input
                            type="checkbox"
                            checked={settings.Misc.ShowConsoleInfo}
                            disabled={disabled}
                            onChange={e =>
                                updateSection("Misc", {
                                    ShowConsoleInfo: e.target.checked
                                })
                            }
                        />
                        Show Console Information
                    </label>

                </div>

            </section>


            {/* -----------------------------------------
                SAVE
            ----------------------------------------- */}

            <section className="rsm-footer">

                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={disabled}
                    onClick={() => {
                        void handleSave();
                    }}
                >
                    {saving
                        ? "Saving..."
                        : "Save Settings"}
                </button>

            </section>


            {/* -----------------------------------------
                NOTIFICATIONS
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="Carbon Configuration"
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