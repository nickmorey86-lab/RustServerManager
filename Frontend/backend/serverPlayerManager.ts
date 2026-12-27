// Frontend/backend/serverPlayerManager.ts

import {
    getConnectedRustPlayers,
    type ConnectedRustPlayer
} from "./serverWhitelistManager";
import fs from "node:fs";
import path from "node:path";
import {
    getRconStatus,
    connectRcon,
    sendRconCommand
} from "./serverRconManager";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type ServerPlayer = ConnectedRustPlayer;


// -------------------------------------------------------
// CONNECTED PLAYERS RESULT
// -------------------------------------------------------

export type ConnectedPlayersResult =
    | {
        success: true;
        players: ServerPlayer[];
    }
    | {
        success: false;
        error: string;
    };


// -------------------------------------------------------
// GET CONNECTED PLAYERS
// -------------------------------------------------------

export async function loadConnectedServerPlayers():
    Promise<ConnectedPlayersResult> {

    try {

        const players = await getConnectedRustPlayers();

        // Sort players alphabetically by username.
        const sortedPlayers = [...players].sort(
            (a, b) =>
                a.username.localeCompare(
                    b.username,
                    undefined,
                    { sensitivity: "base" }
                )
        );

        return {
            success: true,
            players: sortedPlayers
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        console.warn(
            "[RSM Player Admin] Failed to retrieve connected players:",
            message
        );

        return {
            success: false,
            error: message
        };
    }
}

// -------------------------------------------------------
// PLAYER HISTORY TYPES
// -------------------------------------------------------

export interface PlayerHistoryRecord {
    steamID: string;
    username: string;

    firstSeen: string;
    lastSeen: string;

    lastIP: string | null;
    lastPing: number | null;

    lastConnectedSeconds: number;
}


// -------------------------------------------------------
// PLAYER HISTORY STORAGE
// -------------------------------------------------------

let playerHistoryPath: string | null = null;


// -------------------------------------------------------
// CONFIGURE STORAGE LOCATION
// -------------------------------------------------------

export function configurePlayerHistoryStorage(
    filePath: string
): void {

    if (!filePath.trim()) {
        throw new Error(
            "Player history storage path cannot be empty."
        );
    }

    playerHistoryPath = filePath;
}


// -------------------------------------------------------
// GET STORAGE PATH
// -------------------------------------------------------

function getPlayerHistoryPath(): string {

    if (!playerHistoryPath) {
        throw new Error(
            "Player history storage has not been configured."
        );
    }

    return playerHistoryPath;
}


// -------------------------------------------------------
// VALIDATE HISTORY RECORD
// -------------------------------------------------------

function isPlayerHistoryRecord(
    value: unknown
): value is PlayerHistoryRecord {

    if (
        typeof value !== "object" ||
        value === null
    ) {
        return false;
    }

    const record = value as Record<string, unknown>;

    return (
        typeof record.steamID === "string" &&
        /^\d{17}$/.test(record.steamID) &&

        typeof record.username === "string" &&

        typeof record.firstSeen === "string" &&
        Number.isFinite(Date.parse(record.firstSeen)) &&

        typeof record.lastSeen === "string" &&
        Number.isFinite(Date.parse(record.lastSeen)) &&

        (
            record.lastIP === null ||
            typeof record.lastIP === "string"
        ) &&

        (
            record.lastPing === null ||
            (
                typeof record.lastPing === "number" &&
                Number.isFinite(record.lastPing)
            )
        ) &&

        typeof record.lastConnectedSeconds === "number" &&
        Number.isFinite(record.lastConnectedSeconds) &&
        record.lastConnectedSeconds >= 0
    );
}


// -------------------------------------------------------
// LOAD PLAYER HISTORY
// -------------------------------------------------------

export function loadPlayerHistory():
    PlayerHistoryRecord[] {

    const filePath = getPlayerHistoryPath();

    if (!fs.existsSync(filePath)) {
        return [];
    }

    const raw = fs.readFileSync(
        filePath,
        "utf8"
    );

    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
        throw new Error(
            "Player history file contains an invalid format."
        );
    }

    if (!parsed.every(isPlayerHistoryRecord)) {
        throw new Error(
            "Player history contains invalid records."
        );
    }

    const steamIDs = new Set<string>();

    for (const record of parsed) {

        if (steamIDs.has(record.steamID)) {
            throw new Error(
                "Player history contains duplicate SteamIDs."
            );
        }

        steamIDs.add(record.steamID);
    }

    return parsed;
}


// -------------------------------------------------------
// SAVE PLAYER HISTORY
// -------------------------------------------------------

export function savePlayerHistory(
    records: PlayerHistoryRecord[]
): void {

    if (!Array.isArray(records)) {
        throw new Error(
            "Cannot save invalid player history."
        );
    }

    if (!records.every(isPlayerHistoryRecord)) {
        throw new Error(
            "Cannot save player history containing invalid records."
        );
    }

    const steamIDs = new Set(
        records.map(record => record.steamID)
    );

    if (steamIDs.size !== records.length) {
        throw new Error(
            "Cannot save duplicate player history records."
        );
    }

    const filePath = getPlayerHistoryPath();

    const directory = path.dirname(filePath);

    fs.mkdirSync(directory, {
        recursive: true
    });

    // Write to a temporary file first so an interrupted
    // write does not leave a partially written JSON file.

    const temporaryPath =
        `${filePath}.${process.pid}.${Date.now()}.tmp`;

    try {

        fs.writeFileSync(
            temporaryPath,
            JSON.stringify(records, null, 2),
            "utf8"
        );

        fs.renameSync(
            temporaryPath,
            filePath
        );

    } catch (error) {

        try {

            if (fs.existsSync(temporaryPath)) {
                fs.unlinkSync(temporaryPath);
            }

        } catch {
            // Preserve the original error.
        }

        throw error;
    }
}

// -------------------------------------------------------
// PLAYER HISTORY COLLECTION
// -------------------------------------------------------

const PLAYER_HISTORY_INTERVAL = 30000;

let playerHistoryTimer:
    ReturnType<typeof setInterval> | null = null;

let playerHistoryCheckInProgress = false;

let playerHistoryGeneration = 0;


// -------------------------------------------------------
// COLLECT CONNECTED PLAYER HISTORY
// -------------------------------------------------------

async function collectPlayerHistory(
    generation: number
): Promise<void> {

    if (playerHistoryCheckInProgress) {
        return;
    }

    // Never interpret a disconnected WebRCON session
    // as an empty server.

    if (getRconStatus().state !== "connected") {
        return;
    }

    playerHistoryCheckInProgress = true;

    try {

        const players = await getConnectedRustPlayers();

        // Ignore results from an obsolete collector session.

        if (
            generation !== playerHistoryGeneration ||
            getRconStatus().state !== "connected"
        ) {
            return;
        }

        // Load the latest saved records before modifying them.

        const history = loadPlayerHistory();

        const records = new Map(
            history.map(record => [
                record.steamID,
                record
            ])
        );

        const now = new Date().toISOString();

        let changed = false;

        for (const player of players) {

            const existing = records.get(player.steamID);

            // Remove the connection port from the address.
            // IPv4 and bracketed IPv6 addresses are supported.

            const address = player.ipAddress;

            let ipAddress: string | null = null;

            if (address) {

                if (address.startsWith("[")) {

                    const closingBracket = address.indexOf("]");

                    ipAddress = closingBracket > 0
                        ? address.slice(1, closingBracket)
                        : address;

                } else {

                    const lastColon = address.lastIndexOf(":");

                    ipAddress = lastColon >= 0
                        ? address.slice(0, lastColon)
                        : address;
                }
            }

            if (!existing) {

                // -----------------------------------------
                // FIRST OBSERVATION
                // -----------------------------------------

                records.set(player.steamID, {

                    steamID: player.steamID,

                    username: player.username,

                    firstSeen: now,

                    lastSeen: now,

                    lastIP: ipAddress,

                    lastPing: player.ping,

                    lastConnectedSeconds:
                        player.connectedSeconds

                });

                changed = true;

                continue;
            }

            // ---------------------------------------------
            // UPDATE EXISTING PLAYER
            // ---------------------------------------------

            records.set(player.steamID, {

                ...existing,

                username:
                    player.username || existing.username,

                lastSeen: now,

                lastIP:
                    ipAddress ?? existing.lastIP,

                lastPing:
                    player.ping ?? existing.lastPing,

                lastConnectedSeconds:
                    player.connectedSeconds

            });

            changed = true;
        }

        // ---------------------------------------------
        // SAVE ONLY WHEN PLAYERS WERE OBSERVED
        // ---------------------------------------------

        if (changed) {

            if (
                generation !== playerHistoryGeneration ||
                getRconStatus().state !== "connected"
            ) {
                return;
            }

            savePlayerHistory(
                [...records.values()]
            );
        }

    } catch (error) {

        console.warn(
            "[RSM Player Admin] History collection failed:",
            error instanceof Error
                ? error.message
                : String(error)
        );

    } finally {

        playerHistoryCheckInProgress = false;
    }
}


// -------------------------------------------------------
// START PLAYER HISTORY COLLECTION
// -------------------------------------------------------

export function startPlayerHistoryCollector(): void {

    if (playerHistoryTimer !== null) {
        return;
    }

    const generation = ++playerHistoryGeneration;

    playerHistoryTimer = setInterval(() => {

        void collectPlayerHistory(generation);

    }, PLAYER_HISTORY_INTERVAL);

    console.log(
        "[RSM Player Admin] Player history collector started."
    );
}


// -------------------------------------------------------
// STOP PLAYER HISTORY COLLECTION
// -------------------------------------------------------

export function stopPlayerHistoryCollector(): void {

    ++playerHistoryGeneration;

    if (playerHistoryTimer !== null) {

        clearInterval(playerHistoryTimer);

        playerHistoryTimer = null;
    }

    console.log(
        "[RSM Player Admin] Player history collector stopped."
    );
}

// -------------------------------------------------------
// DISCONNECTED PLAYERS RESULT
// -------------------------------------------------------

export type DisconnectedPlayersResult =
    | {
        success: true;
        players: PlayerHistoryRecord[];
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// GET DISCONNECTED PLAYERS
// -------------------------------------------------------

export async function loadDisconnectedServerPlayers():
    Promise<DisconnectedPlayersResult> {

    try {

        // ---------------------------------------------------
        // VERIFY WEBRCON CONNECTION
        // ---------------------------------------------------

        if (getRconStatus().state !== "connected") {

            throw new Error(
                "Cannot determine disconnected players because WebRCON is disconnected."
            );
        }


        // ---------------------------------------------------
        // LOAD SAVED PLAYER HISTORY
        // ---------------------------------------------------

        const history = loadPlayerHistory();


        // ---------------------------------------------------
        // RETRIEVE CURRENTLY CONNECTED PLAYERS
        // ---------------------------------------------------

        const connectedPlayers =
            await getConnectedRustPlayers();


        // Ensure the connection is still available after
        // retrieving the player list.

        if (getRconStatus().state !== "connected") {

            throw new Error(
                "WebRCON disconnected while retrieving player information."
            );
        }


        // ---------------------------------------------------
        // BUILD CONNECTED STEAM ID LOOKUP
        // ---------------------------------------------------

        const connectedSteamIDs = new Set(
            connectedPlayers.map(player => player.steamID)
        );


        // ---------------------------------------------------
        // EXCLUDE CURRENTLY CONNECTED PLAYERS
        // ---------------------------------------------------

        const disconnectedPlayers = history.filter(
            player =>
                !connectedSteamIDs.has(player.steamID)
        );


        // ---------------------------------------------------
        // SORT BY MOST RECENTLY SEEN
        // ---------------------------------------------------

        disconnectedPlayers.sort(
            (a, b) =>
                Date.parse(b.lastSeen) -
                Date.parse(a.lastSeen)
        );


        // ---------------------------------------------------
        // RETURN DISCONNECTED PLAYERS
        // ---------------------------------------------------

        return {
            success: true,
            players: disconnectedPlayers
        };


    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);


        console.warn(
            "[RSM Player Admin] Failed to retrieve disconnected players:",
            message
        );


        return {
            success: false,
            error: message
        };
    }
}

// -------------------------------------------------------
// CLEAR DISCONNECTED PLAYER HISTORY RESULT
// -------------------------------------------------------

export type ClearDisconnectedPlayersResult =
    | {
        success: true;
        removed: number;
        remaining: number;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// CLEAR DISCONNECTED PLAYER HISTORY
// -------------------------------------------------------
// Removes only records for players not currently connected.
//
// Does not modify:
// - Rust server files
// - Administrator permissions
// - Whitelist entries
// - Server bans
// -------------------------------------------------------

export async function clearDisconnectedPlayerHistory():
    Promise<ClearDisconnectedPlayersResult> {

    try {

        // ---------------------------------------------------
        // VERIFY WEBRCON CONNECTION
        // ---------------------------------------------------

        if (getRconStatus().state !== "connected") {

            throw new Error(
                "Cannot clear disconnected-player history while WebRCON is disconnected."
            );
        }


        // ---------------------------------------------------
        // RETRIEVE CURRENTLY CONNECTED PLAYERS
        // ---------------------------------------------------

        const connectedPlayers =
            await getConnectedRustPlayers();


        // ---------------------------------------------------
        // VERIFY CONNECTION AFTER REQUEST
        // ---------------------------------------------------

        if (getRconStatus().state !== "connected") {

            throw new Error(
                "WebRCON disconnected during player-history verification. No records were removed."
            );
        }


        // ---------------------------------------------------
        // BUILD CONNECTED PLAYER LOOKUP
        // ---------------------------------------------------

        const connectedSteamIDs = new Set(
            connectedPlayers.map(player => player.steamID)
        );


        // ---------------------------------------------------
        // LOAD LATEST SAVED HISTORY
        // ---------------------------------------------------

        const history = loadPlayerHistory();


        // ---------------------------------------------------
        // PRESERVE CONNECTED PLAYERS
        // ---------------------------------------------------

        const remainingRecords = history.filter(
            record =>
                connectedSteamIDs.has(record.steamID)
        );


        const removed =
            history.length - remainingRecords.length;


        // ---------------------------------------------------
        // NOTHING TO REMOVE
        // ---------------------------------------------------

        if (removed === 0) {

            return {
                success: true,
                removed: 0,
                remaining: history.length
            };
        }


        // ---------------------------------------------------
        // FINAL CONNECTION CHECK
        // ---------------------------------------------------

        if (getRconStatus().state !== "connected") {

            throw new Error(
                "WebRCON connection became unavailable. Player history was not modified."
            );
        }


        // ---------------------------------------------------
        // SAVE PRESERVED RECORDS
        // ---------------------------------------------------

        savePlayerHistory(remainingRecords);


        console.log(
            `[RSM Player Admin] Cleared ${removed} disconnected-player history records.`
        );


        return {
            success: true,
            removed,
            remaining: remainingRecords.length
        };


    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);


        console.error(
            "[RSM Player Admin] Failed to clear disconnected-player history:",
            message
        );


        return {
            success: false,
            error: message
        };
    }
}

// -------------------------------------------------------
// KICK PLAYER RESULT
// -------------------------------------------------------

export type KickServerPlayerResult =
    | {
        success: true;
        steamID: string;
        username: string;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// KICK OPERATION LOCK
// -------------------------------------------------------

let kickOperationInProgress = false;

// -------------------------------------------------------
// KICK CONNECTED PLAYER
// -------------------------------------------------------

export async function kickServerPlayer(
    steamID: string,
    reason: string
): Promise<KickServerPlayerResult> {

    if (kickOperationInProgress) {

        return {
            success: false,
            error: "Another kick operation is already in progress."
        };
    }

    kickOperationInProgress = true;

    try {

        // ---------------------------------------------------
        // VALIDATE INPUT
        // ---------------------------------------------------

        if (
            typeof steamID !== "string" ||
            !/^\d{17}$/.test(steamID)
        ) {
            throw new Error(
                "A valid 17-digit SteamID64 is required."
            );
        }

        if (typeof reason !== "string") {
            throw new Error(
                "A kick reason is required."
            );
        }

        const trimmedReason = reason.trim();

        if (!trimmedReason) {
            throw new Error(
                "Kick reason cannot be empty."
            );
        }

        if (trimmedReason.length > 500) {
            throw new Error(
                "Kick reason cannot exceed 500 characters."
            );
        }

        // Reject control characters that could interfere
        // with command execution.

        // Reject ASCII control characters without triggering
        // ESLint's no-control-regex rule.

        const containsControlCharacters = [...trimmedReason].some(
            character => {
                const code = character.charCodeAt(0);

                return code <= 31 || code === 127;
            }
        );

        if (containsControlCharacters) {
            throw new Error(
                "Kick reason contains unsupported characters."
            );
        }

        // ---------------------------------------------------
        // CONNECT TO RUST
        // ---------------------------------------------------

        await connectRcon();

        // ---------------------------------------------------
        // VERIFY PLAYER IS CONNECTED
        // ---------------------------------------------------

        const connectedPlayers =
            await getConnectedRustPlayers();

        const target = connectedPlayers.find(
            player => player.steamID === steamID
        );

        if (!target) {
            throw new Error(
                "This player is no longer connected."
            );
        }

        // ---------------------------------------------------
        // CONSTRUCT KICK COMMAND
        // ---------------------------------------------------

        const safeReason = trimmedReason
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"');

        const command =
            `kick ${steamID} "${safeReason}"`;

        // ---------------------------------------------------
        // EXECUTE KICK
        // ---------------------------------------------------

        const response = await sendRconCommand(
            command,
            { silent: true }
        );

        if (
            /\b(error|invalid|failed|unknown command)\b/i.test(
                response.Message
            )
        ) {
            throw new Error(
                `Rust rejected the kick: ${response.Message}`
            );
        }

        // ---------------------------------------------------
        // VERIFY PLAYER DISCONNECTED
        // ---------------------------------------------------

        const verification =
            await getConnectedRustPlayers();

        const stillConnected = verification.some(
            player => player.steamID === steamID
        );

        if (stillConnected) {
            throw new Error(
                "Rust still reports this player as connected."
            );
        }

        // ---------------------------------------------------
        // SUCCESS
        // ---------------------------------------------------

        console.log(
            `[RSM Player Admin] Kicked ${steamID}.`
        );

        return {
            success: true,
            steamID,
            username: target.username
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        console.error(
            "[RSM Player Admin] Failed to kick player:",
            message
        );

        return {
            success: false,
            error: message
        };

    } finally {

        kickOperationInProgress = false;
    }
}