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
        WhitelistUser: SettingsBridge<WhitelistSettings>;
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
        enable: true,
        kickReason: "",
        entries: [],
    };
}

export async function saveWhitelistUser(
    settings: WhitelistSettings
): Promise<SaveResult> {
    return window.WhitelistUser.save(settings);
}