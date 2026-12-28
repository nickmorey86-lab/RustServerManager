import { useEffect, useState } from "react";

import {
    loadConnectedPlayers,
    loadSteamPlayersInformation,
    type ConnectedPlayer
} from "../../../utils/playerAdminAPI";

import {
    PlayersModal,
    type ManagedPlayer
} from "../playersModal/playersModal";


// -------------------------------------------------------
// REFRESH INTERVAL
// -------------------------------------------------------

const PLAYER_REFRESH_INTERVAL = 5000;

// -------------------------------------------------------
// STEAM INFORMATION REFRESH INTERVAL
// -------------------------------------------------------

const STEAM_REFRESH_INTERVAL = 16 * 60 * 1000;


// -------------------------------------------------------
// FORMAT CONNECTION DURATION
// -------------------------------------------------------

function formatConnectedTime(seconds: number): string {

    if (!Number.isFinite(seconds) || seconds < 0) {
        return "—";
    }

    const total = Math.floor(seconds);

    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const remainingSeconds = total % 60;

    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }

    if (minutes > 0) {
        return `${minutes}m ${remainingSeconds}s`;
    }

    return `${remainingSeconds}s`;
}


// -------------------------------------------------------
// CONNECTED PLAYERS COMPONENT
// -------------------------------------------------------

export function ConnectedPlayers() {

    const [players, setPlayers] =
        useState<ConnectedPlayer[]>([]);

    // -------------------------------------------------------
    // STEAM VAC BAN INFORMATION
    // -------------------------------------------------------

    const [vacBanCounts, setVacBanCounts] =
        useState<Record<string, number | null>>({});

    const [loading, setLoading] = useState(true);

    const [error, setError] =
        useState<string | null>(null);

    // ---------------------------------------------------
    // SELECTED PLAYER
    // ---------------------------------------------------

    const [selectedPlayer, setSelectedPlayer] =
        useState<ManagedPlayer | null>(null);


    // ---------------------------------------------------
    // REFRESH CONNECTED PLAYERS
    // ---------------------------------------------------

    useEffect(() => {

        let active = true;
        let requestInProgress = false;

        const refreshPlayers = async () => {

            if (requestInProgress) {
                return;
            }

            requestInProgress = true;

            try {

                const result = await loadConnectedPlayers();

                if (!active) return;

                if (!result.success) {

                    setError(result.error);
                    setPlayers([]);
                    return;
                }

                setPlayers(result.players);
                setError(null);

            } catch (err) {

                if (!active) return;

                setError(
                    err instanceof Error
                        ? err.message
                        : String(err)
                );

                setPlayers([]);

            } finally {

                if (active) {
                    setLoading(false);
                }

                requestInProgress = false;
            }
        };

        void refreshPlayers();

        const timer = setInterval(() => {
            void refreshPlayers();
        }, PLAYER_REFRESH_INTERVAL);

        return () => {
            active = false;
            clearInterval(timer);
        };

    }, []);

    // -------------------------------------------------------
    // TRACK CONNECTED STEAM IDS
    // -------------------------------------------------------

    // Create a stable identifier for the current player set.
    // This only changes when players join or leave, rather
    // than every time the five-second refresh completes.

    const connectedSteamIDs = players
        .map(player => player.steamID)
        .sort()
        .join(",");


    // -------------------------------------------------------
    // LOAD AND REFRESH STEAM VAC BAN INFORMATION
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
            // HANDLE EMPTY PLAYER LIST
            // ------------------------------------------------

            if (!connectedSteamIDs) {

                setVacBanCounts({});
                return;
            }

            requestInProgress = true;

            const steamIDs =
                connectedSteamIDs.split(",");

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
                        // for players still connected.

                        for (const steamID of steamIDs) {

                            updated[steamID] =
                                previous[steamID] ?? null;

                        }

                        // Replace old values with fresh results.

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
                // retain previously retrieved values.


            } catch {

                // Network or IPC failures must not clear
                // previously retrieved VAC information.

                // The connected-player list continues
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

    }, [connectedSteamIDs]);


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <section className="rsm-section">

            <div className="rsm-section-header">
                Connected Players
            </div>

            {loading && (
                <div className="rsm-field">
                    Loading connected players...
                </div>
            )}

            {error && (
                <div className="rsm-field">
                    {error}
                </div>
            )}

            <table className="rsm-table">

                <thead>
                    <tr>
                        <th>Username</th>
                        <th>Steam ID</th>
                        <th>Connected</th>
                        <th>IP Address</th>
                        <th>VAC Bans</th>
                        <th>Ping</th>
                        <th>Manage</th>
                    </tr>
                </thead>

                <tbody>

                    {players.map(player => (

                        <tr key={player.steamID}>

                            <td>{player.username}</td>

                            <td>{player.steamID}</td>

                            <td>
                                {formatConnectedTime(
                                    player.connectedSeconds
                                )}
                            </td>

                            <td>
                                {player.ipAddress ?? "—"}
                            </td>

                            <td>
                                {typeof vacBanCounts[player.steamID] === "number"
                                    ? vacBanCounts[player.steamID]
                                    : "—"}
                            </td>

                            <td>
                                {player.ping !== null
                                    ? `${player.ping} ms`
                                    : "—"}
                            </td>

                            <td>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {

                                        setSelectedPlayer({
                                            status: "connected",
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
                                    No players currently connected.
                                </td>
                            </tr>

                        )}

                </tbody>

            </table>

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

        </section>
    );
}