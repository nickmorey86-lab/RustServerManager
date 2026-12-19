import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { WhitelistUser } from "./whitelistType";
import { ModalError } from "../../../../../components/notificationsModal/errorModal";

interface EditWhitelistModalProps {
    initialwhitelist: WhitelistUser | null;
    onSave: (user: WhitelistUser) => void;
    onClose: () => void;
}

const createEmptyWhitelist = (): WhitelistUser => ({
    id: crypto.randomUUID(),
    steamID: "",
    username: "",
});

export function EditWhitelistModal({
    initialwhitelist,
    onSave,
    onClose,
}: EditWhitelistModalProps) {
    const [whitelist, setWhitelist] = useState<WhitelistUser>(
        () => initialwhitelist ?? createEmptyWhitelist()
    );

    const [validationError, setValidationError] =
        useState<string | null>(null);
    useEffect(() => {

        setWhitelist(initialwhitelist ?? createEmptyWhitelist());
        setValidationError(null);
    }, [initialwhitelist]);

    const update = (updates: Partial<WhitelistUser>) => {

        setWhitelist((current) => ({
            ...current,
            ...updates,
        }));

    };

    const validateWhitelist = (): string | null => {

        const steamID = whitelist.steamID.trim();
        const username = whitelist.username.trim();
        const missing: string[] = [];

        if (!steamID) { missing.push("Steam ID"); }

        if (!username) { missing.push("Username"); }

        if (missing.length > 0) {
            return (
                "Cannot save whitelist player. Missing required fields:\n- " +
                missing.join("\n- ")
            );
        }

        if (!/^\d{17}$/.test(steamID)) {
            return "Steam ID must contain exactly 17 digits.";
        }
        return null;
    };

    const handleSave = () => {

        const error = validateWhitelist();

        if (error) {
            setValidationError(error);
            return;
        }

        const updatedWhitelist: WhitelistUser = {
            ...whitelist,
            steamID: whitelist.steamID.trim(),
            username: whitelist.username.trim(),
        };
        onSave(updatedWhitelist);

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
                        {initialwhitelist ? "Edit Whitelist Player" : "Add Whitelist Player"}
                    </div>

                    <div className="adminwhitelist-grid">
                        <div className="rsm-field">
                            <label>Steam ID</label>
                            <div className="rsm-field">
                                <input
                                    id="whitelist-steam-id"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={17}
                                    value={whitelist.steamID}
                                    onChange={(e) =>
                                        update({
                                            steamID: e.target.value
                                        })
                                    }
                                />
                            </div>

                            <div className="rsm-field">
                                <label> Username</label>
                                <input
                                    id="whitelist-username"
                                    type="text"
                                    value={whitelist.username}
                                    onChange={(e) =>
                                        update({
                                            username: e.target.value
                                        })
                                    }
                                />
                            </div>
                        </div>
                    </div>
                </section>

                < div className="rsm-footer" >
                    <button
                        className="btn btn-primary"
                        type="button"
                        onClick={handleSave}
                    >
                        Save Player
                    </button>

                    <button
                        className="btn btn-secondary"
                        type="button"
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                </div >
            </div >
        </div >,
        document.body
    );
}