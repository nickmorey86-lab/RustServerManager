// Frontend/backend/steamAPIManager.ts

import {
    loadProtectedSteamKey
} from "./apiServicesManager";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export interface SteamApiTestResult {

    success: boolean;

    message: string;

}

// -------------------------------------------------------
// STEAM PLAYER INFORMATION
// -------------------------------------------------------

export interface SteamPlayerInformation {

    steamID: string;

    profile: {
        displayName: string | null;
        avatarUrl: string | null;
        profileUrl: string | null;
        visibility: number | null;
        countryCode: string | null;
    };

    bans: {
        communityBanned: boolean | null;
        vacBanned: boolean | null;
        vacBanCount: number | null;
        gameBanCount: number | null;
        daysSinceLastBan: number | null;
    };

    fetchedAt: string;
}


export type SteamPlayerInformationResult =
    | {
        success: true;
        player: SteamPlayerInformation;
    }
    | {
        success: false;
        error: string;
    };


// -------------------------------------------------------
// STEAM API CONFIGURATION
// -------------------------------------------------------

const STEAM_API_BASE =
    "https://api.steampowered.com";

// Public example SteamID used only for the connection test.
const TEST_STEAM_ID =
    "76561197960435530";

    // -------------------------------------------------------
// STEAM PLAYER INFORMATION CACHE
// -------------------------------------------------------

const STEAM_CACHE_DURATION = 15 * 60 * 1000;

const steamPlayerCache = new Map<
    string,
    {
        data: SteamPlayerInformation;
        expiresAt: number;
    }
>();


// Prevent duplicate requests for the same player.

const steamPlayerRequests = new Map<
    string,
    Promise<SteamPlayerInformationResult>
>();


// -------------------------------------------------------
// TEST STEAM WEB API CONNECTION
// -------------------------------------------------------

export async function testSteamApiConnection():
    Promise<SteamApiTestResult> {

    // ---------------------------------------------------
    // LOAD PROTECTED CREDENTIAL
    // ---------------------------------------------------

    let steamKey: string | null;

    try {

        steamKey = await loadProtectedSteamKey();

    } catch {

        return {
            success: false,
            message:
                "RSM could not access the protected Steam API key."
        };

    }

    if (!steamKey) {

        return {
            success: false,
            message:
                "No Steam Web API key is configured."
        };

    }

    // ---------------------------------------------------
    // PREPARE REQUEST
    // ---------------------------------------------------

    const endpoint =
        `${STEAM_API_BASE}/ISteamUser/GetPlayerBans/v1/`;

    const url = new URL(endpoint);

    url.searchParams.set(
        "steamids",
        TEST_STEAM_ID
    );

    // ---------------------------------------------------
    // CONTACT STEAM
    // ---------------------------------------------------

    try {

        const response = await fetch(url, {

            method: "GET",

            headers: {
                "x-webapi-key": steamKey,
                "Accept": "application/json"
            },

            signal: AbortSignal.timeout(10000)

        });

        // ------------------------------------------------
        // HANDLE AUTHENTICATION FAILURE
        // ------------------------------------------------

        if (
            response.status === 401 ||
            response.status === 403
        ) {

            return {
                success: false,
                message:
                    "Steam rejected the API request. " +
                    "Check that your API key is valid and authorised."
            };

        }

        // ------------------------------------------------
        // HANDLE RATE LIMITING
        // ------------------------------------------------

        if (response.status === 429) {

            return {
                success: false,
                message:
                    "Steam is temporarily limiting API requests. " +
                    "Please try again later."
            };

        }

        // ------------------------------------------------
        // HANDLE OTHER HTTP ERRORS
        // ------------------------------------------------

        if (!response.ok) {

            return {
                success: false,
                message:
                    `Steam API returned HTTP ${response.status}.`
            };

        }

        // ------------------------------------------------
        // VALIDATE RESPONSE
        // ------------------------------------------------

        const data: unknown = await response.json();

        if (
            typeof data !== "object" ||
            data === null ||
            !("players" in data) ||
            !Array.isArray(data.players)
        ) {

            return {
                success: false,
                message:
                    "Steam returned an unexpected API response."
            };

        }

        const validPlayer = data.players.some(
            (player: unknown) => {

                if (
                    typeof player !== "object" ||
                    player === null ||
                    !("SteamId" in player)
                ) {
                    return false;
                }

                return player.SteamId === TEST_STEAM_ID;

            }
        );

        if (!validPlayer) {

            return {
                success: false,
                message:
                    "Steam responded, but the expected test player " +
                    "was not found."
            };

        }

        // ------------------------------------------------
        // SUCCESS
        // ------------------------------------------------

        return {
            success: true,
            message:
                "Steam Web API connection successful. " +
                "Your configured API key was accepted."
        };

    } catch (error) {

        // ------------------------------------------------
        // HANDLE NETWORK ERRORS
        // ------------------------------------------------

        if (
            error instanceof Error &&
            error.name === "TimeoutError"
        ) {

            return {
                success: false,
                message:
                    "The Steam API request timed out."
            };

        }

        return {
            success: false,
            message:
                "Unable to contact Steam. " +
                "Check your internet connection and try again."
        };

    }

}

// -------------------------------------------------------
// VALIDATE OBJECT RESPONSE
// -------------------------------------------------------

function isRecord(
    value: unknown
): value is Record<string, unknown> {

    return (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value)
    );

}


// -------------------------------------------------------
// READ OPTIONAL RESPONSE VALUES
// -------------------------------------------------------

function readString(
    value: unknown
): string | null {

    return typeof value === "string"
        ? value
        : null;

}


function readNumber(
    value: unknown
): number | null {

    return (
        typeof value === "number" &&
        Number.isFinite(value)
    )
        ? value
        : null;

}


function readBoolean(
    value: unknown
): boolean | null {

    return typeof value === "boolean"
        ? value
        : null;

}

// -------------------------------------------------------
// AUTHENTICATED STEAM API REQUEST
// -------------------------------------------------------

async function requestSteamPlayerData(
    endpoint: string,
    steamID: string,
    steamKey: string
): Promise<unknown> {

    const url = new URL(
        `${STEAM_API_BASE}${endpoint}`
    );

    url.searchParams.set(
        "steamids",
        steamID
    );

    const response = await fetch(url, {

        method: "GET",

        headers: {
            "x-webapi-key": steamKey,
            "Accept": "application/json"
        },

        signal: AbortSignal.timeout(10000)

    });

    if (
        response.status === 401 ||
        response.status === 403
    ) {
        throw new Error(
            "Steam rejected the configured API key."
        );
    }

    if (response.status === 429) {
        throw new Error(
            "Steam API rate limit reached. Try again later."
        );
    }

    if (!response.ok) {
        throw new Error(
            `Steam API returned HTTP ${response.status}.`
        );
    }

    return response.json();

}

// -------------------------------------------------------
// RETRIEVE STEAM PLAYER INFORMATION
// -------------------------------------------------------

async function fetchSteamPlayerInformation(
    steamID: string
): Promise<SteamPlayerInformationResult> {

    try {

        // ---------------------------------------------------
        // LOAD PROTECTED STEAM KEY
        // ---------------------------------------------------

        const steamKey =
            await loadProtectedSteamKey();

        if (!steamKey) {
            throw new Error(
                "No Steam Web API key is configured."
            );
        }

        // ---------------------------------------------------
        // REQUEST PROFILE AND BAN INFORMATION
        // ---------------------------------------------------

        const [profileResponse, bansResponse] =
            await Promise.all([

                requestSteamPlayerData(
                    "/ISteamUser/GetPlayerSummaries/v2/",
                    steamID,
                    steamKey
                ),

                requestSteamPlayerData(
                    "/ISteamUser/GetPlayerBans/v1/",
                    steamID,
                    steamKey
                )

            ]);

        // ---------------------------------------------------
        // VALIDATE PROFILE RESPONSE
        // ---------------------------------------------------

        if (
            !isRecord(profileResponse) ||
            !isRecord(profileResponse.response) ||
            !Array.isArray(profileResponse.response.players)
        ) {
            throw new Error(
                "Steam returned an invalid player profile response."
            );
        }

        const profile = profileResponse.response.players.find(
            (item: unknown) =>
                isRecord(item) &&
                item.steamid === steamID
        );

        // ---------------------------------------------------
        // VALIDATE BAN RESPONSE
        // ---------------------------------------------------

        if (
            !isRecord(bansResponse) ||
            !Array.isArray(bansResponse.players)
        ) {
            throw new Error(
                "Steam returned an invalid player ban response."
            );
        }

        const bans = bansResponse.players.find(
            (item: unknown) =>
                isRecord(item) &&
                item.SteamId === steamID
        );

        // ---------------------------------------------------
        // BUILD PLAYER INFORMATION
        // ---------------------------------------------------

        const player: SteamPlayerInformation = {

            steamID,

            profile: {

                displayName: isRecord(profile)
                    ? readString(profile.personaname)
                    : null,

                avatarUrl: isRecord(profile)
                    ? readString(profile.avatarfull)
                    : null,

                profileUrl: isRecord(profile)
                    ? readString(profile.profileurl)
                    : null,

                visibility: isRecord(profile)
                    ? readNumber(profile.communityvisibilitystate)
                    : null,

                countryCode: isRecord(profile)
                    ? readString(profile.loccountrycode)
                    : null

            },

            bans: {

                communityBanned: isRecord(bans)
                    ? readBoolean(bans.CommunityBanned)
                    : null,

                vacBanned: isRecord(bans)
                    ? readBoolean(bans.VACBanned)
                    : null,

                vacBanCount: isRecord(bans)
                    ? readNumber(bans.NumberOfVACBans)
                    : null,

                gameBanCount: isRecord(bans)
                    ? readNumber(bans.NumberOfGameBans)
                    : null,

                daysSinceLastBan: isRecord(bans)
                    ? readNumber(bans.DaysSinceLastBan)
                    : null

            },

            fetchedAt: new Date().toISOString()

        };

        // ---------------------------------------------------
        // CACHE SUCCESSFUL RESULT
        // ---------------------------------------------------

        steamPlayerCache.set(steamID, {

            data: player,

            expiresAt:
                Date.now() + STEAM_CACHE_DURATION

        });

        return {
            success: true,
            player
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve Steam player information."
        };

    }

}

// -------------------------------------------------------
// GET STEAM PLAYER INFORMATION
// -------------------------------------------------------

export async function getSteamPlayerInformation(
    steamID: string
): Promise<SteamPlayerInformationResult> {

    // ---------------------------------------------------
    // VALIDATE STEAM ID
    // ---------------------------------------------------

    if (
        typeof steamID !== "string" ||
        !/^\d{17}$/.test(steamID)
    ) {
        return {
            success: false,
            error: "A valid SteamID64 is required."
        };
    }

    // ---------------------------------------------------
    // CHECK CACHE
    // ---------------------------------------------------

    const cached =
        steamPlayerCache.get(steamID);

    if (
        cached &&
        cached.expiresAt > Date.now()
    ) {
        return {
            success: true,
            player: cached.data
        };
    }

    if (cached) {
        steamPlayerCache.delete(steamID);
    }

    // ---------------------------------------------------
    // CHECK EXISTING REQUEST
    // ---------------------------------------------------

    const existingRequest =
        steamPlayerRequests.get(steamID);

    if (existingRequest) {
        return existingRequest;
    }

    // ---------------------------------------------------
    // START REQUEST
    // ---------------------------------------------------

    const request =
        fetchSteamPlayerInformation(steamID);

    steamPlayerRequests.set(
        steamID,
        request
    );

    try {

        return await request;

    } finally {

        steamPlayerRequests.delete(steamID);

    }

}