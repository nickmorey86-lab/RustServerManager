// global.d.ts
import type { ThemeDefinition } from "./pages/settings/settingsTabs/themes/themeTypes";
import type { Buffer } from "buffer";


export { };

// -------------------------------------------------------
// SERVER INSTALLATION TYPES
// -------------------------------------------------------

interface InstallationStatus {
    configured: boolean;
    workspacePath: string;
    serverName: string;
    steamCMDPath: string;
    rustServersPath: string;
    serverPath: string;
    userPreferencesPath: string;
    workspaceExists: boolean;
    steamCMDPresent: boolean;
    steamCMDInstalled: boolean;
    rustInstalled: boolean;
}

type InstallationSaveResult =
    | {
        success: true;
        status: InstallationStatus;
    }
    | {
        success: false;
        error: string;
    };

declare global {
    interface Window {
        servers: {
            start(id: number): Promise<void>;
            stop(id: number): Promise<void>;
            restart(id: number): Promise<void>;
        };

        themeAPI: {
            save: (theme: ThemeDefinition) => Promise<boolean>;
            saveIcon: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            saveLogo: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            saveFont: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            loadAll: () => Promise<ThemeDefinition[]>;
            getFonts: () => Promise<string[]>;
            loadThemeId: () => string | null;
            saveThemeId: (id: string) => void;
        };
        serverInstaller: {

            getStatus: () =>
                Promise<InstallationStatus>;

            selectDirectory: () =>
                Promise<string | null>;

            saveDirectory: (
                workspacePath: string,
                serverName: string
            ) => Promise<InstallationSaveResult>;

            installSteamCMD: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;

            onSteamCMDProgress: (
                callback: (progress: {
                    stage: string;
                    message: string;
                    percent?: number;
                }) => void
            ) => () => void;

        };
    }
}
