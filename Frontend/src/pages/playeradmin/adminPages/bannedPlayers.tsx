// Frontend/src/pages/playeradmin/adminPages/bannedPlayers.tsx

import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import { createPortal } from "react-dom";

import {
    loadBannedPlayers,
    addBan,
    removeBan,
    type ServerBan,
    type AddServerBanRequest
} from "../../../utils/playerAdminAPI";


import { AddBanModal } from "./addBanModal";

import { ModalWarn } from "../../../components/notificationsModal/warningModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../components/notificationsModal/saveModal";


// -------------------------------------------------------
// REFRESH INTERVALS
// -------------------------------------------------------

const BAN_REFRESH_INTERVAL = 5000;
const COUNTDOWN_INTERVAL = 1000;


// -------------------------------------------------------
// FORMAT REMAINING BAN DURATION
// -------------------------------------------------------

function formatRemainingTime(
    expiresAt: number | null,
    now: number
): string {

    if (expiresAt === null) {
        return "Never";
    }

    const remainingSeconds = Math.max(
        0,
        Math.ceil(expiresAt - now / 1000)
    );

    if (remainingSeconds <= 0) {
        return "Expired";
    }

    const days = Math.floor(
        remainingSeconds / 86400
    );

    const hours = Math.floor(
        (remainingSeconds % 86400) / 3600
    );

    const minutes = Math.floor(
        (remainingSeconds % 3600) / 60
    );

    const seconds = remainingSeconds % 60;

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

    if (seconds > 0 || parts.length === 0) {
        parts.push(`${seconds}s`);
    }

    return parts.join(" ");
}


// -------------------------------------------------------
// BANNED PLAYERS COMPONENT
// -------------------------------------------------------

export function BannedPlayers() {

    // ---------------------------------------------------
    // PLAYER DATA
    // ---------------------------------------------------

    const [bans, setBans] =
        useState<ServerBan[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [refreshing, setRefreshing] =
        useState(false);

    const [error, setError] =
        useState<string | null>(null);

    const [now, setNow] =
        useState(Date.now());


    // ---------------------------------------------------
    // ADD BAN STATE
    // ---------------------------------------------------

    const [showAddBan, setShowAddBan] =
        useState(false);

    const [addingBan, setAddingBan] =
        useState(false);

    // ---------------------------------------------------
    // UNBAN STATE
    // ---------------------------------------------------

    const [selectedBan, setSelectedBan] =
        useState<ServerBan | null>(null);

    const [removingBan, setRemovingBan] =
        useState(false);

    // ---------------------------------------------------
    // NOTIFICATIONS
    // ---------------------------------------------------

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const [saveTitle, setSaveTitle] =
        useState("Player Ban Added");


    // ---------------------------------------------------
    // OPERATION CONTROL
    // ---------------------------------------------------

    const mounted = useRef(false);

    const requestInProgress = useRef(false);

    const addingBanRef = useRef(false);
    const removingBanRef = useRef(false);

    // Used to discard outdated refresh results
    // when a ban modification begins.

    const refreshGeneration = useRef(0);


    // ---------------------------------------------------
    // LOAD SERVER BANS
    // ---------------------------------------------------

    const refreshBans = useCallback(async (
        force = false
    ) => {

        if (!mounted.current) {
            return;
        }

        if (
            !force &&
            (
                requestInProgress.current ||
                addingBanRef.current
            )
        ) {
            return;
        }

        if (requestInProgress.current) {
            return;
        }

        requestInProgress.current = true;

        const generation =
            refreshGeneration.current;

        setRefreshing(true);

        try {

            const result = await loadBannedPlayers();

            if (!mounted.current) {
                return;
            }

            // Ignore a response that started before
            // the current ban modification.

            if (
                generation !== refreshGeneration.current
            ) {
                return;
            }

            if (!result.success) {

                setError(result.error);

                // Preserve the last successful ban list.

                return;
            }

            setBans(result.bans);
            setError(null);

        } catch (err) {

            if (
                !mounted.current ||
                generation !== refreshGeneration.current
            ) {
                return;
            }

            setError(
                err instanceof Error
                    ? err.message
                    : String(err)
            );

        } finally {

            requestInProgress.current = false;

            if (mounted.current) {

                setLoading(false);
                setRefreshing(false);
            }
        }

    }, []);


    // ---------------------------------------------------
    // AUTOMATIC BAN REFRESH
    // ---------------------------------------------------

    useEffect(() => {

        mounted.current = true;

        const generationRef = refreshGeneration;

        void refreshBans();

        const timer = setInterval(() => {

            void refreshBans();

        }, BAN_REFRESH_INTERVAL);

        return () => {

            mounted.current = false;

            generationRef.current++;

            clearInterval(timer);
        };

    }, [refreshBans]);


    // ---------------------------------------------------
    // UPDATE REMAINING BAN TIME
    // ---------------------------------------------------

    useEffect(() => {

        const timer = setInterval(() => {

            setNow(Date.now());

        }, COUNTDOWN_INTERVAL);

        return () => {

            clearInterval(timer);

        };

    }, []);


    // ---------------------------------------------------
    // ADD SERVER BAN
    // ---------------------------------------------------

    const handleAddBan = async (
        request: AddServerBanRequest
    ) => {

        if (
            addingBanRef.current ||
            removingBanRef.current
        ) {
            return;
        }

        addingBanRef.current = true;

        refreshGeneration.current++;

        setAddingBan(true);

        try {

            const result = await addBan(request);

            if (!mounted.current) {
                return;
            }

            if (!result.success) {

                throw new Error(result.error);
            }

            // -------------------------------------------
            // SUCCESS
            // -------------------------------------------

            setShowAddBan(false);
            setSaveTitle("Player Ban Added");

            const description =
                result.ban.banType === "permanent"
                    ? "permanently"
                    : "temporarily";

            setSaveMessage(
                `${result.ban.username} has been ${description} banned.\n\n` +
                `Steam ID: ${result.ban.steamID}\n` +
                `Reason: ${result.ban.reason}`
            );

        } catch (err) {

            if (!mounted.current) {
                return;
            }

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to add server ban."
            );

            // Keep the Add Ban form open so the
            // administrator can review the request.

        } finally {

            addingBanRef.current = false;

            if (mounted.current) {

                setAddingBan(false);

                // Refresh the actual Rust ban list
                // after success or failure.

                void refreshBans(true);
            }
        }
    };

    // -------------------------------------------------------
    // REMOVE SERVER BAN
    // -------------------------------------------------------

    const handleRemoveBan = async () => {

        if (
            !selectedBan ||
            removingBanRef.current ||
            addingBanRef.current
        ) {
            return;
        }

        const ban = selectedBan;

        removingBanRef.current = true;

        refreshGeneration.current++;

        setRemovingBan(true);

        // Close the confirmation before executing.
        setSelectedBan(null);

        try {

            const result = await removeBan(ban.steamID);

            if (!mounted.current) {
                return;
            }

            if (!result.success) {
                throw new Error(result.error);
            }

            // -------------------------------------------
            // SUCCESS
            // -------------------------------------------
            setSaveTitle("Player Ban Removed");
            setSaveMessage(
                `The server ban for ${result.username} has been removed.\n\n` +
                `Steam ID: ${result.steamID}\n\n` +
                "This player is now permitted to reconnect, " +
                "subject to any other server access restrictions."
            );

        } catch (err) {

            if (!mounted.current) {
                return;
            }

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to remove server ban."
            );

        } finally {

            removingBanRef.current = false;

            if (mounted.current) {

                setRemovingBan(false);

                // Retrieve Rust's actual ban state.
                // This also handles uncertain results
                // following WebRCON timeouts.

                void refreshBans(true);
            }
        }
    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <div className="rsm-settings">

            <section className="rsm-section">


                {/* -------------------------------------
                    SECTION HEADER
                ------------------------------------- */}

                <div className="rsm-section-header">
                    Banned Players
                </div>


                {/* -------------------------------------
                    ACTIONS
                ------------------------------------- */}

                <div className="rsm-topper">

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                            loading ||
                            addingBan ||
                            removingBan ||
                            refreshing ||
                            error !== null
                        }
                        onClick={() => {
                            setShowAddBan(true);
                        }}
                    >
                        Add Ban
                    </button>

                </div>


                {/* -------------------------------------
                    LOADING
                ------------------------------------- */}

                {loading && (

                    <div className="rsm-field">
                        Loading server bans...
                    </div>

                )}


                {/* -------------------------------------
                    ERROR
                ------------------------------------- */}

                {error && (

                    <div className="rsm-field">
                        {error}
                    </div>

                )}


                {/* -------------------------------------
                    BAN TABLE
                ------------------------------------- */}

                <table className="rsm-table">

                    <thead>

                        <tr>
                            <th>Username</th>
                            <th>Steam ID</th>
                            <th>Ban Type</th>
                            <th>Remaining</th>
                            <th>Reason</th>
                            <th>Manage</th>
                        </tr>

                    </thead>


                    <tbody>

                        {bans.map(ban => (

                            <tr key={ban.steamID}>


                                {/* USERNAME */}

                                <td>
                                    {ban.username || "Unknown"}
                                </td>


                                {/* STEAM ID */}

                                <td>
                                    {ban.steamID}
                                </td>


                                {/* BAN TYPE */}

                                <td>

                                    {ban.banType === "permanent"
                                        ? "Permanent"
                                        : "Temporary"}

                                </td>


                                {/* REMAINING */}

                                <td>

                                    {formatRemainingTime(
                                        ban.expiresAt,
                                        now
                                    )}

                                </td>


                                {/* REASON */}

                                <td>
                                    {ban.reason || "No reason provided"}
                                </td>


                                {/* MANAGE */}

                                <td>

                                    <button
                                        type="button"
                                        className="btn btn-del"
                                        disabled={
                                            loading ||
                                            refreshing ||
                                            addingBan ||
                                            removingBan ||
                                            error !== null
                                        }
                                        onClick={() => {
                                            setSelectedBan(ban);
                                        }}
                                    >
                                        {removingBan
                                            ? "Removing..."
                                            : "Unban"}
                                    </button>

                                </td>

                            </tr>

                        ))}


                        {/* ---------------------------------
                            EMPTY STATE
                        --------------------------------- */}

                        {!loading &&
                            !error &&
                            bans.length === 0 && (

                                <tr>

                                    <td colSpan={6}>
                                        No active server bans.
                                    </td>

                                </tr>

                            )}

                    </tbody>

                </table>


                {/* -------------------------------------
                    REFRESH INFORMATION
                ------------------------------------- */}

                {refreshing && !loading && (

                    <div className="rsm-help-text">
                        Refreshing server bans...
                    </div>

                )}

            </section>


            {/* -----------------------------------------
                ADD BAN MODAL
            ----------------------------------------- */}

            {showAddBan && (

                <AddBanModal
                    saving={addingBan}
                    onSave={(request) => {

                        void handleAddBan(request);

                    }}
                    onClose={() => {

                        if (!addingBanRef.current) {
                            setShowAddBan(false);
                        }

                    }}
                />

            )}

            {/* -----------------------------------------
    UNBAN CONFIRMATION
----------------------------------------- */}

            {selectedBan && createPortal(

                <ModalWarn
                    title="Confirm Player Unban"
                    message={

                        "You are about to remove the server ban for:\n\n" +

                        `Username: ${selectedBan.username}\n` +

                        `Steam ID: ${selectedBan.steamID}\n` +

                        `Ban Type: ${selectedBan.banType === "permanent"
                            ? "Permanent"
                            : "Temporary"
                        }\n` +

                        (
                            selectedBan.banType === "temporary"
                                ? `Time Remaining: ${formatRemainingTime(
                                    selectedBan.expiresAt,
                                    now
                                )}\n`
                                : ""
                        ) +

                        `Reason: ${selectedBan.reason}\n\n` +

                        "Removing this ban will allow the player to " +
                        "reconnect, subject to any other server " +
                        "access restrictions.\n\n" +

                        "Are you sure you want to continue?"
                    }
                    confirmLabel="Unban Player"
                    cancelLabel="Cancel"
                    onConfirm={() => {
                        void handleRemoveBan();
                    }}
                    onCancel={() => {
                        setSelectedBan(null);
                    }}
                />,

                document.body

            )}


            {/* -----------------------------------------
                ERROR NOTIFICATION
            ----------------------------------------- */}

            {errorMessage && createPortal(

                <ModalError
                    message={errorMessage}
                    onClose={() =>
                        setErrorMessage(null)
                    }
                />,

                document.body

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title={saveTitle}
                    message={saveMessage}
                    onClose={() =>
                        setSaveMessage(null)
                    }
                />,

                document.body

            )}

        </div>
    );
}