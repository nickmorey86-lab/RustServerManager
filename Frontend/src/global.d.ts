// global.d.ts
import type { ThemeDefinition } from "./pages/settings/settingsTabs/themes/themeTypes";
import type { Buffer } from "buffer";
import type { FrameworkStatus } from "./pages/frameworkInstaller/frameworkInstaller";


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
    rustPresent: boolean;
    rustInstalled: boolean;

}

interface ServerInfoIPCConfig {
    customVariables: {
        name: string;
        value: string;
    }[];
    serverName: string;
    serverTags: string[];
    serverDescription: string;
    serverURL: string;
    serverBannerURL: string;
    rustPlusLogo: string;
    serverMap: string;
    customMapURL: string;
    mapSize: number;
    mapSeed: number;
    maxPlayers: number;
    gameMode: string;
    serverIP: string;
    rconIP: string;
    appIP: string;
    serverPort: number;
    rconPort: number;
    appPort: number;
    queryPort: number;
    rconPassword: string;
    appPubIP: string;
    favListendpoint: string;
    showNativeConsole: boolean;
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

type ServerInfoIPCResult =
    | {
        success: true;
        serv: ServerInfoIPCConfig;
        revision: string;
        rconPasswordConfigured: boolean;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// SERVER CONSOLE TYPES
// -------------------------------------------------------

export type ServerConsoleSource =
    | "stdout"
    | "stderr"
    | "rcon"
    | "system";

export interface ServerConsoleEntry {
    id: number;
    timestamp: string;
    source: ServerConsoleSource;
    message: string;
}

export interface ServerStatistics {
    Hostname: string;
    MaxPlayers: number;
    Players: number;
    Sleepers: number;
    EntityCount: number;
    GameTime: string;
    Uptime: number;
    Map: string;
    Framerate: number;
    Collections: number;
    NetworkIn: number;
    NetworkOut: number;
    MemoryUsageSystem: number;
}


export interface ServerRconStatus {
    state:
    | "disconnected"
    | "connecting"
    | "connected"
    | "failed";
    message: string;
}

type ServerConsoleResult = {
    success: boolean;
    response?: string;
    error?: string;
};




// -------------------------------------------------------
// SERVER PROCESS TYPES
// -------------------------------------------------------

export type ServerProcessState =
    | "stopped"
    | "starting"
    | "running"
    | "stopping"
    | "restarting"
    | "failed";

export interface ServerProcessStatus {
    state: ServerProcessState;
    pid: number | null;
    startedAt: string | null;
    lastExitCode: number | null;
    message: string;
}

type ServerProcessResult =
    | {
        success: true;
        status: ServerProcessStatus;
    }
    | {
        success: false;
        error: string;
    };

declare global {
    interface Window {

        serverConsole: {

            getStatistics: () =>
                Promise<ServerStatistics | null>;

            getHistory: () =>
                Promise<ServerConsoleEntry[]>;

            clearHistory: () =>
                Promise<{ success: boolean }>;

            executeCommand: (
                command: string
            ) => Promise<ServerConsoleResult>;

            sendChat: (
                message: string
            ) => Promise<ServerConsoleResult>;

            getRconStatus: () =>
                Promise<ServerRconStatus>;

            onOutput: (
                callback: (entry: ServerConsoleEntry) => void
            ) => () => void;

            onCleared: (
                callback: () => void
            ) => () => void;

        };
        serverProcess: {

            getStatus: () =>
                Promise<ServerProcessStatus>;

            start: () =>
                Promise<ServerProcessResult>;

            stop: () =>
                Promise<ServerProcessResult>;

            restart: () =>
                Promise<ServerProcessResult>;

            onStatusChange: (
                callback: (status: ServerProcessStatus) => void
            ) => () => void;

            onConsoleOutput: (
                callback: (message: string) => void
            ) => () => void;

        };


        themeAPI: {
            setActiveIcon: (themeId: string) => Promise<boolean>;
            save: (theme: ThemeDefinition) => Promise<boolean>;
            saveIcon: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            saveLogo: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            saveFont: (themeId: string, filename: string, buffer: Buffer) => Promise<string>;
            loadAll: () => Promise<ThemeDefinition[]>;
            getFonts: () => Promise<string[]>;
            loadThemeId: () => string | null;
            saveThemeId: (id: string) => void;
        };

        frameworkManager: {

            getInstalledPluginCount: () => Promise<
                | {
                    success: true;
                    count: number;
                }
                | {
                    success: false;
                    error: string;
                }
            >;


            getStatus: () =>
                Promise<FrameworkStatus>;


            getCarbonInstalledVersion: () => Promise<{
                success: boolean;
                version: string | null;
                source: string | null;
                error?: string;
            }>;

            getCarbonLatestVersion: () => Promise<{
                success: boolean;
                version: string | null;
                error?: string;
            }>;


            installCarbon: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;


            installUmod: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;

            previewCarbonUpdate: () => Promise<{
                success: boolean;
                releaseVersion?: string;
                newFiles?: string[];
                changedFiles?: string[];
                unchangedFiles?: string[];
                error?: string;
            }>;

            updateCarbon: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;

            uninstallCarbon: () => Promise<
                | {
                    success: true;
                    backupPath: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            switchCarbonToUmod: (
                preserveData: boolean
            ) => Promise<
                | {
                    success: true;
                    backupPath: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            getUmodInstallationManifest: () => Promise<{
                serverPath: string;
                version: string | null;
                managedFiles: string[];
                installedAt: string;
            } | null>;

            uninstallUmod: () => Promise<
                | {
                    success: true;
                    backupPath: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            switchUmodToCarbon: (
                preserveData: boolean
            ) => Promise<
                | {
                    success: true;
                    backupPath: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            getUmodInstalledVersion: () => Promise<{
                success: boolean;
                version: string | null;
                error?: string;
            }>;

            getUmodLatestVersion: () => Promise<{
                success: boolean;
                version: string | null;
                error?: string;
            }>;

            updateUmod: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;

            loadUmodConfiguration: () => Promise<
                | {
                    success: true;
                    available: true;
                    config: Record<string, unknown>;
                    revision: string;
                }
                | {
                    success: true;
                    available: false;
                    message: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;


            saveUmodConfiguration: (
                config: Record<string, unknown>,
                revision: string
            ) => Promise<
                | {
                    success: true;
                    revision: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            loadCarbonConfiguration: () => Promise<
                | {
                    success: true;
                    available: true;
                    config: Record<string, unknown>;
                    revision: string;
                }
                | {
                    success: true;
                    available: false;
                    message: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;


            saveCarbonConfiguration: (
                config: Record<string, unknown>,
                revision: string
            ) => Promise<
                | {
                    success: true;
                    revision: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            listCarbonModules: () => Promise<
                | {
                    success: true;
                    modules: {
                        name: string;
                        enabled: boolean;
                    }[];
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            loadCarbonModule: (
                moduleName: string
            ) => Promise<
                | {
                    success: true;
                    config: {
                        Enabled: boolean;
                        Config: Record<string, unknown>;
                        Version: string | null;
                    };
                    revision: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;

            saveCarbonModule: (
                moduleName: string,
                config: Record<string, unknown>,
                revision: string
            ) => Promise<
                | {
                    success: true;
                    revision: string;
                }
                | {
                    success: false;
                    error: string;
                }
            >;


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

            installRustServer: () => Promise<
                | { success: true }
                | { success: false; error: string }
            >;

            onRustInstallProgress: (
                callback: (progress: {
                    stage: string;
                    message: string;
                    percent?: number;
                }) => void
            ) => () => void;

        };
        serverInfo: {

            load: () => Promise<ServerInfoIPCResult>;

            save: (
                serv: ServerInfoIPCConfig,
                revision: string
            ) => Promise<ServerInfoIPCResult>;

        };

        // -------------------------------------------------------
        // API SERVICES
        // -------------------------------------------------------

        apiServices: {

            load: () => Promise<
                import("./utils/apiServicesAPI").PublicApiServicesSettings
            >;

            save: (
                request: import("./utils/apiServicesAPI").SaveApiServicesRequest
            ) => Promise<{
                success: boolean;
                error?: string;
            }>;

            browseMapFile: (
                opts?: { defaultPath?: string }
            ) => Promise<{
                success: boolean;
                filePath?: string;
                error?: string;
            }>;

            openSteamKeyPage: () => Promise<{
                success: boolean;
                error?: string;
            }>;

            testSteamKey: () => Promise<{
                success: boolean;
                message: string;
            }>;

        };


    }
}
