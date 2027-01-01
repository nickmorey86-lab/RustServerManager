import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import "./carbonModuleConfigModal.css";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface CarbonModuleConfiguration {
    Enabled: boolean;
    Config: Record<string, unknown>;
    Version: string | null;

    [key: string]: unknown;
}

interface CarbonModuleConfigModalProps {
    moduleName: string;
    serverRunning: boolean;
    onClose: () => void;
    onSaved: () => void;
    showError: (message: string) => void;
}

type FieldType =
    | "text"
    | "number"
    | "checkbox"
    | "lines"
    | "json";

interface ModuleField {
    key: string;
    label: string;
    type: FieldType;
    help?: string;

    layout?: "full" | "half" | "compact";
}

interface ModuleSection {
    title: string;
    fields: ModuleField[];
}


// -------------------------------------------------------
// MODULE DESCRIPTIONS
// -------------------------------------------------------

const MODULE_DESCRIPTIONS: Record<string, string> = {

    Admin:
        "Carbon's Admin module provides an in-game administration panel for managing your Rust server. " +
        "It includes configurable access levels, commands, spectating options and administration interface behaviour. " +
        "For example, authorised administrators can manage players and server features without relying entirely on console commands.",

    AdminExtensions:
        "Admin Extensions expands Carbon's administration tools with additional player moderation commands. " +
        "It supports name filtering, private messaging, muting, kicking, banning and configurable command permissions. " +
        "For example, you can automatically reject unsuitable player names while giving moderators access to specific administration commands.",

    AutoWipe:
        "Auto Wipe provides automated server wipe management through Carbon. " +
        "It supports wipe-related commands, map information and actions performed after different types of wipes. " +
        "For example, a server owner can prepare automated maintenance actions associated with a scheduled wipe.",

    ColorPicker:
        "Colour Picker provides a colour-selection interface for Carbon features. " +
        "It allows compatible Carbon interfaces and plugins to present colour choices to users. " +
        "For example, another module may use it when an administrator selects a custom interface colour.",

    DatePicker:
        "Date Picker provides a date-selection interface for Carbon features. " +
        "It allows compatible modules and plugins to request dates through an interactive control. " +
        "For example, a scheduling feature could use it when an administrator chooses a date.",

    File:
        "File provides file-selection functionality for Carbon interfaces. " +
        "It allows compatible features to present a file browser and work with selected files. " +
        "For example, an administration tool could use it when selecting a file for an operation.",

    GatherManager:
        "Gather Manager controls how quickly players collect resources on your Rust server. " +
        "It supports separate multipliers for gathering, pickups, quarries and excavators, including individual item overrides. " +
        "For example, you could double ordinary resource gathering while keeping selected resources at their normal rates.",

    Hammer:
        "Hammer provides additional building and administration tools through the player's hammer. " +
        "It includes configurable movement, repair, destruction and interface behaviour. " +
        "For example, an administrator could inspect or adjust building structures more efficiently.",

    ImageDatabase:
        "Image Database manages images used by Carbon features and compatible plugins. " +
        "It provides image loading and storage functionality, including configurable download timeouts. " +
        "For example, an interface plugin could use it to display downloaded images without repeatedly retrieving them.",

    Modal:
        "Modal provides reusable popup interfaces for Carbon features. " +
        "It allows compatible modules and plugins to display interactive dialogs to players. " +
        "For example, another module could use it to present a confirmation or settings window.",

    SelectiveEAC:
        "Selective EAC provides permission-based control over Easy Anti-Cheat requirements. " +
        "It uses configurable permissions and groups to identify players who receive special EAC handling. " +
        "For example, a server owner could configure an authorised group for a specific EAC exception.",

    StackManager:
        "Stack Manager controls how many items can be combined into individual inventory stacks. " +
        "It supports global multipliers, category multipliers, individual item settings and a blacklist. " +
        "For example, you could increase resource stack sizes while leaving water and other selected items unchanged.",

    Vanish:
        "Vanish allows authorised administrators to become invisible while using the server. " +
        "It provides configurable permissions, commands, movement behaviour, interface indicators and sound effects. " +
        "For example, an administrator could observe activity without appearing visibly to nearby players.",

    Whitelist:
        "Whitelist restricts access to a Rust server to authorised players. " +
        "It includes configurable bypass permissions and groups for controlling exceptions. " +
        "For example, you could allow members of an approved group to join while restricting everyone else."

};


// -------------------------------------------------------
// MODULE FIELD DEFINITIONS
// -------------------------------------------------------

// These definitions control presentation only.
// They do not create default configuration values.

const MODULE_SECTIONS: Record<string, ModuleSection[]> = {

    Admin: [

        {
            title: "Panel Commands",
            fields: [
                {
                    key: "OpenCommands",
                    label: "Panel Commands",
                    type: "lines",
                    layout: "full",
                    help: "Commands used to open the Carbon administration panel."
                }
            ]
        },

        {
            title: "Access Levels",
            fields: [
                {
                    key: "MinimumAuthLevel",
                    label: "Minimum Auth Level",
                    type: "number",
                    layout: "full"
                },
                {
                    key: "MaximumAuthLevel",
                    label: "Maximum Auth Level",
                    type: "number",
                    layout: "full"
                }
            ]
        },

        {
            title: "Administration Options",
            fields: [
                {
                    key: "SpectatingInfoOverlay",
                    label: "Spectating Information Overlay",
                    type: "checkbox",
                    layout: "full"
                },
                {
                    key: "SpectatingEndTeleportBack",
                    label: "Teleport Back After Spectating",
                    type: "checkbox",
                    layout: "full"
                },
                {
                    key: "HideConsole",
                    label: "Hide Console",
                    type: "checkbox",
                    layout: "full"
                },
                {
                    key: "PlayPMSound",
                    label: "Play Private Message Sound",
                    type: "checkbox",
                    layout: "full"
                }
            ]
        },

        {
            title: "Private Message Sound",
            fields: [
                {
                    key: "PMSound",
                    label: "Private Message Sound",
                    type: "text",
                    layout: "full",
                    help: "Sound effect played when an administrator receives a private message."
                }
            ]
        },

        {
            title: "Advanced",
            fields: [
                {
                    key: "QuickActions",
                    label: "Quick Actions",
                    type: "json",
                    layout: "full",
                    help: "Advanced configuration for custom administration shortcuts."
                }
            ]
        }

    ],

    AdminExtensions: [
        {
            title: "Name Filtering",
            fields: [
                {
                    key: "NameFilter",
                    label: "Name Filter",
                    type: "json",
                    help: "Configure name filtering, permitted characters and enforcement."
                }
            ]
        },
        {
            title: "Administration Commands",
            fields: [
                {
                    key: "Blind",
                    label: "Blind",
                    type: "json"
                },
                {
                    key: "Empower",
                    label: "Empower",
                    type: "json"
                },
                {
                    key: "PrivateMessage",
                    label: "Private Message",
                    type: "json"
                },
                {
                    key: "Lock",
                    label: "Lock",
                    type: "json"
                },
                {
                    key: "TeleportMarker",
                    label: "Teleport Marker",
                    type: "json"
                },
                {
                    key: "Mute",
                    label: "Mute",
                    type: "json"
                },
                {
                    key: "MuteList",
                    label: "Mute List",
                    type: "json"
                },
                {
                    key: "Ban",
                    label: "Ban",
                    type: "json"
                },
                {
                    key: "Unban",
                    label: "Unban",
                    type: "json"
                },
                {
                    key: "Kick",
                    label: "Kick",
                    type: "json"
                },
                {
                    key: "ToggleCadmin",
                    label: "Toggle Carbon Admin",
                    type: "json"
                }
            ]
        }
    ],

    AutoWipe: [
        {
            title: "Wipe Configuration",
            fields: [
                {
                    key: "WipeChatCommand",
                    label: "Wipe Chat Command",
                    type: "json"
                },
                {
                    key: "FullWipe",
                    label: "Full Wipe",
                    type: "json"
                },
            ]
        },
        {
            title: "Map Configuration",
            fields: [
                {
                    key: "MapWipe",
                    label: "Map Wipe",
                    type: "json"
                },
                {
                    key: "Maps",
                    label: "Maps",
                    type: "json"
                },
            ]
        },
        {
            title: "Available Wipes",
            fields: [
                {
                    key: "AvailableWipes",
                    label: "Available Wipes",
                    type: "json"
                }
            ]
        }
    ],

    GatherManager: [
        {
            title: "Monument Multipliers",
            fields: [
                {
                    key: "Quarry",
                    label: "Quarry",
                    type: "json"
                },
                {
                    key: "Excavator",
                    label: "Excavator",
                    type: "json"
                },
            ]
        },
        {
            title: "Open world Multipliers",
            fields: [
                {
                    key: "Pickup",
                    label: "Pickup",
                    type: "json"
                },
                {
                    key: "Gather",
                    label: "Gather",
                    type: "json"
                }
            ]
        }
    ],

    Hammer: [
        {
            title: "Auth Settings",
            fields: [
                {
                    key: "MinimumAuthLevel",
                    label: "Minimum Auth Level",
                    type: "number",
                    help: "1 = Player, 2 = Admin."
                },
            ]
        },
        {
            title: "UI Settings",
            fields: [
                {
                    key: "UIRefreshRate",
                    label: "UI Refresh Rate",
                    type: "number"
                },
                {
                    key: "UIDefaultDistance",
                    label: "Default UI Distance",
                    type: "number"
                },
                {
                    key: "UIDistanceFlyMultiplier",
                    label: "Flying Distance Multiplier",
                    type: "number"
                },
                {
                    key: "UIDefaultX",
                    label: "Default UI X Position",
                    type: "number"
                },
                {
                    key: "UIDefaultY",
                    label: "Default UI Y Position",
                    type: "number"
                },
            ]
        },
        {
            title: "Movement Settings",
            fields: [
                {
                    key: "DefaultMoveDistance",
                    label: "Default Move Distance",
                    type: "number"
                },
                {
                    key: "MoveLerp",
                    label: "Movement Smoothing",
                    type: "number"
                },
                {
                    key: "MoveEverything",
                    label: "Move Everything",
                    type: "checkbox"
                },]
        },
        {
            title: "Building Settings",
            fields: [
                {
                    key: "BuildingBatchRefreshRate",
                    label: "Building Batch Refresh Rate",
                    type: "number"
                },
                {
                    key: "BuildingRepairBatchCount",
                    label: "Repair Batch Count",
                    type: "number"
                },
                {
                    key: "BuildingDestroyBatchCount",
                    label: "Destroy Batch Count",
                    type: "number"
                }
            ]
        }
    ],

    ImageDatabase: [
        {
            title: "Image Loading",
            fields: [
                {
                    key: "TimeoutPerUrl",
                    label: "Timeout Per URL",
                    type: "number"
                },
                {
                    key: "LoadDefaultImagesOnStartup",
                    label: "Load Default Images on Startup",
                    type: "checkbox"
                }
            ]
        }
    ],

    SelectiveEAC: [
        {
            title: "Permissions",
            fields: [
                {
                    key: "UsePermission",
                    label: "Use Permission",
                    type: "text"
                },
                {
                    key: "UseGroup",
                    label: "Use Group",
                    type: "text"
                }
            ]
        }
    ],

    StackManager: [
        {
            title: "Global Multipliers",
            fields: [
                {
                    key: "GlobalMultiplier",
                    label: "Global Multiplier",
                    type: "number"
                },
                {
                    key: "GlobalItemsMultiplier",
                    label: "Global Items Multiplier",
                    type: "number"
                },
            ]
        },
        {
            title: "Category Multipliers",
            fields: [
                {
                    key: "Categories",
                    label: "Category Multipliers",
                    type: "json"
                },
            ]
        },
        {
            title: "Item Multipliers",
            fields: [
                {
                    key: "Items",
                    label: "Individual Item Multipliers",
                    type: "json"
                },
            ]
        },
        {
            title: "Blacklist/Prohibited items",
            fields: [
                {
                    key: "Blacklist",
                    label: "Stacking Blacklist",
                    type: "lines"
                },
                {
                    key: "ProhibitItemContainerStacking",
                    label: "Prevent Container Stacking",
                    type: "checkbox"
                },
                {
                    key: "ProhibitItemConsumableContainerStacking",
                    label: "Prevent Consumable Container Stacking",
                    type: "checkbox"
                },
                {
                    key: "ProhibitItemFishableStacking",
                    label: "Prevent Fishable Item Stacking",
                    type: "checkbox"
                }
            ]
        }
    ],

    // -------------------------------------------------------
    // VANISH
    // -------------------------------------------------------

    Vanish: [

        // ---------------------------------------------------
        // PERMISSIONS & COMMANDS
        // ---------------------------------------------------

        {
            title: "Permissions & Commands",
            fields: [
                {
                    key: "VanishPermission",
                    label: "Vanish Permission",
                    type: "text",
                    layout: "half"
                },
                {
                    key: "VanishUnlockWhileVanishedPermission",
                    label: "Unlock Permission",
                    type: "text",
                    layout: "half"
                },
                {
                    key: "PermanentVanishPermission",
                    label: "Permanent Vanish Permission",
                    type: "text",
                    layout: "half"
                },
                {
                    key: "VanishCommand",
                    label: "Vanish Command",
                    type: "text",
                    layout: "half"
                }
            ]
        },

        // ---------------------------------------------------
        // BEHAVIOUR
        // ---------------------------------------------------

        {
            title: "Behaviour",
            fields: [
                {
                    key: "ToggleNoclipOnVanish",
                    label: "Enable Noclip on Vanish",
                    type: "checkbox"
                },
                {
                    key: "ToggleNoclipOnUnvanish",
                    label: "Toggle Noclip on Unvanish",
                    type: "checkbox"
                },
                {
                    key: "TeleportBackOnUnvanish",
                    label: "Teleport Back on Unvanish",
                    type: "checkbox"
                },
                {
                    key: "CanDamageWhenVanished",
                    label: "Allow Damage While Vanished",
                    type: "checkbox"
                },
                {
                    key: "EnableLogs",
                    label: "Enable Logging",
                    type: "checkbox"
                }
            ]
        },

        // ---------------------------------------------------
        // INVISIBLE TEXT
        // ---------------------------------------------------

        {
            title: "Invisible Text",
            fields: [
                {
                    key: "InvisibleText",
                    label: "Display Text",
                    type: "text",
                    layout: "full",
                    help: "Message displayed to administrators while invisible."
                },
                {
                    key: "InvisibleTextSize",
                    label: "Text Size",
                    type: "number",
                    layout: "compact"
                },
                {
                    key: "InvisibleTextColor",
                    label: "Text Colour",
                    type: "text",
                    layout: "compact",
                    help: "Hexadecimal colour value used for the text."
                }
            ]
        },

        // ---------------------------------------------------
        // TEXT POSITIONING
        // ---------------------------------------------------

        {
            title: "Text Positioning",
            fields: [
                {
                    key: "InvisibleTextAnchor [Anchor]",
                    label: "Text Anchor",
                    type: "number",
                    layout: "compact",
                    help: "Controls the alignment of the invisible text."
                },
                {
                    key: "InvisibleTextAnchorX",
                    label: "Horizontal Anchor Range",
                    type: "json",
                    layout: "full",
                    help: "Horizontal positioning values."
                },
                {
                    key: "InvisibleTextAnchorY",
                    label: "Vertical Anchor Range",
                    type: "json",
                    layout: "full",
                    help: "Vertical positioning values."
                }
            ]
        },

        // ---------------------------------------------------
        // INVISIBLE ICON
        // ---------------------------------------------------

        {
            title: "Invisible Icon",
            fields: [
                {
                    key: "InvisibleIconUrl",
                    label: "Icon URL",
                    type: "text",
                    layout: "full",
                    help: "Optional image displayed while the administrator is invisible."
                },
                {
                    key: "InvisibleIconColor",
                    label: "Icon Colour",
                    type: "text",
                    layout: "compact",
                    help: "Colour and opacity values for the icon."
                }
            ]
        },

        // ---------------------------------------------------
        // ICON POSITIONING
        // ---------------------------------------------------

        {
            title: "Icon Positioning",
            fields: [
                {
                    key: "InvisibleIconMinAnchor",
                    label: "Minimum Anchor",
                    type: "json",
                    layout: "half"
                },
                {
                    key: "InvisibleIconMaxAnchor",
                    label: "Maximum Anchor",
                    type: "json",
                    layout: "half"
                },
                {
                    key: "InvisibleIconMinOffset",
                    label: "Minimum Offset",
                    type: "json",
                    layout: "half"
                },
                {
                    key: "InvisibleIconMaxOffset",
                    label: "Maximum Offset",
                    type: "json",
                    layout: "half"
                }
            ]
        },

        // ---------------------------------------------------
        // SOUND EFFECTS
        // ---------------------------------------------------

        {
            title: "Sound Effects",
            fields: [
                {
                    key: "Effect",
                    label: "Effect Prefabs",
                    type: "json",
                    layout: "full",
                    help: "Sound and effect prefabs used when vanishing or returning."
                },
                {
                    key: "BroadcastVanishSounds",
                    label: "Broadcast Vanish Sounds",
                    type: "checkbox"
                },
                {
                    key: "WhooshSoundOnVanish",
                    label: "Whoosh Sound on Vanish",
                    type: "checkbox"
                },
                {
                    key: "GutshotScreamOnUnvanish",
                    label: "Scream Sound on Unvanish",
                    type: "checkbox"
                }
            ]
        }

    ],

    Whitelist: [
        {
            title: "Whitelist Permissions",
            fields: [
                {
                    key: "BypassPermission",
                    label: "Bypass Permission",
                    type: "text"
                },
                {
                    key: "BypassGroup",
                    label: "Bypass Group",
                    type: "text"
                }
            ]
        }
    ]

};

// -------------------------------------------------------
// ADMIN EXTENSIONS COMMANDS
// -------------------------------------------------------

const ADMIN_EXTENSION_COMMANDS = [

    {
        key: "Blind",
        label: "Blind"
    },
    {
        key: "Empower",
        label: "Empower"
    },
    {
        key: "PrivateMessage",
        label: "Private Message"
    },
    {
        key: "Lock",
        label: "Lock"
    },
    {
        key: "TeleportMarker",
        label: "Teleport Marker"
    },
    {
        key: "Mute",
        label: "Mute"
    },
    {
        key: "MuteList",
        label: "Mute List"
    },
    {
        key: "Ban",
        label: "Ban"
    },
    {
        key: "Unban",
        label: "Unban"
    },
    {
        key: "Kick",
        label: "Kick"
    },
    {
        key: "ToggleCadmin",
        label: "Carbon Admin"
    }

] as const;


// -------------------------------------------------------
// FIELD EDITOR
// -------------------------------------------------------

interface FieldEditorProps {
    field: ModuleField;
    value: unknown;
    disabled: boolean;
    onChange: (value: unknown) => void;
    onInvalid: (key: string, invalid: boolean) => void;
}


function FieldEditor({
    field,
    value,
    disabled,
    onChange,
    onInvalid
}: FieldEditorProps) {

    const [draft, setDraft] = useState("");

    useEffect(() => {

        if (field.type === "json") {

            setDraft(
                JSON.stringify(value, null, 2) ?? "null"
            );

        } else if (field.type === "lines") {

            setDraft(
                Array.isArray(value)
                    ? value.join("\n")
                    : ""
            );

        } else {

            setDraft(String(value ?? ""));

        }

    }, [field.key, field.type, value]);


    // ---------------------------------------------------
    // CHECKBOX
    // ---------------------------------------------------

    if (field.type === "checkbox") {

        return (

            <div className="carbon-module-checkbox-field">

                <label className="rsm-checkbox-row">

                    <input
                        type="checkbox"
                        checked={Boolean(value)}
                        disabled={disabled}
                        onChange={event =>
                            onChange(event.target.checked)
                        }
                    />

                    {field.label}

                </label>

                {field.help && (

                    <div className="rsm-help-text">
                        {field.help}
                    </div>

                )}

            </div>

        );

    }


    // ---------------------------------------------------
    // JSON
    // ---------------------------------------------------

    if (field.type === "json") {

        return (

            <div className="rsm-field">

                <label>{field.label}</label>

                <textarea
                    value={draft}
                    rows={5}
                    disabled={disabled}
                    onChange={event => {

                        const text = event.target.value;

                        setDraft(text);

                        try {

                            const parsed = JSON.parse(text);

                            onInvalid(field.key, false);
                            onChange(parsed);

                        } catch {

                            onInvalid(field.key, true);

                        }

                    }}
                />

                <div className="rsm-help-text">
                    {field.help ??
                        "Advanced configuration. Enter valid JSON."}
                </div>

            </div>

        );

    }


    // ---------------------------------------------------
    // LINES
    // ---------------------------------------------------

    if (field.type === "lines") {

        return (

            <div className="rsm-field">

                <label>{field.label}</label>

                <textarea
                    value={draft}
                    rows={4}
                    disabled={disabled}
                    onChange={event => {

                        const text = event.target.value;

                        setDraft(text);

                        onChange(
                            text.split("\n")
                                .map(line => line.trim())
                                .filter(Boolean)
                        );

                    }}
                />

                {field.help && (
                    <div className="rsm-help-text">
                        {field.help}
                    </div>
                )}

            </div>

        );

    }


    // ---------------------------------------------------
    // NUMBER
    // ---------------------------------------------------

    if (field.type === "number") {

        return (

            <div className="rsm-field">

                <label>{field.label}</label>

                <input
                    type="number"
                    step="any"
                    value={draft}
                    disabled={disabled}
                    onChange={event => {

                        const text = event.target.value;

                        setDraft(text);

                        const parsed = Number(text);

                        const valid =
                            text.trim() !== "" &&
                            Number.isFinite(parsed);

                        onInvalid(field.key, !valid);

                        if (valid) {
                            onChange(parsed);
                        }

                    }}
                />

                {field.help && (
                    <div className="rsm-help-text">
                        {field.help}
                    </div>
                )}

            </div>

        );

    }


    // ---------------------------------------------------
    // TEXT
    // ---------------------------------------------------

    return (

        <div className="rsm-field">

            <label>{field.label}</label>

            <input
                type="text"
                value={draft}
                disabled={disabled}
                onChange={event => {

                    const text = event.target.value;

                    setDraft(text);
                    onChange(text);

                }}
            />

            {field.help && (
                <div className="rsm-help-text">
                    {field.help}
                </div>
            )}

        </div>

    );

}


// -------------------------------------------------------
// CARBON MODULE CONFIGURATION MODAL
// -------------------------------------------------------

export function CarbonModuleConfigModal({
    moduleName,
    serverRunning,
    onClose,
    onSaved,
    showError
}: CarbonModuleConfigModalProps) {

    const [config, setConfig] =
        useState<CarbonModuleConfiguration | null>(null);

    const [revision, setRevision] =
        useState<string | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [invalidFields, setInvalidFields] =
        useState<Record<string, boolean>>({});


    // ---------------------------------------------------
    // LOAD MODULE
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadModule = async () => {

            try {

                const result =
                    await window.frameworkManager.loadCarbonModule(
                        moduleName
                    );

                if (!active) return;

                if (!result.success) {
                    throw new Error(result.error);
                }

                setConfig(result.config);
                setRevision(result.revision);

            } catch (error) {

                if (!active) return;

                showError(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

                onClose();

            } finally {

                if (active) {
                    setLoading(false);
                }

            }

        };

        void loadModule();

        return () => {
            active = false;
        };

    }, [moduleName, onClose, showError]);


    // ---------------------------------------------------
    // UPDATE ENABLED
    // ---------------------------------------------------

    const updateEnabled = (enabled: boolean) => {

        setConfig(current => {

            if (!current) return current;

            return {
                ...current,
                Enabled: enabled
            };

        });

    };


    // ---------------------------------------------------
    // UPDATE FIELD
    // ---------------------------------------------------

    const updateField = (
        key: string,
        value: unknown
    ) => {

        setConfig(current => {

            if (!current) return current;

            return {
                ...current,
                Config: {
                    ...current.Config,
                    [key]: value
                }
            };

        });

    };

    // -------------------------------------------------------
    // UPDATE NESTED MODULE SETTING
    // -------------------------------------------------------

    const updateNestedField = (
        section: string,
        key: string,
        value: string | number
    ) => {

        setConfig(current => {

            if (!current) {
                return current;
            }

            const existing = current.Config[section];

            if (
                !existing ||
                typeof existing !== "object" ||
                Array.isArray(existing)
            ) {
                return current;
            }

            return {
                ...current,
                Config: {
                    ...current.Config,
                    [section]: {
                        ...existing,
                        [key]: value
                    }
                }
            };

        });

    };


    // ---------------------------------------------------
    // VALIDATION
    // ---------------------------------------------------

    // -------------------------------------------------------
    // VALIDATE MODULE SETTINGS
    // -------------------------------------------------------

    const validateSettings = (): string | null => {

        if (!config) {
            return "Module configuration is unavailable.";
        }

        // ---------------------------------------------------
        // INVALID INPUT DRAFTS
        // ---------------------------------------------------

        if (Object.values(invalidFields).some(Boolean)) {

            return (
                "Please correct the invalid numeric or JSON fields " +
                "before saving."
            );

        }

        // ---------------------------------------------------
        // RECURSIVE NUMBER VALIDATION
        // ---------------------------------------------------

        const checkNumbers = (
            value: unknown,
            fieldPath: string
        ): string | null => {

            if (typeof value === "number") {

                if (!Number.isFinite(value)) {
                    return `${fieldPath} must contain a valid number.`;
                }

                return null;

            }

            if (Array.isArray(value)) {

                for (let index = 0; index < value.length; index++) {

                    const error = checkNumbers(
                        value[index],
                        `${fieldPath}[${index}]`
                    );

                    if (error) return error;

                }

                return null;

            }

            if (
                typeof value === "object" &&
                value !== null
            ) {

                for (const [key, child] of Object.entries(value)) {

                    const error = checkNumbers(
                        child,
                        fieldPath
                            ? `${fieldPath}.${key}`
                            : key
                    );

                    if (error) return error;

                }

            }

            return null;

        };

        return checkNumbers(
            config.Config,
            moduleName
        );

    };


    // ---------------------------------------------------
    // SAVE
    // ---------------------------------------------------

    const handleSave = async () => {

        if (
            !config ||
            !revision ||
            loading ||
            saving ||
            serverRunning
        ) {
            return;
        }

        const validationError = validateSettings();

        if (validationError) {

            showError(validationError);
            return;

        }

        setSaving(true);

        try {

            const result =
                await window.frameworkManager.saveCarbonModule(
                    moduleName,
                    config,
                    revision
                );

            if (!result.success) {
                throw new Error(result.error);
            }

            onSaved();

        } catch (error) {

            showError(
                error instanceof Error
                    ? error.message
                    : String(error)
            );

        } finally {

            setSaving(false);

        }

    };


    const disabled =
        loading ||
        saving ||
        serverRunning;

    // -------------------------------------------------------
    // ADMIN EXTENSIONS CONFIGURATION
    // -------------------------------------------------------

    const renderAdminExtensions = () => {

        if (!config) {
            return null;
        }

        const nameFilter =
            config.Config.NameFilter as
            Record<string, unknown> | undefined;

        if (!nameFilter) {
            return null;
        }

        const filterModeKey =
            "Mode (0=None 1=Kick 2=Rename)";

        const filterMode = Number(
            nameFilter[filterModeKey] ?? 0
        );

        return (
            <>

                <div className="carbon-admin-extensions">

                    {/* -----------------------------------------
                PLAYER NAME FILTERING
            ----------------------------------------- */}

                    <section className="rsm-section carbon-module-config-section">

                        <div className="rsm-section-header">
                            Player Name Filtering
                        </div>
                        <div className="rsm-section-body">

                            <div className="carbon-admin-name-grid">

                                <div className="rsm-field">

                                    <label>Filter Mode</label>

                                    <select
                                        value={filterMode}
                                        disabled={disabled}
                                        onChange={event =>
                                            updateNestedField(
                                                "NameFilter",
                                                filterModeKey,
                                                Number(event.target.value)
                                            )
                                        }
                                    >
                                        <option value={0}>
                                            Disabled
                                        </option>

                                        <option value={1}>
                                            Kick Player
                                        </option>

                                        <option value={2}>
                                            Rename Player
                                        </option>
                                    </select>

                                </div>

                                <div className="rsm-field">

                                    <label>Bypass Permission</label>

                                    <input
                                        type="text"
                                        value={String(
                                            nameFilter.BypassPermission ?? ""
                                        )}
                                        disabled={disabled}
                                        onChange={event =>
                                            updateNestedField(
                                                "NameFilter",
                                                "BypassPermission",
                                                event.target.value
                                            )
                                        }
                                    />

                                </div>

                                <div className="rsm-field">

                                    <label>Allowed Characters</label>

                                    <input
                                        type="text"
                                        value={String(
                                            nameFilter.CharacterWhitelist ?? ""
                                        )}
                                        disabled={disabled}
                                        onChange={event =>
                                            updateNestedField(
                                                "NameFilter",
                                                "CharacterWhitelist",
                                                event.target.value
                                            )
                                        }
                                    />

                                    <div className="rsm-help-text">
                                        Additional characters permitted in player names.
                                    </div>

                                </div>

                                <div className="rsm-field">

                                    <label>Kick Message</label>

                                    <input
                                        type="text"
                                        value={String(
                                            nameFilter.KickMessage ?? ""
                                        )}
                                        disabled={disabled}
                                        onChange={event =>
                                            updateNestedField(
                                                "NameFilter",
                                                "KickMessage",
                                                event.target.value
                                            )
                                        }
                                    />

                                </div>

                            </div>

                        </div>

                    </section>


                    {/* -----------------------------------------
    ADMINISTRATION COMMANDS
----------------------------------------- */}

                    {ADMIN_EXTENSION_COMMANDS.map(command => {

                        const values =
                            config.Config[command.key] as
                            Record<string, unknown> | undefined;

                        if (!values) {
                            return null;
                        }

                        return (

                            <section
                                key={command.key}
                                className="rsm-section carbon-module-config-section"
                            >

                                <div className="rsm-section-header">
                                    {command.label}
                                </div>

                                <div className="rsm-section-body">

                                    <div className="carbon-admin-command-fields">

                                        <div className="rsm-field">

                                            <label>Command</label>

                                            <input
                                                type="text"
                                                value={String(values.Command ?? "")}
                                                disabled={disabled}
                                                onChange={event =>
                                                    updateNestedField(
                                                        command.key,
                                                        "Command",
                                                        event.target.value
                                                    )
                                                }
                                            />

                                        </div>

                                        <div className="rsm-field">

                                            <label>Permission</label>

                                            <input
                                                type="text"
                                                value={String(values.Permission ?? "")}
                                                disabled={disabled}
                                                onChange={event =>
                                                    updateNestedField(
                                                        command.key,
                                                        "Permission",
                                                        event.target.value
                                                    )
                                                }
                                            />

                                        </div>

                                    </div>

                                </div>

                            </section>

                        );

                    })}
                </div>

            </>
        );

    };

    // ---------------------------------------------------
    // MODULE SECTIONS
    // ---------------------------------------------------

    const sections =
        MODULE_SECTIONS[moduleName] ?? [];

    // ---------------------------------------------------
    // MODAL
    // ---------------------------------------------------

    return createPortal(

        <div
            className="rsm-modal-backdrop"
            onMouseDown={event => {

                if (
                    event.target === event.currentTarget &&
                    !saving
                ) {
                    onClose();
                }

            }}
        >

            <div
                className="rsm-functional-modal rsm-functional-modal-large carbon-module-modal"
                role="dialog"
                aria-modal="true"
                aria-label={`${moduleName} Configuration`}
            >

                {/* HEADER */}

                <section className="rsm-section">

                    <div className="rsm-modal-header">

                        <h3>{moduleName}</h3>

                        <button
                            type="button"
                            className="btn btn-del"
                            disabled={saving}
                            onClick={onClose}
                            aria-label="Close configuration"
                        >
                            X
                        </button>

                    </div>

                </section>


                {/* -----------------------------------------
    DESCRIPTION AND MODULE STATUS
----------------------------------------- */}

                <section className="rsm-section carbon-module-description">

                    <div className="rsm-section-body">

                        <p className="rsm-help-text">
                            {MODULE_DESCRIPTIONS[moduleName]}
                        </p>

                        {loading && (
                            <p className="rsm-help-text">
                                Loading configuration...
                            </p>
                        )}

                        {config && (

                            <label className="rsm-checkbox-row">

                                <input
                                    type="checkbox"
                                    checked={config.Enabled}
                                    disabled={disabled}
                                    onChange={event =>
                                        updateEnabled(event.target.checked)
                                    }
                                />

                                Enable Module

                            </label>

                        )}

                        {serverRunning && (

                            <p className="rsm-help-text">
                                Stop the Rust server before editing module
                                configuration. Start or restart the server
                                after saving to apply changes.
                            </p>

                        )}

                    </div>

                </section>


                {/* -----------------------------------------
    CONFIGURATION PANELS
----------------------------------------- */}

                {config && config.Enabled && (

                    <div className="carbon-module-sections">

                        {moduleName === "AdminExtensions" ? (

                            renderAdminExtensions()

                        ) : (

                            <>

                                {sections.map(section => {

                                    const availableFields =
                                        section.fields.filter(
                                            field => field.key in config.Config
                                        );

                                    if (availableFields.length === 0) {
                                        return null;
                                    }

                                    return (

                                        <section
                                            key={section.title}
                                            className="rsm-section carbon-module-config-section"
                                        >

                                            <div className="rsm-section-header">
                                                {section.title}
                                            </div>

                                            <div className="rsm-section-body">

                                                <div className="carbon-module-config-fields">

                                                    {availableFields.map(field => (

                                                        <div
                                                            key={field.key}
                                                            className={
                                                                `carbon-module-field carbon-module-field-${field.layout ?? "full"}`
                                                            }
                                                        >

                                                            <FieldEditor
                                                                field={field}
                                                                value={config.Config[field.key]}
                                                                disabled={disabled}
                                                                onChange={value =>
                                                                    updateField(
                                                                        field.key,
                                                                        value
                                                                    )
                                                                }
                                                                onInvalid={(key, invalid) =>
                                                                    setInvalidFields(current => ({
                                                                        ...current,
                                                                        [key]: invalid
                                                                    }))
                                                                }
                                                            />

                                                        </div>

                                                    ))}

                                                </div>

                                            </div>

                                        </section>

                                    );

                                })}

                                {sections.length === 0 && (

                                    <section className="rsm-section">

                                        <div className="rsm-section-header">
                                            Configuration
                                        </div>

                                        <div className="rsm-section-body">

                                            <p className="rsm-help-text">
                                                This module does not currently expose
                                                additional configuration options.
                                            </p>

                                        </div>

                                    </section>

                                )}

                            </>

                        )}

                    </div>

                )}


                {/* FOOTER */}

                <section className="rsm-footer">

                    <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={saving}
                        onClick={onClose}
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={disabled || !config}
                        onClick={() => {
                            void handleSave();
                        }}
                    >
                        {saving
                            ? "Saving..."
                            : "Save Changes"}
                    </button>

                </section>

            </div>

        </div>,

        document.body

    );

}