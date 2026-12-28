// Frontend/src/utils/playerAdminAPI.ts

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export interface ConnectedPlayer {
    steamID: string;
    username: string;
    connectedSeconds: number;
    entityId: number | null;
    ipAddress: string | null;
    ping: number | null;
    health: number | null;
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


// -------------------------------------------------------
// STEAM PLAYER INFORMATION RESULT
// -------------------------------------------------------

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
        players: SteamPlayerInformation[];
        failedSteamIDs: string[];
        error?: string;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// PLAYER HISTORY RECORD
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
// CONNECTED PLAYERS RESULT
// -------------------------------------------------------

export type ConnectedPlayersResult =
    | {
        success: true;
        players: ConnectedPlayer[];
    }
    | {
        success: false;
        error: string;
    };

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
// SERVER BAN TYPES
// -------------------------------------------------------

export interface ServerBan {
    steamID: string;
    username: string;
    reason: string;

    banType: "permanent" | "temporary";

    expiresAt: number | null;
}


// -------------------------------------------------------
// SERVER BANS RESULT
// -------------------------------------------------------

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
// KICK SERVER PLAYER RESULT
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
// ELECTRON BRIDGE
// -------------------------------------------------------

declare global {

    interface Window {

        playerAdmin: {

            getConnectedPlayers:
            () => Promise<ConnectedPlayersResult>;

            getDisconnectedPlayers:
            () => Promise<DisconnectedPlayersResult>;

            clearDisconnectedPlayers:
            () => Promise<ClearDisconnectedPlayersResult>;

            getSteamInformation:
            (steamID: string) =>
                Promise<SteamPlayerInformationResult>;

            getSteamInformationBatch:
            (steamIDs: string[]) =>
                Promise<SteamPlayerBatchResult>;

            openSteamProfile:
            (profileUrl: string) =>
                Promise<{
                    success: boolean;
                    error?: string;
                }>;

            getBannedPlayers:
            () => Promise<ServerBansResult>;

            addBan:
            (request: AddServerBanRequest) =>
                Promise<AddServerBanResult>;

            removeBan:
            (steamID: string) =>
                Promise<RemoveServerBanResult>;

            kickPlayer:
            (
                steamID: string,
                reason: string
            ) => Promise<KickServerPlayerResult>;

        };
    }
}


// -------------------------------------------------------
// LOAD CONNECTED PLAYERS
// -------------------------------------------------------

export async function loadConnectedPlayers():
    Promise<ConnectedPlayersResult> {

    return window.playerAdmin.getConnectedPlayers();
}

// -------------------------------------------------------
// LOAD DISCONNECTED PLAYERS
// -------------------------------------------------------

export async function loadDisconnectedPlayers():
    Promise<DisconnectedPlayersResult> {

    return window.playerAdmin.getDisconnectedPlayers();
}

// -------------------------------------------------------
// CLEAR DISCONNECTED PLAYER HISTORY
// -------------------------------------------------------

export async function clearDisconnectedPlayers():
    Promise<ClearDisconnectedPlayersResult> {

    return window.playerAdmin.clearDisconnectedPlayers();
}

// -------------------------------------------------------
// LOAD BANNED PLAYERS
// -------------------------------------------------------

export async function loadBannedPlayers():
    Promise<ServerBansResult> {

    return window.playerAdmin.getBannedPlayers();
}

// -------------------------------------------------------
// ADD SERVER BAN
// -------------------------------------------------------

export async function addBan(
    request: AddServerBanRequest
): Promise<AddServerBanResult> {

    return window.playerAdmin.addBan(request);
}

// -------------------------------------------------------
// REMOVE SERVER BAN
// -------------------------------------------------------

export async function removeBan(
    steamID: string
): Promise<RemoveServerBanResult> {

    return window.playerAdmin.removeBan(steamID);
}

// -------------------------------------------------------
// KICK CONNECTED PLAYER
// -------------------------------------------------------

export async function kickPlayer(
    steamID: string,
    reason: string
): Promise<KickServerPlayerResult> {

    return window.playerAdmin.kickPlayer(
        steamID,
        reason
    );
}

// -------------------------------------------------------
// LOAD STEAM PLAYER INFORMATION
// -------------------------------------------------------

export async function loadSteamPlayerInformation(
    steamID: string
): Promise<SteamPlayerInformationResult> {

    return window.playerAdmin.getSteamInformation(
        steamID
    );

}

// -------------------------------------------------------
// OPEN STEAM PLAYER PROFILE
// -------------------------------------------------------

export async function openSteamPlayerProfile(
    profileUrl: string
): Promise<{
    success: boolean;
    error?: string;
}> {

    return window.playerAdmin.openSteamProfile(
        profileUrl
    );

}

// -------------------------------------------------------
// LOAD STEAM PLAYER INFORMATION IN BATCHES
// -------------------------------------------------------

export async function loadSteamPlayersInformation(
    steamIDs: string[]
): Promise<SteamPlayerBatchResult> {

    return window.playerAdmin.getSteamInformationBatch(
        steamIDs
    );

}