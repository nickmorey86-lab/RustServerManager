import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AdminUser } from "./adminType";
import { ModalError } from "../../../../../components/notificationsModal/errorModal";

interface EditAdminModalProps {
    initialUser: AdminUser | null;
    onSave: (user: AdminUser) => void;
    onClose: () => void;
}

const createEmptyAdmin = (): AdminUser => ({
    id: crypto.randomUUID(),
    steamID: "",
    username: "",
    role: "moderator",
    reason: "",
});

export function EditAdminModal({
    initialUser,
    onSave,
    onClose,
}: EditAdminModalProps) {

    const [admin, setAdmin] = useState<AdminUser>(() => initialUser ?? createEmptyAdmin());

    const [validationError, setValidationError] = useState<string | null>(null);

    useEffect(() => {

        setAdmin(
            initialUser ?? createEmptyAdmin()
        );

    }, [initialUser]);

    const update = (updates: Partial<AdminUser>) => {

        setAdmin((current) => ({
            ...current,
            ...updates,
        }));

    };

    const validateAdmin = (): string | null => {

        const steamID = admin.steamID.trim();
        const username = admin.username.trim();
        const missing: string[] = [];

        if (!steamID) { missing.push("Steam ID"); }
        if (!username) { missing.push("Username"); }
        if (missing.length > 0) {
            return (
                "Cannot save admin. Missing required fields:\n- " +
                missing.join("\n- ")
            );
        }

        if (!/^\d{17}$/.test(steamID)) {
            return "Steam ID must contain exactly 17 digits.";

        }

        return null;

    };

    const handleSave = () => {

        const error = validateAdmin();
        if (error) {
            setValidationError(error);
            return;
        }

        const updatedAdmin: AdminUser = {
            ...admin,
            steamID: admin.steamID.trim(),
            username: admin.username.trim(),
            reason: admin.reason.trim(),
        };
        onSave(updatedAdmin);

    };

    return createPortal(

        <div className="rsm-overlay">
            {validationError && (
                <ModalError
                    message={validationError}
                    onClose={() => setValidationError(null)}
                    zIndex={10001}
                />
            )}

            <div className="adminwhitelist-settings">
                <section className="rsm-section">
                    <div className="rsm-section-header">
                        {initialUser ? "Edit Admin" : "Add Admin"}
                    </div>

                    <div className="adminwhitelist-grid">
                        <div className="rsm-field">

                            <label htmlFor="admin-role">
                                Role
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

                        <div className="rsm-field">
                            <label>Steam ID</label>
                            <div className="rsm-field">
                                <input
                                    id="admin-steam-id"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={17}
                                    value={admin.steamID}
                                    onChange={(e) =>
                                        update({
                                            steamID: e.target.value
                                        })
                                    }
                                />
                            </div>

                            <label>Username</label>
                            <div className="rsm-field">
                                <input
                                    id="admin-username"
                                    type="text"
                                    value={admin.username}
                                    onChange={(e) =>
                                        update({
                                            username: e.target.value
                                        })
                                    }
                                />

                            </div>
                        </div>
                        <div className="rsm-field">

                            <label htmlFor="admin-reason">
                                Reason / Note (Optional)
                            </label>

                            <input
                                id="admin-reason"
                                type="text"
                                value={admin.reason}
                                placeholder="e.g. Server Owner"
                                onChange={(event) =>
                                    update({
                                        reason: event.target.value
                                    })
                                }
                            />

                        </div>
                    </div>
                </section>

                <div className="rsm-footer">
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={handleSave}
                    >
                        Save Admin
                    </button>

                    <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}