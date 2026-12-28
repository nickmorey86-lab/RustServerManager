import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { AdminUser } from "./adminType";

import { ModalError } from "../../../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// PROPS
// -------------------------------------------------------

interface EditAdminModalProps {
    initialUser: AdminUser | null;
    onSave: (user: AdminUser) => void;
    onClose: () => void;
}


// -------------------------------------------------------
// DEFAULT ADMINISTRATOR
// -------------------------------------------------------

const createEmptyAdmin = (): AdminUser => ({
    id: crypto.randomUUID(),
    steamID: "",
    username: "",
    role: "moderator",
    reason: ""
});


// -------------------------------------------------------
// ADMINISTRATOR MODAL
// -------------------------------------------------------

export function EditAdminModal({
    initialUser,
    onSave,
    onClose
}: EditAdminModalProps) {

    const [admin, setAdmin] = useState<AdminUser>(
        () => initialUser ?? createEmptyAdmin()
    );

    const [validationError, setValidationError] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // LOAD SELECTED ADMINISTRATOR
    // ---------------------------------------------------

    useEffect(() => {

        setAdmin(initialUser ?? createEmptyAdmin());
        setValidationError(null);

    }, [initialUser]);


    // ---------------------------------------------------
    // UPDATE FIELDS
    // ---------------------------------------------------

    const update = (changes: Partial<AdminUser>) => {

        setAdmin(current => ({
            ...current,
            ...changes
        }));

    };


    // ---------------------------------------------------
    // VALIDATION
    // ---------------------------------------------------

    const validateAdmin = (): string | null => {

        const steamID = admin.steamID.trim();
        const username = admin.username.trim();

        const missing: string[] = [];

        if (!steamID) missing.push("Steam ID");
        if (!username) missing.push("Username");

        if (missing.length > 0) {
            return (
                "Cannot save administrator. Missing required fields:\n- " +
                missing.join("\n- ")
            );
        }

        if (!/^\d{17}$/.test(steamID)) {
            return "Steam ID must contain exactly 17 digits.";
        }

        return null;
    };


    // ---------------------------------------------------
    // SAVE
    // ---------------------------------------------------

    const handleSave = () => {

        const error = validateAdmin();

        if (error) {
            setValidationError(error);
            return;
        }

        onSave({
            ...admin,
            steamID: admin.steamID.trim(),
            username: admin.username.trim(),
            reason: admin.reason.trim()
        });

    };


    // ---------------------------------------------------
    // MODAL
    // ---------------------------------------------------

    return createPortal(

        <div className="rsm-modal-backdrop">

            <div className="rsm-functional-modal">

                {/* HEADER */}

                <section className="rsm-section">

                    <div className="rsm-modal-header">

                        <h3>
                            {initialUser
                                ? "Edit Administrator"
                                : "Add Administrator"}
                        </h3>

                        <button
                            type="button"
                            className="btn btn-del"
                            onClick={onClose}
                            aria-label="Close administrator editor"
                        >
                            ✕
                        </button>

                    </div>

                </section>


                {/* ADMINISTRATOR DETAILS */}

                <section className="rsm-section">

                    <div className="rsm-section-grid">

                        {/* ROLE */}

                        <div className="rsm-field">

                            <label htmlFor="admin-role">
                                Administrator Role
                            </label>

                            <select
                                id="admin-role"
                                value={admin.role}
                                onChange={(event) =>
                                    update({
                                        role: event.target.value as AdminUser["role"]
                                    })
                                }
                            >
                                <option value="moderator">
                                    Moderator
                                </option>

                                <option value="owner">
                                    Owner (Admin)
                                </option>
                            </select>

                        </div>


                        {/* STEAM ID */}

                        <div className="rsm-field">

                            <label htmlFor="admin-steam-id">
                                Steam ID
                            </label>

                            <input
                                id="admin-steam-id"
                                type="text"
                                inputMode="numeric"
                                maxLength={17}
                                value={admin.steamID}
                                onChange={(event) =>
                                    update({
                                        steamID: event.target.value
                                    })
                                }
                                placeholder="Enter SteamID64"
                            />

                        </div>


                        {/* USERNAME */}

                        <div className="rsm-field">

                            <label htmlFor="admin-username">
                                Username
                            </label>

                            <input
                                id="admin-username"
                                type="text"
                                value={admin.username}
                                onChange={(event) =>
                                    update({
                                        username: event.target.value
                                    })
                                }
                                placeholder="Enter administrator username"
                            />

                        </div>


                        {/* REASON */}

                        <div className="rsm-field">

                            <label htmlFor="admin-reason">
                                Reason / Note (Optional)
                            </label>

                            <input
                                id="admin-reason"
                                type="text"
                                value={admin.reason}
                                onChange={(event) =>
                                    update({
                                        reason: event.target.value
                                    })
                                }
                                placeholder="e.g. Server Owner"
                            />

                        </div>

                    </div>

                </section>


                {/* FOOTER */}

                <div className="rsm-footer">

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSave}
                    >
                        Save Administrator
                    </button>

                </div>

            </div>


            {/* VALIDATION ERROR */}

            {validationError && (

                <ModalError
                    message={validationError}
                    onClose={() => setValidationError(null)}
                    zIndex={10001}
                />

            )}

        </div>,

        document.body

    );
}