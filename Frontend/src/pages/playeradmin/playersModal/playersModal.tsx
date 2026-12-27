// Frontend/src/pages/playeradmin/playersModal/playersModal.tsx

import { createPortal } from "react-dom";
import "./playersModal.css";

import { useEffect, useRef, useState } from "react";

import { ModalWarn } from "../../../components/notificationsModal/warningModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../components/notificationsModal/saveModal";
import { AddBanModal } from "../adminPages/addBanModal";

import {
    addBan,
    kickPlayer,
    loadSteamPlayerInformation,
    openSteamPlayerProfile,
    type SteamPlayerInformation,
    type ConnectedPlayer,
    type PlayerHistoryRecord,
    type AddServerBanRequest
} from "../../../utils/playerAdminAPI";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type ManagedPlayer =
    | {
        status: "connected";
        player: ConnectedPlayer;
    }
    | {
        status: "disconnected";
        player: PlayerHistoryRecord;
    };


interface PlayersModalProps {
    selectedPlayer: ManagedPlayer;
    onClose: () => void;
}


// -------------------------------------------------------
// FORMAT CONNECTION DURATION
// -------------------------------------------------------

function formatConnectionDuration(
    totalSeconds: number
): string {

    if (!Number.isFinite(totalSeconds)) {
        return "—";
    }

    const seconds = Math.max(
        0,
        Math.floor(totalSeconds)
    );

    const days = Math.floor(
        seconds / 86400
    );

    const hours = Math.floor(
        (seconds % 86400) / 3600
    );

    const minutes = Math.floor(
        (seconds % 3600) / 60
    );

    const remainingSeconds =
        seconds % 60;

    const parts: string[] = [];

    if (days > 0) {
        parts.push(`${days}d`);
    }

    if (hours > 0) {
        parts.push(`${hours}h`);
    }

    if (minutes > 0) {
        parts.push(`${minutes}m`);
    }

    if (
        remainingSeconds > 0 ||
        parts.length === 0
    ) {
        parts.push(`${remainingSeconds}s`);
    }

    return parts.join(" ");
}


// -------------------------------------------------------
// FORMAT LAST SEEN
// -------------------------------------------------------

function formatLastSeen(
    value: string
): string {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
}


// -------------------------------------------------------
// FORMAT PING
// -------------------------------------------------------

function formatPing(
    value: number | null
): string {

    if (
        value === null ||
        !Number.isFinite(value)
    ) {
        return "—";
    }

    return `${value} ms`;
}

// -------------------------------------------------------
// FORMAT STEAM BOOLEAN VALUES
// -------------------------------------------------------

function formatSteamBoolean(
    value: boolean | null
): string {

    if (value === null) {
        return "Not Available";
    }

    return value ? "Yes" : "No";

}


// -------------------------------------------------------
// FORMAT STEAM PROFILE VISIBILITY
// -------------------------------------------------------

function formatSteamVisibility(
    value: number | null
): string {

    switch (value) {

        case 1:
            return "Private";

        case 3:
            return "Public";

        default:
            return "Not Available";

    }

}


// -------------------------------------------------------
// PLAYER MANAGEMENT MODAL
// -------------------------------------------------------

export function PlayersModal({
    selectedPlayer,
    onClose
}: PlayersModalProps) {


    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [saveTitle, setSaveTitle] =
        useState("Steam ID Copied");

    // -------------------------------------------------------
    // STEAM PLAYER INFORMATION STATE
    // -------------------------------------------------------

    const [steamInformation, setSteamInformation] =
        useState<SteamPlayerInformation | null>(null);

    const [loadingSteamInformation, setLoadingSteamInformation] =
        useState(true);

    const [steamInformationError, setSteamInformationError] =
        useState<string | null>(null);

    // ---------------------------------------------------
    // BAN PLAYER STATE
    // ---------------------------------------------------

    const [showAddBan, setShowAddBan] =
        useState(false);

    const [addingBan, setAddingBan] =
        useState(false);

    // ---------------------------------------------------
    // KICK PLAYER STATE
    // ---------------------------------------------------

    const [kickReason, setKickReason] =
        useState("");

    const [showKickForm, setShowKickForm] =
        useState(false);

    const [confirmKick, setConfirmKick] =
        useState(false);

    const [kicking, setKicking] =
        useState(false);


    const { status, player } = selectedPlayer;

    const isConnected =
        status === "connected";

    const kickingRef = useRef(false);



    // ---------------------------------------------------
    // PLAYER INFORMATION
    // ---------------------------------------------------

    const username =
        player.username || "Unknown";

    const steamID =
        player.steamID;

    // -------------------------------------------------------
    // LOAD STEAM PLAYER INFORMATION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadInformation = async () => {

            setLoadingSteamInformation(true);
            setSteamInformation(null);
            setSteamInformationError(null);

            try {

                const result =
                    await loadSteamPlayerInformation(steamID);

                if (!active) {
                    return;
                }

                if (!result.success) {

                    setSteamInformationError(result.error);
                    return;

                }

                setSteamInformation(result.player);

            } catch (error) {

                if (!active) {
                    return;
                }

                setSteamInformationError(
                    error instanceof Error
                        ? error.message
                        : "Unable to retrieve Steam information."
                );

            } finally {

                if (active) {
                    setLoadingSteamInformation(false);
                }

            }

        };

        void loadInformation();

        return () => {
            active = false;
        };

    }, [steamID]);

    // ---------------------------------------------------
    // NORMALISE IP ADDRESS
    // ---------------------------------------------------

    const rawIPAddress = isConnected
        ? player.ipAddress
        : player.lastIP;

    let ipAddress: string | null = rawIPAddress;

    if (rawIPAddress && isConnected) {

        if (rawIPAddress.startsWith("[")) {

            const closingBracket =
                rawIPAddress.indexOf("]");

            ipAddress = closingBracket > 0
                ? rawIPAddress.slice(1, closingBracket)
                : rawIPAddress;

        } else {

            const lastColon =
                rawIPAddress.lastIndexOf(":");

            ipAddress = lastColon >= 0
                ? rawIPAddress.slice(0, lastColon)
                : rawIPAddress;
        }
    }

    const ping = isConnected
        ? player.ping
        : player.lastPing;

    // -------------------------------------------------------
    // OPEN STEAM PLAYER PROFILE
    // -------------------------------------------------------

    const handleOpenSteamProfile = async () => {

        const profileUrl =
            steamInformation?.profile.profileUrl;

        if (!profileUrl) {

            setErrorMessage(
                "Steam profile URL is unavailable."
            );

            return;
        }

        try {

            const result =
                await openSteamPlayerProfile(profileUrl);

            if (!result.success) {

                throw new Error(
                    result.error ||
                    "Unable to open Steam profile."
                );

            }

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to open Steam profile."
            );

        }

    };

    // ---------------------------------------------------
    // COPY STEAM ID
    // ---------------------------------------------------

    const handleCopySteamID = async () => {

        try {

            await navigator.clipboard.writeText(steamID);

            setSaveTitle("Steam ID Copied");

            setSaveMessage(
                `Steam ID ${steamID} copied to clipboard.`
            );


        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to copy Steam ID."
            );
        }
    };

    // ---------------------------------------------------
    // ADD PLAYER BAN
    // ---------------------------------------------------

    const handleAddPlayerBan = async (
        request: AddServerBanRequest
    ) => {

        if (addingBan) {
            return;
        }

        setAddingBan(true);

        try {

            const result = await addBan(request);

            if (!result.success) {
                throw new Error(result.error);
            }

            // -------------------------------------------
            // SUCCESS
            // -------------------------------------------

            setShowAddBan(false);
            setSaveTitle("Player Ban Added");


            const banDescription =
                result.ban.banType === "permanent"
                    ? "permanently"
                    : "temporarily";

            setSaveMessage(
                `${result.ban.username} has been ${banDescription} banned.\n\n` +
                `Steam ID: ${result.ban.steamID}\n` +
                `Reason: ${result.ban.reason}`
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to ban player."
            );

            // Keep the Add Ban form open so the
            // administrator can review the request.

        } finally {

            setAddingBan(false);
        }
    };

    // -------------------------------------------------------
    // KICK CONNECTED PLAYER
    // -------------------------------------------------------

    const handleKickPlayer = async () => {

        if (
            !isConnected ||
            kickingRef.current ||
            addingBan
        ) {
            return;
        }

        const reason = kickReason.trim();

        if (!reason) {

            setConfirmKick(false);

            setErrorMessage(
                "A reason is required before kicking a player."
            );

            return;
        }

        if (reason.length > 500) {

            setConfirmKick(false);

            setErrorMessage(
                "Kick reason cannot exceed 500 characters."
            );

            return;
        }

        kickingRef.current = true;

        setKicking(true);
        setConfirmKick(false);

        try {

            const result = await kickPlayer(
                steamID,
                reason
            );

            if (!result.success) {
                throw new Error(result.error);
            }

            setShowKickForm(false);
            setKickReason("");

            setSaveTitle("Player Kicked");

            setSaveMessage(
                `${result.username} has been kicked from the server.\n\n` +
                `Steam ID: ${result.steamID}\n` +
                `Reason: ${reason}`
            );

        } catch (error) {

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to kick player."
            );

        } finally {

            kickingRef.current = false;
            setKicking(false);
        }
    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return createPortal(

        <div className="rsm-overlay">

            <div
                className="rsm-player-modal"
                style={{
                    visibility: showAddBan ? "hidden" : "visible"
                }}
            >

                <section className="rsm-section">


                    {/* ---------------------------------
                        HEADER
                    --------------------------------- */}

                    <div className="rsm-section-header">
                        Manage Player
                    </div>


                    {/* ---------------------------------
                        PLAYER INFORMATION
                    --------------------------------- */}

                    <div className="rsm-section-grid">


                        {/* USERNAME */}

                        <div className="rsm-field">

                            <label>
                                Username
                            </label>

                            <input
                                type="text"
                                value={username}
                                readOnly
                            />

                        </div>


                        {/* STEAM ID */}

                        <div className="rsm-field">

                            <label>
                                Steam ID
                            </label>

                            <input
                                type="text"
                                value={steamID}
                                readOnly
                            />

                        </div>


                        {/* CONNECTION STATUS */}

                        <div className="rsm-field">

                            <label>
                                Connection Status
                            </label>

                            <input
                                type="text"
                                value={
                                    isConnected
                                        ? "Connected"
                                        : "Disconnected"
                                }
                                readOnly
                            />

                        </div>


                        {/* IP ADDRESS */}

                        <div className="rsm-field">

                            <label>
                                {isConnected
                                    ? "IP Address"
                                    : "Last Known IP"}
                            </label>

                            <input
                                type="text"
                                value={ipAddress ?? "—"}
                                readOnly
                            />

                        </div>


                        {/* PING */}

                        <div className="rsm-field">

                            <label>
                                {isConnected
                                    ? "Ping"
                                    : "Last Recorded Ping"}
                            </label>

                            <input
                                type="text"
                                value={formatPing(ping)}
                                readOnly
                            />

                        </div>


                        {/* ---------------------------------
                            CONNECTED PLAYER INFORMATION
                        --------------------------------- */}

                        {selectedPlayer.status === "connected" && (

                            <div className="rsm-field">

                                <label>
                                    Connection Duration
                                </label>

                                <input
                                    type="text"
                                    value={formatConnectionDuration(
                                        selectedPlayer.player.connectedSeconds
                                    )}
                                    readOnly
                                />

                            </div>

                        )}


                        {/* ---------------------------------
                            DISCONNECTED PLAYER INFORMATION
                        --------------------------------- */}

                        {selectedPlayer.status === "disconnected" && (

                            <div className="rsm-field">

                                <label>
                                    Last Seen
                                </label>

                                <input
                                    type="text"
                                    value={formatLastSeen(
                                        selectedPlayer.player.lastSeen
                                    )}
                                    readOnly
                                />

                            </div>

                        )}

                    </div>

                </section>


                {/* -------------------------------------------------------
    STEAM PROFILE INFORMATION
------------------------------------------------------- */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Steam Profile Information
                    </div>

                    {loadingSteamInformation && (
                        <div className="rsm-help-text">
                            Loading Steam profile information...
                        </div>
                    )}

                    {steamInformationError && (
                        <div className="rsm-help-text">
                            Steam information unavailable: {steamInformationError}
                        </div>
                    )}

                    {steamInformation && (
                        <>
                            {/* STEAM AVATAR */}

                            {steamInformation.profile.avatarUrl && (
                                <div className="rsm-field">
                                    <img
                                        src={steamInformation.profile.avatarUrl}
                                        alt="Steam profile avatar"
                                        width={96}
                                        height={96}
                                        referrerPolicy="no-referrer"
                                    />
                                </div>
                            )}

                            <div className="rsm-section-grid">

                                {/* STEAM DISPLAY NAME */}

                                <div className="rsm-field">
                                    <label>Steam Display Name</label>
                                    <input
                                        type="text"
                                        value={
                                            steamInformation.profile.displayName
                                            ?? "Not Available"
                                        }
                                        readOnly
                                    />
                                </div>

                                {/* PROFILE VISIBILITY */}

                                <div className="rsm-field">
                                    <label>Profile Visibility</label>
                                    <input
                                        type="text"
                                        value={formatSteamVisibility(
                                            steamInformation.profile.visibility
                                        )}
                                        readOnly
                                    />
                                </div>

                                {/* COUNTRY */}

                                <div className="rsm-field">
                                    <label>Steam Profile Country</label>
                                    <input
                                        type="text"
                                        value={
                                            steamInformation.profile.countryCode
                                            ?? "Not Available"
                                        }
                                        readOnly
                                    />
                                </div>

                                {/* STEAM PROFILE LINK */}

                                <div className="rsm-field">

                                    <label>Steam Profile</label>

                                    {steamInformation.profile.profileUrl ? (

                                        <div className="rsm-inline">

                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                onClick={() => {
                                                    void handleOpenSteamProfile();
                                                }}
                                            >
                                                Open Steam Profile
                                            </button>

                                        </div>

                                    ) : (

                                        <span className="rsm-help-text">
                                            Not Available
                                        </span>

                                    )}

                                </div>

                            </div>
                        </>
                    )}

                </section>


                {/* -------------------------------------------------------
    STEAM BAN INFORMATION
------------------------------------------------------- */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Steam Ban Information
                    </div>

                    {loadingSteamInformation && (
                        <div className="rsm-help-text">
                            Loading Steam ban information...
                        </div>
                    )}

                    {!loadingSteamInformation && !steamInformation && (
                        <div className="rsm-help-text">
                            Steam ban information is currently unavailable.
                        </div>
                    )}

                    {steamInformation && (
                        <div className="rsm-section-grid">

                            {/* VAC BANNED */}

                            <div className="rsm-field">
                                <label>VAC Banned</label>
                                <input
                                    type="text"
                                    value={formatSteamBoolean(
                                        steamInformation.bans.vacBanned
                                    )}
                                    readOnly
                                />
                            </div>

                            {/* VAC BAN COUNT */}

                            <div className="rsm-field">
                                <label>VAC Ban Count</label>
                                <input
                                    type="text"
                                    value={
                                        steamInformation.bans.vacBanCount
                                        ?? "Not Available"
                                    }
                                    readOnly
                                />
                            </div>

                            {/* GAME BAN COUNT */}

                            <div className="rsm-field">
                                <label>Game Ban Count</label>
                                <input
                                    type="text"
                                    value={
                                        steamInformation.bans.gameBanCount
                                        ?? "Not Available"
                                    }
                                    readOnly
                                />
                            </div>

                            {/* COMMUNITY BANNED */}

                            <div className="rsm-field">
                                <label>Community Banned</label>
                                <input
                                    type="text"
                                    value={formatSteamBoolean(
                                        steamInformation.bans.communityBanned
                                    )}
                                    readOnly
                                />
                            </div>

                            {/* DAYS SINCE LAST BAN */}

                            <div className="rsm-field">
                                <label>Days Since Last Ban</label>
                                <input
                                    type="text"
                                    value={
                                        steamInformation.bans.vacBanCount === 0 &&
                                            steamInformation.bans.gameBanCount === 0
                                            ? "No recorded VAC or game bans"
                                            : steamInformation.bans.daysSinceLastBan
                                            ?? "Not Available"
                                    }
                                    readOnly
                                />
                            </div>

                        </div>
                    )}

                </section>




                {/* -------------------------------------
                    ACTIONS
                ------------------------------------- */}

                <section className="rsm-section">

                    <div className="rsm-section-header">
                        Player Actions
                    </div>


                    <div className="rsm-topper">


                        {/* COPY STEAM ID */}

                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => {
                                void handleCopySteamID();
                            }}
                        >
                            Copy Steam ID
                        </button>


                        {/* KICK CONNECTED PLAYER */}

                        {isConnected && (

                            <button
                                type="button"
                                className="btn btn-del"
                                disabled={kicking || addingBan}
                                onClick={() => {
                                    setShowKickForm(current => !current);
                                }}
                            >
                                Kick Player
                            </button>

                        )}


                        {/* BAN PLAYER */}

                        <button
                            type="button"
                            className="btn btn-del"
                            disabled={addingBan || kicking}
                            onClick={() => {
                                setShowAddBan(true);
                            }}
                        >
                            Ban Player
                        </button>


                    </div>

                    {isConnected && showKickForm && (
                        <div className="rsm-field">
                            <label htmlFor="player-kick-reason">
                                Kick Reason
                            </label>

                            <input
                                id="player-kick-reason"
                                type="text"
                                maxLength={500}
                                value={kickReason}
                                disabled={kicking}
                                placeholder="Enter a reason for kicking this player"
                                onChange={(event) => {
                                    setKickReason(event.target.value);
                                }}
                            />

                            <div className="rsm-footer">
                                <button
                                    type="button"
                                    className="btn btn-del"
                                    disabled={
                                        kicking ||
                                        addingBan ||
                                        !kickReason.trim()
                                    }
                                    onClick={() => setConfirmKick(true)}
                                >
                                    Confirm Kick
                                </button>

                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    disabled={kicking}
                                    onClick={() => {
                                        setShowKickForm(false);
                                        setKickReason("");
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                </section>

                <div className="rsm-footer">
                    <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={addingBan || kicking}
                        onClick={onClose}
                    >
                        Close
                    </button>
                </div>

            </div>

            {showAddBan && (
                <AddBanModal
                    initialPlayer={{
                        steamID,
                        username
                    }}
                    saving={addingBan}
                    onSave={(request) => {
                        void handleAddPlayerBan(request);
                    }}
                    onClose={() => {
                        if (!addingBan) {
                            setShowAddBan(false);
                        }
                    }}
                />
            )}

            {confirmKick && (
                <ModalWarn
                    title="Confirm Player Kick"
                    message={
                        "You are about to kick the following player:\n\n" +
                        `Username: ${username}\n` +
                        `Steam ID: ${steamID}\n` +
                        `Reason: ${kickReason.trim()}\n\n` +
                        "The player will be disconnected from the server.\n\n" +
                        "This is not a ban. The player may reconnect."
                    }
                    confirmLabel="Kick Player"
                    cancelLabel="Cancel"
                    onConfirm={() => {
                        void handleKickPlayer();
                    }}
                    onCancel={() => setConfirmKick(false)}
                />
            )}

            {errorMessage && (
                <ModalError
                    message={errorMessage}
                    onClose={() => setErrorMessage(null)}
                />
            )}

            {saveMessage && (
                <ModalSave
                    title={saveTitle}
                    message={saveMessage}
                    onClose={() => setSaveMessage(null)}
                />
            )}

        </div>,
        document.body
    );
}