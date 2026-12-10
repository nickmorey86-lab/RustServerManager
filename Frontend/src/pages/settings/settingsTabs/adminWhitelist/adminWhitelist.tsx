import "./adminWhitelist.css";

import {
    loadCombinedAdminWhitelist,
    saveCombinedAdminWhitelist
} from "../../../../utils/adminWhitelistAPI";
import { useEffect, useRef, useState } from "react";
import { ModalError } from "../../../../components/notificationsModal/errorModal";
import { EditUserModal } from "../../../../components/adminWhitelistModal/adminWhitelistModal";



// Blueprint for a single Admin table row
export interface AdminItem {
    id: string;
    steamID: string;
    username: string;
}

// Blueprint for a single Whitelist table row
export interface WhitelistItem {
    id: string;
    steamID: string;
    username: string;
}

export interface SavedAdminEntry {
    steamID: string;
    username: string;
}

export interface SavedWhitelistEntry {
    steamID: string;
    username: string;
}

export interface AdminSettings {
    entries: SavedAdminEntry[];
}

export interface WhitelistSettings {
    enable: boolean;
    kickReason: string;
    entries: SavedWhitelistEntry[];
}

export interface CombinedAdminWhitelist {
    admin: AdminSettings;
    whitelist: WhitelistSettings;
}

export function AdminWhitelist() {

    const [settings, setSettings] = useState<CombinedAdminWhitelist>({
        admin: {
            entries: [],
        },

        whitelist: {
            enable: true,
            kickReason: "",
            entries: [],
        },
    });

    const [adminInput, setAdminInput] = useState({
        steamID: "",
    });

    const [adminusernameInput, setAdminusernameInput] = useState({
        username: "",
    });

    const [whitelistInput, setWhitelistInput] = useState({
        steamID: "",
    });

    const [whitelistusernameInput, setWhitelistusernameInput] = useState({
        username: "",
    });


    const [saveError, setSaveError] = useState<string | null>(null);
    const [adminWarning, setAdminWarning] = useState<string | null>(null);
    const [whitelistWarning, setWhitelistWarning] = useState<string | null>(null);

    const [editingAdmin, setEditingAdmin] = useState<AdminItem | null>(null);
    const [editingWhitelist, setEditingWhitelist] = useState<WhitelistItem | null>(null);

    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const [adminTableRows, setAdminTableRows] = useState<AdminItem[]>([]);
    const [whitelistTableRows, setWhitelistTableRows] = useState<WhitelistItem[]>([]);

    const canAddAdmin =
        /^\d{17}$/.test(adminInput.steamID) &&
        adminusernameInput.username.trim() !== "";

    const canAddWhitelist =
        /^\d{17}$/.test(whitelistInput.steamID) &&
        whitelistusernameInput.username.trim() !== "";

    const canSave =
        adminTableRows.length > 0 ||
        whitelistTableRows.length > 0;

    useEffect(() => {
        void (async () => {
            const loaded = await loadCombinedAdminWhitelist();
            if (loaded) {
                setSettings({
                    admin: {
                        entries: loaded.admin?.entries ?? [],
                    },

                    whitelist: {
                        enable: loaded.whitelist?.enable ?? true,
                        kickReason: loaded.whitelist?.kickReason ?? "",
                        entries: loaded.whitelist?.entries ?? [],
                    },
                });

                setAdminTableRows(
                    (loaded.admin?.entries ?? []).map(entry => ({
                        id: crypto.randomUUID(),
                        steamID: entry.steamID ?? "",
                        username: entry.username ?? "",
                    }))

                );
                setWhitelistTableRows(
                    (loaded.whitelist?.entries ?? []).map(entry => ({
                        id: crypto.randomUUID(),
                        steamID: entry.steamID,
                        username: entry.username ?? "",
                    }))
                );
            }
        })();
    }, []);

    const isValidSteamId = (val: string) => /^\d{17}$/.test(val);

    // Click helper to validate and add Admin rows
    const addAdminToTable = () => {
        const trimmed = adminInput.steamID.trim();

        if (!isValidSteamId(trimmed)) {
            setSaveError("Admin Steam ID must be exactly 17 digits.");
            setSuccessMessage(null);
            return;
        }

        const steamID = trimmed;

        if (!steamID || steamID === "0") {
            setSaveError("Admin Steam ID cannot be 0.");
            setSuccessMessage(null);
            return;
        }
        if (
            adminTableRows.some(row => row.steamID === steamID)) {
            setAdminWarning("Steam ID already exists in the admin list.");
            return;
        }
        if (
            adminTableRows.some(row => row.username.toLowerCase() === adminusernameInput.username.trim().toLowerCase())) {
            setAdminWarning("username already exists in the admin list.");
            return;
        }
        if (adminusernameInput.username.trim() === "") {
            setSaveError("Admin username cannot be empty.");
            return;
        }

        const newRow: AdminItem = {
            id: crypto.randomUUID(),
            steamID: steamID,
            username: adminusernameInput.username.trim(),
        };
        setAdminWarning(null);
        setAdminTableRows([...adminTableRows, newRow]);
        setSaveError(null);
        setAdminInput({ steamID: "", });
        setAdminusernameInput({ username: "", });
    };

    // Click helper to validate and add Whitelist rows
    const addWhitelistToTable = () => {
        const trimmed = whitelistInput.steamID.trim();
        if (!isValidSteamId(trimmed)) {
            setSaveError("Whitelist Steam ID must be exactly 17 digits.");
            setSuccessMessage(null);
            return;
        }

        const steamID = trimmed;
        if (!steamID || steamID === "0") {
            setSaveError("Whitelist Steam ID cannot be 0.");
            setSuccessMessage(null);
            return;
        }

        if (whitelistTableRows.some(row => row.username.toLowerCase() === whitelistusernameInput.username.trim().toLowerCase())) {
            setWhitelistWarning("username already exists in the whitelist.");
            return;
        }
        if (whitelistusernameInput.username.trim() === "") {
            setSaveError("Whitelist username cannot be empty.");
            return;
        }
        if (
            whitelistTableRows.some(row => row.steamID === steamID)) {
            setWhitelistWarning("Steam ID already exists in the whitelist.");
            return;
        }

        const newRow: WhitelistItem = {
            id: crypto.randomUUID(),
            steamID: steamID,
            username: whitelistusernameInput.username.trim(),
        };

        setWhitelistWarning(null);
        setWhitelistTableRows([...whitelistTableRows, newRow]);
        setSaveError(null);
        setSuccessMessage(null);
        setWhitelistInput({
            steamID: "",
        });
        setWhitelistusernameInput({
            username: "",
        });
    };

    const editAdminUser = (id: string) => {

        const row =
            adminTableRows.find(
                row => row.id === id
            );

        if (!row) {
            return;
        }

        setEditingAdmin(row);
    };

    const editWhitelistUser = (id: string) => {

        const row =
            whitelistTableRows.find(
                row => row.id === id
            );

        if (!row) {
            return;
        }

        setEditingWhitelist(row);
    };

    const saveEditedAdmin = async (
        steamID: string,
        username: string
    ) => {

        if (!editingAdmin) {
            return;
        }

        const updatedRows =
            adminTableRows.map(row =>
                row.id === editingAdmin.id
                    ? {
                        ...row,
                        steamID,
                        username,
                    }
                    : row
            );

        setAdminTableRows(updatedRows);

        await saveCombinedAdminWhitelist({
            admin: {
                entries: updatedRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },

            whitelist: {
                enable: settings.whitelist.enable,

                kickReason:
                    settings.whitelist.kickReason,

                entries:
                    whitelistTableRows.map(row => ({
                        steamID: row.steamID,
                        username: row.username,
                    })),
            },
        });

        setEditingAdmin(null);
    };

    const saveEditedWhitelist = async (
        steamID: string,
        username: string
    ) => {

        if (!editingWhitelist) {
            return;
        }

        const updatedRows =
            whitelistTableRows.map(row =>
                row.id === editingWhitelist.id
                    ? {
                        ...row,
                        steamID,
                        username,
                    }
                    : row
            );

        setWhitelistTableRows(updatedRows);

        await saveCombinedAdminWhitelist({
            admin: {
                entries: adminTableRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },

            whitelist: {
                enable: settings.whitelist.enable,

                kickReason:
                    settings.whitelist.kickReason,

                entries:
                    updatedRows.map(row => ({
                        steamID: row.steamID,
                        username: row.username,
                    })),
            },
        });

        setEditingWhitelist(null);
    };

    const removeAdminFromTable = async (idToRemove: string) => {
        const updatedRows =
            adminTableRows.filter(
                row => row.id !== idToRemove
            );

        setAdminTableRows(updatedRows);

        await saveCombinedAdminWhitelist({
            admin: {
                entries: updatedRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },

            whitelist: {
                enable: settings.whitelist.enable,
                kickReason: settings.whitelist.kickReason,
                entries: whitelistTableRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },
        });
    };

    const removeWhitelistFromTable = async (idToRemove: string) => {
        const updatedRows = whitelistTableRows.filter(row => row.id !== idToRemove);
        setWhitelistTableRows(updatedRows);

        await saveCombinedAdminWhitelist({
            admin: {
                entries: adminTableRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },

            whitelist: {
                enable: settings.whitelist.enable,
                kickReason: settings.whitelist.kickReason,
                entries: updatedRows.map(row => ({
                    steamID: row.steamID,
                    username: row.username,
                })),
            },
        });
    };

    const newAdminIdInputRef = useRef<HTMLInputElement | null>(null);
    const whitelistSteamIdInputRef = useRef<HTMLInputElement | null>(null);
    const newAdminusernameInputRef = useRef<HTMLInputElement | null>(null);
    const whitelistusernameInputRef = useRef<HTMLInputElement | null>(null);

    const handleSave = () => {
        setSaveError(null);
        setSuccessMessage(null);
        setAdminWarning(null);

        // Validation: if both tables are empty, do not save.
        if (adminTableRows.length === 0 && whitelistTableRows.length === 0) {
            setSaveError("Cannot save: add at least one admin or whitelist entry.");
            return;
        }

        // Validation: when whitelist has data, kickReason must be provided.
        if (whitelistTableRows.length > 0 && !settings.whitelist.kickReason.trim()) {
            setSaveError("Kick reason is required when whitelist entries exist.");
            return;
        }

        void (async () => {
            const payload: CombinedAdminWhitelist = {
                admin: {
                    entries: adminTableRows.map(row => ({
                        steamID: row.steamID,
                        username: row.username,
                    })),
                },

                whitelist: {
                    enable: settings.whitelist.enable,

                    kickReason: settings.whitelist.kickReason,

                    entries: whitelistTableRows.map(row => ({
                        steamID: row.steamID,
                        username: row.username,
                    })),
                },
            };


            try {
                const res = await saveCombinedAdminWhitelist(payload);

                if (res?.success) {
                    setSaveError(null);
                    setSuccessMessage("Settings saved successfully!");
                    // If save succeeded, clear inputs to avoid confusion.
                    setAdminInput({
                        steamID: "",
                    });
                    setAdminusernameInput({
                        username: "",
                    });

                    setWhitelistInput({
                        steamID: "",
                    });
                    setWhitelistusernameInput({
                        username: "",
                    });
                    return;
                }

                console.error("Failed to save CombinedAdminWhitelist settings:", res?.error);
                setSaveError(res?.error ?? "Failed to save CombinedAdminWhitelist settings");

                // On failure, focus the most relevant Steam ID box.
                requestAnimationFrame(() => {
                    const shouldFocusNewAdmin = adminInput.steamID.trim() !== "";
                    const target = shouldFocusNewAdmin ? newAdminIdInputRef.current && newAdminusernameInputRef.current : whitelistSteamIdInputRef.current && whitelistusernameInputRef.current;
                    target?.focus();
                });


            } catch (err) {
                console.error("Exception while saving CombinedAdminWhitelist settings:", err);
                setSaveError(err instanceof Error ? err.message : String(err));

                // Still try to restore focus.
                requestAnimationFrame(() => {
                    const target = newAdminIdInputRef.current && newAdminusernameInputRef.current || whitelistSteamIdInputRef.current && whitelistusernameInputRef.current;
                    target?.focus();
                });
            }
        })();
    };



    return (
        <div className="adminwhitelist-settings">
            {saveError && <ModalError message={saveError} onClose={() => setSaveError(null)} />}
            {successMessage && (
                <ModalError
                    title="Saved"
                    message={successMessage}
                    onClose={() => setSuccessMessage(null)}
                    primaryLabel="OK"
                />
            )}
            {editingAdmin && (
                <EditUserModal
                    title="Edit Admin"
                    steamID={editingAdmin.steamID}
                    username={editingAdmin.username}
                    onClose={() =>
                        setEditingAdmin(null)
                    }
                    onSave={saveEditedAdmin}
                />
            )}
            {editingWhitelist && (
                <EditUserModal
                    title="Edit Whitelist User"

                    steamID={editingWhitelist.steamID}

                    username={editingWhitelist.username}

                    onClose={() =>
                        setEditingWhitelist(null)
                    }

                    onSave={saveEditedWhitelist}
                />
            )}
            <section className="adminwhitelist-section">
                <div className="adminwhitelist-section-header">Add/Remove Admins</div>
                <div className="adminwhitelist-field">
                    <div className="adminwhitelist-inline">
                        <label>Steam ID:</label>
                        <input
                            ref={newAdminIdInputRef}
                            type="text"
                            value={adminInput.steamID}
                            onChange={(e) => setAdminInput((prev) => ({ ...prev, steamID: e.target.value, }))} />

                    </div>
                    <div className="adminwhitelist-inline">
                        <label>User Name:</label>
                        <input
                            ref={newAdminusernameInputRef}
                            type="text"
                            value={adminusernameInput.username}
                            onChange={(e) => setAdminusernameInput((prev) => ({ ...prev, username: e.target.value }))} />
                    </div>
                    {adminWarning && (<div className="validation-warning">{adminWarning}
                    </div>
                    )}
                    <div className="adminwhitelist-inline">
                        <button className="btn-primary" type="button" disabled={!canAddAdmin} onClick={addAdminToTable} style={{ marginLeft: "0px" }}>
                            Add to List
                        </button>
                    </div>
                </div>
            </section>

            <section className="adminwhitelist-section">
                <div className="adminwhitelist-section-header">Add/Remove players to Whitelist</div>
                <div className="adminwhitelist-field">
                    <div className="adminwhitelist-inline">
                        <label>Enable</label>
                        <input
                            type="checkbox"
                            checked={settings.whitelist.enable}
                            onChange={(e) =>
                                setSettings((s) => ({
                                    ...s,
                                    whitelist: {
                                        ...s.whitelist,
                                        enable: e.target.checked,
                                    },
                                }))
                            } />
                    </div>
                    <div className="adminwhitelist-inline">
                        <label>Steam ID:</label>
                        <input
                            ref={whitelistSteamIdInputRef}
                            type="text"
                            inputMode="numeric"
                            value={whitelistInput.steamID}
                            onChange={(e) => setWhitelistInput((prev) => ({ ...prev, steamID: e.target.value, }))} />
                    </div>
                    <div className="adminwhitelist-inline">
                        <label>User Name:</label>
                        <input
                            ref={whitelistusernameInputRef}
                            type="text"
                            value={whitelistusernameInput.username}
                            onChange={(e) => setWhitelistusernameInput((prev) => ({ ...prev, username: e.target.value, }))} />
                    </div>
                    {whitelistWarning && (<div className="validation-warning"> {whitelistWarning}
                    </div>
                    )}
                    <div className="adminwhitelist-inline">
                        <button className="btn-primary" type="button" disabled={!canAddWhitelist} onClick={addWhitelistToTable} style={{ marginLeft: "0px" }}>
                            Add to List
                        </button>
                    </div>


                    <div className="adminwhitelist-inline" style={{ marginTop: 8, alignItems: "flex-start" }}>
                        <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 600, marginBottom: 4 }}>Kick reason (applies to whitelist):</div>
                            <div style={{ fontSize: 0.9, color: "var(--textMuted)" }}>
                                {settings.whitelist.kickReason?.trim() ? settings.whitelist.kickReason : "(not set)"}
                            </div>
                        </div>
                    </div>
                </div>
            </section >
            <section className="adminwhitelist-section">
                <div className="adminwhitelist-section-header">Add Kick Reason</div>
                <div className="adminwhitelist-field">
                    <div className="adminwhitelist-inline" style={{ alignItems: "flex-start" }}>
                        <label style={{ marginTop: 6 }}>Kick reason:</label>
                        <div className="adminwhitelist-inline-sec" style={{ flex: 1 }}>
                            <input
                                type="text"
                                value={settings.whitelist.kickReason}
                                onChange={(e) =>
                                    setSettings((s) => ({
                                        ...s,
                                        whitelist: {
                                            ...s.whitelist,
                                            kickReason: e.target.value,
                                        },
                                    }))
                                }
                                style={{ width: "100%" }}
                            />
                        </div>
                    </div>
                </div>
            </section>
            {/* TABLES DISPLAY SECTION */}
            <section className="adminwhitelist-section">
                <section className="adminwhitelist-section-grid" style={{ display: "flex", gap: "20px" }}>


                    {/* Admin Table */}
                    <div style={{ flex: 1 }}>
                        <h3 style={{ marginBottom: "10px" }}>Admin list</h3>
                        <table border={1} style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: "8px" }}>Steam ID</th>
                                    <th style={{ padding: "8px" }}>User Name</th>
                                    <th style={{ padding: "8px" }}>Edit</th>
                                    <th style={{ padding: "8px" }}>Remove</th>
                                </tr>
                            </thead>
                            <tbody>
                                {adminTableRows.map((row) => (
                                    <tr key={row.id}>
                                        <td style={{ padding: "8px" }}>{row.steamID}</td>
                                        <td style={{ padding: "8px" }}>{row.username}</td>
                                        <td style={{ padding: "8px" }}><button className="btn-primary" type="button" onClick={() => editAdminUser(row.id)}>Edit</button></td>
                                        <td style={{ padding: "8px" }}><button className="btn-del" type="button" onClick={() => removeAdminFromTable(row.id)}>Delete</button></td>
                                    </tr>
                                ))}
                                {adminTableRows.length === 0 && (
                                    <tr>
                                        <td colSpan={4} style={{ padding: "12px", textAlign: "center", color: "#888" }}>
                                            No admin users added.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Whitelist Table */}
                    <div style={{ flex: 1 }}>
                        <h3 style={{ marginBottom: "10px" }}>Whitelist</h3>
                        <table border={1} style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: "8px" }}>Steam ID</th>
                                    <th style={{ padding: "8px" }}>User Name</th>
                                    <th style={{ padding: "8px" }}>Edit</th>
                                    <th style={{ padding: "8px" }}>Remove</th>
                                </tr>
                            </thead>
                            <tbody>
                                {whitelistTableRows.map((row) => (
                                    <tr key={row.id}>
                                        <td style={{ padding: "8px" }}>{row.steamID}</td>
                                        <td style={{ padding: "8px" }}>{row.username}</td>
                                        <td style={{ padding: "8px" }}><button className="btn-primary" type="button" onClick={() => editWhitelistUser(row.id)}>Edit</button></td>
                                        <td style={{ padding: "8px" }}><button className="btn-del" type="button" onClick={() => removeWhitelistFromTable(row.id)}>Delete</button>
                                        </td>
                                    </tr>
                                ))}
                                {whitelistTableRows.length === 0 && (
                                    <tr>
                                        <td colSpan={4} style={{ padding: "12px", textAlign: "center", color: "#888" }}>

                                            No players added to whitelist.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                </section>
            </section>

            {/* SAVE BUTTON SECTION */}
            <section className="adminwhitelist-section">
                <div className="adminwhitelist-inline" style={{ justifyContent: "flex-start" }}>
                    <button className="btn-primary" onClick={handleSave} disabled={!canSave}>
                        Save
                    </button>
                </div>

                {saveError && (
                    <div style={{ marginTop: 10, color: "#ff4d4d", fontSize: "0.9rem" }}>
                        {saveError}
                    </div>
                )}
            </section>

        </div>
    );
}

