import type {
    AdminUser,
    AdminSettings
} from "../pages/settings/settingsTabs/adminWhitelist/adminWhitelistModal/adminType";

import type {
    WhitelistSettings
} from "../pages/settings/settingsTabs/adminWhitelist/adminWhitelistModal/whitelistType";

type SaveResult = {
    success: boolean;
    error?: string;
};


type SettingsBridge<T> = {
    load: () => Promise<T | null>;
    save: (settings: T) => Promise<SaveResult>;
};

// -------------------------------------------------------
// WHITELIST PLAYER DETECTION
// -------------------------------------------------------

export interface ConnectedRustPlayer {
    steamID: string;
    username: string;
    connectedSeconds: number;
}


export type ConnectedPlayersResult =
    | {
        success: true;
        players: ConnectedRustPlayer[];
    }
    | {
        success: false;
        error: string;
    };


export interface WhitelistPlayerCheck extends ConnectedRustPlayer {
    authorised: boolean;
}

export type WhitelistCheckResponse =
    | {
        success: true;
        result: {
            enabled: boolean;
            players: WhitelistPlayerCheck[];
        };
    }
    | {
        success: false;
        error: string;
    };

type WhitelistBridge =
    SettingsBridge<WhitelistSettings> & {

        connectedPlayers:
            () => Promise<ConnectedPlayersResult>;

        checkPlayers:
            () => Promise<WhitelistCheckResponse>;

    };


// -------------------------------------------------------
// ADMIN OPERATION RESULT
// -------------------------------------------------------

export type AdminOperationResult =
    | {
        success: true;
        settings: AdminSettings;
    }
    | {
        success: false;
        error: string;
        recoveryRequired?: boolean;
    };


// -------------------------------------------------------
// ADMIN BRIDGE
// -------------------------------------------------------

type AdminBridge = {

    load: () => Promise<AdminSettings | null>;

    add: (
        user: AdminUser,
        revision: string
    ) => Promise<AdminOperationResult>;

    update: (
        originalSteamID: string,
        user: AdminUser,
        revision: string
    ) => Promise<AdminOperationResult>;

    remove: (
        steamID: string,
        revision: string
    ) => Promise<AdminOperationResult>;
};


declare global {
    interface Window {
        AdminUser: AdminBridge;
        WhitelistUser: WhitelistBridge;
    }
}

// -------------------------------------------------------
// Admin
// -------------------------------------------------------

export async function loadAdminUser(): Promise<AdminSettings> {

    const loaded = await window.AdminUser.load();

    return loaded ?? {
        entries: [],
        revision: ""
    };
}


// -------------------------------------------------------
// ADD ADMINISTRATOR
// -------------------------------------------------------

export async function addAdminUser(
    user: AdminUser,
    revision: string
): Promise<AdminOperationResult> {

    return window.AdminUser.add(
        user,
        revision
    );
}


// -------------------------------------------------------
// UPDATE ADMINISTRATOR
// -------------------------------------------------------

export async function updateAdminUser(
    originalSteamID: string,
    user: AdminUser,
    revision: string
): Promise<AdminOperationResult> {

    return window.AdminUser.update(
        originalSteamID,
        user,
        revision
    );
}


// -------------------------------------------------------
// REMOVE ADMINISTRATOR
// -------------------------------------------------------

export async function removeAdminUser(
    steamID: string,
    revision: string
): Promise<AdminOperationResult> {

    return window.AdminUser.remove(
        steamID,
        revision
    );
}

// -------------------------------------------------------
// Whitelist
// -------------------------------------------------------

export async function loadWhitelistUser(): Promise<WhitelistSettings> {
    const loaded = await window.WhitelistUser.load();

    return loaded ?? {
        enable: false,
        kickReason: "",
        entries: [],
    };
}

export async function saveWhitelistUser(
    settings: WhitelistSettings
): Promise<SaveResult> {
    return window.WhitelistUser.save(settings);
}

// -------------------------------------------------------
// GET CONNECTED RUST PLAYERS
// -------------------------------------------------------

export async function loadConnectedRustPlayers():
    Promise<ConnectedPlayersResult> {

    return window.WhitelistUser.connectedPlayers();
}

// -------------------------------------------------------
// CHECK CONNECTED PLAYER AUTHORISATION
// -------------------------------------------------------

export async function checkWhitelistPlayers():
    Promise<WhitelistCheckResponse> {

    return window.WhitelistUser.checkPlayers();
}