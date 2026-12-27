import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
    loadDisconnectedPlayers,
    clearDisconnectedPlayers,
    loadSteamPlayerInformation,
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
    // LOAD DISCONNECTED PLAYER VAC BAN INFORMATION
    // -------------------------------------------------------

    useEffect(() => {

        let active = true;

        const loadVacBans = async () => {

            if (!disconnectedSteamIDs) {

                setVacBanCounts({});
                return;

            }

            const steamIDs =
                disconnectedSteamIDs.split(",");

            const updatedCounts:
                Record<string, number | null> = {};

            // ---------------------------------------------------
            // PROCESS PLAYERS IN SMALL GROUPS
            // ---------------------------------------------------

            const BATCH_SIZE = 5;

            for (
                let index = 0;
                index < steamIDs.length;
                index += BATCH_SIZE
            ) {

                if (!active) {
                    return;
                }

                const batch = steamIDs.slice(
                    index,
                    index + BATCH_SIZE
                );

                // ------------------------------------------------
                // RETRIEVE STEAM INFORMATION
                // ------------------------------------------------

                const results = await Promise.all(

                    batch.map(async steamID => {

                        try {

                            const result =
                                await loadSteamPlayerInformation(
                                    steamID
                                );

                            return {

                                steamID,

                                vacBanCount:
                                    result.success
                                        ? result.player.bans.vacBanCount
                                        : null

                            };

                        } catch {

                            return {
                                steamID,
                                vacBanCount: null
                            };

                        }

                    })

                );

                if (!active) {
                    return;
                }

                // ------------------------------------------------
                // MERGE RESULTS
                // ------------------------------------------------

                for (const result of results) {

                    updatedCounts[result.steamID] =
                        result.vacBanCount;

                }

                // Update progressively so the user doesn't
                // need to wait for every historical player.

                setVacBanCounts({
                    ...updatedCounts
                });

            }

        };

        void loadVacBans();

        return () => {

            active = false;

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

                <div className="rsm-field">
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
                        <th>Username</th>
                        <th>Steam ID</th>
                        <th>Last Seen</th>
                        <th>Last IP</th>
                        <th>VAC Bans</th>
                        <th>Last Ping</th>
                        <th>Manage</th>
                    </tr>
                </thead>

                <tbody>

                    {players.map(player => (

                        <tr key={player.steamID}>

                            <td>
                                {player.username || "Unknown"}
                            </td>

                            <td>
                                {player.steamID}
                            </td>

                            <td>
                                {formatLastSeen(player.lastSeen)}
                            </td>

                            <td>
                                {player.lastIP ?? "—"}
                            </td>

                            <td>
                                {typeof vacBanCounts[player.steamID] === "number"
                                    ? vacBanCounts[player.steamID]
                                    : "—"}
                            </td>

                            <td>
                                {player.lastPing !== null
                                    ? `${player.lastPing} ms`
                                    : "—"}
                            </td>

                            <td>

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