import type {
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

declare global {
    interface Window {
        AdminUser: SettingsBridge<AdminSettings>;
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
    };
}

export async function saveAdminUser(
    settings: AdminSettings
): Promise<SaveResult> {
    return window.AdminUser.save(settings);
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