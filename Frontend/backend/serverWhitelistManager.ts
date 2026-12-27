// Frontend/backend/serverWhitelistManager.ts

import {
    sendRconCommand,
    getRconStatus
} from "./serverRconManager";

import { addConsoleEntry } from "./serverConsoleManager";

// -------------------------------------------------------
// WHITELIST: KICK UNAUTHORISED PLAYER
// -------------------------------------------------------
// This function is not connected to automatic monitoring yet.
// It must only be called after a player has been verified
// as unauthorised against the current whitelist.
// -------------------------------------------------------

// -------------------------------------------------------
// WHITELIST: KICK UNAUTHORISED PLAYER
// -------------------------------------------------------

export async function kickUnauthorisedPlayer(
    steamID: string,
    loadSettings: () => ServerWhitelistSettings | null
): Promise<void> {

    // ---------------------------------------------------
    // VALIDATE STEAM ID
    // ---------------------------------------------------

    if (!isValidSteamID(steamID)) {
        throw new Error(
            "Cannot kick player: invalid SteamID64."
        );
    }

    // ---------------------------------------------------
    // VERIFY CURRENT CONFIGURATION
    // ---------------------------------------------------

    const settings = loadSettings();

    if (!settings || !settings.enable) {
        throw new Error(
            "Cannot kick player: whitelist is disabled."
        );
    }

    if (
        !Array.isArray(settings.entries) ||
        settings.entries.length === 0 ||
        !settings.kickReason?.trim()
    ) {
        throw new Error(
            "Cannot kick player: whitelist configuration is incomplete."
        );
    }

    // Validate every permitted SteamID before enforcement.
    for (const entry of settings.entries) {

        if (!isValidSteamID(entry?.steamID)) {
            throw new Error(
                "Cannot kick player: whitelist contains an invalid SteamID64."
            );
        }
    }

    // ---------------------------------------------------
    // CHECK WHETHER PLAYER IS NOW AUTHORISED
    // ---------------------------------------------------

    if (
        settings.entries.some(
            entry => entry.steamID === steamID
        )
    ) {
        throw new Error(
            "Cannot kick player: SteamID is authorised."
        );
    }

    // ---------------------------------------------------
    // VERIFY WEBRCON CONNECTION
    // ---------------------------------------------------

    if (getRconStatus().state !== "connected") {
        throw new Error(
            "Cannot kick player: WebRCON is disconnected."
        );
    }

    // ---------------------------------------------------
    // CONFIRM PLAYER IS STILL CONNECTED
    // ---------------------------------------------------

    const players = await getConnectedRustPlayers();

    if (!players.some(player => player.steamID === steamID)) {
        throw new Error(
            "Cannot kick player: player is no longer connected."
        );
    }

    // ---------------------------------------------------
    // RECHECK CONFIGURATION AFTER AWAIT
    // ---------------------------------------------------

    const latestSettings = loadSettings();

    if (
        !latestSettings ||
        JSON.stringify(latestSettings) !== JSON.stringify(settings)
    ) {
        throw new Error(
            "Cannot kick player: whitelist settings changed during verification."
        );
    }

    if (getRconStatus().state !== "connected") {
        throw new Error(
            "Cannot kick player: WebRCON disconnected during verification."
        );
    }

    // ---------------------------------------------------
    // BUILD KICK COMMAND
    // ---------------------------------------------------

    const escapedReason = settings.kickReason.trim()
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/[\r\n]+/g, " ");

    const command =
        `kick "${steamID}" "${escapedReason}"`;

    // ---------------------------------------------------
    // EXECUTE KICK
    // ---------------------------------------------------

    const response = await sendRconCommand(
        command,
        { silent: true }
    );

    addConsoleEntry(
        "system",
        `[Whitelist] Kick command submitted for ${steamID}. ` +
        `Server response: ${response.Message || "(empty)"}`
    );
}


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export interface ConnectedRustPlayer {
    steamID: string;
    username: string;
    connectedSeconds: number;
    entityId: number | null;
    ipAddress: string | null;
    ping: number | null;
    health: number | null;
}


// -------------------------------------------------------
// VALIDATE STEAM ID
// -------------------------------------------------------

function isValidSteamID(value: unknown): value is string {

    return (
        typeof value === "string" &&
        /^\d{17}$/.test(value)
    );
}


// -------------------------------------------------------
// LOAD CONNECTED PLAYERS
// -------------------------------------------------------

export async function getConnectedRustPlayers():
    Promise<ConnectedRustPlayer[]> {


    const status = getRconStatus();


    if (status.state !== "connected") {

        throw new Error(
            "Cannot retrieve players because WebRCON is disconnected."
        );
    }


    const response = await sendRconCommand(
        "playerlist",
        { silent: true }
    );


    let parsed: unknown;


    try {

        parsed = JSON.parse(response.Message);

    } catch {

        throw new Error(
            "Rust returned an invalid player list."
        );
    }


    if (!Array.isArray(parsed)) {

        throw new Error(
            "Rust returned an unexpected player list format."
        );
    }


    const players: ConnectedRustPlayer[] = [];


    for (const player of parsed) {

        if (
            typeof player !== "object" ||
            player === null ||
            !isValidSteamID(player.SteamID)
        ) {

            throw new Error(
                "Rust returned a player record without a valid SteamID64."
            );
        }


        players.push({

            // ---------------------------------------------------
            // PLAYER IDENTIFICATION
            // ---------------------------------------------------

            steamID: player.SteamID,

            username:
                typeof player.DisplayName === "string"
                    ? player.DisplayName
                    : "",

            // ---------------------------------------------------
            // CONNECTION INFORMATION
            // ---------------------------------------------------

            connectedSeconds:
                typeof player.ConnectedSeconds === "number" &&
                    Number.isFinite(player.ConnectedSeconds) &&
                    player.ConnectedSeconds >= 0
                    ? player.ConnectedSeconds
                    : 0,

            entityId:
                typeof player.EntityId === "number" &&
                    Number.isSafeInteger(player.EntityId)
                    ? player.EntityId
                    : null,

            // ---------------------------------------------------
            // NETWORK INFORMATION
            // ---------------------------------------------------

            ipAddress:
                typeof player.Address === "string" &&
                    player.Address.trim().length > 0
                    ? player.Address.trim()
                    : null,

            ping:
                typeof player.Ping === "number" &&
                    Number.isFinite(player.Ping) &&
                    player.Ping >= 0
                    ? player.Ping
                    : null,

            // ---------------------------------------------------
            // PLAYER HEALTH
            // ---------------------------------------------------

            health:
                typeof player.Health === "number" &&
                    Number.isFinite(player.Health) &&
                    player.Health >= 0
                    ? player.Health
                    : null

        });
    }


    return players;
}

// -------------------------------------------------------
// WHITELIST AUTHORISATION TYPES
// -------------------------------------------------------

export interface ServerWhitelistEntry {
    id: string;
    steamID: string;
    username: string;
}

export interface ServerWhitelistSettings {
    enable: boolean;
    kickReason: string;
    entries: ServerWhitelistEntry[];
}

export interface WhitelistPlayerResult extends ConnectedRustPlayer {
    authorised: boolean;
}

export interface WhitelistCheckResult {
    enabled: boolean;
    players: WhitelistPlayerResult[];
}


// -------------------------------------------------------
// CHECK CONNECTED PLAYERS AGAINST WHITELIST
// READ-ONLY: DOES NOT KICK PLAYERS
// -------------------------------------------------------

export async function checkConnectedPlayerWhitelist(
    settings: ServerWhitelistSettings
): Promise<WhitelistCheckResult> {

    const players = await getConnectedRustPlayers();

    // Whitelist disabled means no restrictions.
    if (!settings.enable) {

        return {
            enabled: false,
            players: players.map(player => ({
                ...player,
                authorised: true
            }))
        };
    }

    // Validate the saved whitelist before checking players.
    if (
        !Array.isArray(settings.entries) ||
        settings.entries.length === 0 ||
        !settings.kickReason?.trim()
    ) {

        throw new Error(
            "Whitelist is enabled but its configuration is incomplete."
        );
    }

    const permittedSteamIDs = new Set<string>();

    for (const entry of settings.entries) {

        if (!isValidSteamID(entry?.steamID)) {

            throw new Error(
                "Whitelist contains an invalid SteamID64."
            );
        }

        permittedSteamIDs.add(entry.steamID);
    }

    return {
        enabled: true,

        players: players.map(player => ({

            ...player,

            authorised: permittedSteamIDs.has(
                player.steamID
            )

        }))
    };
}

// -------------------------------------------------------
// WHITELIST MONITORING STATE
// -------------------------------------------------------

const WHITELIST_CHECK_INTERVAL = 5000;

const WHITELIST_ENFORCEMENT_ENABLED = true;

let whitelistMonitorTimer:
    ReturnType<typeof setInterval> | null = null;

let whitelistCheckInProgress = false;

let whitelistMonitorGeneration = 0;

const reportedUnauthorisedPlayers = new Set<string>();

const attemptedWhitelistKicks = new Set<string>();

// -------------------------------------------------------
// FAILED KICK RETRY TRACKING
// -------------------------------------------------------

const WHITELIST_KICK_RETRY_DELAY = 30000;

const whitelistKickRetryAt = new Map<string, number>();

// -------------------------------------------------------
// TRACK PLAYER CONNECTION SESSIONS
// -------------------------------------------------------

interface PlayerConnectionSnapshot {
    connectedSeconds: number;
    entityId: number | null;
}

const playerConnectionSnapshots =
    new Map<string, PlayerConnectionSnapshot>();


// -------------------------------------------------------
// MONITOR STATUS
// -------------------------------------------------------

export interface WhitelistMonitorStatus {
    running: boolean;
    checking: boolean;
    intervalMs: number;
}


export function getWhitelistMonitorStatus():
    WhitelistMonitorStatus {

    return {
        running: whitelistMonitorTimer !== null,
        checking: whitelistCheckInProgress,
        intervalMs: WHITELIST_CHECK_INTERVAL
    };
}

// -------------------------------------------------------
// CHECK WHITELIST AUTOMATICALLY
// READ-ONLY: NO KICK COMMANDS
// -------------------------------------------------------

async function runWhitelistMonitorCheck(
    loadSettings: () => ServerWhitelistSettings | null,
    generation: number
): Promise<void> {

    if (whitelistCheckInProgress) {
        return;
    }

    if (getRconStatus().state !== "connected") {

        reportedUnauthorisedPlayers.clear();

        return;
    }

    whitelistCheckInProgress = true;

    try {

        const settings = loadSettings();

        if (!settings || !settings.enable) {

            reportedUnauthorisedPlayers.clear();

            return;
        }

        const result =
            await checkConnectedPlayerWhitelist(settings);

        // Ignore results from a monitor that has been stopped.
        if (generation !== whitelistMonitorGeneration) {
            return;
        }

        // Settings may have changed while WebRCON was responding.
        const latestSettings = loadSettings();

        if (
            !latestSettings ||
            !latestSettings.enable ||
            JSON.stringify(latestSettings) !== JSON.stringify(settings) ||
            getRconStatus().state !== "connected"
        ) {

            reportedUnauthorisedPlayers.clear();

            return;
        }

        const currentlyUnauthorised = new Set<string>();

        // ---------------------------------------------------
        // DETECT PLAYER RECONNECTIONS
        // ---------------------------------------------------

        for (const player of result.players) {

            const previous = playerConnectionSnapshots.get(
                player.steamID
            );

            const connectionTimeReset =
                previous !== undefined &&
                player.connectedSeconds < previous.connectedSeconds;

            const entityChanged =
                previous !== undefined &&
                previous.entityId !== null &&
                player.entityId !== null &&
                previous.entityId !== player.entityId;

            if (connectionTimeReset || entityChanged) {

                // A new connection appears to have been detected.
                // Allow a fresh warning and kick attempt.

                reportedUnauthorisedPlayers.delete(
                    player.steamID
                );

                attemptedWhitelistKicks.delete(
                    player.steamID
                );

                whitelistKickRetryAt.delete(
                    player.steamID
                );

                console.log(
                    `[RSM Whitelist] New connection detected: ` +
                    `${player.username} (${player.steamID}).`
                );
            }

            playerConnectionSnapshots.set(
                player.steamID,
                {
                    connectedSeconds: player.connectedSeconds,
                    entityId: player.entityId
                }
            );
        }

        // ---------------------------------------------------
        // PROCESS UNAUTHORISED PLAYERS
        // ---------------------------------------------------

        for (const player of result.players) {

            if (player.authorised) {

                // The player is permitted.
                // Remove any previous enforcement tracking.

                reportedUnauthorisedPlayers.delete(player.steamID);
                attemptedWhitelistKicks.delete(player.steamID);
                whitelistKickRetryAt.delete(player.steamID);

                continue;
            }

            currentlyUnauthorised.add(player.steamID);

            // ---------------------------------------------------
            // REPORT UNAUTHORISED PLAYER ONCE
            // ---------------------------------------------------

            if (!reportedUnauthorisedPlayers.has(player.steamID)) {

                reportedUnauthorisedPlayers.add(player.steamID);

                if (!WHITELIST_ENFORCEMENT_ENABLED) {

                    addConsoleEntry(
                        "system",
                        `[Whitelist] Unauthorised player detected: ` +
                        `${player.username} (${player.steamID}). ` +
                        `Monitoring only. No kick issued.`
                    );
                }
            }

            // ---------------------------------------------------
            // READ-ONLY MODE
            // ---------------------------------------------------

            if (!WHITELIST_ENFORCEMENT_ENABLED) {
                continue;
            }

            // ---------------------------------------------------
            // PREVENT DUPLICATE SUCCESSFUL ATTEMPTS
            // ---------------------------------------------------

            if (attemptedWhitelistKicks.has(player.steamID)) {
                continue;
            }

            // ---------------------------------------------------
            // CHECK FAILED KICK COOLDOWN
            // ---------------------------------------------------

            const retryAt = whitelistKickRetryAt.get(
                player.steamID
            );

            if (
                retryAt !== undefined &&
                Date.now() < retryAt
            ) {
                continue;
            }

            // ---------------------------------------------------
            // ATTEMPT ENFORCEMENT
            // ---------------------------------------------------

            try {

                await kickUnauthorisedPlayer(
                    player.steamID,
                    loadSettings
                );

                // The command completed without throwing.
                // Do not repeatedly submit it for this session.

                attemptedWhitelistKicks.add(player.steamID);

                whitelistKickRetryAt.delete(player.steamID);

            } catch (error) {

                const message =
                    error instanceof Error
                        ? error.message
                        : String(error);

                console.warn(
                    "[RSM Whitelist] Kick attempt was not completed:",
                    message
                );

                // Do not mark this attempt as successful.
                attemptedWhitelistKicks.delete(player.steamID);

                // Apply a cooldown before another attempt.
                // The next attempt will repeat all safety checks.

                whitelistKickRetryAt.set(
                    player.steamID,
                    Date.now() + WHITELIST_KICK_RETRY_DELAY
                );

                addConsoleEntry(
                    "system",
                    `[Whitelist] Kick attempt could not be confirmed for ` +
                    `${player.username} (${player.steamID}): ${message}. ` +
                    `Retry eligible after 30 seconds if still unauthorised.`
                );
            }
        }

        // Allow a fresh warning if a player disconnects
        // and subsequently reconnects.
        for (const steamID of reportedUnauthorisedPlayers) {

            if (!currentlyUnauthorised.has(steamID)) {

                reportedUnauthorisedPlayers.delete(steamID);
            }
        }

        // Reset kick tracking when a player is no longer
        // present in the latest connected-player list.

        const connectedSteamIDs = new Set(
            result.players.map(player => player.steamID)
        );

        for (const steamID of attemptedWhitelistKicks) {

            if (!connectedSteamIDs.has(steamID)) {

                attemptedWhitelistKicks.delete(steamID);
            }
        }

        // Remove retry cooldowns for disconnected players.

        for (const steamID of whitelistKickRetryAt.keys()) {

            if (!connectedSteamIDs.has(steamID)) {

                whitelistKickRetryAt.delete(steamID);
            }
        }

        // Remove connection snapshots for players who have left.

        for (const steamID of playerConnectionSnapshots.keys()) {

            if (!connectedSteamIDs.has(steamID)) {

                playerConnectionSnapshots.delete(steamID);
            }
        }

    } catch (error) {

        console.warn(
            "[RSM Whitelist] Monitoring check failed:",
            error instanceof Error
                ? error.message
                : String(error)
        );

    } finally {

        whitelistCheckInProgress = false;
    }
}

// -------------------------------------------------------
// START WHITELIST MONITORING
// -------------------------------------------------------

export function startWhitelistMonitor(
    loadSettings: () => ServerWhitelistSettings | null
): void {

    if (whitelistMonitorTimer !== null) {
        return;
    }

    const generation = ++whitelistMonitorGeneration;

    reportedUnauthorisedPlayers.clear();
    attemptedWhitelistKicks.clear();
    whitelistKickRetryAt.clear();
    playerConnectionSnapshots.clear();



    whitelistMonitorTimer = setInterval(() => {

        void runWhitelistMonitorCheck(
            loadSettings,
            generation
        );

    }, WHITELIST_CHECK_INTERVAL);

    console.log(
        "[RSM Whitelist] Monitoring started (5-second interval)."
    );
}


// -------------------------------------------------------
// STOP WHITELIST MONITORING
// -------------------------------------------------------

export function stopWhitelistMonitor(): void {

    ++whitelistMonitorGeneration;

    if (whitelistMonitorTimer !== null) {

        clearInterval(whitelistMonitorTimer);

        whitelistMonitorTimer = null;
    }

    reportedUnauthorisedPlayers.clear();
    attemptedWhitelistKicks.clear();
    whitelistKickRetryAt.clear();
    playerConnectionSnapshots.clear();


    console.log(
        "[RSM Whitelist] Monitoring stopped."
    );
}