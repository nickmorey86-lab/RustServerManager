// preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("themeAPI", {
  setActiveIcon: (themeId) => import_electron.ipcRenderer.invoke(
    "themes:setActiveIcon",
    themeId
  ),
  save: (theme) => import_electron.ipcRenderer.invoke("themes:save", theme),
  delete: (themeId) => import_electron.ipcRenderer.invoke("themes:delete", themeId),
  saveIcon: (themeId, filename, buffer) => import_electron.ipcRenderer.invoke("theme:saveIcon", { themeId, filename, buffer }),
  saveLogo: (themeId, filename, buffer) => import_electron.ipcRenderer.invoke("theme:saveLogo", { themeId, filename, buffer }),
  saveFont: (themeId, filename, buffer) => import_electron.ipcRenderer.invoke("theme:saveFont", { themeId, filename, buffer }),
  loadAll: () => import_electron.ipcRenderer.invoke("themes:loadAll"),
  getFonts: () => import_electron.ipcRenderer.invoke("fonts:list"),
  loadThemeId: () => localStorage.getItem("activeThemeId"),
  saveThemeId: (id) => localStorage.setItem("activeThemeId", id)
});
import_electron.contextBridge.exposeInMainWorld("rules", {
  loadAll: () => import_electron.ipcRenderer.invoke("rules:loadAll"),
  save: (rule) => import_electron.ipcRenderer.invoke("rules:save", rule),
  delete: (fileName) => import_electron.ipcRenderer.invoke("rules:delete", fileName)
});
import_electron.contextBridge.exposeInMainWorld("serverMessages", {
  load: () => import_electron.ipcRenderer.invoke(
    "serverMessages:load"
  ),
  save: (messages) => import_electron.ipcRenderer.invoke(
    "serverMessages:save",
    messages
  )
});
import_electron.contextBridge.exposeInMainWorld("apiServices", {
  load: () => import_electron.ipcRenderer.invoke("apiServices:load"),
  save: (request) => import_electron.ipcRenderer.invoke("apiServices:save", request),
  browseMapFile: (opts) => import_electron.ipcRenderer.invoke("apiServices:browseMapFile", opts),
  openSteamKeyPage: () => import_electron.ipcRenderer.invoke("apiServices:openSteamKeyPage"),
  testSteamKey: () => import_electron.ipcRenderer.invoke("apiServices:testSteamKey")
});
import_electron.contextBridge.exposeInMainWorld("languageFilter", {
  load: () => import_electron.ipcRenderer.invoke("languageFilter:load"),
  save: (settings) => import_electron.ipcRenderer.invoke("languageFilter:save", settings)
});
import_electron.contextBridge.exposeInMainWorld("AntiCheat", {
  load: () => import_electron.ipcRenderer.invoke("AntiCheat:load"),
  save: (settings) => import_electron.ipcRenderer.invoke("AntiCheat:save", settings)
});
import_electron.contextBridge.exposeInMainWorld("OtherStuff", {
  load: () => import_electron.ipcRenderer.invoke("OtherStuff:load"),
  save: (settings) => import_electron.ipcRenderer.invoke("OtherStuff:save", settings)
});
import_electron.contextBridge.exposeInMainWorld("playerAdmin", {
  // ---------------------------------------------------
  // CONNECTED PLAYERS
  // ---------------------------------------------------
  getConnectedPlayers: () => import_electron.ipcRenderer.invoke(
    "playeradmin:connectedPlayers"
  ),
  // ---------------------------------------------------
  // STEAM PLAYER INFORMATION
  // ---------------------------------------------------
  getSteamInformation: (steamID) => import_electron.ipcRenderer.invoke(
    "playeradmin:steamInformation",
    steamID
  ),
  // ---------------------------------------------------
  // STEAM PLAYER BATCH INFORMATION
  // ---------------------------------------------------
  getSteamInformationBatch: (steamIDs) => import_electron.ipcRenderer.invoke(
    "playeradmin:steamInformationBatch",
    steamIDs
  ),
  // ---------------------------------------------------
  // OPEN STEAM PLAYER PROFILE
  // ---------------------------------------------------
  openSteamProfile: (profileUrl) => import_electron.ipcRenderer.invoke(
    "playeradmin:openSteamProfile",
    profileUrl
  ),
  // ---------------------------------------------------
  // DISCONNECTED PLAYERS
  // ---------------------------------------------------
  getDisconnectedPlayers: () => import_electron.ipcRenderer.invoke(
    "playeradmin:disconnectedPlayers"
  ),
  clearDisconnectedPlayers: () => import_electron.ipcRenderer.invoke(
    "playeradmin:clearDisconnected"
  ),
  getBannedPlayers: () => import_electron.ipcRenderer.invoke(
    "playeradmin:bannedPlayers"
  ),
  addBan: (request) => import_electron.ipcRenderer.invoke(
    "playeradmin:addBan",
    request
  ),
  removeBan: (steamID) => import_electron.ipcRenderer.invoke(
    "playeradmin:removeBan",
    steamID
  ),
  kickPlayer: (steamID, reason) => import_electron.ipcRenderer.invoke(
    "playeradmin:kickPlayer",
    steamID,
    reason
  )
});
import_electron.contextBridge.exposeInMainWorld("AdminUser", {
  load: () => import_electron.ipcRenderer.invoke(
    "AdminUser:load"
  ),
  add: (user, revision) => import_electron.ipcRenderer.invoke(
    "AdminUser:add",
    user,
    revision
  ),
  update: (originalSteamID, user, revision) => import_electron.ipcRenderer.invoke(
    "AdminUser:update",
    originalSteamID,
    user,
    revision
  ),
  remove: (steamID, revision) => import_electron.ipcRenderer.invoke(
    "AdminUser:remove",
    steamID,
    revision
  )
});
import_electron.contextBridge.exposeInMainWorld("WhitelistUser", {
  load: () => import_electron.ipcRenderer.invoke("WhitelistUser:load"),
  save: (settings) => import_electron.ipcRenderer.invoke("WhitelistUser:save", settings),
  connectedPlayers: () => import_electron.ipcRenderer.invoke("WhitelistUser:connectedPlayers"),
  checkPlayers: () => import_electron.ipcRenderer.invoke("WhitelistUser:checkPlayers")
});
import_electron.contextBridge.exposeInMainWorld("frameworkManager", {
  getInstalledPluginCount: () => import_electron.ipcRenderer.invoke(
    "framework:getInstalledPluginCount"
  ),
  getStatus: () => import_electron.ipcRenderer.invoke("framework:getStatus"),
  getCarbonInstalledVersion: () => import_electron.ipcRenderer.invoke("framework:getCarbonInstalledVersion"),
  getCarbonLatestVersion: () => import_electron.ipcRenderer.invoke("framework:getCarbonLatestVersion"),
  installCarbon: () => import_electron.ipcRenderer.invoke("framework:installCarbon"),
  installUmod: () => import_electron.ipcRenderer.invoke("framework:installUmod"),
  previewCarbonUpdate: () => import_electron.ipcRenderer.invoke("framework:previewCarbonUpdate"),
  updateCarbon: () => import_electron.ipcRenderer.invoke("framework:updateCarbon"),
  uninstallCarbon: () => import_electron.ipcRenderer.invoke("framework:uninstallCarbon"),
  switchCarbonToUmod: (preserveData) => import_electron.ipcRenderer.invoke(
    "framework:switchCarbonToUmod",
    preserveData
  ),
  getUmodInstallationManifest: () => import_electron.ipcRenderer.invoke(
    "framework:getUmodInstallationManifest"
  ),
  uninstallUmod: () => import_electron.ipcRenderer.invoke("framework:uninstallUmod"),
  switchUmodToCarbon: (preserveData) => import_electron.ipcRenderer.invoke(
    "framework:switchUmodToCarbon",
    preserveData
  ),
  getUmodInstalledVersion: () => import_electron.ipcRenderer.invoke("framework:getUmodInstalledVersion"),
  getUmodLatestVersion: () => import_electron.ipcRenderer.invoke("framework:getUmodLatestVersion"),
  updateUmod: () => import_electron.ipcRenderer.invoke("framework:updateUmod"),
  loadUmodConfiguration: () => import_electron.ipcRenderer.invoke(
    "framework:loadUmodConfiguration"
  ),
  saveUmodConfiguration: (config, revision) => import_electron.ipcRenderer.invoke(
    "framework:saveUmodConfiguration",
    config,
    revision
  ),
  loadCarbonConfiguration: () => import_electron.ipcRenderer.invoke(
    "framework:loadCarbonConfiguration"
  ),
  saveCarbonConfiguration: (config, revision) => import_electron.ipcRenderer.invoke(
    "framework:saveCarbonConfiguration",
    config,
    revision
  ),
  listCarbonModules: () => import_electron.ipcRenderer.invoke(
    "framework:listCarbonModules"
  ),
  loadCarbonModule: (moduleName) => import_electron.ipcRenderer.invoke(
    "framework:loadCarbonModule",
    moduleName
  ),
  saveCarbonModule: (moduleName, config, revision) => import_electron.ipcRenderer.invoke(
    "framework:saveCarbonModule",
    moduleName,
    config,
    revision
  )
});
import_electron.contextBridge.exposeInMainWorld("serverInstaller", {
  getStatus: () => import_electron.ipcRenderer.invoke(
    "installation:getStatus"
  ),
  selectDirectory: () => import_electron.ipcRenderer.invoke(
    "installation:selectDirectory"
  ),
  saveDirectory: (workspacePath, serverName) => import_electron.ipcRenderer.invoke(
    "installation:saveDirectory",
    workspacePath,
    serverName
  ),
  installSteamCMD: () => import_electron.ipcRenderer.invoke("steamcmd:install"),
  onSteamCMDProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    import_electron.ipcRenderer.on("steamcmd:progress", listener);
    return () => {
      import_electron.ipcRenderer.removeListener("steamcmd:progress", listener);
    };
  },
  installRustServer: () => import_electron.ipcRenderer.invoke("rustserver:install"),
  onRustInstallProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    import_electron.ipcRenderer.on("rustserver:progress", listener);
    return () => {
      import_electron.ipcRenderer.removeListener("rustserver:progress", listener);
    };
  }
});
import_electron.contextBridge.exposeInMainWorld("serverInfo", {
  load: () => import_electron.ipcRenderer.invoke("serverinfo:load"),
  save: (serv, revision) => import_electron.ipcRenderer.invoke(
    "serverinfo:save",
    serv,
    revision
  )
});
import_electron.contextBridge.exposeInMainWorld("serverProcess", {
  getStatus: () => import_electron.ipcRenderer.invoke("serverprocess:status"),
  start: () => import_electron.ipcRenderer.invoke("serverprocess:start"),
  stop: () => import_electron.ipcRenderer.invoke("serverprocess:stop"),
  restart: () => import_electron.ipcRenderer.invoke("serverprocess:restart"),
  onStatusChange: (callback) => {
    const listener = (_event, status) => callback(status);
    import_electron.ipcRenderer.on(
      "serverprocess:status",
      listener
    );
    return () => {
      import_electron.ipcRenderer.removeListener(
        "serverprocess:status",
        listener
      );
    };
  },
  onConsoleOutput: (callback) => {
    const listener = (_event, message) => callback(message);
    import_electron.ipcRenderer.on(
      "serverprocess:console",
      listener
    );
    return () => {
      import_electron.ipcRenderer.removeListener(
        "serverprocess:console",
        listener
      );
    };
  }
});
import_electron.contextBridge.exposeInMainWorld("serverConsole", {
  getStatistics: () => import_electron.ipcRenderer.invoke("serverconsole:statistics"),
  getHistory: () => import_electron.ipcRenderer.invoke("serverconsole:history"),
  clearHistory: () => import_electron.ipcRenderer.invoke("serverconsole:clear"),
  executeCommand: (command) => import_electron.ipcRenderer.invoke(
    "serverconsole:execute",
    command
  ),
  sendChat: (message) => import_electron.ipcRenderer.invoke(
    "serverconsole:chat",
    message
  ),
  getRconStatus: () => import_electron.ipcRenderer.invoke("serverconsole:rconStatus"),
  onOutput: (callback) => {
    const listener = (_event, entry) => callback(entry);
    import_electron.ipcRenderer.on(
      "serverconsole:output",
      listener
    );
    return () => {
      import_electron.ipcRenderer.removeListener(
        "serverconsole:output",
        listener
      );
    };
  },
  onCleared: (callback) => {
    const listener = () => callback();
    import_electron.ipcRenderer.on(
      "serverconsole:cleared",
      listener
    );
    return () => {
      import_electron.ipcRenderer.removeListener(
        "serverconsole:cleared",
        listener
      );
    };
  }
});
