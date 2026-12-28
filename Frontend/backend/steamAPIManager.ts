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
// STEAM PLAYER BATCH RESULT
// -------------------------------------------------------


export type SteamPlayerBatchResult =
    | {
        success: true;

        // Successfully retrieved player information.
        players: SteamPlayerInformation[];

        // Requested SteamIDs without usable information.
        failedSteamIDs: string[];

        // Explanation when some players failed.
        error?: string;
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

// -------------------------------------------------------
// STEAM BATCH CONFIGURATION
// -------------------------------------------------------

const STEAM_BATCH_SIZE = 100;

// -------------------------------------------------------
// STEAM PLAYER INFORMATION CACHE
// -------------------------------------------------------


const steamPlayerCache = new Map<
    string,
    {
        data: SteamPlayerInformation;
        expiresAt: number;
    }
>();


// -------------------------------------------------------
// INVALIDATE STEAM PLAYER CACHE
// -------------------------------------------------------


export function invalidateSteamPlayerCache(): void {


    steamPlayerCache.clear();


    console.log(
        "[RSM Steam API] Player information cache invalidated."
    );


}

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


    // Validate SteamID64.

    if (
        typeof steamID !== "string" ||
        !/^\d{17}$/.test(steamID)
    ) {
        return {
            success: false,
            error: "A valid SteamID64 is required."
        };
    }


    // Return cached information when available.

    const cached = steamPlayerCache.get(steamID);


    if (cached && cached.expiresAt > Date.now()) {

        return {
            success: true,
            player: cached.data
        };

    }


    if (cached) {
        steamPlayerCache.delete(steamID);
    }


    // Otherwise retrieve fresh information.

    return fetchSteamPlayerInformation(steamID);


}

// -------------------------------------------------------
// AUTHENTICATED STEAM BATCH REQUEST
// -------------------------------------------------------

async function requestSteamPlayerBatch(
    endpoint: string,
    steamIDs: string[],
    steamKey: string
): Promise<unknown> {

    if (
        steamIDs.length === 0 ||
        steamIDs.length > STEAM_BATCH_SIZE
    ) {
        throw new Error(
            "Invalid Steam API batch size."
        );
    }

    const url = new URL(
        `${STEAM_API_BASE}${endpoint}`
    );

    url.searchParams.set(
        "steamids",
        steamIDs.join(",")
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
            "Steam API rate limit reached."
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
// VALIDATE STEAM BATCH RESPONSE
// -------------------------------------------------------

function extractSteamBatchPlayers(
    response: unknown,
    nested: boolean
): Record<string, unknown>[] {

    if (!isRecord(response)) {
        throw new Error(
            "Steam returned an invalid batch response."
        );
    }

    const container = nested
        ? response.response
        : response;

    if (!isRecord(container)) {
        throw new Error(
            "Steam returned an invalid batch container."
        );
    }

    if (!Array.isArray(container.players)) {
        throw new Error(
            "Steam batch response does not contain a player list."
        );
    }

    return container.players.filter(isRecord);

}

// -------------------------------------------------------
// FETCH STEAM PLAYER BATCH
// -------------------------------------------------------

async function fetchSteamPlayerBatch(
    steamIDs: string[]
): Promise<SteamPlayerInformation[]> {


    if (steamIDs.length === 0) {
        return [];
    }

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
    // REQUEST STEAM DATA
    // ---------------------------------------------------

    const [profileResponse, bansResponse] =
        await Promise.all([

            requestSteamPlayerBatch(
                "/ISteamUser/GetPlayerSummaries/v2/",
                steamIDs,
                steamKey
            ),

            requestSteamPlayerBatch(
                "/ISteamUser/GetPlayerBans/v1/",
                steamIDs,
                steamKey
            )

        ]);

    // ---------------------------------------------------
    // EXTRACT RESPONSE ARRAYS
    // ---------------------------------------------------

    const profiles = extractSteamBatchPlayers(
        profileResponse,
        true
    );

    const bans = extractSteamBatchPlayers(
        bansResponse,
        false
    );

    // ---------------------------------------------------
    // BUILD STEAM ID LOOKUPS
    // ---------------------------------------------------

    const profilesByID = new Map<
        string,
        Record<string, unknown>
    >();

    const bansByID = new Map<
        string,
        Record<string, unknown>
    >();

    const requestedIDs = new Set(steamIDs);

    for (const profile of profiles) {

        if (
            typeof profile.steamid === "string" &&
            requestedIDs.has(profile.steamid)
        ) {
            profilesByID.set(
                profile.steamid,
                profile
            );
        }

    }

    for (const ban of bans) {

        if (
            typeof ban.SteamId === "string" &&
            requestedIDs.has(ban.SteamId)
        ) {
            bansByID.set(
                ban.SteamId,
                ban
            );
        }

    }

    // ---------------------------------------------------
    // BUILD PLAYER INFORMATION
    // ---------------------------------------------------

    const results: SteamPlayerInformation[] = [];

    const fetchedAt = new Date().toISOString();

    for (const steamID of steamIDs) {

        const profile =
            profilesByID.get(steamID);

        const ban =
            bansByID.get(steamID);

        // Do not treat a missing ban record as a clean
        // player. Skip incomplete results for now.

        if (!ban) {
            continue;
        }

        const player: SteamPlayerInformation = {

            steamID,

            profile: {

                displayName: profile
                    ? readString(profile.personaname)
                    : null,

                avatarUrl: profile
                    ? readString(profile.avatarfull)
                    : null,

                profileUrl: profile
                    ? readString(profile.profileurl)
                    : null,

                visibility: profile
                    ? readNumber(
                        profile.communityvisibilitystate
                    )
                    : null,

                countryCode: profile
                    ? readString(profile.loccountrycode)
                    : null

            },

            bans: {

                communityBanned:
                    readBoolean(ban.CommunityBanned),

                vacBanned:
                    readBoolean(ban.VACBanned),

                vacBanCount:
                    readNumber(ban.NumberOfVACBans),

                gameBanCount:
                    readNumber(ban.NumberOfGameBans),

                daysSinceLastBan:
                    readNumber(ban.DaysSinceLastBan)

            },

            fetchedAt

        };

        // ------------------------------------------------
        // CACHE ONLY COMPLETE BAN INFORMATION
        // ------------------------------------------------

        const completeBanInformation =
            player.bans.communityBanned !== null &&
            player.bans.vacBanned !== null &&
            player.bans.vacBanCount !== null &&
            player.bans.gameBanCount !== null &&
            player.bans.daysSinceLastBan !== null;

        if (completeBanInformation) {

            steamPlayerCache.set(steamID, {

                data: player,

                expiresAt:
                    Date.now() + STEAM_CACHE_DURATION

            });

        }

        results.push(player);

    }

    return results;

}

// -------------------------------------------------------
// GET STEAM PLAYER INFORMATION IN BATCHES
// -------------------------------------------------------

export async function getSteamPlayersInformation(
    steamIDs: string[]
): Promise<SteamPlayerBatchResult> {


    // ---------------------------------------------------
    // VALIDATE INPUT
    // ---------------------------------------------------


    if (!Array.isArray(steamIDs)) {

        return {
            success: false,
            error: "A list of SteamIDs is required."
        };

    }


    const uniqueIDs = [...new Set(steamIDs)];


    if (
        uniqueIDs.some(
            id =>
                typeof id !== "string" ||
                !/^\d{17}$/.test(id)
        )
    ) {

        return {
            success: false,
            error:
                "The player list contains an invalid SteamID64."
        };

    }


    if (uniqueIDs.length === 0) {

        return {
            success: true,
            players: [],
            failedSteamIDs: []
        };

    }


    // ---------------------------------------------------
    // CHECK CACHE
    // ---------------------------------------------------


    const results = new Map<
        string,
        SteamPlayerInformation
    >();


    const missingIDs: string[] = [];


    for (const steamID of uniqueIDs) {

        const cached = steamPlayerCache.get(steamID);


        if (cached && cached.expiresAt > Date.now()) {

            results.set(steamID, cached.data);

        } else {

            if (cached) {
                steamPlayerCache.delete(steamID);
            }

            missingIDs.push(steamID);

        }

    }


    // ---------------------------------------------------
    // FETCH MISSING PLAYERS IN BATCHES
    // ---------------------------------------------------


    let batchError: string | null = null;


    for (
        let index = 0;
        index < missingIDs.length;
        index += STEAM_BATCH_SIZE
    ) {

        const batch = missingIDs.slice(
            index,
            index + STEAM_BATCH_SIZE
        );


        try {

            const players =
                await fetchSteamPlayerBatch(batch);


            for (const player of players) {

                results.set(
                    player.steamID,
                    player
                );

            }

        } catch (error) {

            batchError ??=
                error instanceof Error
                    ? error.message
                    : "Unable to retrieve Steam player information.";

        }

    }


    // ---------------------------------------------------
    // BUILD ORDERED RESULTS
    // ---------------------------------------------------


    const orderedPlayers = uniqueIDs
        .map(id => results.get(id))
        .filter(
            (player): player is SteamPlayerInformation =>
                player !== undefined
        );


    const failedSteamIDs = uniqueIDs.filter(
        id => !results.has(id)
    );


    // ---------------------------------------------------
    // HANDLE COMPLETE FAILURE
    // ---------------------------------------------------


    if (
        orderedPlayers.length === 0 &&
        failedSteamIDs.length > 0
    ) {

        return {
            success: false,
            error:
                batchError ??
                "Steam did not return usable information for any requested player."
        };

    }


    // ---------------------------------------------------
    // RETURN SUCCESSFUL OR PARTIAL RESULTS
    // ---------------------------------------------------


    return {
        success: true,
        players: orderedPlayers,
        failedSteamIDs,

        ...(failedSteamIDs.length > 0
            ? {
                error:
                    batchError ??
                    "Steam information was unavailable for some players."
            }
            : {})
    };


}