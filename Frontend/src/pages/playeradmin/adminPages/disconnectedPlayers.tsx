import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
    loadDisconnectedPlayers,
    clearDisconnectedPlayers,
    loadSteamPlayersInformation,
    type PlayerHistoryRecord
} from "../../../utils/playerAdminAPI";

import {
    PlayersModal,
    type ManagedPlayer
} from "../playersModal/playersModal";

import { ModalWarn } from "../../../components/notificationsModal/warningModal";
import { ModalError } from "../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../components/notificationsModal/saveModal";


// -------------------------------------------------------
// REFRESH INTERVAL
// -------------------------------------------------------

const PLAYER_REFRESH_INTERVAL = 5000;

// -------------------------------------------------------
// STEAM INFORMATION REFRESH INTERVAL
// -------------------------------------------------------

const STEAM_REFRESH_INTERVAL = 16 * 60 * 1000;


// -------------------------------------------------------
// FORMAT LAST SEEN DATE
// -------------------------------------------------------

function formatLastSeen(value: string): string {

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
// DISCONNECTED PLAYERS COMPONENT
// -------------------------------------------------------

export function DisconnectedPlayers() {

    const [players, setPlayers] =
        useState<PlayerHistoryRecord[]>([]);

    // -------------------------------------------------------
    // STEAM VAC BAN INFORMATION
    // -------------------------------------------------------

    const [vacBanCounts, setVacBanCounts] =
        useState<Record<string, number | null>>({});

    // ---------------------------------------------------
    // SELECTED PLAYER
    // ---------------------------------------------------

    const [selectedPlayer, setSelectedPlayer] =
        useState<ManagedPlayer | null>(null);

    const [loading, setLoading] = useState(true);

    const [refreshing, setRefreshing] = useState(false);

    const [error, setError] = useState<string | null>(null);

    const [confirmClear, setConfirmClear] = useState(false);

    const [clearing, setClearing] = useState(false);

    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);

    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);

    const mounted = useRef(false);
    const requestInProgress = useRef(false);
    const clearingRef = useRef(false);


    // ---------------------------------------------------
    // LOAD DISCONNECTED PLAYERS
    // ---------------------------------------------------

    const refreshPlayers = useCallback(async () => {

        if (
            requestInProgress.current ||
            clearingRef.current
        ) {
            return;
        }

        requestInProgress.current = true;

        if (mounted.current) {
            setRefreshing(true);
        }

        try {

            const result = await loadDisconnectedPlayers();

            if (!mounted.current) return;

            if (!result.success) {

                setError(result.error);

                // Preserve the last successful player list.
                return;
            }

            setPlayers(result.players);
            setError(null);

        } catch (err) {

            if (!mounted.current) return;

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
    // AUTOMATIC REFRESH
    // ---------------------------------------------------

    useEffect(() => {

        mounted.current = true;

        void refreshPlayers();

        const timer = setInterval(() => {
            void refreshPlayers();
        }, PLAYER_REFRESH_INTERVAL);

        return () => {

            mounted.current = false;

            clearInterval(timer);
        };

    }, [refreshPlayers]);

    // -------------------------------------------------------
    // TRACK DISCONNECTED STEAM IDS
    // -------------------------------------------------------

    const disconnectedSteamIDs = players
        .map(player => player.steamID)
        .sort()
        .join(",");

    // -------------------------------------------------------
    // LOAD AND REFRESH DISCONNECTED PLAYER VAC INFORMATION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        let requestInProgress = false;

        // ---------------------------------------------------
        // REFRESH STEAM INFORMATION
        // ---------------------------------------------------

        const refreshSteamInformation = async () => {

            if (
                !active ||
                requestInProgress
            ) {
                return;
            }

            // ------------------------------------------------
            // HANDLE EMPTY PLAYER HISTORY
            // ------------------------------------------------

            if (!disconnectedSteamIDs) {

                setVacBanCounts({});
                return;
            }

            requestInProgress = true;

            const steamIDs =
                disconnectedSteamIDs.split(",");

            try {

                // --------------------------------------------
                // REQUEST BATCHED STEAM INFORMATION
                // --------------------------------------------

                const result =
                    await loadSteamPlayersInformation(
                        steamIDs
                    );

                if (!active) {
                    return;
                }

                // --------------------------------------------
                // UPDATE SUCCESSFULLY RETRIEVED VAC COUNTS
                // --------------------------------------------

                if (result.success) {

                    setVacBanCounts(previous => {

                        const updated:
                            Record<string, number | null> = {};

                        // Preserve previously retrieved values
                        // for players still in disconnected history.

                        for (const steamID of steamIDs) {

                            updated[steamID] =
                                previous[steamID] ?? null;

                        }

                        // Replace previous values with fresh
                        // information returned by Steam.

                        for (const player of result.players) {

                            if (
                                Object.prototype.hasOwnProperty.call(
                                    updated,
                                    player.steamID
                                )
                            ) {

                                updated[player.steamID] =
                                    player.bans.vacBanCount;

                            }

                        }

                        return updated;

                    });

                }

                // On a complete Steam API failure,
                // preserve previously retrieved values.


            } catch {

                // Network or IPC failures must not clear
                // previously retrieved VAC information.

                // Disconnected-player history continues
                // refreshing independently.

                if (!active) {
                    return;
                }

            } finally {

                requestInProgress = false;

            }

        };

        // ---------------------------------------------------
        // INITIAL LOAD
        // ---------------------------------------------------

        void refreshSteamInformation();

        // ---------------------------------------------------
        // AUTOMATIC STEAM REFRESH
        // ---------------------------------------------------

        const steamTimer = setInterval(() => {

            void refreshSteamInformation();

        }, STEAM_REFRESH_INTERVAL);

        // ---------------------------------------------------
        // CLEANUP
        // ---------------------------------------------------

        return () => {

            active = false;

            clearInterval(steamTimer);

        };

    }, [disconnectedSteamIDs]);

    // ---------------------------------------------------
    // CLEAR DISCONNECTED PLAYER HISTORY
    // ---------------------------------------------------

    const handleClearHistory = async () => {

        if (clearingRef.current) return;

        clearingRef.current = true;
        setClearing(true);

        // Close the confirmation before performing
        // the destructive operation.

        setConfirmClear(false);

        try {

            const result = await clearDisconnectedPlayers();

            if (!mounted.current) return;

            if (!result.success) {
                throw new Error(result.error);
            }

            setSaveMessage(
                result.removed === 0
                    ? "There were no disconnected-player records to remove."
                    : `${result.removed} disconnected-player history ` +
                    `${result.removed === 1 ? "record" : "records"} removed successfully.`
            );

        } catch (err) {

            if (!mounted.current) return;

            setErrorMessage(
                err instanceof Error
                    ? err.message
                    : "Failed to clear disconnected-player history."
            );

        } finally {

            clearingRef.current = false;

            if (mounted.current) {

                setClearing(false);

                // Refresh after the operation has finished.
                // This retrieves the actual saved file state.

                void refreshPlayers();
            }
        }
    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <section className="rsm-section">

            <div className="rsm-section-header">
                Disconnected Players
            </div>


            {/* -----------------------------------------
                ACTIONS
            ----------------------------------------- */}

            <div className="rsm-topper">

                <button
                    type="button"
                    className="btn btn-del"
                    disabled={
                        loading ||
                        clearing ||
                        refreshing ||
                        error !== null ||
                        players.length === 0
                    }
                    onClick={() => setConfirmClear(true)}
                >
                    {clearing
                        ? "Clearing..."
                        : "Clear Disconnected Players"}
                </button>

            </div>


            {/* -----------------------------------------
                LOADING
            ----------------------------------------- */}

            {loading && (

                <div className="rsm-help-text">
                    Loading player history...
                </div>

            )}


            {/* -----------------------------------------
                CONNECTION / RETRIEVAL ERROR
            ----------------------------------------- */}

            {error && (

                <div className="rsm-field">
                    {error}
                </div>

            )}


            {/* -----------------------------------------
                PLAYER HISTORY TABLE
            ----------------------------------------- */}

            <table className="rsm-table">

                <thead>
                    <tr>
                        <th className="cent">Username</th>
                        <th className="cent">Steam ID</th>
                        <th className="cent">Last Seen</th>
                        <th className="cent">Last IP</th>
                        <th className="cent">VAC Bans</th>
                        <th className="cent">Last Ping</th>
                        <th className="cent">Manage</th>
                    </tr>
                </thead>

                <tbody>

                    {players.map(player => (

                        <tr key={player.steamID}>

                            <td className="cent">
                                {player.username || "Unknown"}
                            </td>

                            <td className="cent">
                                {player.steamID}
                            </td>

                            <td className="cent">
                                {formatLastSeen(player.lastSeen)}
                            </td>

                            <td className="cent">
                                {player.lastIP ?? "—"}
                            </td>

                            <td className="cent">
                                {typeof vacBanCounts[player.steamID] === "number"
                                    ? vacBanCounts[player.steamID]
                                    : "—"}
                            </td>

                            <td className="cent">
                                {player.lastPing !== null
                                    ? `${player.lastPing} ms`
                                    : "—"}
                            </td>

                            <td className="cent">

                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    disabled={
                                        loading ||
                                        clearing ||
                                        error !== null
                                    }
                                    onClick={() => {

                                        setSelectedPlayer({
                                            status: "disconnected",
                                            player
                                        });

                                    }}
                                >
                                    Manage
                                </button>

                            </td>

                        </tr>

                    ))}


                    {!loading &&
                        !error &&
                        players.length === 0 && (

                            <tr>
                                <td colSpan={7}>
                                    No disconnected player history available.
                                </td>
                            </tr>

                        )}

                </tbody>

            </table>


            {/* -----------------------------------------
                REFRESH INFORMATION
            ----------------------------------------- */}

            {refreshing && !loading && (

                <div className="rsm-help-text">
                    Refreshing player history...
                </div>

            )}

            {/* -----------------------------------------
    PLAYER MANAGEMENT MODAL
----------------------------------------- */}

            {selectedPlayer && (

                <PlayersModal
                    selectedPlayer={selectedPlayer}
                    onClose={() => {
                        setSelectedPlayer(null);
                    }}
                />

            )}

            {/* -----------------------------------------
                CLEAR CONFIRMATION
            ----------------------------------------- */}

            {confirmClear && createPortal(

                <ModalWarn
                    title="Clear Disconnected Player History"
                    message={
                        "This will permanently remove saved history for " +
                        "players who are not currently connected.\n\n" +
                        "Connected-player records, administrator permissions, " +
                        "whitelist entries and server bans will not be affected.\n\n" +
                        "This action cannot be undone."
                    }
                    confirmLabel="Clear History"
                    cancelLabel="Cancel"
                    onConfirm={() => {
                        void handleClearHistory();
                    }}
                    onCancel={() => setConfirmClear(false)}
                />,

                document.body

            )}


            {/* -----------------------------------------
                ERROR NOTIFICATION
            ----------------------------------------- */}

            {errorMessage && createPortal(

                <ModalError
                    message={errorMessage}
                    onClose={() => setErrorMessage(null)}
                />,

                document.body

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}

            {saveMessage && createPortal(

                <ModalSave
                    title="Player History Cleared"
                    message={saveMessage}
                    onClose={() => setSaveMessage(null)}
                />,

                document.body

            )}

        </section>
    );
}