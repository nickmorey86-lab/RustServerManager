var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// electron.ts
var electron_exports = {};
__export(electron_exports, {
  resolveThemeUrl: () => resolveThemeUrl
});
module.exports = __toCommonJS(electron_exports);
var import_electron3 = require("electron");
var import_crypto = __toESM(require("crypto"));
var import_fs2 = __toESM(require("fs"));
var import_path2 = __toESM(require("path"));
var import_url = require("url");

// backend/installationManager.ts
var import_electron2 = require("electron");
var import_fs = __toESM(require("fs"));
var import_path = __toESM(require("path"));

// backend/steamCMDInstaller.ts
var import_electron = require("electron");
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_node_https = __toESM(require("node:https"));
var import_node_os = __toESM(require("node:os"));
var import_node_child_process = require("node:child_process");
var import_promises = require("node:stream/promises");
var import_node_crypto = require("node:crypto");
var OFFICIAL_ZIP = "https://client-update.steamstatic.com/installer/steamcmd.zip";
var MAX_BYTES = 20 * 1024 * 1024;
var busy = false;
function getSteamCMDReadyRecordPath(steamCMDPath) {
  return import_node_path.default.join(import_node_path.default.dirname(steamCMDPath), "UserPreferences", "steamcmd-ready.json");
}
function isSteamCMDReady(steamCMDPath) {
  try {
    const exePath = import_node_path.default.join(steamCMDPath, "steamcmd.exe");
    const record = JSON.parse(import_node_fs.default.readFileSync(getSteamCMDReadyRecordPath(steamCMDPath), "utf8"));
    const stat = import_node_fs.default.statSync(exePath);
    return stat.isFile() && record.exeSize === stat.size && record.exeModified === stat.mtimeMs;
  } catch {
    return false;
  }
}
function markSteamCMDReady(steamCMDPath) {
  const exePath = import_node_path.default.join(steamCMDPath, "steamcmd.exe");
  const stat = import_node_fs.default.statSync(exePath);
  const recordPath = getSteamCMDReadyRecordPath(steamCMDPath);
  import_node_fs.default.mkdirSync(import_node_path.default.dirname(recordPath), { recursive: true });
  import_node_fs.default.writeFileSync(recordPath + ".tmp", JSON.stringify({
    exeSize: stat.size,
    exeModified: stat.mtimeMs
  }, null, 2), "utf8");
  import_node_fs.default.renameSync(recordPath + ".tmp", recordPath);
}
function emit(sender, progress) {
  if (!sender.isDestroyed()) sender.send("steamcmd:progress", progress);
}
function runProgram(executable, args, onLine) {
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process.spawn)(executable, args, {
      windowsHide: true,
      shell: false,
      cwd: import_node_path.default.isAbsolute(executable) ? import_node_path.default.dirname(executable) : void 0
    });
    let recent = "";
    function consume(chunk) {
      const output = chunk.toString("utf8");
      recent = (recent + output).slice(-4e3);
      output.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach(onLine);
    }
    child.stdout.on("data", consume);
    child.stderr.on("data", consume);
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Process ended with code ${code ?? "unknown"}${signal ? ` (${signal})` : ""}. ${recent.slice(-500)}`));
    });
  });
}
async function downloadArchive(target, sender) {
  const response = await new Promise((resolve, reject) => {
    const request = import_node_https.default.get(OFFICIAL_ZIP, { timeout: 3e4 }, resolve);
    request.once("error", reject);
    request.once("timeout", () => request.destroy(new Error("SteamCMD download timed out.")));
  });
  if (response.statusCode !== 200) {
    response.resume();
    throw new Error(`Valve download returned HTTP ${response.statusCode ?? "unknown"}.`);
  }
  const total = Number(response.headers["content-length"] ?? 0);
  if (total > MAX_BYTES) {
    response.destroy();
    throw new Error("SteamCMD archive is larger than the download safety limit.");
  }
  let downloaded = 0;
  response.on("data", (chunk) => {
    downloaded += chunk.length;
    if (downloaded > MAX_BYTES) response.destroy(new Error("SteamCMD archive exceeded the download safety limit."));
    if (total > 0) emit(sender, { stage: "download", message: "Downloading SteamCMD from Valve...", percent: Math.min(100, Math.floor(downloaded * 100 / total)) });
  });
  await (0, import_promises.pipeline)(response, import_node_fs.default.createWriteStream(target, { flags: "wx" }));
  if (downloaded === 0) throw new Error("The downloaded archive was empty.");
}
async function installSteamCMD(steamCMDPath, sender) {
  if (busy) return { success: false, error: "SteamCMD setup is already in progress." };
  busy = true;
  let tempDir;
  try {
    if (process.platform !== "win32") {
      throw new Error("This version supports Windows SteamCMD only.");
    }
    if (!import_node_path.default.isAbsolute(steamCMDPath)) {
      throw new Error("Invalid SteamCMD installation directory.");
    }
    import_node_fs.default.mkdirSync(steamCMDPath, { recursive: true });
    const exePath = import_node_path.default.join(steamCMDPath, "steamcmd.exe");
    if (!import_node_fs.default.existsSync(exePath)) {
      tempDir = import_node_fs.default.mkdtempSync(import_node_path.default.join(import_node_os.default.tmpdir(), "rsm-steamcmd-"));
      const zipPath = import_node_path.default.join(tempDir, `steamcmd-${(0, import_node_crypto.randomUUID)()}.zip`);
      const extractDir = import_node_path.default.join(tempDir, "extracted");
      import_node_fs.default.mkdirSync(extractDir);
      emit(sender, { stage: "download", message: "Downloading SteamCMD from Valve..." });
      await downloadArchive(zipPath, sender);
      emit(sender, { stage: "extract", message: "Extracting SteamCMD..." });
      const psQuote = (value) => "'" + value.replace(/'/g, "''") + "'";
      const expandCommand = `Expand-Archive -LiteralPath ${psQuote(zipPath)} -DestinationPath ${psQuote(extractDir)} -ErrorAction Stop`;
      await runProgram("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        expandCommand
      ], () => {
      });
      const extractedExe = import_node_path.default.join(extractDir, "steamcmd.exe");
      if (!import_node_fs.default.existsSync(extractedExe) || !import_node_fs.default.statSync(extractedExe).isFile()) {
        throw new Error("Valve's archive did not contain steamcmd.exe.");
      }
      import_node_fs.default.copyFileSync(extractedExe, exePath, import_node_fs.default.constants.COPYFILE_EXCL);
    } else {
      emit(sender, { stage: "initialise", message: "Existing SteamCMD files found. Trying to finish setup..." });
    }
    let completed = false;
    let lastError;
    for (let attempt = 1; attempt <= 2; attempt++) {
      let sawSteamAPI = false;
      let sawSelfUpdate = false;
      emit(sender, {
        stage: "initialise",
        message: `Checking SteamCMD initialisation (attempt ${attempt} of 2)...`
      });
      try {
        await runProgram(exePath, ["+quit"], (line) => {
          if (/Loading Steam API\.\.\.OK/i.test(line)) sawSteamAPI = true;
          if (/Update complete, launching/i.test(line)) sawSelfUpdate = true;
          emit(sender, { stage: "initialise", message: line.slice(0, 240) });
        });
        if (!sawSteamAPI) {
          throw new Error("SteamCMD exited without confirming that its Steam API loaded.");
        }
        completed = true;
        break;
      } catch (error) {
        lastError = error;
        const text = error instanceof Error ? error.message : String(error);
        const exit7 = /Process ended with code 7\b/i.test(text);
        if (attempt === 1 && exit7 && sawSelfUpdate) {
          emit(sender, {
            stage: "initialise",
            message: "SteamCMD updated itself. Starting it again to verify setup..."
          });
          continue;
        }
        break;
      }
    }
    if (!completed) {
      throw lastError instanceof Error ? lastError : new Error("SteamCMD initialisation could not be verified.");
    }
    markSteamCMDReady(steamCMDPath);
    emit(sender, { stage: "complete", message: "SteamCMD initialised successfully.", percent: 100 });
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    emit(sender, { stage: "error", message });
    return { success: false, error: message };
  } finally {
    if (tempDir) {
      try {
        import_node_fs.default.rmSync(tempDir, { recursive: true, force: true });
      } catch (err) {
        console.warn("Could not clean up SteamCMD download files", err);
      }
    }
    busy = false;
  }
}
function registerSteamCMDHandlers(getPaths) {
  import_electron.ipcMain.handle("steamcmd:install", async (event) => {
    try {
      const status = getPaths();
      if (!status.configured) return { success: false, error: "Save a workspace directory before installing SteamCMD." };
      return await installSteamCMD(status.steamCMDPath, event.sender);
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}

// backend/installationManager.ts
var DEFAULT_SERVER_NAME = "Server1";
function getConfigurationPath() {
  return import_path.default.join(import_electron2.app.getPath("userData"), "RustServerManager", "workspace.json");
}
function getDefaultWorkspacePath() {
  return import_path.default.join(import_electron2.app.getPath("documents"), "RustServerManager");
}
function validateServerName(value) {
  if (typeof value !== "string") throw new Error("Please enter a server directory name.");
  const name = value.trim();
  if (!name) throw new Error("Please enter a server directory name.");
  if (name.length > 64 || !/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name)) {
    throw new Error("Use 1-64 letters, numbers, spaces, hyphens or underscores; start with a letter or number.");
  }
  const reserved = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
  if (reserved.test(name)) throw new Error("That name is reserved by Windows. Choose another name.");
  return name;
}
function loadConfiguration() {
  const configPath = getConfigurationPath();
  if (!import_fs.default.existsSync(configPath)) return null;
  const parsed = JSON.parse(import_fs.default.readFileSync(configPath, "utf8"));
  if (!parsed || typeof parsed !== "object" || !("workspacePath" in parsed) || typeof parsed.workspacePath !== "string" || !import_path.default.isAbsolute(parsed.workspacePath)) {
    throw new Error("The saved workspace configuration is invalid.");
  }
  const storedName = "serverName" in parsed ? parsed.serverName : DEFAULT_SERVER_NAME;
  const serverName = validateServerName(storedName);
  return { workspacePath: import_path.default.resolve(parsed.workspacePath), serverName };
}
function buildWorkspacePaths(workspacePath, serverName) {
  const root = import_path.default.resolve(workspacePath);
  const rustServersPath = import_path.default.join(root, "RustServers");
  return {
    workspacePath: root,
    serverName,
    steamCMDPath: import_path.default.join(root, "SteamCMD"),
    rustServersPath,
    serverPath: import_path.default.join(rustServersPath, serverName),
    userPreferencesPath: import_path.default.join(root, "UserPreferences")
  };
}
function getInstallationStatus() {
  const config = loadConfiguration();
  const paths = buildWorkspacePaths(
    config?.workspacePath ?? getDefaultWorkspacePath(),
    config?.serverName ?? DEFAULT_SERVER_NAME
  );
  function isFile(filePath) {
    try {
      return import_fs.default.statSync(filePath).isFile();
    } catch {
      return false;
    }
  }
  return {
    configured: config !== null,
    ...paths,
    workspaceExists: import_fs.default.existsSync(paths.workspacePath),
    steamCMDPresent: isFile(
      import_path.default.join(paths.steamCMDPath, "steamcmd.exe")
    ),
    steamCMDInstalled: isSteamCMDReady(
      paths.steamCMDPath
    ),
    rustInstalled: isFile(import_path.default.join(paths.serverPath, "RustDedicated.exe"))
  };
}
async function selectWorkspaceDirectory() {
  const current = getInstallationStatus();
  const result = await import_electron2.dialog.showOpenDialog({
    title: "Select RSM Workspace Directory",
    defaultPath: import_fs.default.existsSync(current.workspacePath) ? current.workspacePath : import_electron2.app.getPath("documents"),
    buttonLabel: "Select Folder",
    properties: ["openDirectory"]
  });
  return result.canceled ? null : result.filePaths[0] ?? null;
}
function saveWorkspaceDirectory(workspacePath, proposedServerName) {
  let renamedFrom = null;
  let renamedTo = null;
  try {
    if (typeof workspacePath !== "string" || !workspacePath.trim() || !import_path.default.isAbsolute(workspacePath.trim())) {
      throw new Error("Please select an absolute workspace directory.");
    }
    const root = import_path.default.resolve(workspacePath.trim());
    const name = validateServerName(proposedServerName);
    if (!import_fs.default.statSync(root).isDirectory()) {
      throw new Error("The selected workspace path is not a directory.");
    }
    const existing = loadConfiguration();
    const paths = buildWorkspacePaths(root, name);
    if (existing && existing.workspacePath !== root) {
      throw new Error(
        "Changing the workspace location needs a separate migration. The existing workspace was not changed."
      );
    }
    const nameChanged = existing !== null && existing.serverName !== name;
    const oldPath = existing ? buildWorkspacePaths(root, existing.serverName).serverPath : null;
    if (nameChanged) {
      if (!oldPath || !import_fs.default.existsSync(oldPath) || !import_fs.default.statSync(oldPath).isDirectory()) {
        throw new Error("The current server folder is missing. Nothing was renamed.");
      }
      if (import_fs.default.existsSync(paths.serverPath)) {
        throw new Error(
          "A folder already exists with that name. Choose a different name."
        );
      }
      if (import_fs.default.existsSync(import_path.default.join(oldPath, "RustDedicated.exe"))) {
        throw new Error(
          "An installed Rust server cannot be renamed until server process handling is implemented."
        );
      }
    } else if (import_fs.default.existsSync(paths.serverPath)) {
      if (!import_fs.default.statSync(paths.serverPath).isDirectory()) {
        throw new Error("The server path is not a directory.");
      }
      if (!existing && import_fs.default.readdirSync(paths.serverPath).length > 0) {
        throw new Error(
          "The chosen server directory already contains files. Importing existing servers is not supported yet."
        );
      }
    }
    for (const directory of [
      paths.steamCMDPath,
      paths.rustServersPath,
      paths.userPreferencesPath
    ]) {
      import_fs.default.mkdirSync(directory, { recursive: true });
    }
    if (nameChanged && oldPath) {
      import_fs.default.renameSync(oldPath, paths.serverPath);
      renamedFrom = oldPath;
      renamedTo = paths.serverPath;
    } else {
      import_fs.default.mkdirSync(paths.serverPath, { recursive: true });
    }
    const configPath = getConfigurationPath();
    import_fs.default.mkdirSync(import_path.default.dirname(configPath), { recursive: true });
    const temporaryPath = configPath + ".tmp";
    import_fs.default.writeFileSync(
      temporaryPath,
      JSON.stringify({ workspacePath: root, serverName: name }, null, 2),
      "utf8"
    );
    import_fs.default.renameSync(temporaryPath, configPath);
    return { success: true, status: getInstallationStatus() };
  } catch (err) {
    if (renamedFrom && renamedTo && import_fs.default.existsSync(renamedTo) && !import_fs.default.existsSync(renamedFrom)) {
      try {
        import_fs.default.renameSync(renamedTo, renamedFrom);
      } catch (rollbackError) {
        console.error("Failed to roll back the server folder rename:", rollbackError);
        return {
          success: false,
          error: "The save failed and the folder rename could not be undone. Check RustServers in File Explorer before trying again."
        };
      }
    }
    console.error("Failed to save workspace:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
function registerInstallationHandlers() {
  import_electron2.ipcMain.handle("installation:getStatus", () => getInstallationStatus());
  import_electron2.ipcMain.handle("installation:selectDirectory", () => selectWorkspaceDirectory());
  import_electron2.ipcMain.handle(
    "installation:saveDirectory",
    (_event, workspacePath, serverName) => saveWorkspaceDirectory(workspacePath, serverName)
  );
}

// electron.ts
var isDev = !import_electron3.app.isPackaged;
var consolidatedDataRoot = import_path2.default.join(import_electron3.app.getAppPath(), "app-data", "RustServerManager");
var userThemesDir = import_path2.default.join(consolidatedDataRoot, "themes");
var userApiServicesDirBase = import_path2.default.join(consolidatedDataRoot, "apiServices");
var userApiServicesPath = import_path2.default.join(userApiServicesDirBase, "apiServices.json");
var userserverMessagesDir = import_path2.default.join(consolidatedDataRoot, "serverMessages");
var userserverMessagesPath = import_path2.default.join(userserverMessagesDir, "serverMessages.json");
var userAdminUserDir = import_path2.default.join(consolidatedDataRoot, "Admin");
var userAdminUserPath = import_path2.default.join(userAdminUserDir, "admin.json");
var userWhitelistUserDir = import_path2.default.join(consolidatedDataRoot, "Whitelist");
var userWhitelistUserPath = import_path2.default.join(userWhitelistUserDir, "whitelist.json");
var userRulesDir = import_path2.default.join(consolidatedDataRoot, "rules");
var userLanguageFilterDir = import_path2.default.join(consolidatedDataRoot, "languageFilter");
var userLanguageFilterPath = import_path2.default.join(userLanguageFilterDir, "languageFilter.json");
var userAntiCheatDir = import_path2.default.join(consolidatedDataRoot, "antiCheat");
var userAntiCheatPath = import_path2.default.join(userAntiCheatDir, "AntiCheat.json");
var userOtherStuffDir = import_path2.default.join(consolidatedDataRoot, "otherStuff");
var userOtherStuffPath = import_path2.default.join(userOtherStuffDir, "OtherStuff.json");
if (!import_fs2.default.existsSync(consolidatedDataRoot)) {
  import_fs2.default.mkdirSync(consolidatedDataRoot, { recursive: true });
}
for (const dir of [
  userThemesDir,
  userApiServicesDirBase,
  userserverMessagesDir,
  userAdminUserDir,
  userWhitelistUserDir,
  userRulesDir,
  userLanguageFilterDir,
  userAntiCheatDir,
  userOtherStuffDir
]) {
  if (!import_fs2.default.existsSync(dir)) import_fs2.default.mkdirSync(dir, { recursive: true });
}
var sourceThemesDir = isDev ? import_path2.default.join(__dirname, "../src/pages/settings/settingsTabs/themes") : import_path2.default.join(process.resourcesPath, "themes");
function migrateThemesOnStartup() {
  const marker = import_path2.default.join(userThemesDir, ".migrated");
  if (import_fs2.default.existsSync(marker)) return;
  if (!import_fs2.default.existsSync(userThemesDir)) return;
  for (const id of import_fs2.default.readdirSync(userThemesDir)) {
    const themeDir = import_path2.default.join(userThemesDir, id);
    const jsonPath = import_path2.default.join(themeDir, "theme.json");
    if (!import_fs2.default.existsSync(jsonPath)) continue;
    try {
      const raw = import_fs2.default.readFileSync(jsonPath, "utf8");
      const t = JSON.parse(raw);
      if (t.logo && typeof t.logo === "string" && !t.logo.startsWith("theme://") && !t.logo.startsWith("http")) {
        const clean = t.logo.replace(/^\//, "");
        const ext = import_path2.default.extname(clean).toLowerCase();
        if (!(ext === ".ttf" || ext === ".otf" || ext === ".woff" || ext === ".woff2")) {
          if (!clean.startsWith("images/") && !clean.startsWith("icons/")) t.logo = `images/${clean}`;
          else t.logo = clean;
        }
      }
      if (t.icons && typeof t.icons === "object") {
        for (const k of Object.keys(t.icons)) {
          const v = t.icons[k];
          if (!v || typeof v !== "string") continue;
          if (v.startsWith("theme://") || v.startsWith("http")) continue;
          const clean = v.replace(/^\//, "");
          if (!clean.startsWith("icons/")) t.icons[k] = `icons/${clean}`;
          else t.icons[k] = clean;
        }
      }
      if (t.font && typeof t.font === "string" && !t.font.startsWith("theme://") && !t.font.startsWith("http")) {
        const clean = t.font.replace(/^\//, "");
        t.font = clean.startsWith("fonts/") ? clean : `fonts/${clean}`;
      }
      if (t.bodyFont && typeof t.bodyFont === "string" && !t.bodyFont.startsWith("theme://") && !t.bodyFont.startsWith("http")) {
        const clean = t.bodyFont.replace(/^\//, "");
        t.bodyFont = clean.startsWith("fonts/") ? clean : `fonts/${clean}`;
      }
      import_fs2.default.writeFileSync(jsonPath, JSON.stringify(t, null, 2), "utf8");
    } catch (err) {
      console.warn("Migration failed for", jsonPath, err);
    }
  }
  try {
    import_fs2.default.writeFileSync(marker, String(Date.now()), "utf8");
  } catch {
  }
}
function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function copyFolder(src, dest) {
  if (!import_fs2.default.existsSync(src)) return;
  if (!import_fs2.default.existsSync(dest)) import_fs2.default.mkdirSync(dest, { recursive: true });
  for (const item of import_fs2.default.readdirSync(src)) {
    const srcPath = import_path2.default.join(src, item);
    const destPath = import_path2.default.join(dest, item);
    if (import_fs2.default.lstatSync(srcPath).isDirectory()) copyFolder(srcPath, destPath);
    else import_fs2.default.copyFileSync(srcPath, destPath);
  }
}
function ensureThemeFolderComplete(sourceThemeFolder, destThemeFolder) {
  if (!import_fs2.default.existsSync(destThemeFolder)) import_fs2.default.mkdirSync(destThemeFolder, { recursive: true });
  const requiredRel = ["theme.json", "fonts", "icons", "images"];
  for (const rel of requiredRel) {
    const srcPath = import_path2.default.join(sourceThemeFolder, rel);
    const destPath = import_path2.default.join(destThemeFolder, rel);
    if (!import_fs2.default.existsSync(srcPath)) continue;
    if (import_fs2.default.lstatSync(srcPath).isFile()) {
      if (!import_fs2.default.existsSync(destPath)) import_fs2.default.mkdirSync(import_path2.default.dirname(destPath), { recursive: true });
      if (!import_fs2.default.existsSync(destPath)) import_fs2.default.copyFileSync(srcPath, destPath);
      continue;
    }
    if (import_fs2.default.existsSync(destPath)) {
      copyFolder(srcPath, destPath);
    } else {
      copyFolder(srcPath, destPath);
    }
  }
}
if (import_fs2.default.existsSync(sourceThemesDir)) {
  for (const folder of import_fs2.default.readdirSync(sourceThemesDir)) {
    const src = import_path2.default.join(sourceThemesDir, folder);
    const dest = import_path2.default.join(userThemesDir, folder);
    if (!import_fs2.default.existsSync(src)) continue;
    if (!import_fs2.default.lstatSync(src).isDirectory()) continue;
    ensureThemeFolderComplete(src, dest);
  }
}
function registerThemeProtocol() {
  import_electron3.protocol.registerFileProtocol("theme", (request, callback) => {
    try {
      let url = request.url;
      if (!url.startsWith("theme://")) return callback({ path: "" });
      url = url.slice("theme://".length);
      const [themeId, ...rest] = url.split("/");
      if (!themeId) return callback({ path: "" });
      const relPath = rest.join("/");
      const absPath = import_path2.default.join(userThemesDir, themeId, relPath);
      if (!import_fs2.default.existsSync(absPath)) return callback({ path: "" });
      return callback({ path: absPath });
    } catch (err) {
      console.error("theme protocol error:", err);
      return callback({ path: "" });
    }
  });
}
function resolveThemeUrl(themeId, p) {
  if (!p) return null;
  if (p.startsWith("theme://")) return p;
  if (p.startsWith("/icons/") || p.startsWith("icons/")) {
    const file = p.replace(/^\/?icons\//, "");
    const filePath = import_path2.default.join(userThemesDir, themeId, "icons", file);
    return (0, import_url.pathToFileURL)(filePath).href;
  }
  if (p.startsWith("/images/") || p.startsWith("images/")) {
    const file = p.replace(/^\/?images\//, "");
    const filePath = import_path2.default.join(userThemesDir, themeId, "images", file);
    return (0, import_url.pathToFileURL)(filePath).href;
  }
  const normalized = p.replace(/^\//, "");
  const ext = import_path2.default.extname(normalized).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".svg", ".gif", ".webp"].includes(ext)) {
    const imagePath = import_path2.default.join(userThemesDir, themeId, "images", normalized);
    if (import_fs2.default.existsSync(imagePath)) return (0, import_url.pathToFileURL)(imagePath).href;
    const iconPath = import_path2.default.join(userThemesDir, themeId, "icons", normalized);
    if (import_fs2.default.existsSync(iconPath)) return (0, import_url.pathToFileURL)(iconPath).href;
  }
  if (p.startsWith("/fonts/") || p.startsWith("fonts/")) {
    const file = p.replace(/^\/?fonts\//, "");
    const filePath = import_path2.default.join(userThemesDir, themeId, "fonts", file);
    return (0, import_url.pathToFileURL)(filePath).href;
  }
  if (p.startsWith("http")) return p;
  return p;
}
function loadThemesFromDisk() {
  const themes = [];
  if (!import_fs2.default.existsSync(userThemesDir)) return themes;
  for (const folder of import_fs2.default.readdirSync(userThemesDir)) {
    const themeFolder = import_path2.default.join(userThemesDir, folder);
    const jsonPath = import_path2.default.join(themeFolder, "theme.json");
    if (!import_fs2.default.existsSync(jsonPath)) continue;
    try {
      const raw = import_fs2.default.readFileSync(jsonPath, "utf8");
      const theme = JSON.parse(raw);
      const id = theme.id ?? folder;
      theme.id = id;
      theme.name ??= folder;
      const loadedTheme = {
        ...theme,
        logo: resolveThemeUrl(id, theme.logo ?? null),
        font: resolveThemeUrl(id, theme.font ?? null),
        bodyFont: resolveThemeUrl(id, theme.bodyFont ?? null),
        icons: {
          dashboard: resolveThemeUrl(id, theme.icons?.dashboard ?? null),
          servers: resolveThemeUrl(id, theme.icons?.servers ?? null),
          players: resolveThemeUrl(id, theme.icons?.players ?? null),
          console: resolveThemeUrl(id, theme.icons?.console ?? null),
          settings: resolveThemeUrl(id, theme.icons?.settings ?? null),
          carbon: resolveThemeUrl(id, theme.icons?.carbon ?? null),
          oxide: resolveThemeUrl(id, theme.icons?.oxide ?? null),
          serverinstaller: resolveThemeUrl(id, theme.icons?.serverinstaller ?? null),
          pluginmanager: resolveThemeUrl(id, theme.icons?.pluginmanager ?? null)
        }
      };
      themes.push(loadedTheme);
    } catch {
    }
  }
  return themes;
}
import_electron3.ipcMain.handle("themes:save", async (_event, theme) => {
  if (!theme.id) theme.id = slugify(theme.name || import_crypto.default.randomUUID());
  const themeFolder = import_path2.default.join(userThemesDir, theme.id);
  if (!import_fs2.default.existsSync(themeFolder)) import_fs2.default.mkdirSync(themeFolder, { recursive: true });
  const imagesDir = import_path2.default.join(themeFolder, "images");
  const iconsDir = import_path2.default.join(themeFolder, "icons");
  const fontsDir = import_path2.default.join(themeFolder, "fonts");
  import_fs2.default.mkdirSync(imagesDir, { recursive: true });
  import_fs2.default.mkdirSync(iconsDir, { recursive: true });
  import_fs2.default.mkdirSync(fontsDir, { recursive: true });
  function copyBuiltinAsset(relPath, destFolder) {
    const clean = relPath.replace(/^\//, "");
    const prodSrc = import_path2.default.join(process.resourcesPath, clean);
    const devSrc = import_path2.default.join(__dirname, "../public", clean);
    let sourcePath = null;
    if (import_fs2.default.existsSync(prodSrc)) sourcePath = prodSrc;
    else if (import_fs2.default.existsSync(devSrc)) sourcePath = devSrc;
    else {
      const basename = import_path2.default.basename(clean);
      try {
        const stack = [sourceThemesDir];
        while (stack.length) {
          const dir = stack.pop();
          try {
            for (const entry of import_fs2.default.readdirSync(dir)) {
              const full = import_path2.default.join(dir, entry);
              try {
                const stat = import_fs2.default.lstatSync(full);
                if (stat.isDirectory()) stack.push(full);
                else if (stat.isFile() && entry === basename) {
                  sourcePath = full;
                  stack.length = 0;
                  break;
                }
              } catch {
              }
            }
          } catch {
          }
        }
      } catch {
      }
    }
    if (!sourcePath || !import_fs2.default.existsSync(sourcePath)) {
      console.warn("Built-in asset not found, skipping copy:", prodSrc, devSrc);
      return import_path2.default.basename(clean);
    }
    const fileName = import_path2.default.basename(sourcePath);
    import_fs2.default.copyFileSync(sourcePath, import_path2.default.join(destFolder, fileName));
    return fileName;
  }
  let finalLogo = null;
  if (theme.logo?.startsWith("theme://")) finalLogo = theme.logo;
  else if (theme.logo?.startsWith("/images/")) finalLogo = "images/" + copyBuiltinAsset(theme.logo, imagesDir);
  else if (theme.logo?.startsWith("http")) finalLogo = theme.logo;
  const iconKeys = [
    "dashboard",
    "servers",
    "players",
    "console",
    "settings",
    "carbon",
    "oxide",
    "serverinstaller",
    "pluginmanager"
  ];
  const finalIcons = Object.fromEntries(
    iconKeys.map((k) => [k, null])
  );
  for (const key of iconKeys) {
    const iconPath = theme.icons?.[key] ?? null;
    if (!iconPath) {
      finalIcons[key] = null;
      continue;
    }
    if (iconPath.startsWith("theme://")) {
      finalIcons[key] = iconPath;
      continue;
    }
    const isIconsBuiltin = iconPath.startsWith("/icons/") || iconPath.startsWith("icons/");
    if (isIconsBuiltin) {
      try {
        const fileName = copyBuiltinAsset(iconPath, iconsDir);
        finalIcons[key] = `icons/${fileName}`;
      } catch {
        finalIcons[key] = `icons/${import_path2.default.basename(iconPath)}`;
      }
      continue;
    }
    if (iconPath.startsWith("http://") || iconPath.startsWith("https://")) {
      finalIcons[key] = iconPath;
      continue;
    }
    finalIcons[key] = iconPath;
  }
  function resolveFont(fontPath) {
    if (!fontPath) return null;
    if (fontPath.startsWith("theme://")) return fontPath;
    if (fontPath.startsWith("/fonts/")) {
      const fileName = copyBuiltinAsset(fontPath, fontsDir);
      return `fonts/${fileName}`;
    }
    if (fontPath.startsWith("http")) return fontPath;
    return null;
  }
  const finalFont = resolveFont(theme.font);
  const finalBodyFont = resolveFont(theme.bodyFont);
  const finalTheme = {
    ...theme,
    logo: finalLogo,
    icons: finalIcons,
    font: finalFont,
    bodyFont: finalBodyFont
  };
  finalTheme.logoSource = finalTheme.logoSource ?? "builtin";
  finalTheme.iconsSource = finalTheme.iconsSource ?? "builtin";
  finalTheme.fontSource = finalTheme.fontSource ?? "builtin";
  finalTheme.bodyFontSource = finalTheme.bodyFontSource ?? "builtin";
  finalTheme.logoOriginal = finalTheme.logoOriginal ?? null;
  finalTheme.fontOriginal = finalTheme.fontOriginal ?? null;
  finalTheme.bodyFontOriginal = finalTheme.bodyFontOriginal ?? null;
  finalTheme.uploadedIconNames = finalTheme.uploadedIconNames ?? null;
  finalTheme.iconPack = finalTheme.iconPack ?? null;
  finalTheme.iconUrlBase = finalTheme.iconUrlBase ?? null;
  import_fs2.default.writeFileSync(import_path2.default.join(themeFolder, "theme.json"), JSON.stringify(finalTheme, null, 2));
  return true;
});
import_electron3.ipcMain.handle("themes:loadAll", () => loadThemesFromDisk());
import_electron3.ipcMain.handle("fonts:list", () => {
  try {
    const devFontsDir = import_path2.default.join(__dirname, "../public/fonts");
    const prodFontsDir = import_path2.default.join(process.resourcesPath, "fonts");
    const fontsDir = import_fs2.default.existsSync(prodFontsDir) ? prodFontsDir : devFontsDir;
    if (!import_fs2.default.existsSync(fontsDir)) return [];
    const files = import_fs2.default.readdirSync(fontsDir).filter((f) => {
      const lower = f.toLowerCase();
      return lower.endsWith(".ttf") || lower.endsWith(".otf") || lower.endsWith(".woff") || lower.endsWith(".woff2");
    }).sort((a, b) => a.localeCompare(b));
    return files;
  } catch (err) {
    console.warn("fonts:list failed:", err);
    return [];
  }
});
import_electron3.ipcMain.handle("theme:saveIcon", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const themeIconDir = import_path2.default.join(userThemesDir, themeId, "icons");
  await import_fs2.default.promises.mkdir(themeIconDir, { recursive: true });
  const filePath = import_path2.default.join(themeIconDir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/icons/${filename}`;
});
import_electron3.ipcMain.handle("theme:saveLogo", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const dir = import_path2.default.join(userThemesDir, themeId, "images");
  await import_fs2.default.promises.mkdir(dir, { recursive: true });
  const filePath = import_path2.default.join(dir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/images/${filename}`;
});
import_electron3.ipcMain.handle("theme:saveFont", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const dir = import_path2.default.join(userThemesDir, themeId, "fonts");
  await import_fs2.default.promises.mkdir(dir, { recursive: true });
  const filePath = import_path2.default.join(dir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/fonts/${filename}`;
});
import_electron3.ipcMain.handle("themes:delete", async (_event, themeId) => {
  try {
    const themeFolder = import_path2.default.join(userThemesDir, themeId);
    if (!import_fs2.default.existsSync(themeFolder)) return { success: false, error: "Theme not found" };
    import_fs2.default.rmSync(themeFolder, { recursive: true, force: true });
    return { success: true };
  } catch (err) {
    console.error("Failed to delete theme:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("languageFilter:load", () => {
  try {
    if (!import_fs2.default.existsSync(userLanguageFilterPath)) return null;
    const raw = import_fs2.default.readFileSync(userLanguageFilterPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      enable: !!parsed.enable,
      wordList: Array.isArray(parsed.wordList) ? parsed.wordList.map(String) : [],
      kickReason: typeof parsed.kickReason === "string" ? parsed.kickReason : "",
      numWarnings: typeof parsed.numWarnings === "number" ? parsed.numWarnings : 0
    };
  } catch (err) {
    console.error("Failed to load language filter settings:", err);
    return null;
  }
});
import_electron3.ipcMain.handle("languageFilter:save", async (_event, settings) => {
  try {
    const safe = {
      enable: !!settings.enable,
      wordList: Array.isArray(settings.wordList) ? settings.wordList.map(String) : [],
      kickReason: typeof settings.kickReason === "string" ? settings.kickReason : "",
      numWarnings: typeof settings.numWarnings === "number" && Number.isFinite(settings.numWarnings) ? settings.numWarnings : 0
    };
    import_fs2.default.writeFileSync(userLanguageFilterPath, JSON.stringify(safe, null, 2), "utf8");
    return { success: true };
  } catch (err) {
    console.error("Failed to save language filter settings:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("AntiCheat:load", () => {
  try {
    if (!import_fs2.default.existsSync(userAntiCheatPath)) return null;
    const raw = import_fs2.default.readFileSync(userAntiCheatPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      autoKick: !!parsed.autoKick,
      autoBan: !!parsed.autoBan,
      banIP: !!parsed.banIP,
      banHours: typeof parsed.banHours === "number" ? parsed.banHours : 0,
      banVoilations: !!parsed.banVoilations,
      banVioNo: typeof parsed.banVioNo === "number" ? parsed.banVioNo : 0,
      banXbans: !!parsed.banXbans,
      xBansHours: typeof parsed.xBansHours === "number" ? parsed.xBansHours : 0,
      banVAC: !!parsed.banVAC,
      vacBans: typeof parsed.vacBans === "number" ? parsed.vacBans : 0,
      banGame: !!parsed.banGame,
      gamBanHours: typeof parsed.gamBanHours === "number" ? parsed.gamBanHours : 0,
      daysSinceLast: !!parsed.daysSinceLast,
      lastBanHours: typeof parsed.lastBanHours === "number" ? parsed.lastBanHours : 0
    };
  } catch (err) {
    console.error("Failed to load Anti Cheat settings:", err);
    return null;
  }
});
import_electron3.ipcMain.handle("AntiCheat:save", async (_event, settings) => {
  try {
    const errors = [];
    if (settings.banIP && (!settings.banHours || settings.banHours <= 0)) errors.push("Please set the number of hours for IP bans.");
    if (settings.banVoilations && (!settings.banVioNo || settings.banVioNo <= 0)) errors.push("Please set the maximum number of violations allowed.");
    if (settings.banXbans && (!settings.xBansHours || settings.xBansHours <= 0)) errors.push("Please set the number of combined VAC and Game bans allowed.");
    if (settings.banVAC && (!settings.vacBans || settings.vacBans <= 0)) errors.push("Please set the number of VAC bans allowed.");
    if (settings.banGame && (!settings.gamBanHours || settings.gamBanHours <= 0)) errors.push("Please set the number of game bans allowed.");
    if (settings.daysSinceLast && (!settings.lastBanHours || settings.lastBanHours <= 0)) errors.push("Please set the game ban limit for the days-since-last check.");
    if (errors.length) {
      return { success: false, error: "Missing values found:\n" + errors.join("\n") };
    }
    const safe = {
      autoKick: !!settings.autoKick,
      autoBan: !!settings.autoBan,
      banIP: !!settings.banIP,
      banHours: typeof settings.banHours === "number" ? settings.banHours : 0,
      banVoilations: !!settings.banVoilations,
      banVioNo: typeof settings.banVioNo === "number" ? settings.banVioNo : 0,
      banXbans: !!settings.banXbans,
      xBansHours: typeof settings.xBansHours === "number" ? settings.xBansHours : 0,
      banVAC: !!settings.banVAC,
      vacBans: typeof settings.vacBans === "number" ? settings.vacBans : 0,
      banGame: !!settings.banGame,
      gamBanHours: typeof settings.gamBanHours === "number" ? settings.gamBanHours : 0,
      daysSinceLast: !!settings.daysSinceLast,
      lastBanHours: typeof settings.lastBanHours === "number" ? settings.lastBanHours : 0
    };
    import_fs2.default.writeFileSync(userAntiCheatPath, JSON.stringify(safe, null, 2), "utf8");
    return { success: true };
  } catch (err) {
    console.error("Failed to save Anti Cheat settings:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("OtherStuff:load", () => {
  try {
    if (!import_fs2.default.existsSync(userOtherStuffPath)) return null;
    const raw = import_fs2.default.readFileSync(userOtherStuffPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      enableHP: !!parsed.enableHP,
      chatWarn: !!parsed.chatWarn,
      pingMax: typeof parsed.pingMax === "number" ? parsed.pingMax : 0,
      warnNo: typeof parsed.warnNo === "number" ? parsed.warnNo : 0,
      chatRegEx: typeof parsed.chatRegEx === "string" ? parsed.chatRegEx : "",
      regExForm: Array.isArray(parsed.regExForm) ? parsed.regExForm.map(String) : [],
      invalCharName: !!parsed.invalCharName,
      invalNameReas: typeof parsed.invalNameReas === "string" ? parsed.invalNameReas : "",
      whenWipe: !!parsed.whenWipe,
      wipeInfo: typeof parsed.wipeInfo === "string" ? parsed.wipeInfo : ""
    };
  } catch (err) {
    console.error("Failed to load OtherStuff settings:", err);
    return null;
  }
});
import_electron3.ipcMain.handle("OtherStuff:save", async (_event, settings) => {
  try {
    const errors = [];
    if (settings.enableHP) {
      if (!settings.chatWarn) errors.push("Please enable Chat Warnings.");
      if (!settings.pingMax || settings.pingMax <= 1) errors.push("Please set a maximum ping limit.");
      if (!settings.warnNo || settings.warnNo <= 1) errors.push("Please set the number of warnings allowed.");
    }
    if (settings.invalCharName && (!settings.invalNameReas || settings.invalNameReas.trim() === "")) {
      errors.push("Please provide a reason for invalid character names.");
    }
    if (settings.whenWipe && (!settings.wipeInfo || settings.wipeInfo.trim() === "")) {
      errors.push("Please provide the wipe information details.");
    }
    if (errors.length) {
      return { success: false, error: "Missing values found:\n" + errors.join("\n") };
    }
    const safe = {
      enableHP: !!settings.enableHP,
      chatWarn: !!settings.chatWarn,
      pingMax: typeof settings.pingMax === "number" ? settings.pingMax : 0,
      warnNo: typeof settings.warnNo === "number" ? settings.warnNo : 0,
      chatRegEx: typeof settings.chatRegEx === "string" ? settings.chatRegEx : "",
      regExForm: Array.isArray(settings.regExForm) ? settings.regExForm.map(String) : [],
      invalCharName: !!settings.invalCharName,
      invalNameReas: typeof settings.invalNameReas === "string" ? settings.invalNameReas : "",
      whenWipe: !!settings.whenWipe,
      wipeInfo: typeof settings.wipeInfo === "string" ? settings.wipeInfo : ""
    };
    import_fs2.default.writeFileSync(userOtherStuffPath, JSON.stringify(safe, null, 2), "utf8");
    return { success: true };
  } catch (err) {
    console.error("Failed to save OtherStuff settings:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("rules:loadAll", () => {
  try {
    if (!import_fs2.default.existsSync(userRulesDir)) return [];
    const files = import_fs2.default.readdirSync(userRulesDir).filter((f) => f.endsWith(".json"));
    return files.map((file) => {
      const filePath = import_path2.default.join(userRulesDir, file);
      const content = import_fs2.default.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(content);
      return { ...parsed, fileName: file };
    });
  } catch (err) {
    console.error("Failed to load rules:", err);
    return [];
  }
});
import_electron3.ipcMain.handle("rules:save", async (_event, rule) => {
  try {
    const fileName = `${String(rule.ruleName ?? "rule").replace(/\s+/g, "_")}_${Date.now()}.json`;
    const filePath = import_path2.default.join(userRulesDir, fileName);
    import_fs2.default.writeFileSync(filePath, JSON.stringify(rule, null, 2), "utf8");
    return { success: true, fileName };
  } catch (err) {
    console.error("Failed to save rule:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("rules:delete", async (_event, fileName) => {
  try {
    const filePath = import_path2.default.join(userRulesDir, fileName);
    if (!import_fs2.default.existsSync(filePath)) return { success: false, error: "File not found" };
    import_fs2.default.unlinkSync(filePath);
    return { success: true };
  } catch (err) {
    console.error("Failed to delete rule:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("apiServices:load", () => {
  try {
    if (!import_fs2.default.existsSync(userApiServicesPath)) return null;
    const raw = import_fs2.default.readFileSync(userApiServicesPath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to load apiServices settings:", err);
    return null;
  }
});
import_electron3.ipcMain.handle("apiServices:save", async (_event, settings) => {
  try {
    import_fs2.default.writeFileSync(userApiServicesPath, JSON.stringify(settings, null, 2), "utf8");
    return { success: true };
  } catch (err) {
    console.error("Failed to save apiServices settings:", err);
    return { success: false, error: String(err) };
  }
});
import_electron3.ipcMain.handle("AdminUser:load", () => {
  try {
    if (!import_fs2.default.existsSync(userAdminUserPath)) {
      return null;
    }
    const raw = import_fs2.default.readFileSync(
      userAdminUserPath,
      "utf8"
    );
    return JSON.parse(raw);
  } catch (err) {
    console.error(
      "Failed to load Admin settings:",
      err
    );
    throw new Error("Failed to load Admin settings.");
  }
});
import_electron3.ipcMain.handle("AdminUser:save", async (_event, settings) => {
  try {
    import_fs2.default.mkdirSync(userAdminUserDir, {
      recursive: true
    });
    import_fs2.default.writeFileSync(
      userAdminUserPath,
      JSON.stringify(settings, null, 2),
      "utf8"
    );
    return {
      success: true
    };
  } catch (err) {
    console.error(
      "Failed to save Admin settings:",
      err
    );
    return {
      success: false,
      error: String(err)
    };
  }
});
import_electron3.ipcMain.handle("WhitelistUser:load", () => {
  try {
    if (!import_fs2.default.existsSync(userWhitelistUserPath)) {
      return null;
    }
    const raw = import_fs2.default.readFileSync(
      userWhitelistUserPath,
      "utf8"
    );
    return JSON.parse(raw);
  } catch (err) {
    console.error(
      "Failed to load Whitelist settings:",
      err
    );
    throw new Error("Failed to load Whitelist settings.");
  }
});
import_electron3.ipcMain.handle("WhitelistUser:save", async (_event, settings) => {
  try {
    import_fs2.default.mkdirSync(userWhitelistUserDir, {
      recursive: true
    });
    import_fs2.default.writeFileSync(
      userWhitelistUserPath,
      JSON.stringify(settings, null, 2),
      "utf8"
    );
    return {
      success: true
    };
  } catch (err) {
    console.error(
      "Failed to save Whitelist settings:",
      err
    );
    return {
      success: false,
      error: String(err)
    };
  }
});
import_electron3.ipcMain.handle("serverMessages:load", () => {
  try {
    if (!import_fs2.default.existsSync(userserverMessagesPath)) {
      return [];
    }
    const raw = import_fs2.default.readFileSync(
      userserverMessagesPath,
      "utf8"
    );
    const parsed = JSON.parse(raw);
    const messages = Array.isArray(parsed) ? parsed : [parsed];
    return messages.map((message) => ({
      messageName: typeof message.messageName === "string" ? message.messageName : "",
      id: typeof message.id === "string" ? message.id : import_crypto.default.randomUUID(),
      enable: !!message.enable,
      sayWhat: typeof message.sayWhat === "string" ? message.sayWhat : "",
      everyMins: typeof message.everyMins === "number" ? message.everyMins : 0
    }));
  } catch (err) {
    console.error(
      "Failed to load serverMessages settings:",
      err
    );
    return [];
  }
});
import_electron3.ipcMain.handle("serverMessages:save", async (_event, settings) => {
  try {
    const errors = [];
    for (const setting of settings) {
      if (setting.enable && (!setting.sayWhat || setting.sayWhat.trim() === "")) errors.push("Please enter your message.");
      if (setting.enable && (!setting.everyMins || setting.everyMins <= 0)) errors.push("Please enter the frequency of the message.");
    }
    if (errors.length) {
      return { success: false, error: "Missing values found:\n" + errors.join("\n") };
    }
    const safe = settings.map((message) => ({
      messageName: typeof message.messageName === "string" ? message.messageName : "",
      id: typeof message.id === "string" ? message.id : import_crypto.default.randomUUID(),
      enable: !!message.enable,
      sayWhat: typeof message.sayWhat === "string" ? message.sayWhat : "",
      everyMins: typeof message.everyMins === "number" ? message.everyMins : 0
    }));
    import_fs2.default.writeFileSync(userserverMessagesPath, JSON.stringify(safe, null, 2), "utf8");
    return { success: true };
  } catch (err) {
    console.error("Failed to save serverMessages settings:", err);
    return { success: false, error: String(err) };
  }
});
var mainWindow = null;
function createWindow() {
  mainWindow = new import_electron3.BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: import_path2.default.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  });
  if (isDev) mainWindow.loadURL("http://localhost:5173/");
  else mainWindow.loadFile(import_path2.default.join(__dirname, "../dist/index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}
import_electron3.app.whenReady().then(() => {
  migrateThemesOnStartup();
  registerThemeProtocol();
  registerInstallationHandlers();
  registerSteamCMDHandlers(getInstallationStatus);
  createWindow();
  import_electron3.app.on("activate", () => {
    if (import_electron3.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
import_electron3.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") import_electron3.app.quit();
});
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  resolveThemeUrl
});
