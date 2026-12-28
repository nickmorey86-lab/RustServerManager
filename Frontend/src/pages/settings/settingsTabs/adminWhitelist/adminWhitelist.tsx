import "./adminWhitelist.css";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type {
    AdminUser,
    AdminSettings
} from "./adminWhitelistModal/adminType";
import type {
    WhitelistUser,
    WhitelistSettings
} from "./adminWhitelistModal/whitelistType";
import { EditAdminModal } from "./adminWhitelistModal/adminModal";
import { EditWhitelistModal } from "./adminWhitelistModal/WhitelistModal"
import {
    loadAdminUser,
    addAdminUser,
    updateAdminUser,
    removeAdminUser,
    loadWhitelistUser,
    saveWhitelistUser
} from "../../../../utils/adminWhitelistAPI";
import { ModalError } from "../../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../../components/notificationsModal/saveModal";
import { ModalWarn } from "../../../../components/notificationsModal/warningModal";

type DeleteTarget =
    | {
        type: "admin";
        user: AdminUser;
    }
    | {
        type: "whitelist";
        user: WhitelistUser;
    };

const defaultAdminSettings: AdminSettings = {
    entries: [],
    revision: ""
};

const defaultWhitelistSettings: WhitelistSettings = {
    enable: false,
    kickReason: "",
    entries: []
};

export function AdminWhitelist() {

    const [adminSettings, setAdminSettings] = useState<AdminSettings>(defaultAdminSettings);
    const [whitelistSettings, setWhitelistSettings] = useState<WhitelistSettings>(defaultWhitelistSettings);
    const [showAdminModal, setShowAdminModal] = useState(false);
    const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
    const [showWhitelistModal, setShowWhitelistModal] = useState(false);
    const [editingWhitelist, setEditingWhitelist] = useState<WhitelistUser | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const closeError = () => setErrorMessage(null);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const closeSave = () => setSaveMessage(null);
    const [warningMessage, setWarningMessage] = useState<string | null>(null);
    const closeWarning = () => setWarningMessage(null);
    const [confirmDelete, setConfirmDelete] = useState<DeleteTarget | null>(null);
    const [saving, setSaving] = useState(false);
    const [adminRecoveryBlocked, setAdminRecoveryBlocked] = useState(false);

    useEffect(() => {

        let active = true;

        const loadSettings = async () => {

            try {

                const [admins, whitelist] =
                    await Promise.all([
                        loadAdminUser(),
                        loadWhitelistUser()
                    ]);

                if (!active) return;

                setAdminSettings(admins);
                setWhitelistSettings(whitelist);

            } catch (err) {

                console.error(
                    "Failed to load Admin / Whitelist settings:",
                    err
                );

                if (active) {

                    setErrorMessage(
                        err instanceof Error
                            ? err.message
                            : "Failed to load Admin / Whitelist settings."
                    );

                }
            }
        };

        void loadSettings();

        return () => {
            active = false;
        };

    }, []);

    const openAddAdmin = () => {

        setEditingAdmin(null);
        setShowAdminModal(true);

    };

    const openEditAdmin = (user: AdminUser) => {

        setEditingAdmin(user);
        setShowAdminModal(true);

    };

    const closeAdminModal = () => {

        if (saving) return;

        setShowAdminModal(false);
        setEditingAdmin(null);

    };

    const openAddWhitelist = () => {

        setEditingWhitelist(null);
        setShowWhitelistModal(true);

    };

    const openEditWhitelist = (user: WhitelistUser) => {

        setEditingWhitelist(user);
        setShowWhitelistModal(true);

    };

    const closeWhitelistModal = () => {

        if (saving) return;

        setShowWhitelistModal(false);
        setEditingWhitelist(null);

    };

    // -------------------------------------------------------
    // RECOVER FROM INTERRUPTED ADMIN OPERATION
    // -------------------------------------------------------

    const recoverAdminSettings = async (
        originalError: string
    ): Promise<void> => {

        // Close any Admin editing or deletion dialogs.
        setShowAdminModal(false);
        setEditingAdmin(null);
        setConfirmDelete(null);

        // Prevent further changes until recovery succeeds.
        setAdminRecoveryBlocked(true);

        try {

            const refreshed = await loadAdminUser();

            setAdminSettings(refreshed);

            // The latest file contents are now available.
            setAdminRecoveryBlocked(false);

            setErrorMessage(
                originalError +
                "\n\nThe administrator list has been refreshed from users.cfg. " +
                "Please review the current permissions before trying again."
            );

        } catch (reloadError) {

            console.error(
                "[RSM] Failed to recover administrator settings:",
                reloadError
            );

            setErrorMessage(
                originalError +
                "\n\nRSM could not reload users.cfg. " +
                "Administrator modifications have been disabled until " +
                "the configuration can be loaded successfully."
            );
        }
    };

    // -------------------------------------------------------
    // SAVE ADMINISTRATOR
    // -------------------------------------------------------

    const handleSaveAdmin = async (user: AdminUser) => {

        if (saving || adminRecoveryBlocked) return;

        // ---------------------------------------------------
        // IDENTIFY ADD OR EDIT
        // ---------------------------------------------------

        const originalAdmin = editingAdmin;

        const isEditing = originalAdmin !== null;

        const originalSteamID =
            originalAdmin?.steamID ?? null;


        // ---------------------------------------------------
        // CHECK DUPLICATE STEAM ID
        // ---------------------------------------------------

        const duplicate = adminSettings.entries.some(
            existing =>

                existing.steamID === user.steamID &&

                (
                    !isEditing ||
                    existing.steamID !== originalSteamID
                )
        );


        if (duplicate) {

            setWarningMessage(
                "An administrator with this Steam ID already exists."
            );

            return;
        }


        // ---------------------------------------------------
        // BEGIN SAVE
        // ---------------------------------------------------

        setSaving(true);


        try {

            const result = isEditing && originalSteamID

                ? await updateAdminUser(
                    originalSteamID,
                    user,
                    adminSettings.revision
                )

                : await addAdminUser(
                    user,
                    adminSettings.revision
                );


            // ------------------------------------------------
            // CHECK RESULT
            // ------------------------------------------------

            if (!result.success) {

                if (result.recoveryRequired) {

                    await recoverAdminSettings(result.error);

                    return;
                }

                throw new Error(
                    result.error ??
                    "Failed to save administrator."
                );
            }


            // ------------------------------------------------
            // USE ACTUAL USERS.CFG CONTENT
            // ------------------------------------------------

            setAdminSettings(
                result.settings
            );


            // ------------------------------------------------
            // CLOSE MODAL
            // ------------------------------------------------

            setShowAdminModal(false);
            setEditingAdmin(null);


            // ------------------------------------------------
            // SUCCESS NOTIFICATION
            // ------------------------------------------------

            setSaveMessage(
                isEditing
                    ? `Administrator "${user.username}" updated successfully.`
                    : `Administrator "${user.username}" added successfully.`
            );


        } catch (err) {

            console.error(
                "Failed to save Admin:",
                err
            );


            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save administrator."
            );


        } finally {

            setSaving(false);

        }

    };


    const handleSaveWhitelist = async (
        user: WhitelistUser
    ) => {

        if (saving) return;

        const duplicate = whitelistSettings.entries.some(
            (existing) =>
                existing.id !== user.id &&
                (
                    existing.steamID === user.steamID ||
                    existing.username.toLowerCase() ===
                    user.username.toLowerCase()
                )
        );

        if (duplicate) {

            setWarningMessage(
                "A player with this Steam ID or username already exists in the whitelist."
            );

            return;
        }

        const isEditing = whitelistSettings.entries.some(
            (existing) => existing.id === user.id
        );

        const updatedEntries = isEditing
            ? whitelistSettings.entries.map((existing) =>
                existing.id === user.id ? user : existing
            )
            : [...whitelistSettings.entries, user];

        const updatedSettings: WhitelistSettings = {
            ...whitelistSettings,
            entries: updatedEntries
        };

        setSaving(true);

        try {

            const result =
                await saveWhitelistUser(updatedSettings);

            if (!result.success) {
                throw new Error(
                    result.error ?? "Failed to save whitelist player."
                );
            }

            setWhitelistSettings(updatedSettings);

            setShowWhitelistModal(false);
            setEditingWhitelist(null);

            setSaveMessage(
                `Whitelist player "${user.username}" saved successfully.`
            );

        } catch (err) {

            console.error(
                "Failed to save Whitelist player:",
                err
            );

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save whitelist player."
            );

        } finally {

            setSaving(false);

        }

    };

    const requestDeleteAdmin = (user: AdminUser) => {

        setConfirmDelete({
            type: "admin",
            user
        });

    };

    const requestDeleteWhitelist = (
        user: WhitelistUser
    ) => {

        setConfirmDelete({
            type: "whitelist",
            user
        });

    };

    const handleConfirmDelete = async () => {

        if (!confirmDelete || saving) return;

        if (
            confirmDelete.type === "admin" &&
            adminRecoveryBlocked
        ) {
            return;
        }

        setSaving(true);

        try {

            if (confirmDelete.type === "admin") {


                // ---------------------------------------------------
                // REMOVE FROM ACTUAL USERS.CFG
                // ---------------------------------------------------

                const result = await removeAdminUser(
                    confirmDelete.user.steamID,
                    adminSettings.revision
                );


                if (!result.success) {

                    if (result.recoveryRequired) {

                        await recoverAdminSettings(result.error);

                        return;
                    }

                    throw new Error(
                        result.error ??
                        "Failed to delete administrator."
                    );
                }


                // ---------------------------------------------------
                // RELOAD ACTUAL FILE STATE
                // ---------------------------------------------------

                setAdminSettings(
                    result.settings
                );


                setSaveMessage(
                    "Administrator removed successfully."
                );


            } else {

                const updatedSettings: WhitelistSettings = {
                    ...whitelistSettings,

                    entries: whitelistSettings.entries.filter(
                        (user) =>
                            user.id !== confirmDelete.user.id
                    )
                };

                const result =
                    await saveWhitelistUser(updatedSettings);

                if (!result.success) {
                    throw new Error(
                        result.error ?? "Failed to delete whitelist player."
                    );
                }

                setWhitelistSettings(updatedSettings);

                setSaveMessage(
                    "Whitelist player removed successfully."
                );

            }

            setConfirmDelete(null);

        } catch (err) {

            console.error("Failed to delete user:", err);

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to delete user."
            );

        } finally {

            setSaving(false);

        }

    };

    const handleSaveWhitelistSettings = async () => {

        if (saving) return;
        if (whitelistSettings.enable) {

            const missing: string[] = [];

            if (!whitelistSettings.kickReason.trim()) { missing.push("Kick Reason"); }

            if (whitelistSettings.entries.length === 0) { missing.push("At least one whitelisted player"); }

            if (missing.length > 0) {

                setErrorMessage(`Cannot enable whitelist. Missing required fields:\n- ${missing.join("\n- ")}`);

                return;
            }

        }

        setSaving(true);

        try {

            const result = await saveWhitelistUser(whitelistSettings);

            if (!result.success) {
                throw new Error(
                    result.error ?? "Failed to save whitelist settings."
                );
            }

            setSaveMessage("Whitelist settings saved successfully.");

        } catch (err) {

            console.error(
                "Failed to save Whitelist settings:",
                err
            );

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to save whitelist settings."
            );

        } finally {

            setSaving(false);

        }

    };

    return (

        <div className="rsm-settings">
            {/* -------------------------------------------------------
    ADMINISTRATORS
------------------------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Administrators
                </div>


                {/* ---------------------------------------------------
        ACTIONS
    --------------------------------------------------- */}

                <div className="rsm-topper">

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={openAddAdmin}
                        disabled={saving || adminRecoveryBlocked}
                    >
                        Add Admin
                    </button>

                </div>


                {/* ---------------------------------------------------
        ADMINISTRATOR TABLE
    --------------------------------------------------- */}

                <table className="rsm-table">

                    <thead>

                        <tr>

                            <th className="cent">
                                Steam ID
                            </th>

                            <th className="cent">
                                Username
                            </th>

                            <th className="cent">
                                Role
                            </th>

                            <th className="cent">
                                Reason
                            </th>

                            <th className="cent">
                                Actions
                            </th>

                        </tr>

                    </thead>


                    <tbody>

                        {adminSettings.entries.map(user => (

                            <tr key={user.id}>

                                {/* STEAM ID */}

                                <td className="cent">
                                    {user.steamID}
                                </td>


                                {/* USERNAME */}

                                <td className="cent">
                                    {user.username}
                                </td>


                                {/* ROLE */}

                                <td className="cent">

                                    {user.role === "owner"
                                        ? "Owner"
                                        : "Moderator"}

                                </td>


                                {/* REASON */}

                                <td className="cent">
                                    {user.reason || "—"}
                                </td>


                                {/* ACTIONS */}

                                <td>

                                    <div className="rsm-inline">

                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            disabled={
                                                saving ||
                                                adminRecoveryBlocked
                                            }
                                            onClick={() =>
                                                openEditAdmin(user)
                                            }
                                        >
                                            Edit
                                        </button>


                                        <button
                                            type="button"
                                            className="btn btn-del"
                                            disabled={
                                                saving ||
                                                adminRecoveryBlocked
                                            }
                                            onClick={() =>
                                                requestDeleteAdmin(user)
                                            }
                                        >
                                            Delete
                                        </button>

                                    </div>

                                </td>

                            </tr>

                        ))}


                        {/* EMPTY STATE */}

                        {adminSettings.entries.length === 0 && (

                            <tr>

                                <td colSpan={5}>
                                    No administrators added.
                                </td>

                            </tr>

                        )}

                    </tbody>

                </table>


                {/* ---------------------------------------------------
        ADMINISTRATOR RECOVERY
    --------------------------------------------------- */}

                {adminRecoveryBlocked && (

                    <div className="rsm-field">

                        <p>
                            Administrator management is temporarily
                            unavailable because the latest users.cfg
                            could not be loaded.
                        </p>


                        <div className="rsm-inline">

                            <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={saving}
                                onClick={() => {

                                    void (async () => {

                                        setSaving(true);

                                        try {

                                            const refreshed =
                                                await loadAdminUser();

                                            setAdminSettings(refreshed);

                                            setAdminRecoveryBlocked(false);

                                            setSaveMessage(
                                                "Administrator configuration reloaded successfully."
                                            );

                                        } catch (error) {

                                            setErrorMessage(
                                                error instanceof Error
                                                    ? error.message
                                                    : "Failed to reload administrator configuration."
                                            );

                                        } finally {

                                            setSaving(false);

                                        }

                                    })();

                                }}
                            >
                                Retry Loading Administrators
                            </button>

                        </div>

                    </div>

                )}

            </section>

            {/* -------------------------------------------------------
    WHITELIST SETTINGS
------------------------------------------------------- */}

            <section className="rsm-section">

                <div className="rsm-section-header">
                    Whitelist Settings
                </div>


                {/* ENABLE WHITELIST */}

                <div className="rsm-field">

                    <label className="rsm-checkbox-row">

                        <input
                            type="checkbox"
                            checked={whitelistSettings.enable}
                            disabled={saving}
                            onChange={(e) =>
                                setWhitelistSettings(current => ({
                                    ...current,
                                    enable: e.target.checked
                                }))
                            }
                        />

                        Enable Whitelist

                    </label>

                </div>


                {/* KICK REASON */}

                {whitelistSettings.enable && (

                    <div className="rsm-field">

                        <label>Kick Reason</label>

                        <input
                            id="whitelist-kick-reason"
                            type="text"
                            value={whitelistSettings.kickReason}
                            disabled={saving}
                            onChange={(e) =>
                                setWhitelistSettings(current => ({
                                    ...current,
                                    kickReason: e.target.value
                                }))
                            }
                            placeholder="Reason shown to players who are not whitelisted"
                        />

                    </div>

                )}


                {/* SAVE SETTINGS */}

                <div className="rsm-topper">

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={saving}
                        onClick={() =>
                            void handleSaveWhitelistSettings()
                        }
                    >
                        Save Whitelist Settings
                    </button>

                </div>

            </section>
            {/* -------------------------------------------------------
    WHITELISTED PLAYERS
------------------------------------------------------- */}

            {whitelistSettings.enable && (

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Whitelisted Players
                    </div>


                    {/* ADD PLAYER */}

                    <div className="rsm-topper">

                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={openAddWhitelist}
                            disabled={saving}
                        >
                            Add Player
                        </button>

                    </div>


                    {/* PLAYER TABLE */}

                    <table className="rsm-table">

                        <thead>

                            <tr>

                                <th className="cent">
                                    Steam ID
                                </th>

                                <th className="cent">
                                    Username
                                </th>

                                <th className="cent">
                                    Actions
                                </th>

                            </tr>

                        </thead>


                        <tbody>

                            {whitelistSettings.entries.map(user => (

                                <tr key={user.id}>

                                    {/* STEAM ID */}

                                    <td className="cent">
                                        {user.steamID}
                                    </td>


                                    {/* USERNAME */}

                                    <td className="cent">
                                        {user.username}
                                    </td>


                                    {/* ACTIONS */}

                                    <td>

                                        <div className="rsm-inline">

                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                disabled={saving}
                                                onClick={() =>
                                                    openEditWhitelist(user)
                                                }
                                            >
                                                Edit
                                            </button>


                                            <button
                                                type="button"
                                                className="btn btn-del"
                                                disabled={saving}
                                                onClick={() =>
                                                    requestDeleteWhitelist(user)
                                                }
                                            >
                                                Delete
                                            </button>

                                        </div>

                                    </td>

                                </tr>

                            ))}


                            {/* EMPTY STATE */}

                            {whitelistSettings.entries.length === 0 && (

                                <tr>

                                    <td colSpan={3}>
                                        No whitelisted players added.
                                    </td>

                                </tr>

                            )}

                        </tbody>

                    </table>

                </section>

            )}



            {showAdminModal && (

                <EditAdminModal
                    initialUser={editingAdmin}
                    onSave={(user) =>
                        void handleSaveAdmin(user)
                    }
                    onClose={closeAdminModal}
                />

            )}

            {showWhitelistModal && (

                <EditWhitelistModal
                    initialwhitelist={editingWhitelist}
                    onSave={(user) =>
                        void handleSaveWhitelist(user)
                    }
                    onClose={closeWhitelistModal}
                />

            )}

            {/* -------------------------------------------------------
    ERROR NOTIFICATION
------------------------------------------------------- */}

            {errorMessage && createPortal(
                <ModalError
                    message={errorMessage}
                    onClose={closeError}
                />,
                document.body
            )}


            {/* -------------------------------------------------------
    SAVE NOTIFICATION
------------------------------------------------------- */}

            {saveMessage && createPortal(
                <ModalSave
                    title="Settings Saved"
                    message={saveMessage}
                    onClose={closeSave}
                />,
                document.body
            )}

            {warningMessage && createPortal(
                <ModalWarn
                    title="Duplicate User"
                    message={warningMessage}
                    confirmLabel="OK"
                    cancelLabel="Close"
                    onConfirm={closeWarning}
                    onCancel={closeWarning}
                />,
                document.body
            )}

            {confirmDelete && createPortal(
                <ModalWarn
                    title={
                        confirmDelete.type === "admin"
                            ? "Delete Administrator"
                            : "Delete Whitelist Player"
                    }
                    message={`Are you sure you want to delete "${confirmDelete.user.username}"?`}
                    confirmLabel="Delete"
                    cancelLabel="Cancel"
                    onCancel={() => {
                        if (!saving) {
                            setConfirmDelete(null);
                        }
                    }}
                    onConfirm={() => {
                        void handleConfirmDelete();
                    }}
                />,
                document.body
            )}

        </div>

    );

}