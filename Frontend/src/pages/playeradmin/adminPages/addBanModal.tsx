// Frontend/src/pages/playeradmin/adminPages/addBanModal.tsx

import { useState } from "react";
import { createPortal } from "react-dom";

import {
    type AddServerBanRequest,
    type BanDurationUnit
} from "../../../utils/playerAdminAPI";

import { ModalWarn } from "../../../components/notificationsModal/warningModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface AddBanModalProps {
    onSave: (request: AddServerBanRequest) => void;
    onClose: () => void;
    saving?: boolean;

    initialPlayer?: {
        steamID: string;
        username: string;
    };
}



// -------------------------------------------------------
// DEFAULT BAN
// -------------------------------------------------------

const createEmptyBan = (): AddServerBanRequest => ({
    steamID: "",
    username: "",
    reason: "",
    banType: "permanent",
    duration: 1,
    durationUnit: "days"
});


// -------------------------------------------------------
// DURATION OPTIONS
// -------------------------------------------------------

const durationOptions: {
    value: BanDurationUnit;
    label: string;
}[] = [
        { value: "seconds", label: "Seconds" },
        { value: "minutes", label: "Minutes" },
        { value: "hours", label: "Hours" },
        { value: "days", label: "Days" },
        { value: "weeks", label: "Weeks" },
        { value: "months", label: "Months" },
        { value: "years", label: "Years" }
    ];


// -------------------------------------------------------
// ADD BAN MODAL
// -------------------------------------------------------

export function AddBanModal({
    onSave,
    onClose,
    saving = false,
    initialPlayer
}: AddBanModalProps) {

    const [ban, setBan] =
        useState<AddServerBanRequest>(() => ({

            ...createEmptyBan(),

            steamID: initialPlayer?.steamID ?? "",

            username: initialPlayer?.username ?? ""

        }));

    const [validationError, setValidationError] =
        useState<string | null>(null);

    const [confirmBan, setConfirmBan] =
        useState(false);

    const [confirmedRequest, setConfirmedRequest] =
        useState<AddServerBanRequest | null>(null);


    // ---------------------------------------------------
    // UPDATE BAN
    // ---------------------------------------------------

    const update = (
        updates: Partial<AddServerBanRequest>
    ) => {

        if (saving) return;

        setBan(current => ({
            ...current,
            ...updates
        }));
    };


    // ---------------------------------------------------
    // VALIDATE BAN
    // ---------------------------------------------------

    const validateBan = (): string | null => {

        const steamID = ban.steamID.trim();
        const username = ban.username.trim();
        const reason = ban.reason.trim();

        const missing: string[] = [];

        if (!steamID) missing.push("Steam ID");
        if (!username) missing.push("Username");
        if (!reason) missing.push("Ban Reason");

        if (missing.length > 0) {

            return (
                "Cannot add ban. Missing required fields:\n- " +
                missing.join("\n- ")
            );
        }

        if (!/^\d{17}$/.test(steamID)) {

            return "Steam ID must contain exactly 17 digits.";
        }

        if (username.length > 128) {

            return "Username cannot exceed 128 characters.";
        }

        if (reason.length > 500) {

            return "Ban reason cannot exceed 500 characters.";
        }

        if (ban.banType === "temporary") {

            if (
                !Number.isSafeInteger(ban.duration) ||
                (ban.duration ?? 0) <= 0
            ) {

                return (
                    "Temporary ban duration must be " +
                    "a positive whole number."
                );
            }

            if (!ban.durationUnit) {

                return "Please select a duration unit.";
            }
        }

        return null;
    };


    // ---------------------------------------------------
    // REQUEST CONFIRMATION
    // ---------------------------------------------------

    const handleSave = () => {

        if (saving) return;

        const error = validateBan();

        if (error) {

            setValidationError(error);
            return;
        }

        const request: AddServerBanRequest = {

            steamID: ban.steamID.trim(),

            username: ban.username.trim(),

            reason: ban.reason.trim(),

            banType: ban.banType,

            ...(ban.banType === "temporary"
                ? {
                    duration: ban.duration,
                    durationUnit: ban.durationUnit
                }
                : {})
        };

        setConfirmedRequest(request);
        setConfirmBan(true);
    };


    // ---------------------------------------------------
    // CONFIRM BAN
    // ---------------------------------------------------

    const handleConfirm = () => {

        if (!confirmedRequest || saving) return;

        setConfirmBan(false);

        onSave(confirmedRequest);
    };


    // ---------------------------------------------------
    // FORMAT CONFIRMATION
    // ---------------------------------------------------

    const getBanDescription = (
        request: AddServerBanRequest
    ): string => {

        if (request.banType === "permanent") {
            return "Permanent";
        }

        return (
            `${request.duration} ${request.durationUnit}`
        );
    };


    // ---------------------------------------------------
    // MODAL
    // ---------------------------------------------------

    return createPortal(

        <div className="rsm-modal-backdrop">
            {/* -----------------------------------------
                VALIDATION ERROR
            ----------------------------------------- */}

            {validationError && (

                <ModalError
                    message={validationError}
                    onClose={() =>
                        setValidationError(null)
                    }
                />

            )}


            {/* -----------------------------------------
                BAN FORM
            ----------------------------------------- */}

            <div className="rsm-functional-modal">


                <section className="rsm-section">

                    <div className="rsm-modal-header">

                        <h3>Add Player Ban</h3>

                        <button
                            type="button"
                            className="btn btn-del"
                            disabled={saving}
                            onClick={onClose}
                            aria-label="Close add ban"
                        >
                            ✕
                        </button>

                    </div>


                    <div className="rsm-section-grid">


                        {/* ---------------------------------
                            STEAM ID
                        --------------------------------- */}

                        <div className="rsm-field">

                            <label htmlFor="ban-steam-id">
                                Steam ID
                            </label>

                            <input
                                id="ban-steam-id"
                                type="text"
                                inputMode="numeric"
                                maxLength={17}
                                value={ban.steamID}
                                disabled={saving}
                                onChange={event =>
                                    update({
                                        steamID: event.target.value
                                    })
                                }
                            />

                        </div>


                        {/* ---------------------------------
                            USERNAME
                        --------------------------------- */}

                        <div className="rsm-field">

                            <label htmlFor="ban-username">
                                Username
                            </label>

                            <input
                                id="ban-username"
                                type="text"
                                maxLength={128}
                                value={ban.username}
                                disabled={saving}
                                onChange={event =>
                                    update({
                                        username: event.target.value
                                    })
                                }
                            />

                        </div>


                        {/* ---------------------------------
                            BAN REASON
                        --------------------------------- */}

                        <div className="rsm-field">

                            <label htmlFor="ban-reason">
                                Ban Reason
                            </label>

                            <input
                                id="ban-reason"
                                type="text"
                                maxLength={500}
                                value={ban.reason}
                                disabled={saving}
                                placeholder="Reason for banning this player"
                                onChange={event =>
                                    update({
                                        reason: event.target.value
                                    })
                                }
                            />

                        </div>


                        {/* ---------------------------------
                            BAN TYPE
                        --------------------------------- */}

                        <div className="rsm-field">

                            <label htmlFor="ban-type">
                                Ban Type
                            </label>

                            <select
                                id="ban-type"
                                value={ban.banType}
                                disabled={saving}
                                onChange={event =>
                                    update({
                                        banType:
                                            event.target.value as
                                            AddServerBanRequest["banType"]
                                    })
                                }
                            >

                                <option value="permanent">
                                    Permanent
                                </option>

                                <option value="temporary">
                                    Temporary
                                </option>

                            </select>

                        </div>


                        {/* ---------------------------------
                            TEMPORARY BAN DURATION
                        --------------------------------- */}

                        {ban.banType === "temporary" && (

                            <>

                                <div className="rsm-field">

                                    <label htmlFor="ban-duration">
                                        Duration
                                    </label>

                                    <input
                                        id="ban-duration"
                                        type="number"
                                        min={1}
                                        step={1}
                                        value={ban.duration ?? 1}
                                        disabled={saving}
                                        onChange={event =>
                                            update({
                                                duration:
                                                    event.target.value === ""
                                                        ? 0
                                                        : Number(
                                                            event.target.value
                                                        )
                                            })
                                        }
                                    />

                                </div>


                                <div className="rsm-field">

                                    <label htmlFor="ban-duration-unit">
                                        Duration Unit
                                    </label>

                                    <select
                                        id="ban-duration-unit"
                                        value={ban.durationUnit}
                                        disabled={saving}
                                        onChange={event =>
                                            update({
                                                durationUnit:
                                                    event.target.value as
                                                    BanDurationUnit
                                            })
                                        }
                                    >

                                        {durationOptions.map(option => (

                                            <option
                                                key={option.value}
                                                value={option.value}
                                            >
                                                {option.label}
                                            </option>

                                        ))}

                                    </select>

                                </div>

                            </>

                        )}

                    </div>

                </section>


                {/* -----------------------------------------
                    FOOTER
                ----------------------------------------- */}

                <div className="rsm-footer">

                    <button
                        className="btn btn-del"
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                    >
                        {saving
                            ? "Adding Ban..."
                            : "Add Ban"}
                    </button>

                </div>

            </div>


            {/* -----------------------------------------
                FINAL CONFIRMATION
            ----------------------------------------- */}

            {confirmBan && confirmedRequest && (

                <ModalWarn
                    title="Confirm Player Ban"
                    message={

                        "You are about to ban the following player:\n\n" +

                        `Username: ${confirmedRequest.username}\n` +

                        `Steam ID: ${confirmedRequest.steamID}\n` +

                        `Ban Type: ${getBanDescription(confirmedRequest)}\n` +

                        `Reason: ${confirmedRequest.reason}\n\n` +

                        "This player will be prevented from joining " +
                        "the server until the ban expires or is " +
                        "manually removed."
                    }
                    confirmLabel="Confirm Ban"
                    cancelLabel="Cancel"
                    onConfirm={handleConfirm}
                    onCancel={() => {

                        setConfirmBan(false);
                        setConfirmedRequest(null);

                    }}
                />

            )}

        </div>,

        document.body
    );
}