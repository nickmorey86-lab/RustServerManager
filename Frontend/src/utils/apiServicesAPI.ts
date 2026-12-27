export type ApiServicesSettings = {
    api: {
        steamKey: string;
        rustMapsKey: string;
        codeflingKey: string;
        umodLoggedIn: boolean;
    };
    rsmApi: {
        enabled: boolean;
        listenIp: string;
        port: string;
        apiKey: string;
        tlsEnabled: boolean;
        certFile: string;
        keyFile: string;
    };
    manager: {
        trayEnabled: boolean;
        trayTitle: string;
    };
};

// -------------------------------------------------------
// PUBLIC SETTINGS
// -------------------------------------------------------

export type PublicApiServicesSettings =
    Omit<ApiServicesSettings, "api"> & {

        api: ApiServicesSettings["api"] & {
            steamKeyConfigured: boolean;
        };

    };


// -------------------------------------------------------
// SECURE SAVE REQUEST
// -------------------------------------------------------

export type SaveApiServicesRequest = {

    settings: ApiServicesSettings;

    steamCredential:
    | { action: "keep" }
    | { action: "replace"; newKey: string }
    | { action: "remove" };

};

export async function loadApiServicesSettings():
    Promise<PublicApiServicesSettings> {

    return window.apiServices.load();

}

export async function saveApiServicesSettings(
    request: SaveApiServicesRequest
): Promise<{
    success: boolean;
    error?: string;
}> {

    return window.apiServices.save(request);

}
export async function openSteamKeyRegistration(): Promise<{
    success: boolean;
    error?: string;
}> {

    return window.apiServices.openSteamKeyPage();

}

// -------------------------------------------------------
// TEST STEAM WEB API CONNECTION
// -------------------------------------------------------

export async function testSteamApiKey(): Promise<{
    success: boolean;
    message: string;
}> {

    return window.apiServices.testSteamKey();

}

