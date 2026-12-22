import { contextBridge, ipcRenderer } from "electron";
import type { ThemeDefinition } from "./src/pages/settings/settingsTabs/themes/themeTypes";
type AntiChatSpamRule = Record<string, unknown>;

contextBridge.exposeInMainWorld("themeAPI", {
  save: (theme: ThemeDefinition) => ipcRenderer.invoke("themes:save", theme),
  delete: (themeId: string) => ipcRenderer.invoke("themes:delete", themeId),
  saveIcon: (themeId: string, filename: string, buffer: Buffer) =>
    ipcRenderer.invoke("theme:saveIcon", { themeId, filename, buffer }),
  saveLogo: (themeId: string, filename: string, buffer: Buffer) =>
    ipcRenderer.invoke("theme:saveLogo", { themeId, filename, buffer }),
  saveFont: (themeId: string, filename: string, buffer: Buffer) =>
    ipcRenderer.invoke("theme:saveFont", { themeId, filename, buffer }),
  loadAll: (): Promise<ThemeDefinition[]> => ipcRenderer.invoke("themes:loadAll"),
  getFonts: (): Promise<string[]> => ipcRenderer.invoke("fonts:list"),
  loadThemeId: () => localStorage.getItem("activeThemeId"),
  saveThemeId: (id: string) => localStorage.setItem("activeThemeId", id)
});

contextBridge.exposeInMainWorld("rules", {
  loadAll: (): Promise<AntiChatSpamRule[]> => ipcRenderer.invoke("rules:loadAll"),
  save: (rule: AntiChatSpamRule) => ipcRenderer.invoke("rules:save", rule),
  delete: (fileName: string) => ipcRenderer.invoke("rules:delete", fileName)
});

contextBridge.exposeInMainWorld("apiServices", {
  load: (): Promise<Record<string, unknown> | null> =>
    ipcRenderer.invoke("apiServices:load"),
  save: (settings: Record<string, unknown>) =>
    ipcRenderer.invoke("apiServices:save", settings),
  browseMapFile: (opts?: { defaultPath?: string }) =>
    ipcRenderer.invoke("apiServices:browseMapFile", opts)
});


contextBridge.exposeInMainWorld("languageFilter", {
  load: (): Promise<Record<string, unknown> | null> => ipcRenderer.invoke("languageFilter:load"),
  save: (settings: Record<string, unknown>): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("languageFilter:save", settings)
});

contextBridge.exposeInMainWorld("AntiCheat", {
  load: (): Promise<Record<string, unknown> | null> => ipcRenderer.invoke("AntiCheat:load"),
  save: (settings: Record<string, unknown>): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("AntiCheat:save", settings)

});

contextBridge.exposeInMainWorld("OtherStuff", {
  load: (): Promise<Record<string, unknown> | null> => ipcRenderer.invoke("OtherStuff:load"),
  save: (settings: Record<string, unknown>): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("OtherStuff:save", settings)

})

// -------------------------------------------------------
// Admin API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("AdminUser", {

  load: (): Promise<Record<string, unknown> | null> =>
    ipcRenderer.invoke("AdminUser:load"),

  save: (
    settings: Record<string, unknown>
  ): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("AdminUser:save", settings)

});


// -------------------------------------------------------
// Whitelist API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("WhitelistUser", {

  load: (): Promise<Record<string, unknown> | null> =>
    ipcRenderer.invoke("WhitelistUser:load"),

  save: (
    settings: Record<string, unknown>
  ): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("WhitelistUser:save", settings)

});

contextBridge.exposeInMainWorld("serverMessages", {
  load: (): Promise<Record<string, unknown> | null> => ipcRenderer.invoke("serverMessages:load"),
  save: (settings: Record<string, unknown>): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("serverMessages:save", settings)

})

// -------------------------------------------------------
// SERVER INSTALLATION API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("serverInstaller", {

  getStatus: () =>
    ipcRenderer.invoke(
      "installation:getStatus"
    ),

  selectDirectory: () =>
    ipcRenderer.invoke(
      "installation:selectDirectory"
    ),

  saveDirectory: (
    workspacePath: string,
    serverName: string
  ) =>
    ipcRenderer.invoke(
      "installation:saveDirectory",
      workspacePath,
      serverName
    ),
  installSteamCMD: () =>
    ipcRenderer.invoke("steamcmd:install"),

  onSteamCMDProgress: (
    callback: (progress: {
      stage: string;
      message: string;
      percent?: number;
    }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: {
        stage: string;
        message: string;
        percent?: number;
      }
    ) => callback(progress);

    ipcRenderer.on("steamcmd:progress", listener);

    return () => {
      ipcRenderer.removeListener("steamcmd:progress", listener);
    };
  },

  installRustServer: () =>
    ipcRenderer.invoke("rustserver:install"),

  onRustInstallProgress: (
    callback: (progress: {
      stage: string;
      message: string;
      percent?: number;
    }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: {
        stage: string;
        message: string;
        percent?: number;
      }
    ) => callback(progress);

    ipcRenderer.on("rustserver:progress", listener);

    return () => {
      ipcRenderer.removeListener("rustserver:progress", listener);
    };
  },

});

contextBridge.exposeInMainWorld("serverInfo", {

    load: () =>
        ipcRenderer.invoke("serverinfo:load"),

    save: (
        serv: unknown,
        revision: string
    ) =>
        ipcRenderer.invoke(
            "serverinfo:save",
            serv,
            revision
        )

});

// -------------------------------------------------------
// SERVER PROCESS API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("serverProcess", {

    getStatus: () =>
        ipcRenderer.invoke("serverprocess:status"),

    start: () =>
        ipcRenderer.invoke("serverprocess:start"),

    stop: () =>
        ipcRenderer.invoke("serverprocess:stop"),

    restart: () =>
        ipcRenderer.invoke("serverprocess:restart"),

    onStatusChange: (
        callback: (status: {
            state: string;
            pid: number | null;
            startedAt: string | null;
            lastExitCode: number | null;
            message: string;
        }) => void
    ) => {

        const listener = (
            _event: Electron.IpcRendererEvent,
            status: {
                state: string;
                pid: number | null;
                startedAt: string | null;
                lastExitCode: number | null;
                message: string;
            }
        ) => callback(status);

        ipcRenderer.on(
            "serverprocess:status",
            listener
        );

        return () => {
            ipcRenderer.removeListener(
                "serverprocess:status",
                listener
            );
        };
    },

    onConsoleOutput: (
        callback: (message: string) => void
    ) => {

        const listener = (
            _event: Electron.IpcRendererEvent,
            message: string
        ) => callback(message);

        ipcRenderer.on(
            "serverprocess:console",
            listener
        );

        return () => {
            ipcRenderer.removeListener(
                "serverprocess:console",
                listener
            );
        };
    }

});

// -------------------------------------------------------
// SERVER CONSOLE API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("serverConsole", {

    getHistory: () =>
        ipcRenderer.invoke("serverconsole:history"),

    clearHistory: () =>
        ipcRenderer.invoke("serverconsole:clear"),

    executeCommand: (command: string) =>
        ipcRenderer.invoke(
            "serverconsole:execute",
            command
        ),

    sendChat: (message: string) =>
        ipcRenderer.invoke(
            "serverconsole:chat",
            message
        ),

    getRconStatus: () =>
        ipcRenderer.invoke("serverconsole:rconStatus"),

    onOutput: (
        callback: (entry: {
            id: number;
            timestamp: string;
            source: "stdout" | "stderr" | "rcon" | "system";
            message: string;
        }) => void
    ) => {

        const listener = (
            _event: Electron.IpcRendererEvent,
            entry: {
                id: number;
                timestamp: string;
                source: "stdout" | "stderr" | "rcon" | "system";
                message: string;
            }
        ) => callback(entry);

        ipcRenderer.on(
            "serverconsole:output",
            listener
        );

        return () => {
            ipcRenderer.removeListener(
                "serverconsole:output",
                listener
            );
        };
    },

    onCleared: (
        callback: () => void
    ) => {

        const listener = () => callback();

        ipcRenderer.on(
            "serverconsole:cleared",
            listener
        );

        return () => {
            ipcRenderer.removeListener(
                "serverconsole:cleared",
                listener
            );
        };
    }

});









