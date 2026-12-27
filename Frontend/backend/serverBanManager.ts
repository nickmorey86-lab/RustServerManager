// Frontend/backend/serverBanManager.ts

import {
    connectRcon,
    sendRconCommand
} from "./serverRconManager";


// -------------------------------------------------------
// ADD SERVER BAN TYPES
// -------------------------------------------------------

export type BanDurationUnit =
    | "seconds"
    | "minutes"
    | "hours"
    | "days"
    | "weeks"
    | "months"
    | "years";


export interface AddServerBanRequest {

    steamID: string;

    username: string;

    reason: string;

    banType: "permanent" | "temporary";

    duration?: number;

    durationUnit?: BanDurationUnit;
}


export type AddServerBanResult =
    | {
        success: true;
        ban: ServerBan;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// REMOVE SERVER BAN RESULT
// -------------------------------------------------------

export type RemoveServerBanResult =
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
// TYPES
// -------------------------------------------------------

export interface ServerBan {
    steamID: string;
    username: string;
    reason: string;

    banType: "permanent" | "temporary";

    // Unix timestamp in seconds.
    // Null indicates a permanent ban.
    expiresAt: number | null;
}


export type ServerBansResult =
    | {
        success: true;
        bans: ServerBan[];
    }
    | {
        success: false;
        error: string;
    };



    // -------------------------------------------------------
// BAN MODIFICATION LOCK
// -------------------------------------------------------

let banModificationInProgress = false;


// -------------------------------------------------------
// RAW RUST BAN ENTRY
// -------------------------------------------------------

interface RawRustBan {
    steamid: string;
    group: string;
    username: string;
    notes: string;
    expiry: number;
}


// -------------------------------------------------------
// PARSE RUST BAN RESPONSE
// -------------------------------------------------------

function parseBanResponse(
    message: string
): ServerBan[] {

    // Rust returns SteamID64 as an unquoted JSON number.
    // Quote the value before JSON.parse() to prevent
    // JavaScript precision loss.

    const safeJson = message.replace(
        /("steamid"\s*:\s*)(\d{17})(?=\s*[,}])/g,
        '$1"$2"'
    );

    const parsed: unknown = JSON.parse(safeJson);

    if (!Array.isArray(parsed)) {
        throw new Error(
            "Rust returned an invalid ban list."
        );
    }

    const bans: ServerBan[] = [];

    const steamIDs = new Set<string>();

    for (const value of parsed) {

        if (
            typeof value !== "object" ||
            value === null
        ) {
            throw new Error(
                "Rust returned an invalid ban record."
            );
        }

        const record = value as Partial<RawRustBan>;

        if (
            typeof record.steamid !== "string" ||
            !/^\d{17}$/.test(record.steamid) ||

            typeof record.username !== "string" ||
            typeof record.notes !== "string" ||

            typeof record.expiry !== "number" ||
            !Number.isFinite(record.expiry) ||

            record.group !== "Banned"
        ) {
            throw new Error(
                "Rust returned an incomplete ban record."
            );
        }

        if (steamIDs.has(record.steamid)) {
            throw new Error(
                "Rust returned duplicate banned SteamIDs."
            );
        }

        steamIDs.add(record.steamid);

        const permanent = record.expiry === -1;

        if (
            !permanent &&
            record.expiry <= 0
        ) {
            throw new Error(
                "Rust returned an invalid ban expiration."
            );
        }

        bans.push({
            steamID: record.steamid,
            username: record.username,
            reason: record.notes,

            banType: permanent
                ? "permanent"
                : "temporary",

            expiresAt: permanent
                ? null
                : record.expiry
        });
    }

    // Most recently expiring temporary bans first,
    // with permanent bans afterwards.

    bans.sort((a, b) => {

        if (a.expiresAt === null) return 1;
        if (b.expiresAt === null) return -1;

        return b.expiresAt - a.expiresAt;
    });

    return bans;
}


// -------------------------------------------------------
// LOAD ACTIVE SERVER BANS
// -------------------------------------------------------

export async function loadServerBans():
    Promise<ServerBansResult> {

    try {

        await connectRcon();

        const response = await sendRconCommand(
            "bans",
            { silent: true }
        );

        const bans = parseBanResponse(
            response.Message
        );

        return {
            success: true,
            bans
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        console.warn(
            "[RSM Player Admin] Failed to load server bans:",
            message
        );

        return {
            success: false,
            error: message
        };
    }
}

// -------------------------------------------------------
// CONVERT BAN DURATION TO RUST FORMAT
// -------------------------------------------------------

function formatBanDuration(
    duration: number,
    unit: BanDurationUnit
): string {

    if (
        !Number.isSafeInteger(duration) ||
        duration <= 0
    ) {
        throw new Error(
            "Ban duration must be a positive whole number."
        );
    }

    const units: Record<BanDurationUnit, string> = {

        seconds: "s",

        minutes: "m",

        hours: "h",

        days: "d",

        weeks: "w",

        months: "M",

        years: "Y"
    };

    const suffix = units[unit];

    if (!suffix) {
        throw new Error(
            "Invalid ban duration unit."
        );
    }

    return `${duration}${suffix}`;
}

// -------------------------------------------------------
// ESCAPE RUST COMMAND ARGUMENT
// -------------------------------------------------------

function escapeBanArgument(value: string): string {

    return value
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/[\r\n\t]+/g, " ");
}

// -------------------------------------------------------
// ADD SERVER BAN
// -------------------------------------------------------

export async function addServerBan(
    request: AddServerBanRequest
): Promise<AddServerBanResult> {

    // ---------------------------------------------------
    // PREVENT OVERLAPPING MODIFICATIONS
    // ---------------------------------------------------

    if (banModificationInProgress) {

        return {
            success: false,
            error: "Another ban operation is already in progress."
        };
    }

    banModificationInProgress = true;

    try {

        // ---------------------------------------------------
        // VALIDATE REQUEST
        // ---------------------------------------------------

        if (
            !request ||
            typeof request !== "object"
        ) {
            throw new Error(
                "Invalid ban request."
            );
        }

        const steamID = request.steamID;

        if (
            typeof steamID !== "string" ||
            !/^\d{17}$/.test(steamID)
        ) {
            throw new Error(
                "A valid 17-digit SteamID64 is required."
            );
        }

        if (typeof request.username !== "string") {
            throw new Error(
                "A username is required."
            );
        }

        if (typeof request.reason !== "string") {
            throw new Error(
                "A ban reason is required."
            );
        }

        const username = request.username.trim();

        const reason = request.reason.trim();

        if (!username) {
            throw new Error(
                "Player username cannot be empty."
            );
        }

        if (!reason) {
            throw new Error(
                "Ban reason cannot be empty."
            );
        }

        if (
            username.length > 128 ||
            reason.length > 500
        ) {
            throw new Error(
                "Username or ban reason exceeds the allowed length."
            );
        }

        if (
            request.banType !== "permanent" &&
            request.banType !== "temporary"
        ) {
            throw new Error(
                "Invalid ban type."
            );
        }

        // ---------------------------------------------------
        // VALIDATE DURATION
        // ---------------------------------------------------

        let durationArgument = "";

        if (request.banType === "temporary") {

            if (
                request.duration === undefined ||
                request.durationUnit === undefined
            ) {
                throw new Error(
                    "Temporary bans require a duration and time unit."
                );
            }

            durationArgument = formatBanDuration(
                request.duration,
                request.durationUnit
            );
        }

        // ---------------------------------------------------
        // CONNECT TO RUST
        // ---------------------------------------------------

        await connectRcon();

        // ---------------------------------------------------
        // CHECK EXISTING BANS
        // ---------------------------------------------------

        const existingResult = await loadServerBans();

        if (!existingResult.success) {
            throw new Error(existingResult.error);
        }

        const alreadyBanned = existingResult.bans.some(
            ban => ban.steamID === steamID
        );

        if (alreadyBanned) {
            throw new Error(
                "This SteamID64 is already banned."
            );
        }

        // ---------------------------------------------------
        // CONSTRUCT NATIVE BAN COMMAND
        // ---------------------------------------------------

        const safeUsername =
            escapeBanArgument(username);

        const safeReason =
            escapeBanArgument(reason);

        const command = [
            "banid",
            steamID,
            `"${safeUsername}"`,
            `"${safeReason}"`,
            durationArgument
        ].filter(Boolean).join(" ");

        // ---------------------------------------------------
        // EXECUTE BAN
        // ---------------------------------------------------

        const response = await sendRconCommand(
            command,
            { silent: true }
        );

        // Rust may report command-level failures as
        // ordinary text rather than WebRCON error types.

        if (
            /\b(error|invalid|failed|unknown command)\b/i.test(
                response.Message
            )
        ) {
            throw new Error(
                `Rust rejected the ban: ${response.Message}`
            );
        }

        // ---------------------------------------------------
        // VERIFY BAN WAS CREATED
        // ---------------------------------------------------

        const verification = await loadServerBans();

        if (!verification.success) {
            throw new Error(
                `Ban command was sent, but verification failed: ${verification.error}`
            );
        }

        const createdBan = verification.bans.find(
            ban => ban.steamID === steamID
        );

        if (!createdBan) {
            throw new Error(
                "Rust did not confirm that the player was banned."
            );
        }

        if (createdBan.banType !== request.banType) {
            throw new Error(
                "Rust created a ban with an unexpected ban type."
            );
        }

        // ---------------------------------------------------
        // PERSIST BAN TO SERVER CONFIGURATION
        // ---------------------------------------------------

        await sendRconCommand(
            "server.writecfg",
            { silent: true }
        );

        // ---------------------------------------------------
        // FINAL VERIFICATION
        // ---------------------------------------------------

        const finalResult = await loadServerBans();

        if (!finalResult.success) {
            throw new Error(
                `Ban was saved, but final verification failed: ${finalResult.error}`
            );
        }

        const savedBan = finalResult.bans.find(
            ban => ban.steamID === steamID
        );

        if (!savedBan) {
            throw new Error(
                "The ban could not be confirmed after saving."
            );
        }

        // ---------------------------------------------------
        // SUCCESS
        // ---------------------------------------------------

        console.log(
            `[RSM Player Admin] Ban created for ${steamID}.`
        );

        return {
            success: true,
            ban: savedBan
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        console.error(
            "[RSM Player Admin] Failed to add server ban:",
            message
        );

        return {
            success: false,
            error: message
        };

    } finally {

        banModificationInProgress = false;
    }
}

// -------------------------------------------------------
// REMOVE SERVER BAN
// -------------------------------------------------------

export async function removeServerBan(
    steamID: string
): Promise<RemoveServerBanResult> {

    // ---------------------------------------------------
    // PREVENT OVERLAPPING BAN MODIFICATIONS
    // ---------------------------------------------------

    if (banModificationInProgress) {

        return {
            success: false,
            error: "Another ban operation is already in progress."
        };
    }

    banModificationInProgress = true;

    try {

        // ---------------------------------------------------
        // VALIDATE STEAM ID
        // ---------------------------------------------------

        if (
            typeof steamID !== "string" ||
            !/^\d{17}$/.test(steamID)
        ) {
            throw new Error(
                "A valid 17-digit SteamID64 is required."
            );
        }

        // ---------------------------------------------------
        // CONNECT TO RUST
        // ---------------------------------------------------

        await connectRcon();

        // ---------------------------------------------------
        // VERIFY BAN EXISTS
        // ---------------------------------------------------

        const existingResult = await loadServerBans();

        if (!existingResult.success) {

            throw new Error(
                existingResult.error
            );
        }

        const existingBan = existingResult.bans.find(
            ban => ban.steamID === steamID
        );

        if (!existingBan) {

            throw new Error(
                "This player is no longer banned. Refresh the ban list."
            );
        }

        // ---------------------------------------------------
        // EXECUTE NATIVE UNBAN COMMAND
        // ---------------------------------------------------

        const response = await sendRconCommand(
            `unban ${steamID}`,
            { silent: true }
        );

        // Rust may return command failures as
        // ordinary text rather than WebRCON errors.

        if (
            /\b(error|invalid|failed|unknown command)\b/i.test(
                response.Message
            )
        ) {

            throw new Error(
                `Rust rejected the unban: ${response.Message}`
            );
        }

        // ---------------------------------------------------
        // VERIFY PLAYER IS NO LONGER BANNED
        // ---------------------------------------------------

        const verification = await loadServerBans();

        if (!verification.success) {

            throw new Error(
                `Unban command was sent, but verification failed: ${verification.error}`
            );
        }

        const stillBanned = verification.bans.some(
            ban => ban.steamID === steamID
        );

        if (stillBanned) {

            throw new Error(
                "Rust still reports this player as banned."
            );
        }

        // ---------------------------------------------------
        // PERSIST BAN REMOVAL
        // ---------------------------------------------------

        await sendRconCommand(
            "server.writecfg",
            { silent: true }
        );

        // ---------------------------------------------------
        // FINAL VERIFICATION
        // ---------------------------------------------------

        const finalResult = await loadServerBans();

        if (!finalResult.success) {

            throw new Error(
                `Unban was saved, but final verification failed: ${finalResult.error}`
            );
        }

        const remainsBanned = finalResult.bans.some(
            ban => ban.steamID === steamID
        );

        if (remainsBanned) {

            throw new Error(
                "Rust still reports the player as banned after saving."
            );
        }

        // ---------------------------------------------------
        // SUCCESS
        // ---------------------------------------------------

        console.log(
            `[RSM Player Admin] Removed ban for ${steamID}.`
        );

        return {
            success: true,
            steamID,
            username: existingBan.username
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        console.error(
            "[RSM Player Admin] Failed to remove server ban:",
            message
        );

        return {
            success: false,
            error: message
        };

    } finally {

        banModificationInProgress = false;
    }
}