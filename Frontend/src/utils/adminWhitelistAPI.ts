type adminWhitelistAPI = {
    AdminWhitelist: {
        load: () => Promise<CombinedAdminWhitelist | null>;
        save: (settings: CombinedAdminWhitelist) => Promise<{ success: boolean; error?: string }>;
    };
};

type CombinedAdminWhitelist = {
    admin: {
        entries: {
            steamID: string;
            username: string;
        }[];
    };

    whitelist: {
        enable: boolean;
        kickReason: string;

        entries: {
            steamID: string;
            username: string;
        }[];
    };
};

declare global {
    interface Window extends Partial<adminWhitelistAPI> {
        CombinedAdminWhitelist?: adminWhitelistAPI["AdminWhitelist"];
    }
}

function getCombinedAdminWhitelistBridge() {
    const bridge = window.CombinedAdminWhitelist;

    if (!bridge) {
        throw new Error(
            "CombinedAdminWhitelist API is not available. Ensure electron preload exposes window.CombinedAdminWhitelist."
        );
    }
    return bridge;
}


export async function loadCombinedAdminWhitelist(): Promise<CombinedAdminWhitelist> {
    const bridge = getCombinedAdminWhitelistBridge();
    const loaded = await bridge.load();
  return (
   loaded ?? {
    admin: {
        entries: [],
    },

    whitelist: {
        enable: true,
        kickReason: "",
        entries: [],
    }
}
);
}
export async function saveCombinedAdminWhitelist(settings: CombinedAdminWhitelist) {
    const bridge = getCombinedAdminWhitelistBridge();
    return bridge.save(settings);
}
