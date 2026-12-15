import "./adminWhitelistModal.css";
import { useState } from "react";

interface EditUserModalProps {
    title: string;
    steamID: string;
    username: string;

    onSave: (
        steamID: string,
        username: string
    ) => void;

    onClose: () => void;
}

export function EditUserModal({
    title,
    steamID,
    username,
    onSave,
    onClose,
}: EditUserModalProps) {

    const [editedSteamID, setEditedSteamID] =
        useState(String(steamID));

    const [editedUserName, setEditedUserName] =
        useState(username);

    const [error, setError] =
        useState<string | null>(null);

    const handleSave = () => {

        if (!/^\d{17}$/.test(editedSteamID)) {
            setError(
                "Steam ID must be exactly 17 digits."
            );
            return;
        }

        if (!editedUserName.trim()) {
            setError(
                "Username cannot be empty."
            );
            return;
        }

        onSave(
            editedSteamID.trim(),
            editedUserName.trim()
        );
    };

    return (
        <div className="edit-user-backdrop">

            <div className="edit-user-modal">

                <h3>{title}</h3>

                {error && (
                    <div className="edit-user-error">
                        {error}
                    </div>
                )}

                <div className="edit-user-field">

                    <label>Steam ID</label>

                    <input
                        value={editedSteamID}
                        onChange={(e) =>
                            setEditedSteamID(
                                e.target.value
                            )
                        }
                    />

                </div>

                <div className="edit-user-field">

                    <label>Username</label>

                    <input
                        value={editedUserName}
                        onChange={(e) =>
                            setEditedUserName(
                                e.target.value
                            )
                        }
                    />

                </div>

                <div className="edit-user-buttons">

                    <button
                        className="btn btn-primary"
                        onClick={handleSave}
                    >
                        Save Changes
                    </button>

                    <button
                        className="btn btn-del"
                        onClick={onClose}
                    >
                        Cancel
                    </button>

                </div>

            </div>

        </div>
    );
}