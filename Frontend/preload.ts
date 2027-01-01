import { contextBridge, ipcRenderer } from "electron";
import type { ThemeDefinition } from "./src/pages/settings/settingsTabs/themes/themeTypes";
type AntiChatSpamRule = Record<string, unknown>;

contextBridge.exposeInMainWorld("themeAPI", {
  setActiveIcon: (themeId: string): Promise<boolean> =>
    ipcRenderer.invoke(
      "themes:setActiveIcon",
      themeId
    ),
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

// -------------------------------------------------------
// SERVER MESSAGES API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("serverMessages", {

  load: () =>
    ipcRenderer.invoke(
      "serverMessages:load"
    ),

  save: (messages: unknown[]) =>
    ipcRenderer.invoke(
      "serverMessages:save",
      messages
    )

});

contextBridge.exposeInMainWorld("apiServices", {

  load: () =>
    ipcRenderer.invoke("apiServices:load"),

  save: (request: {
    settings: Record<string, unknown>;
    steamCredential:
    | { action: "keep" }
    | { action: "replace"; newKey: string }
    | { action: "remove" };
  }) =>
    ipcRenderer.invoke("apiServices:save", request),

  browseMapFile: (opts?: { defaultPath?: string }) =>
    ipcRenderer.invoke("apiServices:browseMapFile", opts),

  openSteamKeyPage: () =>
    ipcRenderer.invoke("apiServices:openSteamKeyPage"),

  testSteamKey: (): Promise<{
    success: boolean;
    message: string;
  }> =>
    ipcRenderer.invoke("apiServices:testSteamKey")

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
// PLAYER ADMINISTRATION API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("playerAdmin", {

  // ---------------------------------------------------
  // CONNECTED PLAYERS
  // ---------------------------------------------------

  getConnectedPlayers: () =>
    ipcRenderer.invoke(
      "playeradmin:connectedPlayers"
    ),

  // ---------------------------------------------------
  // STEAM PLAYER INFORMATION
  // ---------------------------------------------------

  getSteamInformation: (steamID: string) =>
    ipcRenderer.invoke(
      "playeradmin:steamInformation",
      steamID
    ),

  // ---------------------------------------------------
  // STEAM PLAYER BATCH INFORMATION
  // ---------------------------------------------------

  getSteamInformationBatch: (steamIDs: string[]) =>
    ipcRenderer.invoke(
      "playeradmin:steamInformationBatch",
      steamIDs
    ),

  // ---------------------------------------------------
  // OPEN STEAM PLAYER PROFILE
  // ---------------------------------------------------

  openSteamProfile: (profileUrl: string) =>
    ipcRenderer.invoke(
      "playeradmin:openSteamProfile",
      profileUrl
    ),

  // ---------------------------------------------------
  // DISCONNECTED PLAYERS
  // ---------------------------------------------------

  getDisconnectedPlayers: () =>
    ipcRenderer.invoke(
      "playeradmin:disconnectedPlayers"
    ),


  clearDisconnectedPlayers: () =>
    ipcRenderer.invoke(
      "playeradmin:clearDisconnected"
    ),

  getBannedPlayers: () =>
    ipcRenderer.invoke(
      "playeradmin:bannedPlayers"
    ),

  addBan: (request: unknown) =>
    ipcRenderer.invoke(
      "playeradmin:addBan",
      request
    ),

  removeBan: (steamID: string) =>
    ipcRenderer.invoke(
      "playeradmin:removeBan",
      steamID
    ),

  kickPlayer: (
    steamID: string,
    reason: string
  ) =>
    ipcRenderer.invoke(
      "playeradmin:kickPlayer",
      steamID,
      reason
    )

});

// -------------------------------------------------------
// Admin API
// -------------------------------------------------------

contextBridge.exposeInMainWorld("AdminUser", {

  load: () =>
    ipcRenderer.invoke(
      "AdminUser:load"
    ),

  add: (
    user: unknown,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "AdminUser:add",
      user,
      revision
    ),

  update: (
    originalSteamID: string,
    user: unknown,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "AdminUser:update",
      originalSteamID,
      user,
      revision
    ),

  remove: (
    steamID: string,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "AdminUser:remove",
      steamID,
      revision
    )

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
    ipcRenderer.invoke("WhitelistUser:save", settings),


  connectedPlayers: () =>
    ipcRenderer.invoke("WhitelistUser:connectedPlayers"),

  checkPlayers: () =>
    ipcRenderer.invoke("WhitelistUser:checkPlayers")

});

// -------------------------------------------------------
// FRAMEWORK MANAGER API
// -------------------------------------------------------


contextBridge.exposeInMainWorld("frameworkManager", {

  getInstalledPluginCount: () =>
    ipcRenderer.invoke(
      "framework:getInstalledPluginCount"
    ),


  getStatus: () =>
    ipcRenderer.invoke("framework:getStatus"),


  getCarbonInstalledVersion: () =>
    ipcRenderer.invoke("framework:getCarbonInstalledVersion"),

  getCarbonLatestVersion: () =>
    ipcRenderer.invoke("framework:getCarbonLatestVersion"),


  installCarbon: () =>
    ipcRenderer.invoke("framework:installCarbon"),


  installUmod: () =>
    ipcRenderer.invoke("framework:installUmod"),

  previewCarbonUpdate: () =>
    ipcRenderer.invoke("framework:previewCarbonUpdate"),

  updateCarbon: () =>
    ipcRenderer.invoke("framework:updateCarbon"),

  uninstallCarbon: () =>
    ipcRenderer.invoke("framework:uninstallCarbon"),

  switchCarbonToUmod: (preserveData: boolean) =>
    ipcRenderer.invoke(
      "framework:switchCarbonToUmod",
      preserveData
    ),

  getUmodInstallationManifest: () =>
    ipcRenderer.invoke(
      "framework:getUmodInstallationManifest"
    ),

  uninstallUmod: () =>
    ipcRenderer.invoke("framework:uninstallUmod"),

  switchUmodToCarbon: (preserveData: boolean) =>
    ipcRenderer.invoke(
      "framework:switchUmodToCarbon",
      preserveData
    ),

  getUmodInstalledVersion: () =>
    ipcRenderer.invoke("framework:getUmodInstalledVersion"),

  getUmodLatestVersion: () =>
    ipcRenderer.invoke("framework:getUmodLatestVersion"),

  updateUmod: () =>
    ipcRenderer.invoke("framework:updateUmod"),

  loadUmodConfiguration: () =>
    ipcRenderer.invoke(
      "framework:loadUmodConfiguration"
    ),


  saveUmodConfiguration: (
    config: Record<string, unknown>,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "framework:saveUmodConfiguration",
      config,
      revision
    ),

  loadCarbonConfiguration: () =>
    ipcRenderer.invoke(
      "framework:loadCarbonConfiguration"
    ),


  saveCarbonConfiguration: (
    config: Record<string, unknown>,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "framework:saveCarbonConfiguration",
      config,
      revision
    ),

  listCarbonModules: () =>
    ipcRenderer.invoke(
      "framework:listCarbonModules"
    ),

  loadCarbonModule: (moduleName: string) =>
    ipcRenderer.invoke(
      "framework:loadCarbonModule",
      moduleName
    ),

  saveCarbonModule: (
    moduleName: string,
    config: Record<string, unknown>,
    revision: string
  ) =>
    ipcRenderer.invoke(
      "framework:saveCarbonModule",
      moduleName,
      config,
      revision
    ),

});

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

  getStatistics: () =>
    ipcRenderer.invoke("serverconsole:statistics"),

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









