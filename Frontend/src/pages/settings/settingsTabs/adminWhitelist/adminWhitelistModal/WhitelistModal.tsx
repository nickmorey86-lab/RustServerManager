import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { WhitelistUser } from "./whitelistType";

import { ModalError } from "../../../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// PROPS
// -------------------------------------------------------

interface EditWhitelistModalProps {
    initialwhitelist: WhitelistUser | null;
    onSave: (user: WhitelistUser) => void;
    onClose: () => void;
}


// -------------------------------------------------------
// DEFAULT WHITELIST PLAYER
// -------------------------------------------------------

const createEmptyWhitelist = (): WhitelistUser => ({
    id: crypto.randomUUID(),
    steamID: "",
    username: ""
});


// -------------------------------------------------------
// WHITELIST PLAYER MODAL
// -------------------------------------------------------

export function EditWhitelistModal({
    initialwhitelist,
    onSave,
    onClose
}: EditWhitelistModalProps) {

    const [whitelist, setWhitelist] =
        useState<WhitelistUser>(
            () => initialwhitelist ?? createEmptyWhitelist()
        );

    const [validationError, setValidationError] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // LOAD SELECTED PLAYER
    // ---------------------------------------------------

    useEffect(() => {

        setWhitelist(
            initialwhitelist ?? createEmptyWhitelist()
        );

        setValidationError(null);

    }, [initialwhitelist]);


    // ---------------------------------------------------
    // UPDATE FIELDS
    // ---------------------------------------------------

    const update = (changes: Partial<WhitelistUser>) => {

        setWhitelist(current => ({
            ...current,
            ...changes
        }));

    };


    // ---------------------------------------------------
    // VALIDATION
    // ---------------------------------------------------

    const validateWhitelist = (): string | null => {

        const steamID = whitelist.steamID.trim();
        const username = whitelist.username.trim();

        const missing: string[] = [];

        if (!steamID) missing.push("Steam ID");
        if (!username) missing.push("Username");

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


    // ---------------------------------------------------
    // SAVE
    // ---------------------------------------------------

    const handleSave = () => {

        const error = validateWhitelist();

        if (error) {
            setValidationError(error);
            return;
        }

        onSave({
            ...whitelist,
            steamID: whitelist.steamID.trim(),
            username: whitelist.username.trim()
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
                            {initialwhitelist
                                ? "Edit Whitelist Player"
                                : "Add Whitelist Player"}
                        </h3>

                        <button
                            type="button"
                            className="btn btn-del"
                            onClick={onClose}
                            aria-label="Close whitelist editor"
                        >
                            ✕
                        </button>

                    </div>

                </section>


                {/* PLAYER DETAILS */}

                <section className="rsm-section">

                    <div className="rsm-section-grid">

                        {/* STEAM ID */}

                        <div className="rsm-field">

                            <label htmlFor="whitelist-steam-id">
                                Steam ID
                            </label>

                            <input
                                id="whitelist-steam-id"
                                type="text"
                                inputMode="numeric"
                                maxLength={17}
                                value={whitelist.steamID}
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

                            <label htmlFor="whitelist-username">
                                Username
                            </label>

                            <input
                                id="whitelist-username"
                                type="text"
                                value={whitelist.username}
                                onChange={(event) =>
                                    update({
                                        username: event.target.value
                                    })
                                }
                                placeholder="Enter player username"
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
                        Save Player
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