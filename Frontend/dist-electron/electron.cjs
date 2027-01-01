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
var import_electron9 = require("electron");
var import_crypto = __toESM(require("crypto"));
var import_fs2 = __toESM(require("fs"));
var import_path2 = __toESM(require("path"));
var import_url = require("url");

// backend/installationManager.ts
var import_electron3 = require("electron");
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

// backend/rustServerInstaller.ts
var import_electron2 = require("electron");
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_child_process2 = require("node:child_process");
var RUST_APP_ID = "258550";
var busy2 = false;
function getRustReadyRecordPath(serverPath) {
  const workspacePath = import_node_path2.default.dirname(import_node_path2.default.dirname(serverPath));
  return import_node_path2.default.join(
    workspacePath,
    "UserPreferences",
    "rust-server-ready.json"
  );
}
function isRustServerReady(serverPath) {
  try {
    const executable = import_node_path2.default.join(
      serverPath,
      "RustDedicated.exe"
    );
    const recordPath = getRustReadyRecordPath(serverPath);
    const record = JSON.parse(
      import_node_fs2.default.readFileSync(recordPath, "utf8")
    );
    const stat = import_node_fs2.default.statSync(executable);
    return stat.isFile() && import_node_path2.default.resolve(record.serverPath) === import_node_path2.default.resolve(serverPath) && record.exeSize === stat.size && record.exeModified === stat.mtimeMs;
  } catch {
    return false;
  }
}
function markRustServerReady(serverPath) {
  const executable = import_node_path2.default.join(
    serverPath,
    "RustDedicated.exe"
  );
  const stat = import_node_fs2.default.statSync(executable);
  const recordPath = getRustReadyRecordPath(serverPath);
  const record = {
    serverPath: import_node_path2.default.resolve(serverPath),
    exeSize: stat.size,
    exeModified: stat.mtimeMs,
    verifiedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  import_node_fs2.default.mkdirSync(
    import_node_path2.default.dirname(recordPath),
    { recursive: true }
  );
  const temporaryPath = recordPath + ".tmp";
  import_node_fs2.default.writeFileSync(
    temporaryPath,
    JSON.stringify(record, null, 2),
    "utf8"
  );
  import_node_fs2.default.renameSync(
    temporaryPath,
    recordPath
  );
}
function emit2(sender, progress) {
  if (!sender.isDestroyed()) {
    sender.send("rustserver:progress", progress);
  }
}
function isFile(filePath) {
  try {
    return import_node_fs2.default.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
function isDirectory(directory) {
  try {
    return import_node_fs2.default.statSync(directory).isDirectory();
  } catch {
    return false;
  }
}
function runSteamCMD(executable, args, sender) {
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process2.spawn)(executable, args, {
      windowsHide: true,
      shell: false,
      cwd: import_node_path2.default.dirname(executable)
    });
    let recentOutput = "";
    let pendingLine = "";
    let confirmedSuccess = false;
    let settled = false;
    function processLine(line) {
      const text = line.trim();
      if (!text) return;
      recentOutput = (recentOutput + "\n" + text).slice(-4e3);
      if (/Success!\s*App ['"]?258550['"]? fully installed/i.test(text)) {
        confirmedSuccess = true;
      }
      const progressMatch = text.match(
        /progress:\s*(\d+(?:\.\d+)?)/i
      );
      if (sender) {
        if (progressMatch) {
          const percent = Number(progressMatch[1]);
          emit2(sender, {
            stage: "downloading",
            message: text.slice(0, 240),
            percent: Math.max(0, Math.min(100, percent))
          });
        } else {
          emit2(sender, {
            stage: "installing",
            message: text.slice(0, 240)
          });
        }
      }
    }
    function consume(chunk) {
      pendingLine += chunk.toString("utf8");
      const lines = pendingLine.split(/\r?\n/);
      pendingLine = lines.pop() ?? "";
      for (const line of lines) {
        processLine(line);
      }
    }
    child.stdout?.on("data", consume);
    child.stderr?.on("data", consume);
    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
    child.once("close", (code, signal) => {
      if (settled) return;
      settled = true;
      if (pendingLine.trim()) {
        processLine(pendingLine);
      }
      if (code !== 0) {
        reject(new Error(
          `SteamCMD exited with code ${code ?? "unknown"}${signal ? ` (${signal})` : ""}. ` + recentOutput.slice(-700)
        ));
        return;
      }
      if (!confirmedSuccess) {
        reject(new Error(
          "SteamCMD exited without confirming that Rust Dedicated Server was installed successfully. " + recentOutput.slice(-700)
        ));
        return;
      }
      resolve();
    });
  });
}
async function installRustServer(paths, sender) {
  if (busy2) {
    return {
      success: false,
      error: "A Rust Dedicated Server installation is already running."
    };
  }
  busy2 = true;
  try {
    if (process.platform !== "win32") {
      throw new Error(
        "Rust Dedicated Server installation currently supports Windows only."
      );
    }
    if (!paths.configured) {
      throw new Error(
        "Please configure your workspace before installing Rust."
      );
    }
    if (!paths.steamCMDInstalled) {
      throw new Error(
        "SteamCMD must be installed and initialised before installing Rust."
      );
    }
    if (!import_node_path2.default.isAbsolute(paths.steamCMDPath) || !import_node_path2.default.isAbsolute(paths.serverPath)) {
      throw new Error(
        "The configured installation paths are invalid."
      );
    }
    const steamCMDPath = import_node_path2.default.resolve(paths.steamCMDPath);
    const serverPath = import_node_path2.default.resolve(paths.serverPath);
    if (serverPath === steamCMDPath || serverPath.startsWith(steamCMDPath + import_node_path2.default.sep)) {
      throw new Error(
        "Rust cannot be installed inside the SteamCMD directory."
      );
    }
    const executable = import_node_path2.default.join(
      steamCMDPath,
      "steamcmd.exe"
    );
    if (!isFile(executable)) {
      throw new Error(
        "steamcmd.exe could not be found."
      );
    }
    if (isRustServerReady(paths.serverPath)) {
      throw new Error(
        "Rust Dedicated Server is already installed and verified. Server updates will be handled separately."
      );
    }
    if (!isDirectory(serverPath)) {
      throw new Error(
        "The configured Rust server directory is missing. Save the installation directory before continuing."
      );
    }
    emit2(sender, {
      stage: "preparing",
      message: "Preparing Rust Dedicated Server installation..."
    });
    const args = [
      "+force_install_dir",
      serverPath,
      "+login",
      "anonymous",
      "+app_update",
      RUST_APP_ID,
      "validate",
      "+quit"
    ];
    emit2(sender, {
      stage: "connecting",
      message: "Starting SteamCMD..."
    });
    await runSteamCMD(
      executable,
      args,
      sender
    );
    emit2(sender, {
      stage: "verifying",
      message: "Verifying Rust Dedicated Server installation..."
    });
    const rustExecutable = import_node_path2.default.join(
      serverPath,
      "RustDedicated.exe"
    );
    if (!isFile(rustExecutable)) {
      throw new Error(
        "SteamCMD completed, but RustDedicated.exe was not found."
      );
    }
    markRustServerReady(serverPath);
    emit2(sender, {
      stage: "complete",
      message: "Rust Dedicated Server installed and verified successfully.",
      percent: 100
    });
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    emit2(sender, {
      stage: "error",
      message
    });
    return {
      success: false,
      error: message
    };
  } finally {
    busy2 = false;
  }
}
async function validateExistingRustServer(steamCMDPath, serverPath) {
  if (busy2) {
    throw new Error(
      "Another Rust installation or validation is already running."
    );
  }
  busy2 = true;
  try {
    if (process.platform !== "win32") {
      throw new Error(
        "Rust validation currently supports Windows only."
      );
    }
    if (!import_node_path2.default.isAbsolute(steamCMDPath) || !import_node_path2.default.isAbsolute(serverPath)) {
      throw new Error(
        "The configured SteamCMD or Rust server path is invalid."
      );
    }
    const steamExecutable = import_node_path2.default.join(
      steamCMDPath,
      "steamcmd.exe"
    );
    const rustExecutable = import_node_path2.default.join(
      serverPath,
      "RustDedicated.exe"
    );
    if (!isFile(steamExecutable)) {
      throw new Error(
        "SteamCMD could not be found."
      );
    }
    if (!isFile(rustExecutable)) {
      throw new Error(
        "RustDedicated.exe could not be found."
      );
    }
    const args = [
      "+force_install_dir",
      import_node_path2.default.resolve(serverPath),
      "+login",
      "anonymous",
      "+app_update",
      RUST_APP_ID,
      "validate",
      "+quit"
    ];
    console.log(
      "[RSM Rust] Validating existing Rust installation..."
    );
    await runSteamCMD(
      steamExecutable,
      args
    );
    if (!isFile(rustExecutable)) {
      throw new Error(
        "SteamCMD completed, but RustDedicated.exe is missing."
      );
    }
    markRustServerReady(serverPath);
    console.log(
      "[RSM Rust] Existing Rust installation validated successfully."
    );
  } finally {
    busy2 = false;
  }
}
function registerRustServerHandlers(getPaths) {
  import_electron2.ipcMain.handle(
    "rustserver:install",
    async (event) => {
      try {
        const status = getPaths();
        return await installRustServer(
          status,
          event.sender
        );
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    }
  );
}

// backend/installationManager.ts
var DEFAULT_SERVER_NAME = "Server1";
function getConfigurationPath() {
  return import_path.default.join(import_electron3.app.getPath("userData"), "Rust Server Manager", "serverInfo", "workspace.json");
}
function getDefaultWorkspacePath() {
  return import_path.default.join(import_electron3.app.getPath("documents"), "RustServerManager");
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
  function isFile3(filePath) {
    try {
      return import_fs.default.statSync(filePath).isFile();
    } catch {
      return false;
    }
  }
  function hasRustFiles(directory) {
    try {
      if (!import_fs.default.statSync(directory).isDirectory()) {
        return false;
      }
      return import_fs.default.readdirSync(directory).length > 0;
    } catch {
      return false;
    }
  }
  return {
    configured: config !== null,
    ...paths,
    workspaceExists: import_fs.default.existsSync(paths.workspacePath),
    steamCMDPresent: isFile3(
      import_path.default.join(paths.steamCMDPath, "steamcmd.exe")
    ),
    steamCMDInstalled: isSteamCMDReady(
      paths.steamCMDPath
    ),
    rustPresent: hasRustFiles(
      paths.serverPath
    ),
    rustInstalled: isRustServerReady(
      paths.serverPath
    )
  };
}
async function selectWorkspaceDirectory() {
  const current = getInstallationStatus();
  const result = await import_electron3.dialog.showOpenDialog({
    title: "Select RSM Workspace Directory",
    defaultPath: import_fs.default.existsSync(current.workspacePath) ? current.workspacePath : import_electron3.app.getPath("documents"),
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
  import_electron3.ipcMain.handle("installation:getStatus", () => getInstallationStatus());
  import_electron3.ipcMain.handle("installation:selectDirectory", () => selectWorkspaceDirectory());
  import_electron3.ipcMain.handle(
    "installation:saveDirectory",
    (_event, workspacePath, serverName) => saveWorkspaceDirectory(workspacePath, serverName)
  );
}

// backend/frameworkManager.ts
var import_electron7 = require("electron");
var import_node_fs5 = __toESM(require("node:fs"));
var import_node_path5 = __toESM(require("node:path"));
var import_node_crypto3 = require("node:crypto");

// backend/serverProcessManager.ts
var import_electron6 = require("electron");
var import_node_child_process3 = require("node:child_process");
var import_node_util = require("node:util");
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_path4 = __toESM(require("node:path"));

// backend/serverConfigManager.ts
var import_electron4 = require("electron");
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_net = __toESM(require("node:net"));
var import_node_crypto2 = require("node:crypto");
var IDENTITY = "server1";
var DEFAULTS = {
  customVariables: [],
  serverName: "",
  serverTags: [],
  serverDescription: "",
  serverURL: "",
  serverBannerURL: "",
  rustPlusLogo: "",
  serverMap: "Procedural Map",
  customMapURL: "",
  mapSize: 4e3,
  mapSeed: 1234,
  maxPlayers: 50,
  gameMode: "",
  serverIP: "0.0.0.0",
  rconIP: "127.0.0.1",
  appIP: "",
  serverPort: 28015,
  rconPort: 28016,
  appPort: 28082,
  queryPort: 28017,
  rconPassword: "",
  appPubIP: "",
  favListendpoint: "",
  showNativeConsole: false
};
var CFG_KEYS = {
  serverName: "server.hostname",
  serverTags: "server.tags",
  serverDescription: "server.description",
  serverURL: "server.url",
  serverBannerURL: "server.headerimage",
  rustPlusLogo: "server.logoimage",
  maxPlayers: "server.maxplayers",
  favListendpoint: "server.favoritesEndpoint"
};
var RESERVED_CFG_KEYS = /* @__PURE__ */ new Set([
  ...Object.values(CFG_KEYS).map((key) => key.toLowerCase()),
  "server.identity",
  "server.ip",
  "server.port",
  "server.queryport",
  "server.level",
  "server.levelurl",
  "server.worldsize",
  "server.seed",
  "server.gamemode",
  "rcon.ip",
  "rcon.port",
  "rcon.password",
  "rcon.web",
  "app.ip",
  "app.port",
  "app.publicip"
]);
function locations() {
  const status = getInstallationStatus();
  if (!status.configured || !status.rustInstalled) {
    throw new Error("Install and verify Rust Dedicated Server before configuring it.");
  }
  const cfgPath = import_node_path3.default.join(status.serverPath, "server", IDENTITY, "cfg", "server.cfg");
  const launchPath = import_node_path3.default.join(status.userPreferencesPath, "server-launch.json");
  return { cfgPath, launchPath };
}
function readOptional(file) {
  try {
    return import_node_fs3.default.readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return "";
    throw err;
  }
}
function digest(s) {
  return (0, import_node_crypto2.createHash)("sha256").update(s).digest("hex");
}
function revision(cfg, launch) {
  return digest(cfg + "\0" + launch);
}
function parseCfg(text) {
  const parsed = /* @__PURE__ */ new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][\w.]*)\s+(.*)\s*$/);
    if (!m) continue;
    let val = m[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) {
      try {
        val = JSON.parse(val);
      } catch {
        val = val.slice(1, -1);
      }
    }
    parsed.set(m[1].toLowerCase(), val);
  }
  return parsed;
}
function updateCfg(text, serv, originalCustomVariables) {
  const updates = /* @__PURE__ */ new Map();
  for (const [field, key] of Object.entries(CFG_KEYS)) {
    const raw = serv[field];
    const value = Array.isArray(raw) ? raw.join(",") : String(raw);
    updates.set(key.toLowerCase(), value.trim() ? `${key} ${JSON.stringify(value)}` : "");
  }
  for (const variable of serv.customVariables) {
    updates.set(
      variable.name.toLowerCase(),
      `${variable.name} ${JSON.stringify(variable.value)}`
    );
  }
  const submittedNames = new Set(
    serv.customVariables.map(
      (variable) => variable.name.toLowerCase()
    )
  );
  for (const variable of originalCustomVariables) {
    const name = variable.name.toLowerCase();
    if (!submittedNames.has(name)) {
      updates.set(name, "");
    }
  }
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][\w.]*)\s+/);
    const key = m?.[1].toLowerCase();
    if (key && updates.has(key)) {
      if (!seen.has(key)) {
        const replacement = updates.get(key);
        if (replacement) result.push(replacement);
        seen.add(key);
      }
    } else {
      result.push(line);
    }
  }
  for (const [key, value] of updates) if (!seen.has(key) && value) result.push(value);
  return result.join("\n").replace(/\n*$/, "\n");
}
function parseLaunch(text) {
  if (!text) return null;
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || !("identity" in parsed) || parsed.identity !== IDENTITY || !("values" in parsed) || !parsed.values || typeof parsed.values !== "object") {
    throw new Error("RSM launch configuration is invalid; nothing was overwritten.");
  }
  return parsed;
}
function startupFields(serv) {
  return {
    serverMap: serv.serverMap,
    customMapURL: serv.customMapURL,
    mapSize: serv.mapSize,
    mapSeed: serv.mapSeed,
    gameMode: serv.gameMode,
    serverIP: serv.serverIP,
    rconIP: serv.rconIP,
    appIP: serv.appIP,
    serverPort: serv.serverPort,
    rconPort: serv.rconPort,
    appPort: serv.appPort,
    queryPort: serv.queryPort,
    appPubIP: serv.appPubIP,
    showNativeConsole: serv.showNativeConsole
  };
}
function validateCustomVariables(variables) {
  if (!Array.isArray(variables)) {
    throw new Error(
      "Custom server variables must be a list."
    );
  }
  const seen = /* @__PURE__ */ new Set();
  return variables.map((variable, index) => {
    if (!variable || typeof variable.name !== "string" || typeof variable.value !== "string") {
      throw new Error(
        `Custom variable ${index + 1} is invalid.`
      );
    }
    const name = variable.name.trim().toLowerCase();
    const value = variable.value.trim();
    if (!/^[a-z][a-z0-9_.]*$/.test(name)) {
      throw new Error(
        `Invalid variable name: ${variable.name}`
      );
    }
    if (RESERVED_CFG_KEYS.has(name)) {
      throw new Error(
        `${name} is already managed by RSM.`
      );
    }
    if (seen.has(name)) {
      throw new Error(
        `Duplicate custom variable: ${name}`
      );
    }
    if (!value) {
      throw new Error(
        `${name} requires a value.`
      );
    }
    if (/[\r\n\0]/.test(value)) {
      throw new Error(
        `${name} contains invalid characters.`
      );
    }
    seen.add(name);
    return {
      name,
      value
    };
  });
}
function validate(input) {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid server configuration.");
  }
  const errors = [];
  const s = {
    ...input,
    serverTags: Array.isArray(input.serverTags) ? [...input.serverTags] : [],
    customVariables: validateCustomVariables(
      input.customVariables
    )
  };
  const textFields = [
    "serverName",
    "serverDescription",
    "serverURL",
    "serverBannerURL",
    "rustPlusLogo",
    "serverMap",
    "customMapURL",
    "gameMode",
    "serverIP",
    "rconIP",
    "appIP",
    "rconPassword",
    "appPubIP",
    "favListendpoint"
  ];
  for (const field of textFields) {
    const value = s[field];
    if (typeof value !== "string") {
      errors.push(`Invalid value for ${field}.`);
      continue;
    }
    s[field] = value.trim();
  }
  const checkInteger = (value, minimum, maximum, label) => {
    if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
      errors.push(
        `${label} must be a whole number between ${minimum} and ${maximum}.`
      );
    }
  };
  const checkURL = (value, label, required = false) => {
    if (!value.trim()) {
      if (required) {
        errors.push(`Please enter ${label}.`);
      }
      return;
    }
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.push(
          `${label} must use HTTP or HTTPS.`
        );
      }
    } catch {
      errors.push(
        `${label} must be a valid URL.`
      );
    }
  };
  if (!s.serverName.trim()) {
    errors.push("Please enter a Server Name.");
  } else if (s.serverName.length > 200) {
    errors.push("Server Name cannot exceed 200 characters.");
  }
  if (!s.serverDescription.trim()) {
    errors.push("Please enter a Server Description.");
  } else if (s.serverDescription.length > 2e3) {
    errors.push("Server Description cannot exceed 2000 characters.");
  }
  s.serverTags = s.serverTags.map((tag) => String(tag).trim()).filter(Boolean);
  if (s.serverTags.length === 0) {
    errors.push(
      "Please enter at least one Server Tag."
    );
  } else {
    for (const tag of s.serverTags) {
      if (!/^[A-Za-z0-9_-]+$/.test(tag)) {
        errors.push(
          `Invalid Server Tag: "${tag}". Tags may contain letters, numbers, hyphens and underscores.`
        );
      }
    }
  }
  checkURL(s.serverURL, "Server URL");
  checkURL(s.serverBannerURL, "Banner URL");
  checkURL(s.rustPlusLogo, "Rust+ Logo URL");
  if (!s.serverMap.trim()) {
    errors.push(
      "Please select a Map Type."
    );
  } else if (!["Procedural Map", "Custom Map"].includes(s.serverMap)) {
    errors.push(
      "Please select a supported Map Type."
    );
  }
  if (s.serverMap === "Procedural Map") {
    checkInteger(
      s.mapSize,
      1e3,
      6e3,
      "Map Size"
    );
    checkInteger(
      s.mapSeed,
      0,
      2147483647,
      "Map Seed"
    );
  }
  if (s.serverMap === "Custom Map") {
    checkURL(
      s.customMapURL,
      "Custom Map URL",
      true
    );
  }
  checkInteger(
    s.maxPlayers,
    1,
    1e3,
    "Maximum Players"
  );
  const validGameModes = [
    "",
    "softcore",
    "hardcore",
    "weapontest",
    "primitive"
  ];
  if (!validGameModes.includes(s.gameMode)) {
    errors.push(
      "Please select a supported Game Mode."
    );
  }
  const checkIP = (value, label, required = false) => {
    if (!value.trim()) {
      if (required) {
        errors.push(`Please enter ${label}.`);
      }
      return;
    }
    if (import_node_net.default.isIP(value) === 0) {
      errors.push(
        `${label} must be a valid IP address.`
      );
    }
  };
  checkIP(s.serverIP, "Server IP", true);
  checkIP(s.rconIP, "RCON IP", true);
  checkIP(s.appIP, "Application IP");
  checkIP(s.appPubIP, "Application Public IP");
  checkInteger(
    s.serverPort,
    1,
    65535,
    "Server Port"
  );
  checkInteger(
    s.rconPort,
    1,
    65535,
    "RCON Port"
  );
  checkInteger(
    s.queryPort,
    1,
    65535,
    "Query Port"
  );
  checkInteger(
    s.appPort,
    1e4,
    65535,
    "Application Port"
  );
  const ports = [
    s.serverPort,
    s.rconPort,
    s.queryPort,
    s.appPort
  ];
  if (ports.every(
    (port) => Number.isSafeInteger(port) && port >= 1 && port <= 65535
  )) {
    if (new Set(ports).size !== ports.length) {
      errors.push(
        "Server, RCON, Query and Application ports must use different numbers."
      );
    }
  }
  if (s.rconPassword) {
    if (s.rconPassword.length < 8) {
      errors.push(
        "RCON Password must contain at least 8 characters."
      );
    }
    if (s.rconPassword.includes("\r") || s.rconPassword.includes("\n")) {
      errors.push(
        "RCON Password cannot contain line breaks."
      );
    }
  }
  if (s.favListendpoint && !/^[A-Za-z0-9.-]+$/.test(s.favListendpoint)) {
    errors.push(
      "Favourites Endpoint must be a valid DNS hostname."
    );
  }
  if (typeof s.showNativeConsole !== "boolean") {
    errors.push(
      "Show Native Rust Console must be enabled or disabled."
    );
  }
  if (errors.length > 0) {
    throw new Error(
      "Please correct the following:\n- " + errors.join("\n- ")
    );
  }
  return s;
}
function loadConfig() {
  const { cfgPath, launchPath } = locations();
  const cfgText = readOptional(cfgPath);
  const launchText = readOptional(launchPath);
  const cfg = parseCfg(cfgText);
  const launch = parseLaunch(launchText);
  const customVariables = [];
  for (const [name, value] of cfg.entries()) {
    if (RESERVED_CFG_KEYS.has(name)) {
      continue;
    }
    customVariables.push({
      name,
      value
    });
  }
  const serv = {
    ...DEFAULTS,
    ...launch?.values,
    customVariables,
    showNativeConsole: typeof launch?.values.showNativeConsole === "boolean" ? launch.values.showNativeConsole : false
  };
  for (const [field, key] of Object.entries(CFG_KEYS)) {
    const value = cfg.get(key.toLowerCase());
    if (value === void 0) continue;
    if (field === "serverTags") serv.serverTags = value.split(",").map((v) => v.trim()).filter(Boolean);
    else if (field === "maxPlayers") {
      const n = Number(value);
      if (Number.isSafeInteger(n)) serv.maxPlayers = n;
    } else serv[field] = value;
  }
  serv.rconPassword = "";
  return { serv, revision: revision(cfgText, launchText), rconPasswordConfigured: Boolean(launch?.secret) };
}
function writeAtomically(file, data) {
  import_node_fs3.default.mkdirSync(import_node_path3.default.dirname(file), { recursive: true });
  const tmp = `${file}.rsm-tmp`;
  try {
    import_node_fs3.default.writeFileSync(tmp, data, { encoding: "utf8", flag: "w" });
    import_node_fs3.default.renameSync(tmp, file);
  } finally {
    try {
      if (import_node_fs3.default.existsSync(tmp)) import_node_fs3.default.unlinkSync(tmp);
    } catch {
    }
  }
}
function saveConfig(input, expectedRevision) {
  const { cfgPath, launchPath } = locations();
  const oldCfg = readOptional(cfgPath);
  const oldLaunch = readOptional(launchPath);
  if (expectedRevision !== revision(oldCfg, oldLaunch)) {
    throw new Error("Server configuration changed on disk since this page loaded. Reload before saving to avoid overwriting edits.");
  }
  const previous = parseLaunch(oldLaunch);
  const hasExistingPassword = Boolean(previous?.secret);
  const serv = validate(input);
  if (!hasExistingPassword && !serv.rconPassword) {
    throw new Error(
      "Please correct the following:\n- Please enter an RCON Password."
    );
  }
  let secret = previous?.secret;
  if (serv.rconPassword) {
    if (!import_electron4.safeStorage.isEncryptionAvailable()) {
      throw new Error("Secure password storage is unavailable; RCON password was not saved.");
    }
    secret = import_electron4.safeStorage.encryptString(serv.rconPassword).toString("base64");
  }
  if (!secret) throw new Error("Set an RCON password before saving.");
  const launch = { identity: IDENTITY, values: startupFields(serv), secret };
  const existingVariables = [];
  for (const [name, value] of parseCfg(oldCfg)) {
    if (RESERVED_CFG_KEYS.has(name)) {
      continue;
    }
    existingVariables.push({
      name,
      value
    });
  }
  const nextCfg = updateCfg(
    oldCfg,
    serv,
    existingVariables
  );
  const nextLaunch = JSON.stringify(launch, null, 2) + "\n";
  try {
    writeAtomically(cfgPath, nextCfg);
    writeAtomically(launchPath, nextLaunch);
  } catch (error) {
    try {
      if (oldCfg) writeAtomically(cfgPath, oldCfg);
      else if (import_node_fs3.default.existsSync(cfgPath)) import_node_fs3.default.unlinkSync(cfgPath);
      if (oldLaunch) writeAtomically(launchPath, oldLaunch);
      else if (import_node_fs3.default.existsSync(launchPath)) import_node_fs3.default.unlinkSync(launchPath);
    } catch (rollbackError) {
      throw new Error(`Could not finish saving or fully restore the original files. Check server.cfg and server-launch.json. ${String(rollbackError)}`);
    }
    throw error;
  }
  return loadConfig();
}
function getServerLaunchConfig() {
  const { launchPath } = locations();
  const launch = parseLaunch(readOptional(launchPath));
  if (!launch) throw new Error("Save Server Info before starting Rust.");
  if (!launch.secret || !import_electron4.safeStorage.isEncryptionAvailable()) {
    throw new Error("Saved RCON credentials are unavailable.");
  }
  return {
    identity: launch.identity,
    ...launch.values,
    rconPassword: import_electron4.safeStorage.decryptString(Buffer.from(launch.secret, "base64"))
  };
}
function registerServerConfigHandlers() {
  import_electron4.ipcMain.handle("serverinfo:load", () => {
    try {
      return { success: true, ...loadConfig() };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
  import_electron4.ipcMain.handle("serverinfo:save", (_event, serv, expectedRevision) => {
    try {
      return { success: true, ...saveConfig(serv, expectedRevision) };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}

// backend/serverConsoleManager.ts
var import_electron5 = require("electron");
var MAX_CONSOLE_ENTRIES = 5e3;
var consoleHistory = [];
var nextEntryId = 1;
function broadcastConsoleEntry(entry) {
  for (const window of import_electron5.BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(
        "serverconsole:output",
        entry
      );
    }
  }
}
function addConsoleEntry(source, message) {
  if (!message) {
    return;
  }
  const entry = {
    id: nextEntryId++,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    source,
    message
  };
  consoleHistory.push(entry);
  if (consoleHistory.length > MAX_CONSOLE_ENTRIES) {
    consoleHistory.splice(
      0,
      consoleHistory.length - MAX_CONSOLE_ENTRIES
    );
  }
  broadcastConsoleEntry(entry);
}
function getConsoleHistory() {
  return [...consoleHistory];
}
function clearConsoleHistory() {
  consoleHistory.length = 0;
  for (const window of import_electron5.BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(
        "serverconsole:cleared"
      );
    }
  }
}
async function getServerStatistics() {
  if (getServerProcessStatus().state !== "running") {
    return null;
  }
  if (getRconStatus().state !== "connected") {
    return null;
  }
  try {
    const response = await sendRconCommand(
      "serverinfo",
      { silent: true }
    );
    const data = JSON.parse(response.Message);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return null;
    }
    const info = data;
    const requiredNumbers = [
      "MaxPlayers",
      "Players",
      "EntityCount",
      "Uptime",
      "Framerate",
      "Collections",
      "NetworkIn",
      "NetworkOut",
      "MemoryUsageSystem"
    ];
    if (typeof info.Hostname !== "string" || typeof info.GameTime !== "string" || typeof info.Map !== "string" || !requiredNumbers.every(
      (key) => typeof info[key] === "number" && Number.isFinite(info[key])
    )) {
      return null;
    }
    let sleepers = null;
    try {
      const sleeperResponse = await sendRconCommand(
        "global.sleepingusers",
        { silent: true }
      );
      const match = sleeperResponse.Message.match(
        /(?:^|\r?\n)\s*(\d+)\s+sleeping users\s*$/i
      );
      if (match) {
        sleepers = Number(match[1]);
      }
    } catch (error) {
      console.warn(
        "[RSM] Sleeper count unavailable:",
        error
      );
    }
    return {
      ...info,
      Sleepers: sleepers
    };
  } catch (error) {
    console.warn(
      "[RSM] Server statistics unavailable:",
      error
    );
    return null;
  }
}
function registerServerConsoleHandlers() {
  import_electron5.ipcMain.handle(
    "serverconsole:statistics",
    () => getServerStatistics()
  );
  import_electron5.ipcMain.handle(
    "serverconsole:history",
    () => getConsoleHistory()
  );
  import_electron5.ipcMain.handle(
    "serverconsole:clear",
    () => {
      clearConsoleHistory();
      return { success: true };
    }
  );
  import_electron5.ipcMain.handle(
    "serverconsole:execute",
    (_event, command) => executeServerCommand(command)
  );
  import_electron5.ipcMain.handle(
    "serverconsole:chat",
    (_event, message) => sendServerChat(message)
  );
  import_electron5.ipcMain.handle(
    "serverconsole:rconStatus",
    () => getRconStatus()
  );
}

// backend/serverRconManager.ts
var socket = null;
var connectionState = "disconnected";
var connectionMessage = "WebRCON disconnected.";
var connectionPromise = null;
var nextIdentifier = 1;
var pendingCommands = /* @__PURE__ */ new Map();
var CONNECTION_TIMEOUT = 1e4;
var COMMAND_TIMEOUT = 15e3;
function getRconStatus() {
  return {
    state: connectionState,
    message: connectionMessage
  };
}
function updateRconStatus(state, message) {
  connectionState = state;
  connectionMessage = message;
  console.log(
    `[RSM WebRCON] ${state}: ${message}`
  );
}
function rejectPendingCommands(message) {
  for (const [identifier, pending] of pendingCommands) {
    clearTimeout(pending.timeout);
    pending.reject(new Error(message));
    pendingCommands.delete(identifier);
  }
}
function disconnectRcon() {
  const previous = socket;
  socket = null;
  connectionPromise = null;
  rejectPendingCommands(
    "WebRCON disconnected before the command completed."
  );
  if (previous) {
    try {
      previous.close();
    } catch {
    }
  }
  updateRconStatus(
    "disconnected",
    "WebRCON disconnected."
  );
}
function handleRconMessage(data) {
  if (typeof data !== "string") {
    return;
  }
  let response;
  try {
    response = JSON.parse(data);
  } catch {
    console.warn(
      "[RSM WebRCON] Received invalid JSON."
    );
    return;
  }
  if (typeof response.Identifier !== "number" || typeof response.Message !== "string") {
    return;
  }
  const pending = pendingCommands.get(
    response.Identifier
  );
  if (response.Message.trim() && !pending?.silent) {
    addConsoleEntry(
      "rcon",
      response.Message
    );
  }
  if (!pending) {
    return;
  }
  clearTimeout(pending.timeout);
  pendingCommands.delete(response.Identifier);
  if (response.Type?.toLowerCase() === "error") {
    pending.reject(
      new Error(
        `Rust rejected the command: ${response.Message}`
      )
    );
    return;
  }
  pending.resolve(response);
}
async function openConnection() {
  const config = getServerLaunchConfig();
  const host = config.rconIP === "0.0.0.0" ? "127.0.0.1" : config.rconIP;
  const address = `ws://${host}:${config.rconPort}/` + encodeURIComponent(config.rconPassword);
  updateRconStatus(
    "connecting",
    "Connecting to Rust WebRCON..."
  );
  await new Promise((resolve, reject) => {
    const candidate = new WebSocket(address);
    socket = candidate;
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      candidate.close();
      reject(
        new Error(
          "WebRCON connection timed out."
        )
      );
    }, CONNECTION_TIMEOUT);
    candidate.addEventListener("open", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve();
    });
    candidate.addEventListener("message", (event) => {
      handleRconMessage(event.data);
    });
    candidate.addEventListener("close", (event) => {
      console.warn(
        "[RSM WebRCON] Connection closed.",
        {
          code: event.code,
          reason: event.reason || "No reason provided"
        }
      );
      if (socket === candidate) {
        socket = null;
        rejectPendingCommands(
          "WebRCON closed before the command completed."
        );
        updateRconStatus(
          "disconnected",
          "WebRCON connection closed."
        );
      }
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(
          new Error(
            "WebRCON closed during connection."
          )
        );
      }
    });
    candidate.addEventListener("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(
          new Error(
            "Could not establish a WebRCON connection."
          )
        );
      }
    });
  });
}
async function sendRconCommand(command, options = {}) {
  const activeSocket = socket;
  if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
    throw new Error(
      "WebRCON is not connected."
    );
  }
  const identifier = nextIdentifier++;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pendingCommands.delete(identifier);
      reject(
        new Error(
          `WebRCON did not respond to "${command}" within 15 seconds.`
        )
      );
    }, COMMAND_TIMEOUT);
    pendingCommands.set(identifier, {
      resolve,
      reject,
      timeout,
      silent: options.silent === true
    });
    try {
      activeSocket.send(
        JSON.stringify({
          Identifier: identifier,
          Message: command,
          Name: "RSM"
        })
      );
    } catch (error) {
      clearTimeout(timeout);
      pendingCommands.delete(identifier);
      reject(
        error instanceof Error ? error : new Error(String(error))
      );
    }
  });
}
function sendRconCommandWithoutResponse(command) {
  const activeSocket = socket;
  if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
    throw new Error(
      "WebRCON is not connected."
    );
  }
  activeSocket.send(
    JSON.stringify({
      Identifier: nextIdentifier++,
      Message: command,
      Name: "RSM"
    })
  );
}
async function connectRcon() {
  if (connectionState === "connected" && socket?.readyState === WebSocket.OPEN) {
    return;
  }
  if (connectionPromise) {
    return connectionPromise;
  }
  connectionPromise = (async () => {
    try {
      await openConnection();
      await sendRconCommand("status");
      updateRconStatus(
        "connected",
        "WebRCON authenticated and connected."
      );
    } catch (error) {
      disconnectRcon();
      updateRconStatus(
        "failed",
        error instanceof Error ? error.message : String(error)
      );
      throw error;
    }
  })();
  try {
    await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}
async function executeServerCommand(command) {
  const trimmed = command.trim();
  if (!trimmed) {
    return {
      success: false,
      error: "Please enter a server command."
    };
  }
  try {
    await connectRcon();
    addConsoleEntry(
      "system",
      `> ${trimmed}`
    );
    const response = await sendRconCommand(trimmed);
    return {
      success: true,
      response: response.Message
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    addConsoleEntry(
      "system",
      `Command failed: ${message}`
    );
    return {
      success: false,
      error: message
    };
  }
}
async function sendServerChat(message) {
  const trimmed = message.trim();
  if (!trimmed) {
    return {
      success: false,
      error: "Please enter a chat message."
    };
  }
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ");
  const command = `say "${escaped}"`;
  const result = await executeServerCommand(command);
  return result.success ? { success: true } : {
    success: false,
    error: result.error
  };
}

// backend/serverProcessManager.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process3.execFile);
var serverProcess = null;
var nativeConsoleWrapperActive = false;
var nativeRustPid = null;
var currentState = "stopped";
var startedAt = null;
var lastExitCode = null;
var statusMessage = "Server is stopped.";
var operationInProgress = false;
var frameworkOperationInProgress = false;
var expectedShutdown = false;
var exitPromise = null;
var resolveExit = null;
var SHUTDOWN_TIMEOUT = 9e4;
var RCON_STARTUP_TIMEOUT = 18e4;
var RCON_RETRY_INTERVAL = 3e3;
var RCON_RECOVERY_INTERVAL = 1e4;
var rconRecoveryTimer = null;
var rconRecoveryInProgress = false;
function beginFrameworkFileOperation() {
  if (frameworkOperationInProgress) {
    throw new Error(
      "Another framework operation is already in progress."
    );
  }
  assertServerStoppedForFileEditing();
  frameworkOperationInProgress = true;
}
function endFrameworkFileOperation() {
  frameworkOperationInProgress = false;
}
function getServerProcessStatus() {
  return {
    state: currentState,
    pid: nativeConsoleWrapperActive ? nativeRustPid : serverProcess?.pid ?? null,
    startedAt,
    lastExitCode,
    message: statusMessage
  };
}
function isRustDedicatedRunning() {
  if (process.platform !== "win32") {
    throw new Error(
      "External Rust process detection is currently supported on Windows only."
    );
  }
  try {
    const script = `
    $ErrorActionPreference = 'Stop'

    $processes = @(
        Get-CimInstance Win32_Process -Filter "Name = 'RustDedicated.exe'"
    )

    if ($processes.Count -gt 0) {
        Write-Output "RUNNING"
    } else {
        Write-Output "STOPPED"
    }
`;
    const output = (0, import_node_child_process3.execFileSync)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        script
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 8e3
      }
    );
    const result = output.trim();
    if (result === "RUNNING") {
      return true;
    }
    if (result === "STOPPED") {
      return false;
    }
    throw new Error(
      "Unexpected response from Rust process detection."
    );
  } catch (error) {
    console.error(
      "[RSM] Rust process detection failed:",
      error
    );
    throw new Error(
      "Unable to verify whether Rust Dedicated Server is running. Administrator file modifications have been blocked."
    );
  }
}
function assertServerStoppedForFileEditing() {
  if (operationInProgress || serverProcess !== null || currentState !== "stopped") {
    throw new Error(
      "Rust must be completely stopped before modifying server configuration files. Stop the server and wait for shutdown to complete before trying again."
    );
  }
  if (isRustDedicatedRunning()) {
    throw new Error(
      "RustDedicated.exe is currently running on this computer. Stop the Rust server before modifying server files."
    );
  }
}
function broadcast(channel, payload) {
  for (const window of import_electron6.BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send(
        channel,
        payload
      );
    }
  }
}
function stopRconRecovery() {
  if (rconRecoveryTimer !== null) {
    clearInterval(rconRecoveryTimer);
    rconRecoveryTimer = null;
  }
}
function startRconRecovery() {
  if (rconRecoveryTimer !== null) {
    return;
  }
  rconRecoveryTimer = setInterval(() => {
    if (currentState !== "running" || serverProcess === null) {
      return;
    }
    const rconStatus = getRconStatus();
    if (rconStatus.state === "connected" || rconStatus.state === "connecting" || rconRecoveryInProgress) {
      return;
    }
    rconRecoveryInProgress = true;
    void (async () => {
      try {
        console.log(
          "[RSM WebRCON] Attempting connection recovery..."
        );
        await connectRcon();
        if (currentState !== "running" || serverProcess === null) {
          disconnectRcon();
          return;
        }
        addConsoleEntry(
          "system",
          "[WebRCON] Connection restored successfully."
        );
      } catch (error) {
        console.warn(
          "[RSM WebRCON] Recovery attempt failed:",
          error instanceof Error ? error.message : String(error)
        );
      } finally {
        rconRecoveryInProgress = false;
      }
    })();
  }, RCON_RECOVERY_INTERVAL);
  console.log(
    "[RSM WebRCON] Connection recovery monitoring started."
  );
}
function updateStatus(state, message) {
  currentState = state;
  statusMessage = message;
  if (state === "running") {
    startRconRecovery();
  } else {
    stopRconRecovery();
  }
  broadcast(
    "serverprocess:status",
    getServerProcessStatus()
  );
}
function sendConsoleOutput(message) {
  broadcast(
    "serverprocess:console",
    message
  );
}
function buildLaunchArguments(config) {
  const args = [
    "-batchmode",
    "-nographics",
    "+server.identity",
    config.identity,
    "+server.ip",
    config.serverIP,
    "+server.port",
    String(config.serverPort),
    "+server.queryport",
    String(config.queryPort),
    "+rcon.ip",
    config.rconIP,
    "+rcon.port",
    String(config.rconPort),
    "+rcon.password",
    config.rconPassword,
    "+rcon.web",
    "1",
    "+app.port",
    String(config.appPort)
  ];
  if (config.appIP) {
    args.push(
      "+app.ip",
      config.appIP
    );
  }
  if (config.appPubIP) {
    args.push(
      "+app.publicip",
      config.appPubIP
    );
  }
  if (config.gameMode) {
    args.push(
      "+server.gamemode",
      config.gameMode
    );
  }
  if (config.serverMap === "Custom Map") {
    args.push(
      "+server.levelurl",
      config.customMapURL
    );
  } else {
    args.push(
      "+server.level",
      "Procedural Map",
      "+server.worldsize",
      String(config.mapSize),
      "+server.seed",
      String(config.mapSeed)
    );
  }
  return args;
}
function buildWindowsCmdCommand(executable, args) {
  const values = [executable, ...args];
  for (const value of values) {
    if (/["&|<>^%!()\r\n]/.test(value)) {
      throw new Error(
        "Native console launch contains characters that require additional CMD escaping. No server process was started."
      );
    }
  }
  const command = values.map((value) => `"${value}"`).join(" ");
  return `"${command}"`;
}
async function findNativeRustPid(wrapperPid) {
  const script = `
        $process = Get-CimInstance Win32_Process -Filter "ParentProcessId = ${wrapperPid} AND Name = 'RustDedicated.exe'" -ErrorAction Stop | Select-Object -First 1;

        if ($process) {
            Write-Output $process.ProcessId
        }
    `;
  const { stdout } = await execFileAsync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      script
    ],
    {
      windowsHide: true,
      timeout: 8e3
    }
  );
  const pid = Number(stdout.trim());
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}
async function captureNativeRustPid(child) {
  const wrapperPid = child.pid;
  if (!wrapperPid) {
    return;
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    if (serverProcess !== child) {
      return;
    }
    try {
      const pid = await findNativeRustPid(
        wrapperPid
      );
      if (serverProcess !== child) {
        return;
      }
      if (pid !== null) {
        nativeRustPid = pid;
        console.log(
          "[RSM] Native Rust process detected. PID:",
          pid
        );
        broadcast(
          "serverprocess:status",
          getServerProcessStatus()
        );
        return;
      }
    } catch (error) {
      console.warn(
        "[RSM] Rust PID lookup attempt failed:",
        error instanceof Error ? error.message : String(error)
      );
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 1e3);
    });
  }
  if (serverProcess === child) {
    console.warn(
      "[RSM] Could not identify the native Rust PID."
    );
  }
}
async function waitForNativeServerReady(child) {
  const started = Date.now();
  while (serverProcess === child) {
    if (Date.now() - started >= RCON_STARTUP_TIMEOUT) {
      throw new Error(
        "Rust did not become available through WebRCON within three minutes."
      );
    }
    try {
      await connectRcon();
      if (serverProcess !== child) {
        return;
      }
      const response = await sendRconCommand("status");
      if (typeof response.Message === "string" && response.Message.includes("hostname:")) {
        updateStatus(
          "running",
          "Rust Dedicated Server is running. WebRCON connected."
        );
        return;
      }
    } catch (error) {
      if (serverProcess !== child) {
        return;
      }
      console.log(
        "[RSM] Waiting for native Rust server WebRCON:",
        error instanceof Error ? error.message : String(error)
      );
    }
    await new Promise((resolve) => {
      setTimeout(resolve, RCON_RETRY_INTERVAL);
    });
  }
}
async function startServerInternal() {
  if (serverProcess) {
    throw new Error(
      "A Rust server process is already being managed."
    );
  }
  const installation = getInstallationStatus();
  if (!installation.configured || !installation.rustInstalled) {
    throw new Error(
      "Install Rust Dedicated Server before starting."
    );
  }
  const executable = import_node_path4.default.join(
    installation.serverPath,
    "RustDedicated.exe"
  );
  if (!import_node_fs4.default.existsSync(executable)) {
    throw new Error(
      "RustDedicated.exe could not be found."
    );
  }
  const config = getServerLaunchConfig();
  const args = buildLaunchArguments(config);
  const showNativeConsole = process.platform === "win32" && config.showNativeConsole === true;
  disconnectRcon();
  expectedShutdown = false;
  lastExitCode = null;
  updateStatus(
    "starting",
    "Starting Rust Dedicated Server..."
  );
  const child = showNativeConsole ? (0, import_node_child_process3.spawn)(
    "cmd.exe",
    [
      "/d",
      "/s",
      "/c",
      buildWindowsCmdCommand(executable, args)
    ],
    {
      cwd: installation.serverPath,
      windowsHide: false,
      detached: true,
      shell: false,
      windowsVerbatimArguments: true,
      stdio: "ignore"
    }
  ) : (0, import_node_child_process3.spawn)(executable, args, {
    cwd: installation.serverPath,
    windowsHide: true,
    shell: false,
    stdio: ["pipe", "pipe", "pipe"]
  });
  serverProcess = child;
  nativeConsoleWrapperActive = showNativeConsole;
  nativeRustPid = null;
  exitPromise = new Promise((resolve) => {
    resolveExit = resolve;
  });
  if (!showNativeConsole) {
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
  }
  let recentConsoleOutput = "";
  const handleConsoleData = (data, source) => {
    sendConsoleOutput(data);
    addConsoleEntry(source, data);
    recentConsoleOutput = (recentConsoleOutput + data).slice(-4096);
    if (currentState === "starting" && /server startup complete/i.test(recentConsoleOutput)) {
      updateStatus(
        "running",
        "Rust Dedicated Server has completed startup."
      );
      void connectRcon().catch((error) => {
        console.error(
          "[RSM] WebRCON connection failed:",
          error
        );
        if (serverProcess === child) {
          updateStatus(
            "running",
            "Rust is running, but WebRCON could not connect."
          );
        }
      });
    }
  };
  if (!showNativeConsole) {
    child.stdout?.on("data", (data) => {
      handleConsoleData(data, "stdout");
    });
    child.stderr?.on("data", (data) => {
      handleConsoleData(data, "stderr");
    });
  }
  child.on("error", (error) => {
    console.error(
      "[RSM] Rust process error:",
      error
    );
    if (serverProcess === child) {
      updateStatus(
        "failed",
        `Rust process error: ${error.message}`
      );
    }
  });
  child.on("close", (code, signal) => {
    if (serverProcess !== child) {
      return;
    }
    const wasExpected = expectedShutdown;
    lastExitCode = code;
    serverProcess = null;
    nativeConsoleWrapperActive = false;
    nativeRustPid = null;
    startedAt = null;
    disconnectRcon();
    if (wasExpected) {
      updateStatus(
        "stopped",
        "Rust Dedicated Server stopped gracefully."
      );
    } else if (currentState === "starting") {
      updateStatus(
        "failed",
        `Rust exited during startup. Code: ${code}, Signal: ${signal ?? "none"}`
      );
    } else {
      updateStatus(
        "failed",
        `Rust exited unexpectedly. Code: ${code}, Signal: ${signal ?? "none"}`
      );
    }
    expectedShutdown = false;
    resolveExit?.();
    resolveExit = null;
    exitPromise = null;
  });
  try {
    await new Promise((resolve, reject) => {
      child.once(
        "spawn",
        () => resolve()
      );
      child.once(
        "error",
        (error) => reject(error)
      );
    });
    startedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (showNativeConsole) {
      void captureNativeRustPid(child);
    }
    updateStatus(
      "starting",
      showNativeConsole ? "Rust launched with native console. Waiting for WebRCON..." : "Rust process launched. Waiting for server startup."
    );
    if (showNativeConsole) {
      void waitForNativeServerReady(child).catch((error) => {
        if (serverProcess !== child) {
          return;
        }
        console.error(
          "[RSM] Native console startup monitoring:",
          error
        );
        updateStatus(
          "starting",
          "Rust is still active, but WebRCON readiness could not be confirmed."
        );
      });
    }
  } catch (error) {
    if (serverProcess === child) {
      serverProcess = null;
      nativeConsoleWrapperActive = false;
      nativeRustPid = null;
    }
    updateStatus(
      "failed",
      "Failed to launch Rust Dedicated Server."
    );
    throw error;
  }
}
async function stopServerInternal() {
  if (!serverProcess) {
    throw new Error(
      "Rust Dedicated Server is not running."
    );
  }
  const pendingExit = exitPromise;
  if (!pendingExit) {
    throw new Error(
      "The Rust process exit monitor is unavailable."
    );
  }
  let quitSubmitted = false;
  let shutdownTimeout = null;
  try {
    await connectRcon();
    if (!serverProcess) {
      throw new Error(
        "Rust exited before shutdown could begin."
      );
    }
    updateStatus(
      "stopping",
      "Saving Rust server data..."
    );
    await sendRconCommand(
      "server.save"
    );
    if (!serverProcess) {
      throw new Error(
        "Rust exited before the shutdown request."
      );
    }
    expectedShutdown = true;
    sendRconCommandWithoutResponse(
      "quit"
    );
    quitSubmitted = true;
    updateStatus(
      "stopping",
      "Graceful shutdown requested. Waiting for Rust to exit..."
    );
    const timeoutPromise = new Promise(
      (_, reject) => {
        shutdownTimeout = setTimeout(() => {
          reject(
            new Error(
              "Rust did not exit within 90 seconds. No forced termination was attempted."
            )
          );
        }, SHUTDOWN_TIMEOUT);
      }
    );
    await Promise.race([
      pendingExit,
      timeoutPromise
    ]);
  } catch (error) {
    if (serverProcess) {
      if (!quitSubmitted) {
        expectedShutdown = false;
        updateStatus(
          "running",
          "Graceful shutdown could not be started."
        );
      } else {
        updateStatus(
          "stopping",
          "Shutdown was requested, but Rust has not confirmed exit."
        );
      }
    }
    throw error;
  } finally {
    if (shutdownTimeout !== null) {
      clearTimeout(shutdownTimeout);
    }
  }
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
async function startServer() {
  if (frameworkOperationInProgress) {
    return {
      success: false,
      error: "A framework operation is in progress. Please wait before starting Rust."
    };
  }
  if (operationInProgress || serverProcess) {
    return {
      success: false,
      error: "The server is already running or another operation is in progress."
    };
  }
  operationInProgress = true;
  try {
    await startServerInternal();
    return {
      success: true,
      status: getServerProcessStatus()
    };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(error)
    };
  } finally {
    operationInProgress = false;
  }
}
async function stopServer() {
  if (operationInProgress) {
    return {
      success: false,
      error: "Another server operation is already in progress."
    };
  }
  operationInProgress = true;
  try {
    await stopServerInternal();
    return {
      success: true,
      status: getServerProcessStatus()
    };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(error)
    };
  } finally {
    operationInProgress = false;
  }
}
async function restartServer() {
  if (frameworkOperationInProgress) {
    return {
      success: false,
      error: "A framework operation is in progress. Please wait before restarting Rust."
    };
  }
  if (operationInProgress) {
    return {
      success: false,
      error: "Another server operation is already in progress."
    };
  }
  if (!serverProcess) {
    return {
      success: false,
      error: "The server is stopped. Use Start instead."
    };
  }
  operationInProgress = true;
  try {
    updateStatus(
      "restarting",
      "Restarting Rust Dedicated Server..."
    );
    await stopServerInternal();
    await startServerInternal();
    return {
      success: true,
      status: getServerProcessStatus()
    };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(error)
    };
  } finally {
    operationInProgress = false;
  }
}
async function runFrameworkRestorationStartup() {
  if (!frameworkOperationInProgress) {
    throw new Error(
      "Framework restoration requires an active framework operation."
    );
  }
  if (operationInProgress || serverProcess !== null || currentState !== "stopped") {
    throw new Error(
      "Rust must be stopped before framework restoration."
    );
  }
  operationInProgress = true;
  try {
    await startServerInternal();
    const timeout = 18e4;
    const started = Date.now();
    while (true) {
      const status = getServerProcessStatus();
      if (status.state === "running") {
        break;
      }
      if (status.state === "failed" || status.state === "stopped" || serverProcess === null) {
        throw new Error(
          "Rust exited before restoration startup completed."
        );
      }
      if (Date.now() - started >= timeout) {
        throw new Error(
          "Rust did not complete restoration startup within three minutes."
        );
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 1e3);
      });
    }
    console.log(
      "[RSM Framework] Vanilla Rust startup verified."
    );
    await stopServerInternal();
    if (currentState !== "stopped") {
      throw new Error(
        "Rust did not confirm a complete shutdown."
      );
    }
    console.log(
      "[RSM Framework] Vanilla Rust restoration startup completed."
    );
  } finally {
    operationInProgress = false;
  }
}
function registerServerProcessHandlers() {
  import_electron6.ipcMain.handle(
    "serverprocess:status",
    () => getServerProcessStatus()
  );
  import_electron6.ipcMain.handle(
    "serverprocess:start",
    () => startServer()
  );
  import_electron6.ipcMain.handle(
    "serverprocess:stop",
    () => stopServer()
  );
  import_electron6.ipcMain.handle(
    "serverprocess:restart",
    () => restartServer()
  );
}

// backend/frameworkManager.ts
var import_node_https2 = __toESM(require("node:https"));
var import_node_os2 = __toESM(require("node:os"));
var import_node_stream = require("node:stream");
var import_promises2 = require("node:stream/promises");
var import_node_child_process4 = require("node:child_process");
var import_node_util2 = require("node:util");
var execFileAsync2 = (0, import_node_util2.promisify)(import_node_child_process4.execFile);
var carbonUpdateInProgress = false;
function getUmodManifestPath(serverPath) {
  const installation = getInstallationStatus();
  return import_node_path5.default.join(
    installation.userPreferencesPath,
    "Frameworks",
    import_node_path5.default.basename(serverPath),
    "umod-installation.json"
  );
}
function collectUmodManagedFiles(extractionPath) {
  const managedPath = import_node_path5.default.join(
    extractionPath,
    "RustDedicated_Data",
    "Managed"
  );
  const files = [];
  function walk(directory) {
    for (const entry of import_node_fs5.default.readdirSync(
      directory,
      { withFileTypes: true }
    )) {
      const fullPath = import_node_path5.default.join(
        directory,
        entry.name
      );
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push(
          import_node_path5.default.relative(managedPath, fullPath)
        );
      } else {
        throw new Error(
          `Unsupported uMod archive entry: ${fullPath}`
        );
      }
    }
  }
  walk(managedPath);
  return files.sort();
}
function saveUmodInstallationManifest(serverPath, version, managedFiles) {
  const manifestPath = getUmodManifestPath(serverPath);
  const manifest = {
    serverPath: import_node_path5.default.resolve(serverPath),
    version,
    managedFiles,
    installedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  import_node_fs5.default.mkdirSync(
    import_node_path5.default.dirname(manifestPath),
    { recursive: true }
  );
  const temporaryPath = manifestPath + ".tmp";
  import_node_fs5.default.writeFileSync(
    temporaryPath,
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  import_node_fs5.default.renameSync(
    temporaryPath,
    manifestPath
  );
}
function loadUmodInstallationManifest(serverPath) {
  const manifestPath = getUmodManifestPath(serverPath);
  if (!isFile2(manifestPath)) {
    return null;
  }
  const manifest = JSON.parse(
    import_node_fs5.default.readFileSync(manifestPath, "utf8")
  );
  if (import_node_path5.default.resolve(manifest.serverPath) !== import_node_path5.default.resolve(serverPath) || !Array.isArray(manifest.managedFiles) || !manifest.managedFiles.every(
    (file) => typeof file === "string" && file.length > 0 && !import_node_path5.default.isAbsolute(file) && !file.split(/[\\/]/).includes("..")
  )) {
    throw new Error(
      "The saved uMod installation manifest is invalid."
    );
  }
  return manifest;
}
var OXIDE_MANAGED_FILES = [
  "Oxide.Unity.dll",
  "Oxide.SQLite.dll",
  "Oxide.Rust.dll",
  "Oxide.References.dll",
  "Oxide.MySql.dll",
  "Oxide.CSharp.dll",
  "Oxide.Core.dll",
  "Oxide.Common.dll"
];
function removeOxideManagedFiles(serverPath) {
  const managedPath = import_node_path5.default.join(
    serverPath,
    "RustDedicated_Data",
    "Managed"
  );
  for (const filename of OXIDE_MANAGED_FILES) {
    const filePath = import_node_path5.default.join(
      managedPath,
      filename
    );
    if (!import_node_fs5.default.existsSync(filePath)) {
      continue;
    }
    if (!isFile2(filePath)) {
      throw new Error(
        `Expected an Oxide DLL but found another file type: ${filename}`
      );
    }
    import_node_fs5.default.rmSync(filePath);
    console.log(
      "[RSM Framework] Removed Oxide assembly:",
      filename
    );
  }
}
async function restoreVanillaFromUmod(serverPath, steamCMDPath) {
  removeOxideManagedFiles(serverPath);
  const compilerPath = import_node_path5.default.join(
    serverPath,
    "OxideCompiler.exe"
  );
  if (isFile2(compilerPath)) {
    import_node_fs5.default.rmSync(compilerPath);
  }
  const oxidePath = import_node_path5.default.join(
    serverPath,
    "oxide"
  );
  if (isDirectory2(oxidePath)) {
    import_node_fs5.default.rmSync(
      oxidePath,
      {
        recursive: true,
        force: true
      }
    );
  }
  await validateExistingRustServer(
    steamCMDPath,
    serverPath
  );
  await runFrameworkRestorationStartup();
  const status = getFrameworkStatus();
  if (status.framework !== "vanilla") {
    throw new Error(
      "Rust restoration completed, but Vanilla framework detection failed."
    );
  }
}
function isFile2(filePath) {
  try {
    return import_node_fs5.default.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
function isDirectory2(directory) {
  try {
    return import_node_fs5.default.statSync(directory).isDirectory();
  } catch {
    return false;
  }
}
function getFrameworkStatus() {
  const installation = getInstallationStatus();
  const serverPath = installation.serverPath;
  const rustPresent = isFile2(
    import_node_path5.default.join(serverPath, "RustDedicated.exe")
  );
  const carbonDirectory = isDirectory2(
    import_node_path5.default.join(serverPath, "carbon")
  );
  const carbonLoader = isFile2(
    import_node_path5.default.join(serverPath, "winhttp.dll")
  );
  const carbonConfiguration = isFile2(
    import_node_path5.default.join(serverPath, "doorstop_config.ini")
  );
  const carbonTargets = isFile2(
    import_node_path5.default.join(serverPath, "Carbon.targets")
  );
  const carbonDetected = carbonDirectory && carbonLoader && carbonConfiguration && carbonTargets;
  const carbonEvidence = carbonDirectory || carbonLoader || carbonConfiguration || carbonTargets;
  const managedPath = import_node_path5.default.join(
    serverPath,
    "RustDedicated_Data",
    "Managed"
  );
  const oxideCore = isFile2(
    import_node_path5.default.join(managedPath, "Oxide.Core.dll")
  );
  const oxideRust = isFile2(
    import_node_path5.default.join(managedPath, "Oxide.Rust.dll")
  );
  const umodDetected = oxideCore && oxideRust;
  const umodEvidence = oxideCore || oxideRust;
  let framework = "vanilla";
  let message = "Vanilla Rust server detected.";
  if (!rustPresent) {
    framework = "missing";
    message = "Rust Dedicated Server was not found.";
  } else if (carbonEvidence && umodEvidence) {
    framework = "conflict";
    message = "Carbon and uMod installation files were both detected.";
  } else if (carbonEvidence && !carbonDetected || umodEvidence && !umodDetected) {
    framework = "incomplete";
    message = "Incomplete framework installation detected.";
  } else if (carbonDetected) {
    framework = "carbon";
    message = "Carbon framework installation detected.";
  } else if (umodDetected) {
    framework = "umod";
    message = "uMod/Oxide framework installation detected.";
  }
  return {
    framework,
    serverPath,
    rustPresent,
    carbonDetected,
    umodDetected,
    message
  };
}
function saveCarbonVersionRecord(serverPath, version) {
  const recordPath = import_node_path5.default.join(
    serverPath,
    "carbon",
    ".rsm-version.json"
  );
  import_node_fs5.default.writeFileSync(
    recordPath,
    JSON.stringify(
      { version },
      null,
      2
    ),
    "utf8"
  );
}
function getCarbonInstalledVersion() {
  const status = getFrameworkStatus();
  if (status.framework !== "carbon") {
    return {
      success: false,
      version: null,
      source: null,
      error: "Carbon is not currently installed."
    };
  }
  const logsPath = import_node_path5.default.join(
    status.serverPath,
    "carbon",
    "logs"
  );
  const coreLog = import_node_path5.default.join(
    logsPath,
    "Carbon.Core.log"
  );
  if (isFile2(coreLog)) {
    try {
      const content = import_node_fs5.default.readFileSync(
        coreLog,
        "utf8"
      );
      const matches = [
        ...content.matchAll(
          /\bCarbon\s+(\d+\.\d+\.\d+(?:\.\d+)?)\s+\[/g
        )
      ];
      const latestMatch = matches.at(-1);
      if (latestMatch) {
        return {
          success: true,
          version: latestMatch[1],
          source: "Carbon.Core.log"
        };
      }
    } catch (error) {
      console.warn(
        "[RSM Framework] Unable to read Carbon core log:",
        error
      );
    }
  }
  const preloaderLog = import_node_path5.default.join(
    logsPath,
    "Carbon.Preloader.log"
  );
  if (isFile2(preloaderLog)) {
    try {
      const content = import_node_fs5.default.readFileSync(
        preloaderLog,
        "utf8"
      );
      const matches = [
        ...content.matchAll(
          /Running Production build \[(\d+\.\d+\.\d+)\]/g
        )
      ];
      const latestMatch = matches.at(-1);
      if (latestMatch) {
        return {
          success: true,
          version: latestMatch[1],
          source: "Carbon.Preloader.log"
        };
      }
    } catch (error) {
      console.warn(
        "[RSM Framework] Unable to read Carbon preloader log:",
        error
      );
    }
  }
  const recordPath = import_node_path5.default.join(
    status.serverPath,
    "carbon",
    ".rsm-version.json"
  );
  if (isFile2(recordPath)) {
    try {
      const record = JSON.parse(
        import_node_fs5.default.readFileSync(recordPath, "utf8")
      );
      if (typeof record.version === "string" && /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(record.version)) {
        return {
          success: true,
          version: record.version,
          source: "RSM Installation Record"
        };
      }
    } catch (error) {
      console.warn(
        "[RSM Framework] Unable to read Carbon installation record:",
        error
      );
    }
  }
  return {
    success: false,
    version: null,
    source: null,
    error: "Carbon version information could not be found."
  };
}
var CARBON_RELEASE_API = "https://api.github.com/repos/CarbonCommunity/Carbon/releases/tags/production_build";
var UMOD_RELEASE_API = "https://api.github.com/repos/OxideMod/Oxide.Rust/releases/latest";
function getJson(url) {
  return new Promise((resolve, reject) => {
    import_node_https2.default.get(
      url,
      {
        headers: {
          "User-Agent": "RustServerManager",
          "Accept": "application/vnd.github+json"
        },
        timeout: 3e4
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error(
            `Carbon release request failed: HTTP ${response.statusCode}`
          ));
          return;
        }
        let data = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          data += chunk;
        });
        response.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error(
              "Unable to read Carbon release information."
            ));
          }
        });
        response.on("error", reject);
      }
    ).on("error", reject);
  });
}
function compareFrameworkVersions(installed, latest) {
  const installedParts = installed.split(".").map(Number);
  const latestParts = latest.split(".").map(Number);
  const length = Math.max(
    installedParts.length,
    latestParts.length
  );
  for (let i = 0; i < length; i++) {
    const installedPart = installedParts[i] ?? 0;
    const latestPart = latestParts[i] ?? 0;
    if (installedPart < latestPart) return -1;
    if (installedPart > latestPart) return 1;
  }
  return 0;
}
async function getCarbonLatestVersion() {
  try {
    const release = await getJson(CARBON_RELEASE_API);
    const match = release.name.match(
      /\bv?(\d+\.\d+\.\d+(?:\.\d+)?)\b/i
    );
    if (!match) {
      return {
        success: false,
        version: null,
        error: "The latest Carbon release version could not be identified."
      };
    }
    return {
      success: true,
      version: match[1]
    };
  } catch (error) {
    return {
      success: false,
      version: null,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
async function getUmodLatestVersion() {
  const release = await getJson(UMOD_RELEASE_API);
  const match = release.name.match(
    /\bv?(\d+\.\d+\.\d+(?:\.\d+)?)\b/i
  );
  return match ? match[1] : null;
}
function getUmodInstalledVersion() {
  try {
    const status = getFrameworkStatus();
    if (status.framework !== "umod") {
      throw new Error("uMod/Oxide is not installed.");
    }
    const manifest = loadUmodInstallationManifest(status.serverPath);
    if (!manifest?.version) {
      throw new Error(
        "The installed uMod version could not be determined."
      );
    }
    return {
      success: true,
      version: manifest.version
    };
  } catch (error) {
    return {
      success: false,
      version: null,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
async function getUmodLatestVersionInfo() {
  try {
    const version = await getUmodLatestVersion();
    if (!version) {
      throw new Error(
        "The latest uMod release version could not be determined."
      );
    }
    return {
      success: true,
      version
    };
  } catch (error) {
    return {
      success: false,
      version: null,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
var MAX_CARBON_DOWNLOAD = 200 * 1024 * 1024;
async function downloadFrameworkArchive(destination, releaseApi, archiveName) {
  const release = await getJson(releaseApi);
  const asset = release.assets.find(
    (item) => item.name === archiveName
  );
  if (!asset) {
    throw new Error(
      `The framework archive ${archiveName} could not be found.`
    );
  }
  async function downloadFile(url, redirects = 0) {
    if (redirects > 5) {
      throw new Error(
        "Too many redirects while downloading Carbon."
      );
    }
    const address = new URL(url);
    if (address.protocol !== "https:" || ![
      "github.com",
      "release-assets.githubusercontent.com"
    ].includes(address.hostname)) {
      throw new Error(
        "Carbon download redirected to an unexpected destination."
      );
    }
    const response = await new Promise((resolve, reject) => {
      const request = import_node_https2.default.get(
        address,
        {
          headers: {
            "User-Agent": "RustServerManager"
          },
          timeout: 3e4
        },
        resolve
      );
      request.once("error", reject);
      request.once("timeout", () => {
        request.destroy(
          new Error("Carbon download timed out.")
        );
      });
    });
    if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 303 || response.statusCode === 307 || response.statusCode === 308) {
      const location = response.headers.location;
      response.resume();
      if (!location) {
        throw new Error(
          "Carbon download redirect was missing its destination."
        );
      }
      return downloadFile(
        new URL(location, address).href,
        redirects + 1
      );
    }
    if (response.statusCode !== 200) {
      response.resume();
      throw new Error(
        `Carbon download failed: HTTP ${response.statusCode}`
      );
    }
    const declaredSize = Number(
      response.headers["content-length"] ?? 0
    );
    if (!Number.isFinite(declaredSize) || declaredSize > MAX_CARBON_DOWNLOAD) {
      response.destroy();
      throw new Error(
        "Carbon archive exceeds the download size limit."
      );
    }
    let downloaded = 0;
    const sizeLimiter = new import_node_stream.Transform({
      transform(chunk, _encoding, callback) {
        downloaded += chunk.length;
        if (downloaded > MAX_CARBON_DOWNLOAD) {
          callback(
            new Error(
              "Carbon archive exceeded the download size limit."
            )
          );
          return;
        }
        callback(null, chunk);
      }
    });
    await (0, import_promises2.pipeline)(
      response,
      sizeLimiter,
      import_node_fs5.default.createWriteStream(destination, {
        flags: "wx"
      })
    );
    if (downloaded === 0) {
      throw new Error(
        "The downloaded Carbon archive was empty."
      );
    }
    console.log(
      "[RSM Framework] Framework archive downloaded:",
      downloaded,
      "bytes"
    );
  }
  console.log(
    "[RSM Framework] Downloading:",
    asset.name
  );
  await downloadFile(asset.browser_download_url);
}
async function inspectCarbonArchive(archivePath, extractionPath) {
  const psQuote = (value) => "'" + value.replace(/'/g, "''") + "'";
  const command = `Expand-Archive -LiteralPath ${psQuote(archivePath)} -DestinationPath ${psQuote(extractionPath)} -ErrorAction Stop`;
  await execFileAsync2(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      command
    ],
    {
      windowsHide: true
    }
  );
  const requiredFiles = [
    "winhttp.dll",
    "doorstop_config.ini",
    "Carbon.targets"
  ];
  const requiredDirectories = [
    "carbon"
  ];
  for (const file of requiredFiles) {
    if (!isFile2(import_node_path5.default.join(extractionPath, file))) {
      throw new Error(
        `Carbon archive is missing required file: ${file}`
      );
    }
  }
  for (const directory of requiredDirectories) {
    if (!isDirectory2(import_node_path5.default.join(extractionPath, directory))) {
      throw new Error(
        `Carbon archive is missing required directory: ${directory}`
      );
    }
  }
  const entries = import_node_fs5.default.readdirSync(
    extractionPath,
    {
      withFileTypes: true
    }
  );
  console.log(
    "[RSM Framework] Carbon archive contents:"
  );
  for (const entry of entries) {
    console.log(
      `[RSM Framework] ${entry.isDirectory() ? "[DIR]" : "[FILE]"} ${entry.name}`
    );
  }
  console.log(
    "[RSM Framework] Carbon archive structure verified."
  );
}
async function inspectUmodArchive(archivePath, extractionPath) {
  const psQuote = (value) => "'" + value.replace(/'/g, "''") + "'";
  const command = `Expand-Archive -LiteralPath ${psQuote(archivePath)} -DestinationPath ${psQuote(extractionPath)} -ErrorAction Stop`;
  await execFileAsync2(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      command
    ],
    {
      windowsHide: true
    }
  );
  const managedPath = import_node_path5.default.join(
    extractionPath,
    "RustDedicated_Data",
    "Managed"
  );
  if (!isDirectory2(managedPath)) {
    throw new Error(
      "uMod archive does not contain RustDedicated_Data/Managed."
    );
  }
  const requiredFiles = [
    "Oxide.Core.dll",
    "Oxide.Rust.dll"
  ];
  for (const file of requiredFiles) {
    if (!isFile2(import_node_path5.default.join(managedPath, file))) {
      throw new Error(
        `uMod archive is missing required file: ${file}`
      );
    }
  }
  console.log(
    "[RSM Framework] uMod archive structure verified."
  );
  const entries = import_node_fs5.default.readdirSync(
    managedPath,
    {
      withFileTypes: true
    }
  );
  console.log(
    "[RSM Framework] uMod Managed directory contents:"
  );
  for (const entry of entries) {
    console.log(
      `[RSM Framework] ${entry.isDirectory() ? "[DIR]" : "[FILE]"} ${entry.name}`
    );
  }
}
function installUmodFiles(extractionPath, serverPath) {
  const sourcePath = import_node_path5.default.join(
    extractionPath,
    "RustDedicated_Data",
    "Managed"
  );
  const destinationPath = import_node_path5.default.join(
    serverPath,
    "RustDedicated_Data",
    "Managed"
  );
  import_node_fs5.default.cpSync(
    sourcePath,
    destinationPath,
    {
      recursive: true,
      force: true
    }
  );
  console.log(
    "[RSM Framework] uMod files copied successfully."
  );
}
function installCarbonFiles(extractionPath, serverPath) {
  import_node_fs5.default.cpSync(
    import_node_path5.default.join(extractionPath, "carbon"),
    import_node_path5.default.join(serverPath, "carbon"),
    {
      recursive: true
    }
  );
  const files = [
    "Carbon.targets",
    "doorstop_config.ini",
    "winhttp.dll"
  ];
  for (const file of files) {
    import_node_fs5.default.copyFileSync(
      import_node_path5.default.join(extractionPath, file),
      import_node_path5.default.join(serverPath, file)
    );
  }
  console.log(
    "[RSM Framework] Carbon files copied successfully."
  );
}
async function previewCarbonUpdate() {
  let temporaryDirectory = null;
  try {
    let getFileHash = function(filePath) {
      const content = import_node_fs5.default.readFileSync(filePath);
      return (0, import_node_crypto3.createHash)("sha256").update(content).digest("hex");
    }, inspectDirectory = function(directory) {
      const entries = import_node_fs5.default.readdirSync(
        directory,
        { withFileTypes: true }
      );
      for (const entry of entries) {
        const sourcePath = import_node_path5.default.join(
          directory,
          entry.name
        );
        if (entry.isDirectory()) {
          inspectDirectory(sourcePath);
          continue;
        }
        if (!entry.isFile()) {
          continue;
        }
        const relativePath = import_node_path5.default.relative(
          extractionPath,
          sourcePath
        );
        const destinationPath = import_node_path5.default.join(
          frameworkStatus.serverPath,
          relativePath
        );
        if (!isFile2(destinationPath)) {
          newFiles.push(relativePath);
          continue;
        }
        const sourceHash = getFileHash(sourcePath);
        const destinationHash = getFileHash(destinationPath);
        if (sourceHash === destinationHash) {
          unchangedFiles.push(relativePath);
        } else {
          changedFiles.push(relativePath);
        }
      }
    };
    const frameworkStatus = getFrameworkStatus();
    if (frameworkStatus.framework !== "carbon") {
      throw new Error(
        "Carbon must be installed before checking for updates."
      );
    }
    assertServerStoppedForFileEditing();
    const release = await getCarbonLatestVersion();
    if (!release.success || !release.version) {
      throw new Error(
        release.error ?? "Unable to retrieve the latest Carbon version."
      );
    }
    temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-carbon-preview-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Carbon.Windows.Release.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    await downloadFrameworkArchive(
      archivePath,
      CARBON_RELEASE_API,
      "Carbon.Windows.Release.zip"
    );
    await inspectCarbonArchive(
      archivePath,
      extractionPath
    );
    const newFiles = [];
    const changedFiles = [];
    const unchangedFiles = [];
    inspectDirectory(extractionPath);
    newFiles.sort();
    changedFiles.sort();
    unchangedFiles.sort();
    console.log(
      "[RSM Framework] Carbon update preview complete."
    );
    console.log(
      "[RSM Framework] Release version:",
      release.version
    );
    console.log(
      "[RSM Framework] New files:",
      newFiles.length
    );
    console.log(
      "[RSM Framework] Changed files:",
      changedFiles.length
    );
    console.log(
      "[RSM Framework] Unchanged files:",
      unchangedFiles.length
    );
    return {
      success: true,
      releaseVersion: release.version,
      newFiles,
      changedFiles,
      unchangedFiles
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (temporaryDirectory) {
      import_node_fs5.default.rmSync(
        temporaryDirectory,
        {
          recursive: true,
          force: true
        }
      );
    }
  }
}
async function updateCarbon() {
  if (carbonUpdateInProgress) {
    return {
      success: false,
      error: "A Carbon update is already in progress."
    };
  }
  carbonUpdateInProgress = true;
  let temporaryDirectory = null;
  let frameworkLockAcquired = false;
  try {
    let collectFiles = function(directory) {
      const entries = import_node_fs5.default.readdirSync(
        directory,
        { withFileTypes: true }
      );
      for (const entry of entries) {
        const fullPath = import_node_path5.default.join(
          directory,
          entry.name
        );
        if (entry.isDirectory()) {
          collectFiles(fullPath);
          continue;
        }
        if (entry.isFile()) {
          releaseFiles.push(
            import_node_path5.default.relative(
              extractionPath,
              fullPath
            )
          );
        }
      }
    };
    beginFrameworkFileOperation();
    frameworkLockAcquired = true;
    const frameworkStatus = getFrameworkStatus();
    if (frameworkStatus.framework !== "carbon") {
      throw new Error(
        "Carbon must be installed before it can be updated."
      );
    }
    assertServerStoppedForFileEditing();
    const installed = getCarbonInstalledVersion();
    if (!installed.success || !installed.version) {
      throw new Error(
        installed.error ?? "Unable to determine installed Carbon version."
      );
    }
    const latest = await getCarbonLatestVersion();
    if (!latest.success || !latest.version) {
      throw new Error(
        latest.error ?? "Unable to determine latest Carbon version."
      );
    }
    const comparison = compareFrameworkVersions(
      installed.version,
      latest.version
    );
    if (comparison >= 0) {
      throw new Error(
        comparison === 0 ? "Carbon is already up to date." : "The installed Carbon version is newer than the available release."
      );
    }
    temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-carbon-update-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Carbon.Windows.Release.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    const backupPath = import_node_path5.default.join(
      temporaryDirectory,
      "backup"
    );
    await downloadFrameworkArchive(
      archivePath,
      CARBON_RELEASE_API,
      "Carbon.Windows.Release.zip"
    );
    await inspectCarbonArchive(
      archivePath,
      extractionPath
    );
    const releaseFiles = [];
    collectFiles(extractionPath);
    const allowedRoots = /* @__PURE__ */ new Set([
      "Carbon.targets",
      "doorstop_config.ini",
      "winhttp.dll"
    ]);
    for (const relativePath of releaseFiles) {
      const parts = relativePath.split(import_node_path5.default.sep);
      const allowed = allowedRoots.has(relativePath) || parts[0] === "carbon" && (parts[1] === "managed" || parts[1] === "native") && parts.length > 2;
      if (!allowed) {
        throw new Error(
          `Unexpected Carbon release file: ${relativePath}`
        );
      }
    }
    if (releaseFiles.length === 0) {
      throw new Error(
        "The Carbon release contains no framework files."
      );
    }
    const existingFiles = [];
    const newFiles = [];
    for (const relativePath of releaseFiles) {
      const destination = import_node_path5.default.join(
        frameworkStatus.serverPath,
        relativePath
      );
      if (isFile2(destination)) {
        const backupDestination = import_node_path5.default.join(
          backupPath,
          relativePath
        );
        import_node_fs5.default.mkdirSync(
          import_node_path5.default.dirname(backupDestination),
          { recursive: true }
        );
        import_node_fs5.default.copyFileSync(
          destination,
          backupDestination
        );
        existingFiles.push(relativePath);
      } else {
        if (import_node_fs5.default.existsSync(destination)) {
          throw new Error(
            `A non-file entry blocks the update: ${relativePath}`
          );
        }
        newFiles.push(relativePath);
      }
    }
    console.log(
      "[RSM Framework] Carbon backup complete:",
      existingFiles.length,
      "existing files."
    );
    assertServerStoppedForFileEditing();
    const modifiedFiles = [];
    try {
      for (const relativePath of releaseFiles) {
        const source = import_node_path5.default.join(
          extractionPath,
          relativePath
        );
        const destination = import_node_path5.default.join(
          frameworkStatus.serverPath,
          relativePath
        );
        import_node_fs5.default.mkdirSync(
          import_node_path5.default.dirname(destination),
          { recursive: true }
        );
        modifiedFiles.push(relativePath);
        import_node_fs5.default.copyFileSync(
          source,
          destination
        );
      }
      for (const relativePath of releaseFiles) {
        const source = import_node_path5.default.join(
          extractionPath,
          relativePath
        );
        const destination = import_node_path5.default.join(
          frameworkStatus.serverPath,
          relativePath
        );
        const sourceHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(source)).digest("hex");
        const destinationHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(destination)).digest("hex");
        if (sourceHash !== destinationHash) {
          throw new Error(
            `Carbon update verification failed: ${relativePath}`
          );
        }
      }
    } catch (updateError) {
      console.error(
        "[RSM Framework] Carbon update failed. Restoring backup.",
        updateError
      );
      const rollbackErrors = [];
      for (const relativePath of modifiedFiles.reverse()) {
        const destination = import_node_path5.default.join(
          frameworkStatus.serverPath,
          relativePath
        );
        const backupSource = import_node_path5.default.join(
          backupPath,
          relativePath
        );
        try {
          if (isFile2(backupSource)) {
            import_node_fs5.default.copyFileSync(
              backupSource,
              destination
            );
          } else if (newFiles.includes(relativePath)) {
            import_node_fs5.default.rmSync(
              destination,
              { force: true }
            );
          }
        } catch (rollbackError) {
          rollbackErrors.push(
            `${relativePath}: ${String(rollbackError)}`
          );
        }
      }
      if (rollbackErrors.length > 0) {
        const recoveryPath = import_node_path5.default.join(
          frameworkStatus.serverPath,
          "..",
          `rsm-carbon-recovery-${Date.now()}`
        );
        import_node_fs5.default.cpSync(
          backupPath,
          recoveryPath,
          { recursive: true }
        );
        throw new Error(
          `Carbon update failed and automatic restoration was incomplete. A recovery backup was saved to: ${recoveryPath}. ` + rollbackErrors.join("; ")
        );
      }
      throw new Error(
        "Carbon update failed. Previous framework files were restored. " + (updateError instanceof Error ? updateError.message : String(updateError))
      );
    }
    try {
      saveCarbonVersionRecord(
        frameworkStatus.serverPath,
        latest.version
      );
    } catch (error) {
      console.warn(
        "[RSM Framework] Carbon updated, but the version record could not be saved:",
        error
      );
    }
    console.log(
      "[RSM Framework] Carbon framework updated successfully."
    );
    console.log(
      "[RSM Framework] Updated release:",
      latest.version
    );
    return {
      success: true
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (temporaryDirectory) {
      try {
        import_node_fs5.default.rmSync(
          temporaryDirectory,
          {
            recursive: true,
            force: true
          }
        );
      } catch (cleanupError) {
        console.warn(
          "[RSM Framework] Unable to remove update workspace:",
          cleanupError
        );
      }
    }
    if (frameworkLockAcquired) {
      endFrameworkFileOperation();
    }
    carbonUpdateInProgress = false;
  }
}
async function uninstallCarbon() {
  let frameworkLockAcquired = false;
  try {
    const status = getFrameworkStatus();
    if (status.framework !== "carbon") {
      throw new Error(
        "Carbon is not currently installed."
      );
    }
    beginFrameworkFileOperation();
    frameworkLockAcquired = true;
    const serverPath = status.serverPath;
    const backupRoot = import_node_path5.default.join(
      import_node_path5.default.dirname(serverPath),
      "RSM-FrameworkBackups"
    );
    import_node_fs5.default.mkdirSync(
      backupRoot,
      { recursive: true }
    );
    const backupPath = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(
        backupRoot,
        "carbon-"
      )
    );
    const components = [
      "carbon",
      "Carbon.targets",
      "doorstop_config.ini",
      "winhttp.dll"
    ];
    const movedComponents = [];
    try {
      for (const component of components) {
        const source = import_node_path5.default.join(
          serverPath,
          component
        );
        const destination = import_node_path5.default.join(
          backupPath,
          component
        );
        if (!import_node_fs5.default.existsSync(source)) {
          throw new Error(
            `Carbon component is missing: ${component}`
          );
        }
        import_node_fs5.default.renameSync(
          source,
          destination
        );
        movedComponents.push(component);
      }
      const updatedStatus = getFrameworkStatus();
      if (updatedStatus.framework !== "vanilla") {
        throw new Error(
          "Carbon files were removed, but Vanilla Rust could not be verified."
        );
      }
    } catch (uninstallError) {
      const restoreErrors = [];
      for (const component of movedComponents.reverse()) {
        try {
          import_node_fs5.default.renameSync(
            import_node_path5.default.join(backupPath, component),
            import_node_path5.default.join(serverPath, component)
          );
        } catch (restoreError) {
          restoreErrors.push(
            `${component}: ${String(restoreError)}`
          );
        }
      }
      if (restoreErrors.length > 0) {
        throw new Error(
          "Carbon uninstall failed and automatic restoration was incomplete. Recovery files remain at: " + backupPath + ". " + restoreErrors.join("; ")
        );
      }
      import_node_fs5.default.rmSync(
        backupPath,
        {
          recursive: true,
          force: true
        }
      );
      throw uninstallError;
    }
    console.log(
      "[RSM Framework] Carbon uninstalled successfully."
    );
    console.log(
      "[RSM Framework] Backup preserved at:",
      backupPath
    );
    return {
      success: true,
      backupPath
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (frameworkLockAcquired) {
      endFrameworkFileOperation();
    }
  }
}
async function switchCarbonToUmod(preserveData) {
  let frameworkLockAcquired = false;
  let temporaryDirectory = null;
  let backupPath = null;
  let installationStarted = false;
  let switchSucceeded = false;
  const modifiedRustFiles = [];
  const newRustFiles = [];
  try {
    let collectFiles = function(directory) {
      for (const entry of import_node_fs5.default.readdirSync(
        directory,
        { withFileTypes: true }
      )) {
        const fullPath = import_node_path5.default.join(
          directory,
          entry.name
        );
        if (entry.isDirectory()) {
          collectFiles(fullPath);
        } else if (entry.isFile()) {
          releaseFiles.push(
            import_node_path5.default.relative(sourceManaged, fullPath)
          );
        } else {
          throw new Error(
            `Unsupported archive entry: ${fullPath}`
          );
        }
      }
    };
    const status = getFrameworkStatus();
    if (status.framework !== "carbon") {
      throw new Error(
        "Carbon must be installed before switching to uMod."
      );
    }
    beginFrameworkFileOperation();
    frameworkLockAcquired = true;
    const serverPath = status.serverPath;
    temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-framework-switch-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Oxide.Rust.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    await downloadFrameworkArchive(
      archivePath,
      UMOD_RELEASE_API,
      "Oxide.Rust.zip"
    );
    await inspectUmodArchive(
      archivePath,
      extractionPath
    );
    const sourceManaged = import_node_path5.default.join(
      extractionPath,
      "RustDedicated_Data",
      "Managed"
    );
    const destinationManaged = import_node_path5.default.join(
      serverPath,
      "RustDedicated_Data",
      "Managed"
    );
    const releaseFiles = [];
    collectFiles(sourceManaged);
    if (releaseFiles.length === 0) {
      throw new Error(
        "The uMod release contains no managed assemblies."
      );
    }
    const migrations = [
      ["plugins", "plugins"],
      ["configs", "config"],
      ["data", "data"],
      ["lang", "lang"]
    ];
    if (preserveData) {
      for (const [, destination] of migrations) {
        const target = import_node_path5.default.join(
          serverPath,
          "oxide",
          destination
        );
        if (import_node_fs5.default.existsSync(target) && import_node_fs5.default.readdirSync(target).length > 0) {
          throw new Error(
            `Existing Oxide data was found in ${target}. Resolve it before migrating Carbon data.`
          );
        }
      }
    }
    const backupRoot = import_node_path5.default.join(
      import_node_path5.default.dirname(serverPath),
      "RSM-FrameworkBackups"
    );
    import_node_fs5.default.mkdirSync(
      backupRoot,
      { recursive: true }
    );
    backupPath = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(backupRoot, "carbon-to-umod-")
    );
    const rustBackup = import_node_path5.default.join(
      backupPath,
      "RustDedicated_Data",
      "Managed"
    );
    for (const relativePath of releaseFiles) {
      const existingFile = import_node_path5.default.join(
        destinationManaged,
        relativePath
      );
      if (!import_node_fs5.default.existsSync(existingFile)) {
        newRustFiles.push(relativePath);
        continue;
      }
      if (!isFile2(existingFile)) {
        throw new Error(
          `A non-file entry blocks the switch: ${relativePath}`
        );
      }
      const backupFile = import_node_path5.default.join(
        rustBackup,
        relativePath
      );
      import_node_fs5.default.mkdirSync(
        import_node_path5.default.dirname(backupFile),
        { recursive: true }
      );
      import_node_fs5.default.copyFileSync(existingFile, backupFile);
      const originalHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(existingFile)).digest("hex");
      const backupHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(backupFile)).digest("hex");
      if (originalHash !== backupHash) {
        throw new Error(
          `Backup verification failed: ${relativePath}`
        );
      }
    }
    assertServerStoppedForFileEditing();
    const carbonComponents = [
      "carbon",
      "Carbon.targets",
      "doorstop_config.ini",
      "winhttp.dll"
    ];
    const movedComponents = [];
    try {
      for (const component of carbonComponents) {
        const source = import_node_path5.default.join(
          serverPath,
          component
        );
        const destination = import_node_path5.default.join(
          backupPath,
          component
        );
        if (!import_node_fs5.default.existsSync(source)) {
          throw new Error(
            `Carbon component missing: ${component}`
          );
        }
        import_node_fs5.default.renameSync(source, destination);
        movedComponents.push(component);
      }
      installationStarted = true;
      for (const relativePath of releaseFiles) {
        const source = import_node_path5.default.join(
          sourceManaged,
          relativePath
        );
        const destination = import_node_path5.default.join(
          destinationManaged,
          relativePath
        );
        import_node_fs5.default.mkdirSync(
          import_node_path5.default.dirname(destination),
          { recursive: true }
        );
        modifiedRustFiles.push(relativePath);
        import_node_fs5.default.copyFileSync(source, destination);
      }
      for (const relativePath of releaseFiles) {
        const source = import_node_path5.default.join(
          sourceManaged,
          relativePath
        );
        const destination = import_node_path5.default.join(
          destinationManaged,
          relativePath
        );
        const sourceHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(source)).digest("hex");
        const destinationHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(destination)).digest("hex");
        if (sourceHash !== destinationHash) {
          throw new Error(
            `uMod assembly verification failed: ${relativePath}`
          );
        }
      }
      if (preserveData) {
        for (const [sourceName, destinationName] of migrations) {
          const source = import_node_path5.default.join(
            backupPath,
            "carbon",
            sourceName
          );
          const destination = import_node_path5.default.join(
            serverPath,
            "oxide",
            destinationName
          );
          if (!isDirectory2(source)) {
            continue;
          }
          import_node_fs5.default.mkdirSync(
            destination,
            { recursive: true }
          );
          import_node_fs5.default.cpSync(
            source,
            destination,
            {
              recursive: true,
              force: false,
              errorOnExist: true
            }
          );
        }
      }
      const updatedStatus = getFrameworkStatus();
      if (updatedStatus.framework !== "umod") {
        throw new Error(
          "uMod files were installed, but framework detection could not verify the switch."
        );
      }
      const managedFiles = collectUmodManagedFiles(extractionPath);
      const version = await getUmodLatestVersion();
      saveUmodInstallationManifest(
        serverPath,
        version,
        managedFiles
      );
      switchSucceeded = true;
    } catch (switchError) {
      const rollbackErrors = [];
      try {
        const manifestPath = getUmodManifestPath(serverPath);
        if (isFile2(manifestPath)) {
          import_node_fs5.default.rmSync(manifestPath, { force: true });
        }
      } catch (error) {
        rollbackErrors.push(
          `uMod manifest cleanup: ${String(error)}`
        );
      }
      if (installationStarted) {
        for (const relativePath of modifiedRustFiles.reverse()) {
          const destination = import_node_path5.default.join(
            destinationManaged,
            relativePath
          );
          const backupFile = import_node_path5.default.join(
            rustBackup,
            relativePath
          );
          try {
            if (isFile2(backupFile)) {
              import_node_fs5.default.copyFileSync(
                backupFile,
                destination
              );
            } else if (newRustFiles.includes(relativePath)) {
              import_node_fs5.default.rmSync(
                destination,
                { force: true }
              );
            }
          } catch (error) {
            rollbackErrors.push(
              `${relativePath}: ${String(error)}`
            );
          }
        }
      }
      if (preserveData && installationStarted) {
        for (const [, destinationName] of migrations) {
          const destination = import_node_path5.default.join(
            serverPath,
            "oxide",
            destinationName
          );
          try {
            if (isDirectory2(destination)) {
              import_node_fs5.default.rmSync(destination, {
                recursive: true,
                force: true
              });
            }
          } catch (error) {
            rollbackErrors.push(
              `${destination}: ${String(error)}`
            );
          }
        }
      }
      for (const component of movedComponents.reverse()) {
        try {
          import_node_fs5.default.renameSync(
            import_node_path5.default.join(backupPath, component),
            import_node_path5.default.join(serverPath, component)
          );
        } catch (error) {
          rollbackErrors.push(
            `${component}: ${String(error)}`
          );
        }
      }
      if (rollbackErrors.length > 0) {
        throw new Error(
          "Framework switching failed and automatic restoration was incomplete. Recovery files remain at:\n" + backupPath + "\n" + rollbackErrors.join("\n")
        );
      }
      throw new Error(
        "Framework switching failed. The previous Carbon installation was restored.\n" + (switchError instanceof Error ? switchError.message : String(switchError))
      );
    }
    if (!switchSucceeded) {
      throw new Error(
        "Framework switching did not complete."
      );
    }
    if (!preserveData) {
      try {
        import_node_fs5.default.rmSync(
          import_node_path5.default.join(backupPath, "carbon"),
          {
            recursive: true,
            force: true
          }
        );
        for (const file of [
          "Carbon.targets",
          "doorstop_config.ini",
          "winhttp.dll"
        ]) {
          import_node_fs5.default.rmSync(
            import_node_path5.default.join(backupPath, file),
            { force: true }
          );
        }
      } catch (error) {
        console.warn(
          "[RSM Framework] Switch succeeded, but Carbon backup cleanup failed:",
          error
        );
      }
    }
    console.log(
      "[RSM Framework] Switched from Carbon to uMod successfully."
    );
    return {
      success: true,
      backupPath
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (temporaryDirectory) {
      try {
        import_node_fs5.default.rmSync(
          temporaryDirectory,
          {
            recursive: true,
            force: true
          }
        );
      } catch (error) {
        console.warn(
          "[RSM Framework] Unable to clean switch workspace:",
          error
        );
      }
    }
    if (frameworkLockAcquired) {
      endFrameworkFileOperation();
    }
  }
}
async function installCarbon() {
  try {
    const installation = getInstallationStatus();
    if (!installation.configured) {
      throw new Error(
        "Please configure your Rust server workspace first."
      );
    }
    if (!installation.rustInstalled) {
      throw new Error(
        "Rust Dedicated Server must be installed before installing Carbon."
      );
    }
    const processStatus = getServerProcessStatus();
    if (processStatus.state !== "stopped" && processStatus.state !== "failed") {
      throw new Error(
        "Please stop the Rust server before installing Carbon."
      );
    }
    const frameworkStatus = getFrameworkStatus();
    switch (frameworkStatus.framework) {
      case "carbon":
        throw new Error(
          "Carbon is already installed."
        );
      case "umod":
        throw new Error(
          "uMod/Oxide is currently installed. Use the framework switching process instead."
        );
      case "conflict":
        throw new Error(
          "Conflicting framework files were detected. Resolve the conflict before installing Carbon."
        );
      case "incomplete":
        throw new Error(
          "An incomplete framework installation was detected. Resolve this before installing Carbon."
        );
      case "missing":
        throw new Error(
          "Rust Dedicated Server could not be found."
        );
      case "vanilla":
        break;
    }
    const release = await getCarbonLatestVersion();
    if (!release.success || !release.version) {
      throw new Error(
        release.error ?? "Unable to determine the Carbon release version."
      );
    }
    const temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-carbon-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Carbon.Windows.Release.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    try {
      await downloadFrameworkArchive(
        archivePath,
        CARBON_RELEASE_API,
        "Carbon.Windows.Release.zip"
      );
      const archiveStat = import_node_fs5.default.statSync(archivePath);
      if (!archiveStat.isFile() || archiveStat.size === 0) {
        throw new Error(
          "Carbon archive download could not be verified."
        );
      }
      console.log(
        "[RSM Framework] Carbon download verified:",
        archiveStat.size,
        "bytes"
      );
      await inspectCarbonArchive(
        archivePath,
        extractionPath
      );
      console.log(
        "[RSM Framework] Installing Carbon into:",
        installation.serverPath
      );
      installCarbonFiles(
        extractionPath,
        installation.serverPath
      );
      const installedFramework = getFrameworkStatus();
      if (installedFramework.framework !== "carbon") {
        throw new Error(
          "Carbon files were copied, but framework detection could not verify the installation."
        );
      }
      console.log(
        "[RSM Framework] Carbon installation verified."
      );
      saveCarbonVersionRecord(
        installation.serverPath,
        release.version
      );
      return {
        success: true
      };
    } finally {
      import_node_fs5.default.rmSync(
        temporaryDirectory,
        {
          recursive: true,
          force: true
        }
      );
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function backupUmodInstallation(serverPath) {
  const backupRoot = import_node_path5.default.join(
    import_node_path5.default.dirname(serverPath),
    "RSM-FrameworkBackups"
  );
  import_node_fs5.default.mkdirSync(backupRoot, { recursive: true });
  const backupPath = import_node_fs5.default.mkdtempSync(
    import_node_path5.default.join(backupRoot, "umod-")
  );
  const managedPath = import_node_path5.default.join(
    serverPath,
    "RustDedicated_Data",
    "Managed"
  );
  import_node_fs5.default.cpSync(
    managedPath,
    import_node_path5.default.join(backupPath, "Managed"),
    { recursive: true }
  );
  const oxidePath = import_node_path5.default.join(serverPath, "oxide");
  if (isDirectory2(oxidePath)) {
    import_node_fs5.default.cpSync(
      oxidePath,
      import_node_path5.default.join(backupPath, "oxide"),
      { recursive: true }
    );
  }
  const compilerPath = import_node_path5.default.join(
    serverPath,
    "OxideCompiler.exe"
  );
  if (isFile2(compilerPath)) {
    import_node_fs5.default.copyFileSync(
      compilerPath,
      import_node_path5.default.join(backupPath, "OxideCompiler.exe")
    );
  }
  return backupPath;
}
function restoreUmodInstallation(serverPath, backupPath) {
  assertServerStoppedForFileEditing();
  const managedPath = import_node_path5.default.join(
    serverPath,
    "RustDedicated_Data",
    "Managed"
  );
  const managedBackup = import_node_path5.default.join(
    backupPath,
    "Managed"
  );
  if (!isDirectory2(managedBackup)) {
    throw new Error(
      "The uMod recovery backup is missing its Managed directory."
    );
  }
  import_node_fs5.default.rmSync(managedPath, {
    recursive: true,
    force: true
  });
  import_node_fs5.default.cpSync(
    managedBackup,
    managedPath,
    { recursive: true }
  );
  const oxidePath = import_node_path5.default.join(serverPath, "oxide");
  const oxideBackup = import_node_path5.default.join(backupPath, "oxide");
  if (isDirectory2(oxideBackup)) {
    import_node_fs5.default.cpSync(
      oxideBackup,
      oxidePath,
      {
        recursive: true,
        force: true
      }
    );
  }
  const compilerBackup = import_node_path5.default.join(
    backupPath,
    "OxideCompiler.exe"
  );
  if (isFile2(compilerBackup)) {
    import_node_fs5.default.copyFileSync(
      compilerBackup,
      import_node_path5.default.join(serverPath, "OxideCompiler.exe")
    );
  }
}
async function uninstallUmod() {
  let locked = false;
  let backupPath = null;
  let restorationStarted = false;
  try {
    const status = getFrameworkStatus();
    if (status.framework !== "umod") {
      throw new Error("uMod/Oxide is not installed.");
    }
    beginFrameworkFileOperation();
    locked = true;
    const installation = getInstallationStatus();
    const serverPath = installation.serverPath;
    backupPath = backupUmodInstallation(serverPath);
    restorationStarted = true;
    await restoreVanillaFromUmod(
      serverPath,
      installation.steamCMDPath
    );
    import_node_fs5.default.rmSync(
      getUmodManifestPath(serverPath),
      { force: true }
    );
    return {
      success: true,
      backupPath
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (restorationStarted && backupPath) {
      try {
        restoreUmodInstallation(
          getInstallationStatus().serverPath,
          backupPath
        );
        return {
          success: false,
          error: "uMod uninstall failed. The previous installation was restored.\n\n" + message
        };
      } catch (restoreError) {
        return {
          success: false,
          error: `uMod uninstall failed and automatic restoration could not be completed.

Recovery backup: ${backupPath}

` + String(restoreError)
        };
      }
    }
    return {
      success: false,
      error: message
    };
  } finally {
    if (locked) {
      endFrameworkFileOperation();
    }
  }
}
async function switchUmodToCarbon(preserveData) {
  let locked = false;
  let backupPath = null;
  let temporaryDirectory = null;
  let restorationStarted = false;
  try {
    const status = getFrameworkStatus();
    if (status.framework !== "umod") {
      throw new Error(
        "uMod/Oxide must be installed before switching to Carbon."
      );
    }
    beginFrameworkFileOperation();
    locked = true;
    const installation = getInstallationStatus();
    const serverPath = installation.serverPath;
    temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-umod-to-carbon-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Carbon.Windows.Release.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    await downloadFrameworkArchive(
      archivePath,
      CARBON_RELEASE_API,
      "Carbon.Windows.Release.zip"
    );
    await inspectCarbonArchive(
      archivePath,
      extractionPath
    );
    backupPath = backupUmodInstallation(serverPath);
    restorationStarted = true;
    await restoreVanillaFromUmod(
      serverPath,
      installation.steamCMDPath
    );
    installCarbonFiles(
      extractionPath,
      serverPath
    );
    if (preserveData) {
      const migrations = [
        ["plugins", "plugins"],
        ["config", "configs"],
        ["data", "data"],
        ["lang", "lang"]
      ];
      for (const [sourceName, destinationName] of migrations) {
        const source = import_node_path5.default.join(
          backupPath,
          "oxide",
          sourceName
        );
        if (!isDirectory2(source)) {
          continue;
        }
        const destination = import_node_path5.default.join(
          serverPath,
          "carbon",
          destinationName
        );
        import_node_fs5.default.mkdirSync(destination, {
          recursive: true
        });
        import_node_fs5.default.cpSync(source, destination, {
          recursive: true,
          force: true
        });
      }
    }
    if (getFrameworkStatus().framework !== "carbon") {
      throw new Error(
        "Carbon installation could not be verified."
      );
    }
    const release = await getCarbonLatestVersion();
    if (release.success && release.version) {
      saveCarbonVersionRecord(
        serverPath,
        release.version
      );
    }
    import_node_fs5.default.rmSync(
      getUmodManifestPath(serverPath),
      { force: true }
    );
    if (!preserveData) {
      import_node_fs5.default.rmSync(
        import_node_path5.default.join(backupPath, "oxide"),
        {
          recursive: true,
          force: true
        }
      );
    }
    return {
      success: true,
      backupPath
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (restorationStarted && backupPath) {
      try {
        const serverPath = getInstallationStatus().serverPath;
        for (const component of [
          "carbon",
          "Carbon.targets",
          "doorstop_config.ini",
          "winhttp.dll"
        ]) {
          import_node_fs5.default.rmSync(
            import_node_path5.default.join(serverPath, component),
            {
              recursive: true,
              force: true
            }
          );
        }
        restoreUmodInstallation(
          serverPath,
          backupPath
        );
        return {
          success: false,
          error: "Framework switching failed. The previous uMod installation was restored.\n\n" + message
        };
      } catch (restoreError) {
        return {
          success: false,
          error: `Framework switching failed and restoration was incomplete.

Recovery backup: ${backupPath}

` + String(restoreError)
        };
      }
    }
    return {
      success: false,
      error: message
    };
  } finally {
    if (temporaryDirectory) {
      import_node_fs5.default.rmSync(temporaryDirectory, {
        recursive: true,
        force: true
      });
    }
    if (locked) {
      endFrameworkFileOperation();
    }
  }
}
async function updateUmod() {
  let locked = false;
  let temporaryDirectory = null;
  let backupPath = null;
  let installationStarted = false;
  try {
    const status = getFrameworkStatus();
    if (status.framework !== "umod") {
      throw new Error("uMod/Oxide is not installed.");
    }
    beginFrameworkFileOperation();
    locked = true;
    const installation = getInstallationStatus();
    const serverPath = installation.serverPath;
    const installed = getUmodInstalledVersion();
    const latest = await getUmodLatestVersionInfo();
    if (!installed.success || !installed.version || !latest.success || !latest.version) {
      throw new Error(
        installed.error ?? latest.error ?? "Unable to compare uMod versions."
      );
    }
    const comparison = compareFrameworkVersions(
      installed.version,
      latest.version
    );
    if (comparison >= 0) {
      throw new Error(
        comparison === 0 ? "uMod/Oxide is already up to date." : "The installed uMod version is newer than the available release."
      );
    }
    temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-umod-update-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Oxide.Rust.zip"
    );
    const extractionPath = import_node_path5.default.join(
      temporaryDirectory,
      "extracted"
    );
    await downloadFrameworkArchive(
      archivePath,
      UMOD_RELEASE_API,
      "Oxide.Rust.zip"
    );
    await inspectUmodArchive(
      archivePath,
      extractionPath
    );
    const managedFiles = collectUmodManagedFiles(extractionPath);
    if (managedFiles.length === 0) {
      throw new Error(
        "The uMod release contains no managed files."
      );
    }
    backupPath = backupUmodInstallation(serverPath);
    assertServerStoppedForFileEditing();
    installationStarted = true;
    installUmodFiles(
      extractionPath,
      serverPath
    );
    const sourceManaged = import_node_path5.default.join(
      extractionPath,
      "RustDedicated_Data",
      "Managed"
    );
    const destinationManaged = import_node_path5.default.join(
      serverPath,
      "RustDedicated_Data",
      "Managed"
    );
    for (const relativePath of managedFiles) {
      const source = import_node_path5.default.join(
        sourceManaged,
        relativePath
      );
      const destination = import_node_path5.default.join(
        destinationManaged,
        relativePath
      );
      const sourceHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(source)).digest("hex");
      const destinationHash = (0, import_node_crypto3.createHash)("sha256").update(import_node_fs5.default.readFileSync(destination)).digest("hex");
      if (sourceHash !== destinationHash) {
        throw new Error(
          `uMod update verification failed: ${relativePath}`
        );
      }
    }
    if (getFrameworkStatus().framework !== "umod") {
      throw new Error(
        "uMod framework detection failed after updating."
      );
    }
    saveUmodInstallationManifest(
      serverPath,
      latest.version,
      managedFiles
    );
    console.log(
      "[RSM Framework] uMod updated successfully:",
      latest.version
    );
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (installationStarted && backupPath) {
      try {
        restoreUmodInstallation(
          getInstallationStatus().serverPath,
          backupPath
        );
        return {
          success: false,
          error: "uMod update failed. The previous installation was restored.\n\n" + message
        };
      } catch (restoreError) {
        return {
          success: false,
          error: `uMod update failed and restoration was incomplete.

Recovery backup: ${backupPath}

` + String(restoreError)
        };
      }
    }
    return {
      success: false,
      error: message
    };
  } finally {
    if (temporaryDirectory) {
      import_node_fs5.default.rmSync(
        temporaryDirectory,
        {
          recursive: true,
          force: true
        }
      );
    }
    if (locked) {
      endFrameworkFileOperation();
    }
  }
}
async function installUmod() {
  try {
    const installation = getInstallationStatus();
    if (!installation.configured) {
      throw new Error(
        "Please configure your Rust server workspace first."
      );
    }
    if (!installation.rustInstalled) {
      throw new Error(
        "Rust Dedicated Server must be installed before installing uMod."
      );
    }
    const processStatus = getServerProcessStatus();
    if (processStatus.state !== "stopped" && processStatus.state !== "failed") {
      throw new Error(
        "Please stop the Rust server before installing uMod."
      );
    }
    const frameworkStatus = getFrameworkStatus();
    if (frameworkStatus.framework !== "vanilla") {
      throw new Error(
        "A framework is already installed or the installation requires attention. uMod can only be installed on a Vanilla Rust server."
      );
    }
    const temporaryDirectory = import_node_fs5.default.mkdtempSync(
      import_node_path5.default.join(import_node_os2.default.tmpdir(), "rsm-umod-")
    );
    const archivePath = import_node_path5.default.join(
      temporaryDirectory,
      "Oxide.Rust.zip"
    );
    try {
      await downloadFrameworkArchive(
        archivePath,
        UMOD_RELEASE_API,
        "Oxide.Rust.zip"
      );
      const extractionPath = import_node_path5.default.join(
        temporaryDirectory,
        "extracted"
      );
      await inspectUmodArchive(
        archivePath,
        extractionPath
      );
      const archiveStat = import_node_fs5.default.statSync(archivePath);
      if (!archiveStat.isFile() || archiveStat.size === 0) {
        throw new Error(
          "uMod archive download could not be verified."
        );
      }
      console.log(
        "[RSM Framework] uMod download verified:",
        archiveStat.size,
        "bytes"
      );
      console.log(
        "[RSM Framework] Installing uMod into:",
        installation.serverPath
      );
      installUmodFiles(
        extractionPath,
        installation.serverPath
      );
      const installedFramework = getFrameworkStatus();
      if (installedFramework.framework !== "umod") {
        throw new Error(
          "uMod files were copied, but framework detection could not verify the installation."
        );
      }
      console.log(
        "[RSM Framework] uMod installation verified."
      );
      try {
        const managedFiles = collectUmodManagedFiles(extractionPath);
        const version = await getUmodLatestVersion();
        saveUmodInstallationManifest(
          installation.serverPath,
          version,
          managedFiles
        );
        console.log(
          "[RSM Framework] uMod installation manifest saved:",
          managedFiles.length,
          "managed files."
        );
      } catch (error) {
        console.warn(
          "[RSM Framework] uMod installed, but its installation manifest could not be saved:",
          error
        );
      }
      return {
        success: true
      };
    } finally {
      import_node_fs5.default.rmSync(
        temporaryDirectory,
        {
          recursive: true,
          force: true
        }
      );
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function getInstalledPluginCount() {
  try {
    const status = getFrameworkStatus();
    if (status.framework === "vanilla") {
      return {
        success: true,
        count: 0
      };
    }
    if (status.framework !== "carbon" && status.framework !== "umod") {
      throw new Error(
        "A valid framework installation could not be detected."
      );
    }
    const pluginPath = import_node_path5.default.join(
      status.serverPath,
      status.framework === "carbon" ? "carbon" : "oxide",
      "plugins"
    );
    if (!import_node_fs5.default.existsSync(pluginPath)) {
      return {
        success: true,
        count: 0
      };
    }
    if (!isDirectory2(pluginPath)) {
      throw new Error(
        "The framework plugin location is not a directory."
      );
    }
    const count = import_node_fs5.default.readdirSync(
      pluginPath,
      { withFileTypes: true }
    ).filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".cs")
    ).length;
    return {
      success: true,
      count
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function getCarbonConfigPath() {
  const status = getFrameworkStatus();
  if (status.framework !== "carbon") {
    throw new Error(
      "Carbon must be installed to access its configuration."
    );
  }
  return import_node_path5.default.join(
    status.serverPath,
    "carbon",
    "config.json"
  );
}
function getCarbonConfigRevision(content) {
  return (0, import_node_crypto3.createHash)("sha256").update(content).digest("hex");
}
function validateCarbonConfigValue(value, original, fieldPath) {
  if (original === null) {
    if (value !== null && typeof value !== "string") {
      throw new Error(
        `${fieldPath} must be text or empty.`
      );
    }
    return;
  }
  if (typeof original === "boolean") {
    if (typeof value !== "boolean") {
      throw new Error(
        `${fieldPath} must be enabled or disabled.`
      );
    }
    return;
  }
  if (typeof original === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(
        `${fieldPath} must contain a valid number.`
      );
    }
    return;
  }
  if (typeof original === "string") {
    if (typeof value !== "string") {
      throw new Error(
        `${fieldPath} must contain text.`
      );
    }
    const optionalFields = /* @__PURE__ */ new Set([
      "Debugging.ScriptDebuggingOrigin"
    ]);
    if (!optionalFields.has(fieldPath) && value.trim().length === 0) {
      throw new Error(
        `${fieldPath} cannot be empty.`
      );
    }
    return;
  }
  if (Array.isArray(original)) {
    if (!Array.isArray(value)) {
      throw new Error(
        `${fieldPath} must be a list.`
      );
    }
    for (let index = 0; index < value.length; index++) {
      const template = original[index] ?? original[0];
      if (template !== void 0) {
        validateCarbonConfigValue(
          value[index],
          template,
          `${fieldPath}[${index}]`
        );
      }
    }
    return;
  }
  if (typeof original === "object" && original !== null) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(
        `${fieldPath} must be an object.`
      );
    }
    for (const [key, originalValue] of Object.entries(original)) {
      if (!(key in value)) {
        throw new Error(
          `${fieldPath}.${key} is missing.`
        );
      }
      validateCarbonConfigValue(
        value[key],
        originalValue,
        fieldPath ? `${fieldPath}.${key}` : key
      );
    }
  }
}
function loadCarbonConfiguration() {
  try {
    const configPath = getCarbonConfigPath();
    if (!isFile2(configPath)) {
      return {
        success: true,
        available: false,
        message: "Carbon has not generated its configuration file yet. Start your Rust server and allow Carbon to complete its first startup, then stop the server and return here."
      };
    }
    const content = import_node_fs5.default.readFileSync(
      configPath,
      "utf8"
    );
    const config = JSON.parse(content);
    if (typeof config !== "object" || config === null || Array.isArray(config)) {
      throw new Error(
        "Carbon configuration must contain a JSON object."
      );
    }
    return {
      success: true,
      available: true,
      config,
      revision: getCarbonConfigRevision(content)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function saveCarbonConfiguration(config, revision2) {
  try {
    let mergeConfig = function(original, updated) {
      const result = {
        ...original
      };
      for (const [key, value] of Object.entries(updated)) {
        if (!(key in original)) {
          continue;
        }
        const originalValue = original[key];
        if (originalValue !== null && !Array.isArray(originalValue) && typeof originalValue === "object" && value !== null && !Array.isArray(value) && typeof value === "object") {
          result[key] = mergeConfig(
            originalValue,
            value
          );
        } else {
          result[key] = value;
        }
      }
      return result;
    };
    assertServerStoppedForFileEditing();
    const configPath = getCarbonConfigPath();
    if (!isFile2(configPath)) {
      throw new Error(
        "Carbon configuration does not exist yet."
      );
    }
    if (typeof revision2 !== "string" || !/^[a-f0-9]{64}$/.test(revision2)) {
      throw new Error(
        "Invalid configuration revision."
      );
    }
    if (typeof config !== "object" || config === null || Array.isArray(config)) {
      throw new Error(
        "Invalid Carbon configuration."
      );
    }
    const currentContent = import_node_fs5.default.readFileSync(
      configPath,
      "utf8"
    );
    const currentRevision = getCarbonConfigRevision(currentContent);
    if (currentRevision !== revision2) {
      throw new Error(
        "Carbon configuration has changed since this page was loaded. Reload the page before saving."
      );
    }
    const currentConfig = JSON.parse(currentContent);
    validateCarbonConfigValue(
      config,
      currentConfig,
      ""
    );
    const mergedConfig = mergeConfig(
      currentConfig,
      config
    );
    const updatedContent = JSON.stringify(mergedConfig, null, 2) + "\n";
    const temporaryPath = configPath + ".rsm-tmp";
    try {
      import_node_fs5.default.writeFileSync(
        temporaryPath,
        updatedContent,
        {
          encoding: "utf8",
          flag: "wx"
        }
      );
      assertServerStoppedForFileEditing();
      if (getCarbonConfigRevision(
        import_node_fs5.default.readFileSync(configPath, "utf8")
      ) !== revision2) {
        throw new Error(
          "Carbon configuration changed during saving."
        );
      }
      import_node_fs5.default.renameSync(
        temporaryPath,
        configPath
      );
    } finally {
      if (isFile2(temporaryPath)) {
        import_node_fs5.default.rmSync(temporaryPath, { force: true });
      }
    }
    return {
      success: true,
      revision: getCarbonConfigRevision(updatedContent)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function getUmodConfigPath() {
  const status = getFrameworkStatus();
  if (status.framework !== "umod") {
    throw new Error(
      "uMod/Oxide must be installed to access its configuration."
    );
  }
  return import_node_path5.default.join(
    status.serverPath,
    "oxide",
    "oxide.config.json"
  );
}
function getUmodConfigRevision(content) {
  return (0, import_node_crypto3.createHash)("sha256").update(content).digest("hex");
}
function validateUmodConfigValue(updated, original, fieldPath) {
  if (original === null) {
    if (updated !== null && typeof updated !== "string") {
      throw new Error(
        `${fieldPath} must contain text or null.`
      );
    }
    return;
  }
  if (typeof original === "boolean") {
    if (typeof updated !== "boolean") {
      throw new Error(
        `${fieldPath} must be enabled or disabled.`
      );
    }
    return;
  }
  if (typeof original === "number") {
    if (typeof updated !== "number" || !Number.isFinite(updated)) {
      throw new Error(
        `${fieldPath} must contain a valid number.`
      );
    }
    return;
  }
  if (typeof original === "string") {
    if (typeof updated !== "string") {
      throw new Error(
        `${fieldPath} must contain text.`
      );
    }
    return;
  }
  if (Array.isArray(original)) {
    if (!Array.isArray(updated)) {
      throw new Error(
        `${fieldPath} must remain a list.`
      );
    }
    for (let index = 0; index < updated.length; index++) {
      const template = original[index] ?? original[0];
      if (template !== void 0) {
        validateUmodConfigValue(
          updated[index],
          template,
          `${fieldPath}[${index}]`
        );
      } else if (typeof updated[index] !== "string") {
        throw new Error(
          `${fieldPath}[${index}] must contain text.`
        );
      }
    }
    return;
  }
  if (typeof original === "object" && original !== null) {
    if (typeof updated !== "object" || updated === null || Array.isArray(updated)) {
      throw new Error(
        `${fieldPath} must remain an object.`
      );
    }
    for (const [key, value] of Object.entries(original)) {
      if (!Object.prototype.hasOwnProperty.call(updated, key)) {
        throw new Error(
          `${fieldPath}.${key} is missing.`
        );
      }
      validateUmodConfigValue(
        updated[key],
        value,
        fieldPath ? `${fieldPath}.${key}` : key
      );
    }
  }
}
function validateUmodSettings(config) {
  const options = config.Options;
  const commands = config.Commands;
  const compiler = config["Plugin Compiler"];
  const rcon = config.OxideRcon;
  function requiredText(value, label) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(
        `${label} cannot be empty.`
      );
    }
  }
  const groups = options.DefaultGroups;
  requiredText(
    groups.Players,
    "Default Players Group"
  );
  requiredText(
    groups.Administrators,
    "Default Administrators Group"
  );
  requiredText(
    options.WebRequestIP,
    "Web Request IP"
  );
  const prefixes = commands["Chat command prefixes"];
  if (!Array.isArray(prefixes) || prefixes.length === 0 || !prefixes.every(
    (prefix) => typeof prefix === "string" && prefix.trim().length > 0
  )) {
    throw new Error(
      "At least one valid chat command prefix is required."
    );
  }
  const idleSeconds = compiler["Seconds before idle"];
  if (!Number.isInteger(idleSeconds) || idleSeconds <= 0) {
    throw new Error(
      "Compiler idle timeout must be a positive whole number."
    );
  }
  for (const key of [
    "Preprocessor directives",
    "Ignored Publicizer References"
  ]) {
    const values = compiler[key];
    if (!Array.isArray(values) || !values.every(
      (value) => typeof value === "string"
    )) {
      throw new Error(
        `${key} must contain a list of text values.`
      );
    }
  }
  const port = rcon.Port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      "Oxide RCON port must be between 1 and 65535."
    );
  }
  if (rcon.Enabled === true) {
    requiredText(
      rcon.Password,
      "Oxide RCON Password"
    );
  }
}
function loadUmodConfiguration() {
  try {
    const configPath = getUmodConfigPath();
    if (!isFile2(configPath)) {
      return {
        success: true,
        available: false,
        message: "Oxide has not generated its configuration file yet. Start your Rust server with uMod/Oxide installed, allow the framework to initialise, then stop the server before returning to this page."
      };
    }
    const content = import_node_fs5.default.readFileSync(
      configPath,
      "utf8"
    );
    const config = JSON.parse(content);
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new Error(
        "Oxide configuration must contain a JSON object."
      );
    }
    return {
      success: true,
      available: true,
      config,
      revision: getUmodConfigRevision(content)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function saveUmodConfiguration(config, revision2) {
  try {
    let mergeConfig = function(existing, updated) {
      const result = {
        ...existing
      };
      for (const [key, value] of Object.entries(updated)) {
        if (!(key in existing)) {
          continue;
        }
        const oldValue = existing[key];
        if (oldValue !== null && typeof oldValue === "object" && !Array.isArray(oldValue) && value !== null && typeof value === "object" && !Array.isArray(value)) {
          result[key] = mergeConfig(
            oldValue,
            value
          );
        } else {
          result[key] = value;
        }
      }
      return result;
    };
    assertServerStoppedForFileEditing();
    const configPath = getUmodConfigPath();
    if (!isFile2(configPath)) {
      throw new Error(
        "Oxide configuration does not exist yet."
      );
    }
    if (typeof revision2 !== "string" || !/^[a-f0-9]{64}$/.test(revision2)) {
      throw new Error(
        "Invalid configuration revision."
      );
    }
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      throw new Error(
        "Invalid Oxide configuration."
      );
    }
    const currentContent = import_node_fs5.default.readFileSync(
      configPath,
      "utf8"
    );
    if (getUmodConfigRevision(currentContent) !== revision2) {
      throw new Error(
        "Oxide configuration has changed since this page was loaded. Reload the page before saving."
      );
    }
    const original = JSON.parse(currentContent);
    validateUmodConfigValue(
      config,
      original,
      ""
    );
    validateUmodSettings(config);
    const merged = mergeConfig(
      original,
      config
    );
    const updatedContent = JSON.stringify(merged, null, 2) + "\n";
    const temporaryPath = configPath + ".rsm-tmp";
    try {
      import_node_fs5.default.writeFileSync(
        temporaryPath,
        updatedContent,
        {
          encoding: "utf8",
          flag: "wx"
        }
      );
      assertServerStoppedForFileEditing();
      if (getUmodConfigRevision(
        import_node_fs5.default.readFileSync(configPath, "utf8")
      ) !== revision2) {
        throw new Error(
          "Oxide configuration changed during saving."
        );
      }
      import_node_fs5.default.renameSync(
        temporaryPath,
        configPath
      );
    } finally {
      if (isFile2(temporaryPath)) {
        import_node_fs5.default.rmSync(
          temporaryPath,
          { force: true }
        );
      }
    }
    return {
      success: true,
      revision: getUmodConfigRevision(updatedContent)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
var CARBON_MODULE_NAMES = [
  "Admin",
  "AdminExtensions",
  "AutoWipe",
  "ColorPicker",
  "DatePicker",
  "File",
  "GatherManager",
  "Hammer",
  "ImageDatabase",
  "Modal",
  "SelectiveEAC",
  "StackManager",
  "Vanish",
  "Whitelist"
];
function getCarbonModuleConfigPath(moduleName) {
  if (!CARBON_MODULE_NAMES.includes(
    moduleName
  )) {
    throw new Error(
      "Unknown Carbon module."
    );
  }
  const status = getFrameworkStatus();
  if (status.framework !== "carbon") {
    throw new Error(
      "Carbon is not installed."
    );
  }
  return import_node_path5.default.join(
    status.serverPath,
    "carbon",
    "modules",
    moduleName,
    "config.json"
  );
}
function readCarbonModuleConfig(moduleName) {
  const filePath = getCarbonModuleConfigPath(moduleName);
  if (!isFile2(filePath)) {
    throw new Error(
      `${moduleName} configuration is not available. Start the Rust server to allow Carbon to generate its module files.`
    );
  }
  const content = import_node_fs5.default.readFileSync(
    filePath,
    "utf8"
  );
  const config = JSON.parse(content);
  if (!config || typeof config !== "object" || Array.isArray(config) || typeof config.Enabled !== "boolean" || !config.Config || typeof config.Config !== "object" || Array.isArray(config.Config)) {
    throw new Error(
      `Invalid configuration for ${moduleName}.`
    );
  }
  return {
    config,
    revision: (0, import_node_crypto3.createHash)("sha256").update(content).digest("hex")
  };
}
function listCarbonModules() {
  try {
    const modules = CARBON_MODULE_NAMES.map((name) => {
      const result = readCarbonModuleConfig(name);
      return {
        name,
        enabled: result.config.Enabled
      };
    });
    return {
      success: true,
      modules
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function loadCarbonModule(moduleName) {
  try {
    return {
      success: true,
      ...readCarbonModuleConfig(moduleName)
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function validateCarbonModuleValue(original, updated, fieldPath) {
  if (original === null) {
    if (updated !== null) {
      throw new Error(
        `${fieldPath} must remain null until its configuration format is established.`
      );
    }
    return;
  }
  if (typeof original === "boolean") {
    if (typeof updated !== "boolean") {
      throw new Error(
        `${fieldPath} must be enabled or disabled.`
      );
    }
    return;
  }
  if (typeof original === "number") {
    if (typeof updated !== "number" || !Number.isFinite(updated)) {
      throw new Error(
        `${fieldPath} must contain a valid number.`
      );
    }
    return;
  }
  if (typeof original === "string") {
    if (typeof updated !== "string") {
      throw new Error(
        `${fieldPath} must contain text.`
      );
    }
    return;
  }
  if (Array.isArray(original)) {
    if (!Array.isArray(updated)) {
      throw new Error(
        `${fieldPath} must remain a list.`
      );
    }
    for (let index = 0; index < updated.length; index++) {
      const template = original[index] ?? original[0];
      if (template !== void 0) {
        validateCarbonModuleValue(
          template,
          updated[index],
          `${fieldPath}[${index}]`
        );
      }
    }
    return;
  }
  if (typeof original === "object" && original !== null) {
    if (typeof updated !== "object" || updated === null || Array.isArray(updated)) {
      throw new Error(
        `${fieldPath} must remain an object.`
      );
    }
    const originalObject = original;
    const updatedObject = updated;
    for (const [key, originalValue] of Object.entries(
      originalObject
    )) {
      if (!Object.prototype.hasOwnProperty.call(
        updatedObject,
        key
      )) {
        throw new Error(
          `${fieldPath}.${key} is missing.`
        );
      }
      validateCarbonModuleValue(
        originalValue,
        updatedObject[key],
        `${fieldPath}.${key}`
      );
    }
  }
}
function validateCarbonModuleSettings(moduleName, config) {
  const settings = config.Config;
  function requireText(value, fieldName) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(
        `${fieldName} cannot be empty.`
      );
    }
  }
  function requireNonNegative(value, fieldName) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new Error(
        `${fieldName} must be zero or greater.`
      );
    }
  }
  if (moduleName === "Admin") {
    const minimum = settings.MinimumAuthLevel;
    const maximum = settings.MaximumAuthLevel;
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum > maximum) {
      throw new Error(
        "Admin authorisation levels must be whole numbers, and Minimum Auth Level cannot exceed Maximum Auth Level."
      );
    }
  }
  if (moduleName === "Hammer") {
    const level = settings.MinimumAuthLevel;
    if (!Number.isInteger(level) || level < 0) {
      throw new Error(
        "Hammer Minimum Auth Level must be a non-negative whole number."
      );
    }
  }
  if (moduleName === "AdminExtensions") {
    const filter = settings.NameFilter;
    const mode = filter["Mode (0=None 1=Kick 2=Rename)"];
    if (mode !== 0 && mode !== 1 && mode !== 2) {
      throw new Error(
        "Name Filter Mode must be Disabled, Kick or Rename."
      );
    }
    for (const [name, value] of Object.entries(settings)) {
      if (name === "NameFilter" || typeof value !== "object" || value === null || Array.isArray(value)) {
        continue;
      }
      const command = value;
      requireText(
        command.Command,
        `${name} Command`
      );
      requireText(
        command.Permission,
        `${name} Permission`
      );
    }
    requireText(
      filter.BypassPermission,
      "Name Filter Bypass Permission"
    );
  }
  if (moduleName === "GatherManager") {
    for (const groupName of [
      "Quarry",
      "Excavator",
      "Pickup",
      "Gather"
    ]) {
      const group = settings[groupName];
      for (const [item, multiplier] of Object.entries(group)) {
        requireNonNegative(
          multiplier,
          `${groupName}.${item}`
        );
      }
    }
  }
  if (moduleName === "StackManager") {
    requireNonNegative(
      settings.GlobalMultiplier,
      "Global Multiplier"
    );
    requireNonNegative(
      settings.GlobalItemsMultiplier,
      "Global Items Multiplier"
    );
    for (const groupName of [
      "Categories",
      "Items"
    ]) {
      const group = settings[groupName];
      for (const [item, multiplier] of Object.entries(group)) {
        requireNonNegative(
          multiplier,
          `${groupName}.${item}`
        );
      }
    }
    const blacklist = settings.Blacklist;
    for (const item of blacklist) {
      requireText(
        item,
        "Stacking Blacklist Entry"
      );
    }
  }
  if (moduleName === "ImageDatabase") {
    const timeout = settings.TimeoutPerUrl;
    if (typeof timeout !== "number" || !Number.isFinite(timeout) || timeout <= 0) {
      throw new Error(
        "Image Database Timeout Per URL must be greater than zero."
      );
    }
  }
  if (moduleName === "Whitelist") {
    requireText(
      settings.BypassPermission,
      "Whitelist Bypass Permission"
    );
    requireText(
      settings.BypassGroup,
      "Whitelist Bypass Group"
    );
  }
  if (moduleName === "SelectiveEAC") {
    requireText(
      settings.UsePermission,
      "Selective EAC Permission"
    );
    requireText(
      settings.UseGroup,
      "Selective EAC Group"
    );
  }
  if (moduleName === "Vanish") {
    requireText(
      settings.VanishPermission,
      "Vanish Permission"
    );
    requireText(
      settings.VanishCommand,
      "Vanish Command"
    );
    const anchor = settings["InvisibleTextAnchor [Anchor]"];
    if (!Number.isInteger(anchor) || anchor < 0 || anchor > 8) {
      throw new Error(
        "Vanish Text Anchor must be a whole number from 0 to 8."
      );
    }
    for (const key of [
      "InvisibleTextAnchorX",
      "InvisibleTextAnchorY",
      "InvisibleIconMinAnchor",
      "InvisibleIconMaxAnchor",
      "InvisibleIconMinOffset",
      "InvisibleIconMaxOffset"
    ]) {
      const values = settings[key];
      if (!Array.isArray(values) || values.length !== 2 || !values.every(
        (value) => typeof value === "number" && Number.isFinite(value)
      )) {
        throw new Error(
          `${key} must contain exactly two valid numbers.`
        );
      }
    }
  }
}
function saveCarbonModule(moduleName, config, revision2) {
  try {
    assertServerStoppedForFileEditing();
    const filePath = getCarbonModuleConfigPath(moduleName);
    const current = readCarbonModuleConfig(moduleName);
    if (typeof revision2 !== "string" || current.revision !== revision2) {
      throw new Error(
        "The module configuration has changed. Reopen the module before saving."
      );
    }
    if (!config || typeof config !== "object" || Array.isArray(config) || typeof config.Enabled !== "boolean" || !config.Config || typeof config.Config !== "object" || Array.isArray(config.Config)) {
      throw new Error(
        "Invalid module configuration."
      );
    }
    validateCarbonModuleValue(
      current.config.Config,
      config.Config,
      `${moduleName}.Config`
    );
    const updated = {
      ...current.config,
      Enabled: config.Enabled,
      Config: {
        ...current.config.Config,
        ...config.Config
      }
    };
    validateCarbonModuleSettings(
      moduleName,
      updated
    );
    const content = JSON.stringify(updated, null, 2) + "\n";
    const temporaryPath = filePath + ".rsm-tmp";
    try {
      import_node_fs5.default.writeFileSync(
        temporaryPath,
        content,
        {
          encoding: "utf8",
          flag: "wx"
        }
      );
      assertServerStoppedForFileEditing();
      if (readCarbonModuleConfig(moduleName).revision !== revision2) {
        throw new Error(
          "Module configuration changed during saving."
        );
      }
      import_node_fs5.default.renameSync(
        temporaryPath,
        filePath
      );
    } finally {
      if (isFile2(temporaryPath)) {
        import_node_fs5.default.rmSync(
          temporaryPath,
          { force: true }
        );
      }
    }
    return {
      success: true,
      revision: (0, import_node_crypto3.createHash)("sha256").update(content).digest("hex")
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}
function registerFrameworkHandlers() {
  import_electron7.ipcMain.handle(
    "framework:getInstalledPluginCount",
    () => getInstalledPluginCount()
  );
  import_electron7.ipcMain.handle(
    "framework:loadUmodConfiguration",
    () => loadUmodConfiguration()
  );
  import_electron7.ipcMain.handle(
    "framework:saveUmodConfiguration",
    (_event, config, revision2) => saveUmodConfiguration(
      config,
      revision2
    )
  );
  import_electron7.ipcMain.handle(
    "framework:loadCarbonConfiguration",
    () => {
      return loadCarbonConfiguration();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:saveCarbonConfiguration",
    (_event, config, revision2) => {
      return saveCarbonConfiguration(
        config,
        revision2
      );
    }
  );
  import_electron7.ipcMain.handle(
    "framework:getUmodInstallationManifest",
    () => {
      const installation = getInstallationStatus();
      return loadUmodInstallationManifest(
        installation.serverPath
      );
    }
  );
  import_electron7.ipcMain.handle(
    "framework:getStatus",
    () => getFrameworkStatus()
  );
  import_electron7.ipcMain.handle(
    "framework:getCarbonInstalledVersion",
    () => {
      return getCarbonInstalledVersion();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:getCarbonLatestVersion",
    async () => {
      return await getCarbonLatestVersion();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:previewCarbonUpdate",
    async () => {
      return await previewCarbonUpdate();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:updateCarbon",
    async () => {
      return await updateCarbon();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:uninstallCarbon",
    async () => {
      return await uninstallCarbon();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:installCarbon",
    async () => {
      return await installCarbon();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:switchCarbonToUmod",
    async (_event, preserveData) => {
      if (typeof preserveData !== "boolean") {
        return {
          success: false,
          error: "Invalid framework data option."
        };
      }
      return await switchCarbonToUmod(preserveData);
    }
  );
  import_electron7.ipcMain.handle(
    "framework:getUmodInstalledVersion",
    () => getUmodInstalledVersion()
  );
  import_electron7.ipcMain.handle(
    "framework:getUmodLatestVersion",
    async () => await getUmodLatestVersionInfo()
  );
  import_electron7.ipcMain.handle(
    "framework:updateUmod",
    async () => await updateUmod()
  );
  import_electron7.ipcMain.handle(
    "framework:installUmod",
    async () => {
      return await installUmod();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:uninstallUmod",
    async () => {
      return await uninstallUmod();
    }
  );
  import_electron7.ipcMain.handle(
    "framework:switchUmodToCarbon",
    async (_event, preserveData) => {
      if (typeof preserveData !== "boolean") {
        return {
          success: false,
          error: "Invalid framework data option."
        };
      }
      return await switchUmodToCarbon(preserveData);
    }
  );
  import_electron7.ipcMain.handle(
    "framework:listCarbonModules",
    () => listCarbonModules()
  );
  import_electron7.ipcMain.handle(
    "framework:loadCarbonModule",
    (_event, moduleName) => loadCarbonModule(moduleName)
  );
  import_electron7.ipcMain.handle(
    "framework:saveCarbonModule",
    (_event, moduleName, config, revision2) => saveCarbonModule(
      moduleName,
      config,
      revision2
    )
  );
}

// backend/apiServicesManager.ts
var import_node_fs6 = __toESM(require("node:fs"));
var import_node_path6 = __toESM(require("node:path"));
var import_electron8 = require("electron");
var import_node_crypto4 = __toESM(require("node:crypto"));
var apiServicesPath = null;
var managerSettingsChangedCallback = null;
function registerManagerSettingsChangedCallback(callback) {
  managerSettingsChangedCallback = callback;
}
var steamCredentialChangedCallback = null;
function registerSteamCredentialChangedCallback(callback) {
  steamCredentialChangedCallback = callback;
}
function notifySteamCredentialChanged() {
  steamCredentialChangedCallback?.();
}
function configureApiServicesStorage(filePath) {
  if (!filePath.trim()) {
    throw new Error(
      "API Services storage path cannot be empty."
    );
  }
  apiServicesPath = filePath;
}
function getStoragePath() {
  if (!apiServicesPath) {
    throw new Error(
      "API Services storage has not been configured."
    );
  }
  return apiServicesPath;
}
function createDefaultSettings() {
  return {
    api: {
      steamKey: "",
      rustMapsKey: "",
      codeflingKey: "",
      umodLoggedIn: false
    },
    rsmApi: {
      enabled: false,
      listenIp: "0.0.0.0",
      port: "7744",
      apiKey: "",
      tlsEnabled: false,
      certFile: "",
      keyFile: ""
    },
    manager: {
      trayEnabled: true,
      trayTitle: "Rust Server Manager"
    }
  };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isApiServicesSettings(value) {
  if (!isRecord(value)) return false;
  const { api, rsmApi, manager } = value;
  if (!isRecord(api) || !isRecord(rsmApi) || !isRecord(manager)) {
    return false;
  }
  return typeof api.steamKey === "string" && typeof api.rustMapsKey === "string" && typeof api.codeflingKey === "string" && typeof api.umodLoggedIn === "boolean" && typeof rsmApi.enabled === "boolean" && typeof rsmApi.listenIp === "string" && typeof rsmApi.port === "string" && typeof rsmApi.apiKey === "string" && typeof rsmApi.tlsEnabled === "boolean" && typeof rsmApi.certFile === "string" && typeof rsmApi.keyFile === "string" && typeof manager.trayEnabled === "boolean" && typeof manager.trayTitle === "string";
}
function loadApiServicesFromDisk() {
  const filePath = getStoragePath();
  if (!import_node_fs6.default.existsSync(filePath)) {
    return createDefaultSettings();
  }
  const raw = import_node_fs6.default.readFileSync(
    filePath,
    "utf8"
  );
  const parsed = JSON.parse(raw);
  if (!isApiServicesSettings(parsed)) {
    throw new Error(
      "Saved API Services configuration is invalid."
    );
  }
  return parsed;
}
function saveApiServicesToDisk(settings) {
  if (!isApiServicesSettings(settings)) {
    throw new Error(
      "Cannot save invalid API Services settings."
    );
  }
  const filePath = getStoragePath();
  import_node_fs6.default.mkdirSync(
    import_node_path6.default.dirname(filePath),
    { recursive: true }
  );
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    import_node_fs6.default.writeFileSync(
      temporaryPath,
      JSON.stringify(settings, null, 2),
      "utf8"
    );
    import_node_fs6.default.renameSync(
      temporaryPath,
      filePath
    );
  } catch (error) {
    try {
      if (import_node_fs6.default.existsSync(temporaryPath)) {
        import_node_fs6.default.unlinkSync(temporaryPath);
      }
    } catch {
    }
    throw error;
  }
}
function getSteamCredentialPath() {
  const settingsPath = getStoragePath();
  return import_node_path6.default.join(
    import_node_path6.default.dirname(settingsPath),
    "steamCredential.dat"
  );
}
function requireEncryption() {
  if (!import_electron8.safeStorage.isEncryptionAvailable()) {
    throw new Error(
      "Secure credential storage is unavailable."
    );
  }
}
async function saveProtectedSteamKey(key) {
  if (typeof key !== "string" || !key.trim()) {
    throw new Error(
      "A Steam API key is required."
    );
  }
  requireEncryption();
  const cleanKey = key.trim();
  const filePath = getSteamCredentialPath();
  if (import_node_fs6.default.existsSync(filePath)) {
    try {
      const existingEncrypted = import_node_fs6.default.readFileSync(filePath);
      import_electron8.safeStorage.decryptString(
        existingEncrypted
      );
    } catch {
      throw new Error(
        "The existing Steam credential cannot be decrypted. It has not been overwritten."
      );
    }
  }
  const encrypted = import_electron8.safeStorage.encryptString(cleanKey);
  const verification = import_electron8.safeStorage.decryptString(encrypted);
  if (verification !== cleanKey) {
    throw new Error(
      "Steam credential encryption verification failed."
    );
  }
  import_node_fs6.default.mkdirSync(
    import_node_path6.default.dirname(filePath),
    { recursive: true }
  );
  const temporaryPath = `${filePath}.${process.pid}.${import_node_crypto4.default.randomUUID()}.tmp`;
  try {
    import_node_fs6.default.writeFileSync(
      temporaryPath,
      encrypted,
      { flag: "wx" }
    );
    const savedEncrypted = import_node_fs6.default.readFileSync(temporaryPath);
    const savedDecrypted = import_electron8.safeStorage.decryptString(savedEncrypted);
    if (savedDecrypted !== cleanKey) {
      throw new Error(
        "Saved Steam credential verification failed."
      );
    }
    import_node_fs6.default.renameSync(
      temporaryPath,
      filePath
    );
  } catch (error) {
    try {
      if (import_node_fs6.default.existsSync(temporaryPath)) {
        import_node_fs6.default.unlinkSync(temporaryPath);
      }
    } catch {
    }
    throw error;
  }
}
async function loadProtectedSteamKey() {
  const filePath = getSteamCredentialPath();
  if (!import_node_fs6.default.existsSync(filePath)) {
    return null;
  }
  requireEncryption();
  const encrypted = import_node_fs6.default.readFileSync(filePath);
  const decrypted = import_electron8.safeStorage.decryptString(encrypted);
  return decrypted;
}
function hasProtectedSteamKey() {
  return import_node_fs6.default.existsSync(
    getSteamCredentialPath()
  );
}
async function migrateSteamCredential() {
  const settingsPath = getStoragePath();
  if (!import_node_fs6.default.existsSync(settingsPath)) {
    return false;
  }
  const settings = loadApiServicesFromDisk();
  const legacyKey = settings.api.steamKey.trim();
  if (!legacyKey) {
    return false;
  }
  if (hasProtectedSteamKey()) {
    const existingKey = await loadProtectedSteamKey();
    if (existingKey !== legacyKey) {
      throw new Error(
        "Steam credential migration stopped: the plaintext and encrypted credentials differ. Neither credential has been changed."
      );
    }
  }
  const backupPath = `${settingsPath}.migration-backup`;
  if (import_node_fs6.default.existsSync(backupPath)) {
    throw new Error(
      "An API Services migration backup already exists. Migration has been stopped to protect existing data."
    );
  }
  import_node_fs6.default.copyFileSync(
    settingsPath,
    backupPath,
    import_node_fs6.default.constants.COPYFILE_EXCL
  );
  import_node_fs6.default.chmodSync(backupPath, 384);
  try {
    if (!hasProtectedSteamKey()) {
      await saveProtectedSteamKey(legacyKey);
    }
    const verifiedKey = await loadProtectedSteamKey();
    if (verifiedKey !== legacyKey) {
      throw new Error(
        "Steam credential verification failed."
      );
    }
    const updatedSettings = {
      ...settings,
      api: {
        ...settings.api,
        steamKey: ""
      }
    };
    saveApiServicesToDisk(updatedSettings);
    const verifiedSettings = loadApiServicesFromDisk();
    if (verifiedSettings.api.steamKey !== "") {
      throw new Error(
        "Plaintext Steam credential removal failed."
      );
    }
    import_node_fs6.default.unlinkSync(backupPath);
    return true;
  } catch (error) {
    console.error(
      "[RSM Security] Steam credential migration failed."
    );
    throw error;
  }
}
async function loadPublicApiServicesSettings() {
  requireHealthySteamCredentialStorage();
  await migrateSteamCredential();
  const settings = loadApiServicesFromDisk();
  let steamKeyConfigured = false;
  if (hasProtectedSteamKey()) {
    const protectedKey = await loadProtectedSteamKey();
    if (!protectedKey) {
      throw new Error(
        "The stored Steam API credential is empty or invalid."
      );
    }
    steamKeyConfigured = true;
  }
  const publicSettings = {
    ...settings,
    api: {
      ...settings.api,
      // Never expose the actual Steam API key.
      steamKey: "",
      // Tell the UI whether a key exists.
      steamKeyConfigured
    }
  };
  return publicSettings;
}
async function savePublicApiServicesSettings(request) {
  requireHealthySteamCredentialStorage();
  if (!request || !isRecord(request) || !isApiServicesSettings(request.settings)) {
    throw new Error(
      "Invalid API Services save request."
    );
  }
  const credential = request.steamCredential;
  if (!credential || credential.action !== "keep" && credential.action !== "replace" && credential.action !== "remove") {
    throw new Error(
      "Invalid Steam credential action."
    );
  }
  let replacementKey = null;
  if (credential.action === "replace") {
    if (typeof credential.newKey !== "string" || !credential.newKey.trim()) {
      throw new Error(
        "A new Steam API key is required."
      );
    }
    replacementKey = credential.newKey.trim();
  }
  await migrateSteamCredential();
  if (hasProtectedSteamKey()) {
    const existingKey = await loadProtectedSteamKey();
    if (!existingKey) {
      throw new Error(
        "The existing Steam credential is invalid."
      );
    }
  }
  const safeSettings = {
    ...request.settings,
    api: {
      ...request.settings.api,
      steamKey: ""
    }
  };
  if (!isApiServicesSettings(safeSettings)) {
    throw new Error(
      "API Services settings validation failed."
    );
  }
  const credentialPath = getSteamCredentialPath();
  const previousCredential = import_node_fs6.default.existsSync(credentialPath) ? import_node_fs6.default.readFileSync(credentialPath) : null;
  const removalBackupPath = `${credentialPath}.${import_node_crypto4.default.randomUUID()}.removal`;
  let credentialChanged = false;
  let credentialStagedForRemoval = false;
  try {
    if (replacementKey !== null) {
      credentialChanged = true;
      await saveProtectedSteamKey(replacementKey);
      const verifiedKey = await loadProtectedSteamKey();
      if (verifiedKey !== replacementKey) {
        throw new Error(
          "Steam credential verification failed after saving."
        );
      }
    }
    if (credential.action === "remove") {
      if (previousCredential !== null) {
        import_node_fs6.default.renameSync(
          credentialPath,
          removalBackupPath
        );
        credentialStagedForRemoval = true;
      }
    }
    saveApiServicesToDisk(safeSettings);
  } catch (error) {
    if (credentialChanged) {
      try {
        if (previousCredential !== null) {
          import_node_fs6.default.writeFileSync(
            credentialPath,
            previousCredential
          );
        } else if (import_node_fs6.default.existsSync(credentialPath)) {
          import_node_fs6.default.unlinkSync(credentialPath);
        }
      } catch (rollbackError) {
        throw new Error(
          "API Services saving failed and the previous Steam credential could not be restored.",
          {
            cause: {
              saveError: error,
              rollbackError
            }
          }
        );
      }
    }
    if (credentialStagedForRemoval) {
      try {
        import_node_fs6.default.renameSync(
          removalBackupPath,
          credentialPath
        );
      } catch (rollbackError) {
        throw new Error(
          "API Services saving failed and the removed Steam credential could not be restored. Manual recovery may be required.",
          {
            cause: {
              saveError: error,
              rollbackError
            }
          }
        );
      }
    }
    throw error;
  }
  if (credentialStagedForRemoval) {
    try {
      import_node_fs6.default.unlinkSync(removalBackupPath);
    } catch {
      throw new Error(
        "API Services settings were saved, but the staged Steam credential could not be deleted. Manual cleanup is required."
      );
    }
  }
  if (replacementKey !== null || credential.action === "remove") {
    notifySteamCredentialChanged();
  }
  managerSettingsChangedCallback?.(
    safeSettings.manager
  );
}
function inspectSteamCredentialRecovery() {
  const credentialPath = getSteamCredentialPath();
  const credentialDirectory = import_node_path6.default.dirname(credentialPath);
  const credentialName = import_node_path6.default.basename(credentialPath);
  const settingsPath = getStoragePath();
  const recoveryFiles = [];
  if (import_node_fs6.default.existsSync(credentialDirectory)) {
    const files = import_node_fs6.default.readdirSync(credentialDirectory);
    for (const file of files) {
      if (file.startsWith(`${credentialName}.`) && file.endsWith(".removal")) {
        recoveryFiles.push(file);
      }
    }
  }
  const migrationBackup = `${settingsPath}.migration-backup`;
  if (import_node_fs6.default.existsSync(migrationBackup)) {
    recoveryFiles.push(
      import_node_path6.default.basename(migrationBackup)
    );
  }
  if (recoveryFiles.length > 0) {
    return {
      recoveryRequired: true,
      reason: "An interrupted Steam credential operation has been detected. Recovery must be completed before API Services settings can be modified.",
      files: recoveryFiles
    };
  }
  return {
    recoveryRequired: false,
    reason: null,
    files: []
  };
}
function requireHealthySteamCredentialStorage() {
  const recovery = inspectSteamCredentialRecovery();
  if (recovery.recoveryRequired) {
    throw new Error(
      recovery.reason ?? "Steam credential recovery is required."
    );
  }
}

// backend/steamAPIManager.ts
var STEAM_API_BASE = "https://api.steampowered.com";
var TEST_STEAM_ID = "76561197960435530";
var STEAM_CACHE_DURATION = 15 * 60 * 1e3;
var STEAM_BATCH_SIZE = 100;
var steamPlayerCache = /* @__PURE__ */ new Map();
function invalidateSteamPlayerCache() {
  steamPlayerCache.clear();
  console.log(
    "[RSM Steam API] Player information cache invalidated."
  );
}
async function testSteamApiConnection() {
  let steamKey;
  try {
    steamKey = await loadProtectedSteamKey();
  } catch {
    return {
      success: false,
      message: "RSM could not access the protected Steam API key."
    };
  }
  if (!steamKey) {
    return {
      success: false,
      message: "No Steam Web API key is configured."
    };
  }
  const endpoint = `${STEAM_API_BASE}/ISteamUser/GetPlayerBans/v1/`;
  const url = new URL(endpoint);
  url.searchParams.set(
    "steamids",
    TEST_STEAM_ID
  );
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "x-webapi-key": steamKey,
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(1e4)
    });
    if (response.status === 401 || response.status === 403) {
      return {
        success: false,
        message: "Steam rejected the API request. Check that your API key is valid and authorised."
      };
    }
    if (response.status === 429) {
      return {
        success: false,
        message: "Steam is temporarily limiting API requests. Please try again later."
      };
    }
    if (!response.ok) {
      return {
        success: false,
        message: `Steam API returned HTTP ${response.status}.`
      };
    }
    const data = await response.json();
    if (typeof data !== "object" || data === null || !("players" in data) || !Array.isArray(data.players)) {
      return {
        success: false,
        message: "Steam returned an unexpected API response."
      };
    }
    const validPlayer = data.players.some(
      (player) => {
        if (typeof player !== "object" || player === null || !("SteamId" in player)) {
          return false;
        }
        return player.SteamId === TEST_STEAM_ID;
      }
    );
    if (!validPlayer) {
      return {
        success: false,
        message: "Steam responded, but the expected test player was not found."
      };
    }
    return {
      success: true,
      message: "Steam Web API connection successful. Your configured API key was accepted."
    };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return {
        success: false,
        message: "The Steam API request timed out."
      };
    }
    return {
      success: false,
      message: "Unable to contact Steam. Check your internet connection and try again."
    };
  }
}
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString(value) {
  return typeof value === "string" ? value : null;
}
function readNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function readBoolean(value) {
  return typeof value === "boolean" ? value : null;
}
async function requestSteamPlayerData(endpoint, steamID, steamKey) {
  const url = new URL(
    `${STEAM_API_BASE}${endpoint}`
  );
  url.searchParams.set(
    "steamids",
    steamID
  );
  const response = await fetch(url, {
    method: "GET",
    headers: {
      "x-webapi-key": steamKey,
      "Accept": "application/json"
    },
    signal: AbortSignal.timeout(1e4)
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error(
      "Steam rejected the configured API key."
    );
  }
  if (response.status === 429) {
    throw new Error(
      "Steam API rate limit reached. Try again later."
    );
  }
  if (!response.ok) {
    throw new Error(
      `Steam API returned HTTP ${response.status}.`
    );
  }
  return response.json();
}
async function fetchSteamPlayerInformation(steamID) {
  try {
    const steamKey = await loadProtectedSteamKey();
    if (!steamKey) {
      throw new Error(
        "No Steam Web API key is configured."
      );
    }
    const [profileResponse, bansResponse] = await Promise.all([
      requestSteamPlayerData(
        "/ISteamUser/GetPlayerSummaries/v2/",
        steamID,
        steamKey
      ),
      requestSteamPlayerData(
        "/ISteamUser/GetPlayerBans/v1/",
        steamID,
        steamKey
      )
    ]);
    if (!isRecord2(profileResponse) || !isRecord2(profileResponse.response) || !Array.isArray(profileResponse.response.players)) {
      throw new Error(
        "Steam returned an invalid player profile response."
      );
    }
    const profile = profileResponse.response.players.find(
      (item) => isRecord2(item) && item.steamid === steamID
    );
    if (!isRecord2(bansResponse) || !Array.isArray(bansResponse.players)) {
      throw new Error(
        "Steam returned an invalid player ban response."
      );
    }
    const bans = bansResponse.players.find(
      (item) => isRecord2(item) && item.SteamId === steamID
    );
    const player = {
      steamID,
      profile: {
        displayName: isRecord2(profile) ? readString(profile.personaname) : null,
        avatarUrl: isRecord2(profile) ? readString(profile.avatarfull) : null,
        profileUrl: isRecord2(profile) ? readString(profile.profileurl) : null,
        visibility: isRecord2(profile) ? readNumber(profile.communityvisibilitystate) : null,
        countryCode: isRecord2(profile) ? readString(profile.loccountrycode) : null
      },
      bans: {
        communityBanned: isRecord2(bans) ? readBoolean(bans.CommunityBanned) : null,
        vacBanned: isRecord2(bans) ? readBoolean(bans.VACBanned) : null,
        vacBanCount: isRecord2(bans) ? readNumber(bans.NumberOfVACBans) : null,
        gameBanCount: isRecord2(bans) ? readNumber(bans.NumberOfGameBans) : null,
        daysSinceLastBan: isRecord2(bans) ? readNumber(bans.DaysSinceLastBan) : null
      },
      fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    steamPlayerCache.set(steamID, {
      data: player,
      expiresAt: Date.now() + STEAM_CACHE_DURATION
    });
    return {
      success: true,
      player
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unable to retrieve Steam player information."
    };
  }
}
async function getSteamPlayerInformation(steamID) {
  if (typeof steamID !== "string" || !/^\d{17}$/.test(steamID)) {
    return {
      success: false,
      error: "A valid SteamID64 is required."
    };
  }
  const cached = steamPlayerCache.get(steamID);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      success: true,
      player: cached.data
    };
  }
  if (cached) {
    steamPlayerCache.delete(steamID);
  }
  return fetchSteamPlayerInformation(steamID);
}
async function requestSteamPlayerBatch(endpoint, steamIDs, steamKey) {
  if (steamIDs.length === 0 || steamIDs.length > STEAM_BATCH_SIZE) {
    throw new Error(
      "Invalid Steam API batch size."
    );
  }
  const url = new URL(
    `${STEAM_API_BASE}${endpoint}`
  );
  url.searchParams.set(
    "steamids",
    steamIDs.join(",")
  );
  const response = await fetch(url, {
    method: "GET",
    headers: {
      "x-webapi-key": steamKey,
      "Accept": "application/json"
    },
    signal: AbortSignal.timeout(1e4)
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error(
      "Steam rejected the configured API key."
    );
  }
  if (response.status === 429) {
    throw new Error(
      "Steam API rate limit reached."
    );
  }
  if (!response.ok) {
    throw new Error(
      `Steam API returned HTTP ${response.status}.`
    );
  }
  return response.json();
}
function extractSteamBatchPlayers(response, nested) {
  if (!isRecord2(response)) {
    throw new Error(
      "Steam returned an invalid batch response."
    );
  }
  const container = nested ? response.response : response;
  if (!isRecord2(container)) {
    throw new Error(
      "Steam returned an invalid batch container."
    );
  }
  if (!Array.isArray(container.players)) {
    throw new Error(
      "Steam batch response does not contain a player list."
    );
  }
  return container.players.filter(isRecord2);
}
async function fetchSteamPlayerBatch(steamIDs) {
  if (steamIDs.length === 0) {
    return [];
  }
  const steamKey = await loadProtectedSteamKey();
  if (!steamKey) {
    throw new Error(
      "No Steam Web API key is configured."
    );
  }
  const [profileResponse, bansResponse] = await Promise.all([
    requestSteamPlayerBatch(
      "/ISteamUser/GetPlayerSummaries/v2/",
      steamIDs,
      steamKey
    ),
    requestSteamPlayerBatch(
      "/ISteamUser/GetPlayerBans/v1/",
      steamIDs,
      steamKey
    )
  ]);
  const profiles = extractSteamBatchPlayers(
    profileResponse,
    true
  );
  const bans = extractSteamBatchPlayers(
    bansResponse,
    false
  );
  const profilesByID = /* @__PURE__ */ new Map();
  const bansByID = /* @__PURE__ */ new Map();
  const requestedIDs = new Set(steamIDs);
  for (const profile of profiles) {
    if (typeof profile.steamid === "string" && requestedIDs.has(profile.steamid)) {
      profilesByID.set(
        profile.steamid,
        profile
      );
    }
  }
  for (const ban of bans) {
    if (typeof ban.SteamId === "string" && requestedIDs.has(ban.SteamId)) {
      bansByID.set(
        ban.SteamId,
        ban
      );
    }
  }
  const results = [];
  const fetchedAt = (/* @__PURE__ */ new Date()).toISOString();
  for (const steamID of steamIDs) {
    const profile = profilesByID.get(steamID);
    const ban = bansByID.get(steamID);
    if (!ban) {
      continue;
    }
    const player = {
      steamID,
      profile: {
        displayName: profile ? readString(profile.personaname) : null,
        avatarUrl: profile ? readString(profile.avatarfull) : null,
        profileUrl: profile ? readString(profile.profileurl) : null,
        visibility: profile ? readNumber(
          profile.communityvisibilitystate
        ) : null,
        countryCode: profile ? readString(profile.loccountrycode) : null
      },
      bans: {
        communityBanned: readBoolean(ban.CommunityBanned),
        vacBanned: readBoolean(ban.VACBanned),
        vacBanCount: readNumber(ban.NumberOfVACBans),
        gameBanCount: readNumber(ban.NumberOfGameBans),
        daysSinceLastBan: readNumber(ban.DaysSinceLastBan)
      },
      fetchedAt
    };
    const completeBanInformation = player.bans.communityBanned !== null && player.bans.vacBanned !== null && player.bans.vacBanCount !== null && player.bans.gameBanCount !== null && player.bans.daysSinceLastBan !== null;
    if (completeBanInformation) {
      steamPlayerCache.set(steamID, {
        data: player,
        expiresAt: Date.now() + STEAM_CACHE_DURATION
      });
    }
    results.push(player);
  }
  return results;
}
async function getSteamPlayersInformation(steamIDs) {
  if (!Array.isArray(steamIDs)) {
    return {
      success: false,
      error: "A list of SteamIDs is required."
    };
  }
  const uniqueIDs = [...new Set(steamIDs)];
  if (uniqueIDs.some(
    (id) => typeof id !== "string" || !/^\d{17}$/.test(id)
  )) {
    return {
      success: false,
      error: "The player list contains an invalid SteamID64."
    };
  }
  if (uniqueIDs.length === 0) {
    return {
      success: true,
      players: [],
      failedSteamIDs: []
    };
  }
  const results = /* @__PURE__ */ new Map();
  const missingIDs = [];
  for (const steamID of uniqueIDs) {
    const cached = steamPlayerCache.get(steamID);
    if (cached && cached.expiresAt > Date.now()) {
      results.set(steamID, cached.data);
    } else {
      if (cached) {
        steamPlayerCache.delete(steamID);
      }
      missingIDs.push(steamID);
    }
  }
  let batchError = null;
  for (let index = 0; index < missingIDs.length; index += STEAM_BATCH_SIZE) {
    const batch = missingIDs.slice(
      index,
      index + STEAM_BATCH_SIZE
    );
    try {
      const players = await fetchSteamPlayerBatch(batch);
      for (const player of players) {
        results.set(
          player.steamID,
          player
        );
      }
    } catch (error) {
      batchError ??= error instanceof Error ? error.message : "Unable to retrieve Steam player information.";
    }
  }
  const orderedPlayers = uniqueIDs.map((id) => results.get(id)).filter(
    (player) => player !== void 0
  );
  const failedSteamIDs = uniqueIDs.filter(
    (id) => !results.has(id)
  );
  if (orderedPlayers.length === 0 && failedSteamIDs.length > 0) {
    return {
      success: false,
      error: batchError ?? "Steam did not return usable information for any requested player."
    };
  }
  return {
    success: true,
    players: orderedPlayers,
    failedSteamIDs,
    ...failedSteamIDs.length > 0 ? {
      error: batchError ?? "Steam information was unavailable for some players."
    } : {}
  };
}

// backend/serverAdminManager.ts
var import_node_fs7 = __toESM(require("node:fs"));
var import_node_path7 = __toESM(require("node:path"));
var import_node_crypto5 = require("node:crypto");
var adminOperationInProgress = false;
var AdminRecoveryRequiredError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "AdminRecoveryRequiredError";
  }
};
async function runAdminOperation(operation) {
  if (adminOperationInProgress) {
    throw new Error(
      "Another administrator change is already in progress. Please wait for it to finish before trying again."
    );
  }
  adminOperationInProgress = true;
  try {
    return await operation();
  } finally {
    adminOperationInProgress = false;
  }
}
function calculateRevision(content) {
  return (0, import_node_crypto5.createHash)("sha256").update(content).digest("hex");
}
function readUsersCfg() {
  const filePath = getUsersCfgPath();
  try {
    return import_node_fs7.default.readFileSync(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return "";
    }
    throw error;
  }
}
function getUsersCfgPath() {
  const installation = getInstallationStatus();
  if (!installation.configured || !installation.rustInstalled) {
    throw new Error(
      "Rust Dedicated Server must be installed before managing administrators."
    );
  }
  const config = getServerLaunchConfig();
  return import_node_path7.default.join(
    installation.serverPath,
    "server",
    config.identity,
    "cfg",
    "users.cfg"
  );
}
function parseAdminLine(line) {
  const match = line.match(
    /^\s*(ownerid|moderatorid)\s+(\d{17})(?:\s+("[^"\r\n]*"|[^\s"]+))?(?:\s+("[^"\r\n]*"|[^\s"]+))?\s*$/i
  );
  if (!match) {
    return null;
  }
  const role = match[1].toLowerCase() === "ownerid" ? "owner" : "moderator";
  const unquote = (value) => {
    if (!value) {
      return "";
    }
    if (value.startsWith('"') && value.endsWith('"')) {
      return value.slice(1, -1);
    }
    return value;
  };
  const steamID = match[2];
  return {
    id: steamID,
    steamID,
    username: unquote(match[3]),
    role,
    reason: unquote(match[4])
  };
}
function assertValidAdminEntries(content) {
  const seen = /* @__PURE__ */ new Set();
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) {
      continue;
    }
    const isAdminEntry = /^(ownerid|moderatorid)(?:\s|$)/i.test(trimmed);
    if (!isAdminEntry) {
      continue;
    }
    const admin = parseAdminLine(line);
    if (!admin) {
      throw new Error(
        `Cannot safely interpret administrator entry on line ${index + 1} of users.cfg. Please correct the entry manually before saving.`
      );
    }
    if (seen.has(admin.steamID)) {
      throw new Error(
        `Duplicate administrator SteamID ${admin.steamID} found in users.cfg. Please resolve the duplicate before saving.`
      );
    }
    seen.add(admin.steamID);
  }
}
function loadServerAdmins() {
  const content = readUsersCfg();
  assertValidAdminEntries(content);
  const entries = [];
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const admin = parseAdminLine(line);
    if (admin) {
      entries.push(admin);
    }
  }
  return {
    entries,
    revision: calculateRevision(content)
  };
}
function validateAdmin(admin) {
  if (!admin || typeof admin !== "object") {
    throw new Error("Invalid administrator.");
  }
  const steamID = admin.steamID?.trim();
  const username = admin.username?.trim();
  const reason = admin.reason?.trim() ?? "";
  if (!/^\d{17}$/.test(steamID ?? "")) {
    throw new Error(
      "SteamID must contain exactly 17 digits."
    );
  }
  if (!username) {
    throw new Error(
      "Please enter an administrator username."
    );
  }
  if (admin.role !== "owner" && admin.role !== "moderator") {
    throw new Error(
      "Please select Owner or Moderator."
    );
  }
  for (const value of [username, reason]) {
    if (/["\\\r\n]/.test(value)) {
      throw new Error(
        "Username and Reason cannot contain quotes, backslashes or line breaks."
      );
    }
  }
  return {
    id: steamID,
    steamID,
    username,
    role: admin.role,
    reason
  };
}
function formatAdminLine(admin) {
  const command = admin.role === "owner" ? "ownerid" : "moderatorid";
  return `${command} ${admin.steamID} "${admin.username}" "${admin.reason}"`;
}
function writeUsersCfg(content, expectedRevision) {
  assertServerStoppedForFileEditing();
  const filePath = getUsersCfgPath();
  const currentContent = readUsersCfg();
  const currentRevision = calculateRevision(currentContent);
  if (currentRevision !== expectedRevision) {
    throw new Error(
      "users.cfg has changed since the Admin list was loaded. Refresh the list before saving."
    );
  }
  const directory = import_node_path7.default.dirname(filePath);
  import_node_fs7.default.mkdirSync(directory, {
    recursive: true
  });
  const temporaryPath = `${filePath}.rsm-tmp`;
  try {
    import_node_fs7.default.writeFileSync(
      temporaryPath,
      content,
      "utf8"
    );
    assertServerStoppedForFileEditing();
    if (calculateRevision(readUsersCfg()) !== expectedRevision) {
      throw new Error(
        "users.cfg changed during the save. Nothing was overwritten."
      );
    }
    import_node_fs7.default.renameSync(
      temporaryPath,
      filePath
    );
  } finally {
    if (import_node_fs7.default.existsSync(temporaryPath)) {
      import_node_fs7.default.unlinkSync(temporaryPath);
    }
  }
}
function addServerAdmin(input, expectedRevision) {
  assertServerStoppedForFileEditing();
  const admin = validateAdmin(input);
  const content = readUsersCfg();
  assertValidAdminEntries(content);
  if (calculateRevision(content) !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh before saving."
    );
  }
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const existing = parseAdminLine(line);
    if (existing?.steamID === admin.steamID) {
      throw new Error(
        "An administrator with this SteamID already exists."
      );
    }
  }
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const updated = content.replace(/\s*$/, "") + (content.trim() ? newline : "") + formatAdminLine(admin) + newline;
  writeUsersCfg(updated, expectedRevision);
  return loadServerAdmins();
}
function updateServerAdmin(originalSteamID, input, expectedRevision) {
  assertServerStoppedForFileEditing();
  const admin = validateAdmin(input);
  const content = readUsersCfg();
  assertValidAdminEntries(content);
  if (calculateRevision(content) !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh before saving."
    );
  }
  const lines = content.split(/\r?\n/);
  let found = false;
  const updatedLines = lines.map((line) => {
    const existing = parseAdminLine(line);
    if (!existing) {
      return line;
    }
    if (existing.steamID === admin.steamID && existing.steamID !== originalSteamID) {
      throw new Error(
        "Another administrator already uses that SteamID."
      );
    }
    if (existing.steamID !== originalSteamID) {
      return line;
    }
    if (found) {
      throw new Error(
        "Duplicate administrator records were found. Please correct users.cfg manually."
      );
    }
    found = true;
    return formatAdminLine(admin);
  });
  if (!found) {
    throw new Error(
      "The original administrator could not be found."
    );
  }
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  writeUsersCfg(
    updatedLines.join(newline),
    expectedRevision
  );
  return loadServerAdmins();
}
function removeServerAdmin(steamID, expectedRevision) {
  assertServerStoppedForFileEditing();
  const content = readUsersCfg();
  assertValidAdminEntries(content);
  if (calculateRevision(content) !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh before deleting."
    );
  }
  const lines = content.split(/\r?\n/);
  let removed = 0;
  const remaining = lines.filter((line) => {
    const existing = parseAdminLine(line);
    if (existing?.steamID === steamID) {
      removed++;
      return false;
    }
    return true;
  });
  if (removed !== 1) {
    throw new Error(
      removed === 0 ? "Administrator could not be found." : "Duplicate administrator records were found. Please correct users.cfg manually."
    );
  }
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  writeUsersCfg(
    remaining.join(newline),
    expectedRevision
  );
  return loadServerAdmins();
}
async function addServerAdminLive(input, expectedRevision) {
  const admin = validateAdmin(input);
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust must be running before using live administrator management."
    );
  }
  const content = readUsersCfg();
  assertValidAdminEntries(content);
  if (calculateRevision(content) !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh the Admin list before saving."
    );
  }
  const existing = loadServerAdmins().entries.some(
    (entry) => entry.steamID === admin.steamID
  );
  if (existing) {
    throw new Error(
      "An administrator with this SteamID already exists."
    );
  }
  await connectRcon();
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust is no longer in the running state. Administrator creation was cancelled."
    );
  }
  if (calculateRevision(readUsersCfg()) !== expectedRevision) {
    throw new Error(
      "users.cfg changed while connecting to WebRCON. Refresh before saving."
    );
  }
  const command = formatAdminLine(admin);
  await sendRconCommand(command);
  await sendRconCommand("server.writecfg");
  const updated = loadServerAdmins();
  const saved = updated.entries.find(
    (entry) => entry.steamID === admin.steamID
  );
  if (!saved || saved.role !== admin.role || saved.username !== admin.username || saved.reason !== admin.reason) {
    throw new Error(
      "Rust received the administrator command, but the saved users.cfg entry could not be verified. Refresh the Admin list and inspect users.cfg before trying again."
    );
  }
  return updated;
}
async function addServerAdminManaged(input, expectedRevision) {
  return runAdminOperation(async () => {
    const status = getServerProcessStatus();
    if (status.state === "stopped") {
      return addServerAdmin(
        input,
        expectedRevision
      );
    }
    if (status.state === "running") {
      return addServerAdminLive(
        input,
        expectedRevision
      );
    }
    throw new Error(
      `Administrator changes are unavailable while Rust is ${status.state}. Wait until the server is running or stopped.`
    );
  });
}
async function updateServerAdminLive(originalSteamID, input, expectedRevision) {
  const admin = validateAdmin(input);
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust must be running before using live administrator management."
    );
  }
  const current = loadServerAdmins();
  if (current.revision !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh the Admin list before saving."
    );
  }
  const original = current.entries.find(
    (entry) => entry.steamID === originalSteamID
  );
  if (!original) {
    throw new Error(
      "The original administrator could not be found."
    );
  }
  const duplicate = current.entries.some(
    (entry) => entry.steamID === admin.steamID && entry.steamID !== originalSteamID
  );
  if (duplicate) {
    throw new Error(
      "Another administrator already uses that SteamID."
    );
  }
  await connectRcon();
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust is no longer running. The administrator update was cancelled."
    );
  }
  if (calculateRevision(readUsersCfg()) !== expectedRevision) {
    throw new Error(
      "users.cfg changed while connecting to WebRCON. Refresh before saving."
    );
  }
  const removeCommand = original.role === "owner" ? "removeowner" : "removemoderator";
  const removeOriginal = `${removeCommand} ${originalSteamID}`;
  const addReplacement = formatAdminLine(admin);
  let modificationStarted = false;
  try {
    modificationStarted = true;
    await sendRconCommand(removeOriginal);
    await sendRconCommand(addReplacement);
    await sendRconCommand("server.writecfg");
    const updated = loadServerAdmins();
    const saved = updated.entries.find(
      (entry) => entry.steamID === admin.steamID
    );
    const oldEntryStillExists = originalSteamID !== admin.steamID && updated.entries.some(
      (entry) => entry.steamID === originalSteamID
    );
    if (!saved || saved.role !== admin.role || saved.username !== admin.username || saved.reason !== admin.reason || oldEntryStillExists) {
      throw new Error(
        "The updated administrator could not be verified in users.cfg."
      );
    }
    return updated;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (modificationStarted) {
      throw new AdminRecoveryRequiredError(
        `The live administrator update could not be confirmed. Some Rust permissions may already have changed. RSM will reload users.cfg. Review the administrator list before attempting another change. Details: ${message}`
      );
    }
    throw error;
  }
}
async function updateServerAdminManaged(originalSteamID, input, expectedRevision) {
  return runAdminOperation(async () => {
    const status = getServerProcessStatus();
    if (status.state === "stopped") {
      return updateServerAdmin(
        originalSteamID,
        input,
        expectedRevision
      );
    }
    if (status.state === "running") {
      return updateServerAdminLive(
        originalSteamID,
        input,
        expectedRevision
      );
    }
    throw new Error(
      `Administrator changes are unavailable while Rust is ${status.state}. Wait until the server is running or stopped.`
    );
  });
}
async function removeServerAdminLive(steamID, expectedRevision) {
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust must be running before using live administrator management."
    );
  }
  if (!/^\d{17}$/.test(steamID)) {
    throw new Error(
      "SteamID must contain exactly 17 digits."
    );
  }
  const current = loadServerAdmins();
  if (current.revision !== expectedRevision) {
    throw new Error(
      "users.cfg has changed. Refresh the Admin list before deleting."
    );
  }
  const existing = current.entries.find(
    (entry) => entry.steamID === steamID
  );
  if (!existing) {
    throw new Error(
      "The administrator could not be found."
    );
  }
  await connectRcon();
  if (getServerProcessStatus().state !== "running") {
    throw new Error(
      "Rust is no longer running. Administrator removal was cancelled."
    );
  }
  if (calculateRevision(readUsersCfg()) !== expectedRevision) {
    throw new Error(
      "users.cfg changed while connecting to WebRCON. Refresh before deleting."
    );
  }
  const command = existing.role === "owner" ? `removeowner ${steamID}` : `removemoderator ${steamID}`;
  let modificationStarted = false;
  try {
    modificationStarted = true;
    await sendRconCommand(command);
    await sendRconCommand("server.writecfg");
    const updated = loadServerAdmins();
    const stillExists = updated.entries.some(
      (entry) => entry.steamID === steamID
    );
    if (stillExists) {
      throw new Error(
        "The administrator is still present in users.cfg."
      );
    }
    return updated;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (modificationStarted) {
      throw new AdminRecoveryRequiredError(
        `The live administrator removal could not be confirmed. Rust may already have changed the administrator's permissions. RSM will reload users.cfg. Review the administrator list before attempting another change. Details: ${message}`
      );
    }
    throw error;
  }
}
async function removeServerAdminManaged(steamID, expectedRevision) {
  return runAdminOperation(async () => {
    const status = getServerProcessStatus();
    if (status.state === "stopped") {
      return removeServerAdmin(
        steamID,
        expectedRevision
      );
    }
    if (status.state === "running") {
      return removeServerAdminLive(
        steamID,
        expectedRevision
      );
    }
    throw new Error(
      `Administrator changes are unavailable while Rust is ${status.state}. Wait until the server is running or stopped.`
    );
  });
}

// backend/serverWhitelistManager.ts
async function kickUnauthorisedPlayer(steamID, loadSettings) {
  if (!isValidSteamID(steamID)) {
    throw new Error(
      "Cannot kick player: invalid SteamID64."
    );
  }
  const settings = loadSettings();
  if (!settings || !settings.enable) {
    throw new Error(
      "Cannot kick player: whitelist is disabled."
    );
  }
  if (!Array.isArray(settings.entries) || settings.entries.length === 0 || !settings.kickReason?.trim()) {
    throw new Error(
      "Cannot kick player: whitelist configuration is incomplete."
    );
  }
  for (const entry of settings.entries) {
    if (!isValidSteamID(entry?.steamID)) {
      throw new Error(
        "Cannot kick player: whitelist contains an invalid SteamID64."
      );
    }
  }
  if (settings.entries.some(
    (entry) => entry.steamID === steamID
  )) {
    throw new Error(
      "Cannot kick player: SteamID is authorised."
    );
  }
  if (getRconStatus().state !== "connected") {
    throw new Error(
      "Cannot kick player: WebRCON is disconnected."
    );
  }
  const players = await getConnectedRustPlayers();
  if (!players.some((player) => player.steamID === steamID)) {
    throw new Error(
      "Cannot kick player: player is no longer connected."
    );
  }
  const latestSettings = loadSettings();
  if (!latestSettings || JSON.stringify(latestSettings) !== JSON.stringify(settings)) {
    throw new Error(
      "Cannot kick player: whitelist settings changed during verification."
    );
  }
  if (getRconStatus().state !== "connected") {
    throw new Error(
      "Cannot kick player: WebRCON disconnected during verification."
    );
  }
  const escapedReason = settings.kickReason.trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ");
  const command = `kick "${steamID}" "${escapedReason}"`;
  const response = await sendRconCommand(
    command,
    { silent: true }
  );
  addConsoleEntry(
    "system",
    `[Whitelist] Kick command submitted for ${steamID}. Server response: ${response.Message || "(empty)"}`
  );
}
function isValidSteamID(value) {
  return typeof value === "string" && /^\d{17}$/.test(value);
}
async function getConnectedRustPlayers() {
  const status = getRconStatus();
  if (status.state !== "connected") {
    throw new Error(
      "Cannot retrieve players because WebRCON is disconnected."
    );
  }
  const response = await sendRconCommand(
    "playerlist",
    { silent: true }
  );
  let parsed;
  try {
    parsed = JSON.parse(response.Message);
  } catch {
    throw new Error(
      "Rust returned an invalid player list."
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error(
      "Rust returned an unexpected player list format."
    );
  }
  const players = [];
  for (const player of parsed) {
    if (typeof player !== "object" || player === null || !isValidSteamID(player.SteamID)) {
      throw new Error(
        "Rust returned a player record without a valid SteamID64."
      );
    }
    players.push({
      // ---------------------------------------------------
      // PLAYER IDENTIFICATION
      // ---------------------------------------------------
      steamID: player.SteamID,
      username: typeof player.DisplayName === "string" ? player.DisplayName : "",
      // ---------------------------------------------------
      // CONNECTION INFORMATION
      // ---------------------------------------------------
      connectedSeconds: typeof player.ConnectedSeconds === "number" && Number.isFinite(player.ConnectedSeconds) && player.ConnectedSeconds >= 0 ? player.ConnectedSeconds : 0,
      entityId: typeof player.EntityId === "number" && Number.isSafeInteger(player.EntityId) ? player.EntityId : null,
      // ---------------------------------------------------
      // NETWORK INFORMATION
      // ---------------------------------------------------
      ipAddress: typeof player.Address === "string" && player.Address.trim().length > 0 ? player.Address.trim() : null,
      ping: typeof player.Ping === "number" && Number.isFinite(player.Ping) && player.Ping >= 0 ? player.Ping : null,
      // ---------------------------------------------------
      // PLAYER HEALTH
      // ---------------------------------------------------
      health: typeof player.Health === "number" && Number.isFinite(player.Health) && player.Health >= 0 ? player.Health : null
    });
  }
  return players;
}
async function checkConnectedPlayerWhitelist(settings) {
  const players = await getConnectedRustPlayers();
  if (!settings.enable) {
    return {
      enabled: false,
      players: players.map((player) => ({
        ...player,
        authorised: true
      }))
    };
  }
  if (!Array.isArray(settings.entries) || settings.entries.length === 0 || !settings.kickReason?.trim()) {
    throw new Error(
      "Whitelist is enabled but its configuration is incomplete."
    );
  }
  const permittedSteamIDs = /* @__PURE__ */ new Set();
  for (const entry of settings.entries) {
    if (!isValidSteamID(entry?.steamID)) {
      throw new Error(
        "Whitelist contains an invalid SteamID64."
      );
    }
    permittedSteamIDs.add(entry.steamID);
  }
  return {
    enabled: true,
    players: players.map((player) => ({
      ...player,
      authorised: permittedSteamIDs.has(
        player.steamID
      )
    }))
  };
}
var WHITELIST_CHECK_INTERVAL = 5e3;
var WHITELIST_ENFORCEMENT_ENABLED = true;
var whitelistMonitorTimer = null;
var whitelistCheckInProgress = false;
var whitelistMonitorGeneration = 0;
var reportedUnauthorisedPlayers = /* @__PURE__ */ new Set();
var attemptedWhitelistKicks = /* @__PURE__ */ new Set();
var WHITELIST_KICK_RETRY_DELAY = 3e4;
var whitelistKickRetryAt = /* @__PURE__ */ new Map();
var playerConnectionSnapshots = /* @__PURE__ */ new Map();
async function runWhitelistMonitorCheck(loadSettings, generation) {
  if (whitelistCheckInProgress) {
    return;
  }
  if (getRconStatus().state !== "connected") {
    reportedUnauthorisedPlayers.clear();
    return;
  }
  whitelistCheckInProgress = true;
  try {
    const settings = loadSettings();
    if (!settings || !settings.enable) {
      reportedUnauthorisedPlayers.clear();
      return;
    }
    const result = await checkConnectedPlayerWhitelist(settings);
    if (generation !== whitelistMonitorGeneration) {
      return;
    }
    const latestSettings = loadSettings();
    if (!latestSettings || !latestSettings.enable || JSON.stringify(latestSettings) !== JSON.stringify(settings) || getRconStatus().state !== "connected") {
      reportedUnauthorisedPlayers.clear();
      return;
    }
    const currentlyUnauthorised = /* @__PURE__ */ new Set();
    for (const player of result.players) {
      const previous = playerConnectionSnapshots.get(
        player.steamID
      );
      const connectionTimeReset = previous !== void 0 && player.connectedSeconds < previous.connectedSeconds;
      const entityChanged = previous !== void 0 && previous.entityId !== null && player.entityId !== null && previous.entityId !== player.entityId;
      if (connectionTimeReset || entityChanged) {
        reportedUnauthorisedPlayers.delete(
          player.steamID
        );
        attemptedWhitelistKicks.delete(
          player.steamID
        );
        whitelistKickRetryAt.delete(
          player.steamID
        );
        console.log(
          `[RSM Whitelist] New connection detected: ${player.username} (${player.steamID}).`
        );
      }
      playerConnectionSnapshots.set(
        player.steamID,
        {
          connectedSeconds: player.connectedSeconds,
          entityId: player.entityId
        }
      );
    }
    for (const player of result.players) {
      if (player.authorised) {
        reportedUnauthorisedPlayers.delete(player.steamID);
        attemptedWhitelistKicks.delete(player.steamID);
        whitelistKickRetryAt.delete(player.steamID);
        continue;
      }
      currentlyUnauthorised.add(player.steamID);
      if (!reportedUnauthorisedPlayers.has(player.steamID)) {
        reportedUnauthorisedPlayers.add(player.steamID);
        if (!WHITELIST_ENFORCEMENT_ENABLED) {
          addConsoleEntry(
            "system",
            `[Whitelist] Unauthorised player detected: ${player.username} (${player.steamID}). Monitoring only. No kick issued.`
          );
        }
      }
      if (!WHITELIST_ENFORCEMENT_ENABLED) {
        continue;
      }
      if (attemptedWhitelistKicks.has(player.steamID)) {
        continue;
      }
      const retryAt = whitelistKickRetryAt.get(
        player.steamID
      );
      if (retryAt !== void 0 && Date.now() < retryAt) {
        continue;
      }
      try {
        await kickUnauthorisedPlayer(
          player.steamID,
          loadSettings
        );
        attemptedWhitelistKicks.add(player.steamID);
        whitelistKickRetryAt.delete(player.steamID);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          "[RSM Whitelist] Kick attempt was not completed:",
          message
        );
        attemptedWhitelistKicks.delete(player.steamID);
        whitelistKickRetryAt.set(
          player.steamID,
          Date.now() + WHITELIST_KICK_RETRY_DELAY
        );
        addConsoleEntry(
          "system",
          `[Whitelist] Kick attempt could not be confirmed for ${player.username} (${player.steamID}): ${message}. Retry eligible after 30 seconds if still unauthorised.`
        );
      }
    }
    for (const steamID of reportedUnauthorisedPlayers) {
      if (!currentlyUnauthorised.has(steamID)) {
        reportedUnauthorisedPlayers.delete(steamID);
      }
    }
    const connectedSteamIDs = new Set(
      result.players.map((player) => player.steamID)
    );
    for (const steamID of attemptedWhitelistKicks) {
      if (!connectedSteamIDs.has(steamID)) {
        attemptedWhitelistKicks.delete(steamID);
      }
    }
    for (const steamID of whitelistKickRetryAt.keys()) {
      if (!connectedSteamIDs.has(steamID)) {
        whitelistKickRetryAt.delete(steamID);
      }
    }
    for (const steamID of playerConnectionSnapshots.keys()) {
      if (!connectedSteamIDs.has(steamID)) {
        playerConnectionSnapshots.delete(steamID);
      }
    }
  } catch (error) {
    console.warn(
      "[RSM Whitelist] Monitoring check failed:",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    whitelistCheckInProgress = false;
  }
}
function startWhitelistMonitor(loadSettings) {
  if (whitelistMonitorTimer !== null) {
    return;
  }
  const generation = ++whitelistMonitorGeneration;
  reportedUnauthorisedPlayers.clear();
  attemptedWhitelistKicks.clear();
  whitelistKickRetryAt.clear();
  playerConnectionSnapshots.clear();
  whitelistMonitorTimer = setInterval(() => {
    void runWhitelistMonitorCheck(
      loadSettings,
      generation
    );
  }, WHITELIST_CHECK_INTERVAL);
  console.log(
    "[RSM Whitelist] Monitoring started (5-second interval)."
  );
}
function stopWhitelistMonitor() {
  ++whitelistMonitorGeneration;
  if (whitelistMonitorTimer !== null) {
    clearInterval(whitelistMonitorTimer);
    whitelistMonitorTimer = null;
  }
  reportedUnauthorisedPlayers.clear();
  attemptedWhitelistKicks.clear();
  whitelistKickRetryAt.clear();
  playerConnectionSnapshots.clear();
  console.log(
    "[RSM Whitelist] Monitoring stopped."
  );
}

// backend/serverPlayerManager.ts
var import_node_fs8 = __toESM(require("node:fs"));
var import_node_path8 = __toESM(require("node:path"));
async function loadConnectedServerPlayers() {
  try {
    const players = await getConnectedRustPlayers();
    const sortedPlayers = [...players].sort(
      (a, b) => a.username.localeCompare(
        b.username,
        void 0,
        { sensitivity: "base" }
      )
    );
    return {
      success: true,
      players: sortedPlayers
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      "[RSM Player Admin] Failed to retrieve connected players:",
      message
    );
    return {
      success: false,
      error: message
    };
  }
}
var playerHistoryPath = null;
function configurePlayerHistoryStorage(filePath) {
  if (!filePath.trim()) {
    throw new Error(
      "Player history storage path cannot be empty."
    );
  }
  playerHistoryPath = filePath;
}
function getPlayerHistoryPath() {
  if (!playerHistoryPath) {
    throw new Error(
      "Player history storage has not been configured."
    );
  }
  return playerHistoryPath;
}
function isPlayerHistoryRecord(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value;
  return typeof record.steamID === "string" && /^\d{17}$/.test(record.steamID) && typeof record.username === "string" && typeof record.firstSeen === "string" && Number.isFinite(Date.parse(record.firstSeen)) && typeof record.lastSeen === "string" && Number.isFinite(Date.parse(record.lastSeen)) && (record.lastIP === null || typeof record.lastIP === "string") && (record.lastPing === null || typeof record.lastPing === "number" && Number.isFinite(record.lastPing)) && typeof record.lastConnectedSeconds === "number" && Number.isFinite(record.lastConnectedSeconds) && record.lastConnectedSeconds >= 0;
}
function loadPlayerHistory() {
  const filePath = getPlayerHistoryPath();
  if (!import_node_fs8.default.existsSync(filePath)) {
    return [];
  }
  const raw = import_node_fs8.default.readFileSync(
    filePath,
    "utf8"
  );
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(
      "Player history file contains an invalid format."
    );
  }
  if (!parsed.every(isPlayerHistoryRecord)) {
    throw new Error(
      "Player history contains invalid records."
    );
  }
  const steamIDs = /* @__PURE__ */ new Set();
  for (const record of parsed) {
    if (steamIDs.has(record.steamID)) {
      throw new Error(
        "Player history contains duplicate SteamIDs."
      );
    }
    steamIDs.add(record.steamID);
  }
  return parsed;
}
function savePlayerHistory(records) {
  if (!Array.isArray(records)) {
    throw new Error(
      "Cannot save invalid player history."
    );
  }
  if (!records.every(isPlayerHistoryRecord)) {
    throw new Error(
      "Cannot save player history containing invalid records."
    );
  }
  const steamIDs = new Set(
    records.map((record) => record.steamID)
  );
  if (steamIDs.size !== records.length) {
    throw new Error(
      "Cannot save duplicate player history records."
    );
  }
  const filePath = getPlayerHistoryPath();
  const directory = import_node_path8.default.dirname(filePath);
  import_node_fs8.default.mkdirSync(directory, {
    recursive: true
  });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    import_node_fs8.default.writeFileSync(
      temporaryPath,
      JSON.stringify(records, null, 2),
      "utf8"
    );
    import_node_fs8.default.renameSync(
      temporaryPath,
      filePath
    );
  } catch (error) {
    try {
      if (import_node_fs8.default.existsSync(temporaryPath)) {
        import_node_fs8.default.unlinkSync(temporaryPath);
      }
    } catch {
    }
    throw error;
  }
}
var PLAYER_HISTORY_INTERVAL = 3e4;
var playerHistoryTimer = null;
var playerHistoryCheckInProgress = false;
var playerHistoryGeneration = 0;
async function collectPlayerHistory(generation) {
  if (playerHistoryCheckInProgress) {
    return;
  }
  if (getRconStatus().state !== "connected") {
    return;
  }
  playerHistoryCheckInProgress = true;
  try {
    const players = await getConnectedRustPlayers();
    if (generation !== playerHistoryGeneration || getRconStatus().state !== "connected") {
      return;
    }
    const history = loadPlayerHistory();
    const records = new Map(
      history.map((record) => [
        record.steamID,
        record
      ])
    );
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let changed = false;
    for (const player of players) {
      const existing = records.get(player.steamID);
      const address = player.ipAddress;
      let ipAddress = null;
      if (address) {
        if (address.startsWith("[")) {
          const closingBracket = address.indexOf("]");
          ipAddress = closingBracket > 0 ? address.slice(1, closingBracket) : address;
        } else {
          const lastColon = address.lastIndexOf(":");
          ipAddress = lastColon >= 0 ? address.slice(0, lastColon) : address;
        }
      }
      if (!existing) {
        records.set(player.steamID, {
          steamID: player.steamID,
          username: player.username,
          firstSeen: now,
          lastSeen: now,
          lastIP: ipAddress,
          lastPing: player.ping,
          lastConnectedSeconds: player.connectedSeconds
        });
        changed = true;
        continue;
      }
      records.set(player.steamID, {
        ...existing,
        username: player.username || existing.username,
        lastSeen: now,
        lastIP: ipAddress ?? existing.lastIP,
        lastPing: player.ping ?? existing.lastPing,
        lastConnectedSeconds: player.connectedSeconds
      });
      changed = true;
    }
    if (changed) {
      if (generation !== playerHistoryGeneration || getRconStatus().state !== "connected") {
        return;
      }
      savePlayerHistory(
        [...records.values()]
      );
    }
  } catch (error) {
    console.warn(
      "[RSM Player Admin] History collection failed:",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    playerHistoryCheckInProgress = false;
  }
}
function startPlayerHistoryCollector() {
  if (playerHistoryTimer !== null) {
    return;
  }
  const generation = ++playerHistoryGeneration;
  playerHistoryTimer = setInterval(() => {
    void collectPlayerHistory(generation);
  }, PLAYER_HISTORY_INTERVAL);
  console.log(
    "[RSM Player Admin] Player history collector started."
  );
}
function stopPlayerHistoryCollector() {
  ++playerHistoryGeneration;
  if (playerHistoryTimer !== null) {
    clearInterval(playerHistoryTimer);
    playerHistoryTimer = null;
  }
  console.log(
    "[RSM Player Admin] Player history collector stopped."
  );
}
async function loadDisconnectedServerPlayers() {
  try {
    if (getRconStatus().state !== "connected") {
      throw new Error(
        "Cannot determine disconnected players because WebRCON is disconnected."
      );
    }
    const history = loadPlayerHistory();
    const connectedPlayers = await getConnectedRustPlayers();
    if (getRconStatus().state !== "connected") {
      throw new Error(
        "WebRCON disconnected while retrieving player information."
      );
    }
    const connectedSteamIDs = new Set(
      connectedPlayers.map((player) => player.steamID)
    );
    const disconnectedPlayers = history.filter(
      (player) => !connectedSteamIDs.has(player.steamID)
    );
    disconnectedPlayers.sort(
      (a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen)
    );
    return {
      success: true,
      players: disconnectedPlayers
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      "[RSM Player Admin] Failed to retrieve disconnected players:",
      message
    );
    return {
      success: false,
      error: message
    };
  }
}
async function clearDisconnectedPlayerHistory() {
  try {
    if (getRconStatus().state !== "connected") {
      throw new Error(
        "Cannot clear disconnected-player history while WebRCON is disconnected."
      );
    }
    const connectedPlayers = await getConnectedRustPlayers();
    if (getRconStatus().state !== "connected") {
      throw new Error(
        "WebRCON disconnected during player-history verification. No records were removed."
      );
    }
    const connectedSteamIDs = new Set(
      connectedPlayers.map((player) => player.steamID)
    );
    const history = loadPlayerHistory();
    const remainingRecords = history.filter(
      (record) => connectedSteamIDs.has(record.steamID)
    );
    const removed = history.length - remainingRecords.length;
    if (removed === 0) {
      return {
        success: true,
        removed: 0,
        remaining: history.length
      };
    }
    if (getRconStatus().state !== "connected") {
      throw new Error(
        "WebRCON connection became unavailable. Player history was not modified."
      );
    }
    savePlayerHistory(remainingRecords);
    console.log(
      `[RSM Player Admin] Cleared ${removed} disconnected-player history records.`
    );
    return {
      success: true,
      removed,
      remaining: remainingRecords.length
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      "[RSM Player Admin] Failed to clear disconnected-player history:",
      message
    );
    return {
      success: false,
      error: message
    };
  }
}
var kickOperationInProgress = false;
async function kickServerPlayer(steamID, reason) {
  if (kickOperationInProgress) {
    return {
      success: false,
      error: "Another kick operation is already in progress."
    };
  }
  kickOperationInProgress = true;
  try {
    if (typeof steamID !== "string" || !/^\d{17}$/.test(steamID)) {
      throw new Error(
        "A valid 17-digit SteamID64 is required."
      );
    }
    if (typeof reason !== "string") {
      throw new Error(
        "A kick reason is required."
      );
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      throw new Error(
        "Kick reason cannot be empty."
      );
    }
    if (trimmedReason.length > 500) {
      throw new Error(
        "Kick reason cannot exceed 500 characters."
      );
    }
    const containsControlCharacters = [...trimmedReason].some(
      (character) => {
        const code = character.charCodeAt(0);
        return code <= 31 || code === 127;
      }
    );
    if (containsControlCharacters) {
      throw new Error(
        "Kick reason contains unsupported characters."
      );
    }
    await connectRcon();
    const connectedPlayers = await getConnectedRustPlayers();
    const target = connectedPlayers.find(
      (player) => player.steamID === steamID
    );
    if (!target) {
      throw new Error(
        "This player is no longer connected."
      );
    }
    const safeReason = trimmedReason.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const command = `kick ${steamID} "${safeReason}"`;
    const response = await sendRconCommand(
      command,
      { silent: true }
    );
    if (/\b(error|invalid|failed|unknown command)\b/i.test(
      response.Message
    )) {
      throw new Error(
        `Rust rejected the kick: ${response.Message}`
      );
    }
    const verification = await getConnectedRustPlayers();
    const stillConnected = verification.some(
      (player) => player.steamID === steamID
    );
    if (stillConnected) {
      throw new Error(
        "Rust still reports this player as connected."
      );
    }
    console.log(
      `[RSM Player Admin] Kicked ${steamID}.`
    );
    return {
      success: true,
      steamID,
      username: target.username
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      "[RSM Player Admin] Failed to kick player:",
      message
    );
    return {
      success: false,
      error: message
    };
  } finally {
    kickOperationInProgress = false;
  }
}

// backend/serverBanManager.ts
var banModificationInProgress = false;
function parseBanResponse(message) {
  const safeJson = message.replace(
    /("steamid"\s*:\s*)(\d{17})(?=\s*[,}])/g,
    '$1"$2"'
  );
  const parsed = JSON.parse(safeJson);
  if (!Array.isArray(parsed)) {
    throw new Error(
      "Rust returned an invalid ban list."
    );
  }
  const bans = [];
  const steamIDs = /* @__PURE__ */ new Set();
  for (const value of parsed) {
    if (typeof value !== "object" || value === null) {
      throw new Error(
        "Rust returned an invalid ban record."
      );
    }
    const record = value;
    if (typeof record.steamid !== "string" || !/^\d{17}$/.test(record.steamid) || typeof record.username !== "string" || typeof record.notes !== "string" || typeof record.expiry !== "number" || !Number.isFinite(record.expiry) || record.group !== "Banned") {
      throw new Error(
        "Rust returned an incomplete ban record."
      );
    }
    if (steamIDs.has(record.steamid)) {
      throw new Error(
        "Rust returned duplicate banned SteamIDs."
      );
    }
    steamIDs.add(record.steamid);
    const permanent = record.expiry === -1;
    if (!permanent && record.expiry <= 0) {
      throw new Error(
        "Rust returned an invalid ban expiration."
      );
    }
    bans.push({
      steamID: record.steamid,
      username: record.username,
      reason: record.notes,
      banType: permanent ? "permanent" : "temporary",
      expiresAt: permanent ? null : record.expiry
    });
  }
  bans.sort((a, b) => {
    if (a.expiresAt === null) return 1;
    if (b.expiresAt === null) return -1;
    return b.expiresAt - a.expiresAt;
  });
  return bans;
}
async function loadServerBans() {
  try {
    await connectRcon();
    const response = await sendRconCommand(
      "bans",
      { silent: true }
    );
    const bans = parseBanResponse(
      response.Message
    );
    return {
      success: true,
      bans
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      "[RSM Player Admin] Failed to load server bans:",
      message
    );
    return {
      success: false,
      error: message
    };
  }
}
function formatBanDuration(duration, unit) {
  if (!Number.isSafeInteger(duration) || duration <= 0) {
    throw new Error(
      "Ban duration must be a positive whole number."
    );
  }
  const units = {
    seconds: "s",
    minutes: "m",
    hours: "h",
    days: "d",
    weeks: "w",
    months: "M",
    years: "Y"
  };
  const suffix = units[unit];
  if (!suffix) {
    throw new Error(
      "Invalid ban duration unit."
    );
  }
  return `${duration}${suffix}`;
}
function escapeBanArgument(value) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n\t]+/g, " ");
}
async function addServerBan(request) {
  if (banModificationInProgress) {
    return {
      success: false,
      error: "Another ban operation is already in progress."
    };
  }
  banModificationInProgress = true;
  try {
    if (!request || typeof request !== "object") {
      throw new Error(
        "Invalid ban request."
      );
    }
    const steamID = request.steamID;
    if (typeof steamID !== "string" || !/^\d{17}$/.test(steamID)) {
      throw new Error(
        "A valid 17-digit SteamID64 is required."
      );
    }
    if (typeof request.username !== "string") {
      throw new Error(
        "A username is required."
      );
    }
    if (typeof request.reason !== "string") {
      throw new Error(
        "A ban reason is required."
      );
    }
    const username = request.username.trim();
    const reason = request.reason.trim();
    if (!username) {
      throw new Error(
        "Player username cannot be empty."
      );
    }
    if (!reason) {
      throw new Error(
        "Ban reason cannot be empty."
      );
    }
    if (username.length > 128 || reason.length > 500) {
      throw new Error(
        "Username or ban reason exceeds the allowed length."
      );
    }
    if (request.banType !== "permanent" && request.banType !== "temporary") {
      throw new Error(
        "Invalid ban type."
      );
    }
    let durationArgument = "";
    if (request.banType === "temporary") {
      if (request.duration === void 0 || request.durationUnit === void 0) {
        throw new Error(
          "Temporary bans require a duration and time unit."
        );
      }
      durationArgument = formatBanDuration(
        request.duration,
        request.durationUnit
      );
    }
    await connectRcon();
    const existingResult = await loadServerBans();
    if (!existingResult.success) {
      throw new Error(existingResult.error);
    }
    const alreadyBanned = existingResult.bans.some(
      (ban) => ban.steamID === steamID
    );
    if (alreadyBanned) {
      throw new Error(
        "This SteamID64 is already banned."
      );
    }
    const safeUsername = escapeBanArgument(username);
    const safeReason = escapeBanArgument(reason);
    const command = [
      "banid",
      steamID,
      `"${safeUsername}"`,
      `"${safeReason}"`,
      durationArgument
    ].filter(Boolean).join(" ");
    const response = await sendRconCommand(
      command,
      { silent: true }
    );
    if (/\b(error|invalid|failed|unknown command)\b/i.test(
      response.Message
    )) {
      throw new Error(
        `Rust rejected the ban: ${response.Message}`
      );
    }
    const verification = await loadServerBans();
    if (!verification.success) {
      throw new Error(
        `Ban command was sent, but verification failed: ${verification.error}`
      );
    }
    const createdBan = verification.bans.find(
      (ban) => ban.steamID === steamID
    );
    if (!createdBan) {
      throw new Error(
        "Rust did not confirm that the player was banned."
      );
    }
    if (createdBan.banType !== request.banType) {
      throw new Error(
        "Rust created a ban with an unexpected ban type."
      );
    }
    await sendRconCommand(
      "server.writecfg",
      { silent: true }
    );
    const finalResult = await loadServerBans();
    if (!finalResult.success) {
      throw new Error(
        `Ban was saved, but final verification failed: ${finalResult.error}`
      );
    }
    const savedBan = finalResult.bans.find(
      (ban) => ban.steamID === steamID
    );
    if (!savedBan) {
      throw new Error(
        "The ban could not be confirmed after saving."
      );
    }
    console.log(
      `[RSM Player Admin] Ban created for ${steamID}.`
    );
    return {
      success: true,
      ban: savedBan
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      "[RSM Player Admin] Failed to add server ban:",
      message
    );
    return {
      success: false,
      error: message
    };
  } finally {
    banModificationInProgress = false;
  }
}
async function removeServerBan(steamID) {
  if (banModificationInProgress) {
    return {
      success: false,
      error: "Another ban operation is already in progress."
    };
  }
  banModificationInProgress = true;
  try {
    if (typeof steamID !== "string" || !/^\d{17}$/.test(steamID)) {
      throw new Error(
        "A valid 17-digit SteamID64 is required."
      );
    }
    await connectRcon();
    const existingResult = await loadServerBans();
    if (!existingResult.success) {
      throw new Error(
        existingResult.error
      );
    }
    const existingBan = existingResult.bans.find(
      (ban) => ban.steamID === steamID
    );
    if (!existingBan) {
      throw new Error(
        "This player is no longer banned. Refresh the ban list."
      );
    }
    const response = await sendRconCommand(
      `unban ${steamID}`,
      { silent: true }
    );
    if (/\b(error|invalid|failed|unknown command)\b/i.test(
      response.Message
    )) {
      throw new Error(
        `Rust rejected the unban: ${response.Message}`
      );
    }
    const verification = await loadServerBans();
    if (!verification.success) {
      throw new Error(
        `Unban command was sent, but verification failed: ${verification.error}`
      );
    }
    const stillBanned = verification.bans.some(
      (ban) => ban.steamID === steamID
    );
    if (stillBanned) {
      throw new Error(
        "Rust still reports this player as banned."
      );
    }
    await sendRconCommand(
      "server.writecfg",
      { silent: true }
    );
    const finalResult = await loadServerBans();
    if (!finalResult.success) {
      throw new Error(
        `Unban was saved, but final verification failed: ${finalResult.error}`
      );
    }
    const remainsBanned = finalResult.bans.some(
      (ban) => ban.steamID === steamID
    );
    if (remainsBanned) {
      throw new Error(
        "Rust still reports the player as banned after saving."
      );
    }
    console.log(
      `[RSM Player Admin] Removed ban for ${steamID}.`
    );
    return {
      success: true,
      steamID,
      username: existingBan.username
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      "[RSM Player Admin] Failed to remove server ban:",
      message
    );
    return {
      success: false,
      error: message
    };
  } finally {
    banModificationInProgress = false;
  }
}

// electron.ts
var isDev = !import_electron9.app.isPackaged;
var consolidatedDataRoot = import_path2.default.join(import_electron9.app.getPath("userData"), "Rust Server Manager");
var userThemesDir = import_path2.default.join(consolidatedDataRoot, "themes");
var userApiServicesDirBase = import_path2.default.join(consolidatedDataRoot, "apiServices");
var userApiServicesPath = import_path2.default.join(userApiServicesDirBase, "apiServices.json");
var userserverMessagesDir = import_path2.default.join(consolidatedDataRoot, "serverMessages");
var userserverMessagesPath = import_path2.default.join(userserverMessagesDir, "serverMessages.json");
var userWhitelistUserDir = import_path2.default.join(consolidatedDataRoot, "Whitelist");
var userWhitelistUserPath = import_path2.default.join(userWhitelistUserDir, "whitelist.json");
var userPlayerHistoryDir = import_path2.default.join(consolidatedDataRoot, "playerHistory");
var userPlayerHistoryPath = import_path2.default.join(userPlayerHistoryDir, "players.json");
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
  userWhitelistUserDir,
  userPlayerHistoryDir,
  userRulesDir,
  userLanguageFilterDir,
  userAntiCheatDir,
  userOtherStuffDir
]) {
  if (!import_fs2.default.existsSync(dir)) import_fs2.default.mkdirSync(dir, { recursive: true });
}
function loadWhitelistMonitorSettings() {
  if (!import_fs2.default.existsSync(userWhitelistUserPath)) {
    return null;
  }
  const raw = import_fs2.default.readFileSync(
    userWhitelistUserPath,
    "utf8"
  );
  const settings = JSON.parse(raw);
  if (typeof settings !== "object" || settings === null || !("enable" in settings) || typeof settings.enable !== "boolean" || !("entries" in settings) || !Array.isArray(settings.entries) || !("kickReason" in settings) || typeof settings.kickReason !== "string") {
    throw new Error(
      "Saved whitelist configuration is invalid."
    );
  }
  return settings;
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
  import_electron9.protocol.registerFileProtocol("theme", (request, callback) => {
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
          framework: resolveThemeUrl(id, theme.icons?.framework ?? null),
          autowipe: resolveThemeUrl(id, theme.icons?.autowipe ?? null),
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
import_electron9.ipcMain.handle("themes:save", async (_event, theme) => {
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
    "framework",
    "carbon",
    "oxide",
    "autowipe",
    "serverinstaller",
    "pluginmanager",
    "console",
    "settings"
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
import_electron9.ipcMain.handle("themes:loadAll", () => loadThemesFromDisk());
import_electron9.ipcMain.handle("fonts:list", () => {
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
import_electron9.ipcMain.handle("theme:saveIcon", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const themeIconDir = import_path2.default.join(userThemesDir, themeId, "icons");
  await import_fs2.default.promises.mkdir(themeIconDir, { recursive: true });
  const filePath = import_path2.default.join(themeIconDir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/icons/${filename}`;
});
import_electron9.ipcMain.handle("theme:saveLogo", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const dir = import_path2.default.join(userThemesDir, themeId, "images");
  await import_fs2.default.promises.mkdir(dir, { recursive: true });
  const filePath = import_path2.default.join(dir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/images/${filename}`;
});
import_electron9.ipcMain.handle("theme:saveFont", async (_event, args) => {
  const { themeId, filename, buffer } = args;
  const dir = import_path2.default.join(userThemesDir, themeId, "fonts");
  await import_fs2.default.promises.mkdir(dir, { recursive: true });
  const filePath = import_path2.default.join(dir, filename);
  await import_fs2.default.promises.writeFile(filePath, buffer);
  return `theme://${themeId}/fonts/${filename}`;
});
import_electron9.ipcMain.handle("themes:delete", async (_event, themeId) => {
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
import_electron9.ipcMain.handle("languageFilter:load", () => {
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
import_electron9.ipcMain.handle("languageFilter:save", async (_event, settings) => {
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
import_electron9.ipcMain.handle("AntiCheat:load", () => {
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
import_electron9.ipcMain.handle("AntiCheat:save", async (_event, settings) => {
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
import_electron9.ipcMain.handle("OtherStuff:load", () => {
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
import_electron9.ipcMain.handle("OtherStuff:save", async (_event, settings) => {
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
import_electron9.ipcMain.handle("rules:loadAll", () => {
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
import_electron9.ipcMain.handle("rules:save", async (_event, rule) => {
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
import_electron9.ipcMain.handle("rules:delete", async (_event, fileName) => {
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
import_electron9.ipcMain.handle("apiServices:openSteamKeyPage", async () => {
  try {
    await import_electron9.shell.openExternal(
      "https://steamcommunity.com/dev/apikey"
    );
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});
import_electron9.ipcMain.handle("apiServices:load", async () => {
  try {
    return await loadPublicApiServicesSettings();
  } catch (error) {
    console.error(
      "[RSM API Services] Secure loading failed:",
      error
    );
    throw error;
  }
});
import_electron9.ipcMain.handle(
  "apiServices:save",
  async (_event, request) => {
    try {
      await savePublicApiServicesSettings(
        request
      );
      return {
        success: true
      };
    } catch (error) {
      console.error(
        "[RSM API Services] Secure saving failed:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "apiServices:testSteamKey",
  async () => {
    try {
      return await testSteamApiConnection();
    } catch (error) {
      console.error(
        "[RSM Steam API] Connection test failed:",
        error
      );
      return {
        success: false,
        message: "Unable to complete the Steam API connection test."
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:openSteamProfile",
  async (_event, profileUrl) => {
    try {
      if (typeof profileUrl !== "string" || !profileUrl.trim()) {
        throw new Error(
          "A valid Steam profile URL is required."
        );
      }
      const url = new URL(profileUrl);
      if (url.protocol !== "https:" || url.hostname !== "steamcommunity.com" || url.port !== "" || url.username !== "" || url.password !== "") {
        throw new Error(
          "Only secure Steam Community profile links are allowed."
        );
      }
      const validProfilePath = /^\/profiles\/\d{17}\/?$/.test(url.pathname) || /^\/id\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
      if (!validProfilePath || url.search !== "" || url.hash !== "") {
        throw new Error(
          "The supplied URL is not a valid Steam profile link."
        );
      }
      await import_electron9.shell.openExternal(url.href);
      return {
        success: true
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:steamInformationBatch",
  async (_event, steamIDs) => {
    try {
      return await getSteamPlayersInformation(
        steamIDs
      );
    } catch (error) {
      console.error(
        "[RSM Steam API] Batch request failed:",
        error instanceof Error ? error.message : String(error)
      );
      return {
        success: false,
        error: "Unable to retrieve Steam player information."
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:steamInformation",
  async (_event, steamID) => {
    try {
      return await getSteamPlayerInformation(
        steamID
      );
    } catch (error) {
      console.error(
        "[RSM Steam API] Player information request failed:",
        error instanceof Error ? error.message : String(error)
      );
      return {
        success: false,
        error: "Unable to retrieve Steam player information."
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:connectedPlayers",
  async () => {
    return loadConnectedServerPlayers();
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:disconnectedPlayers",
  async () => {
    return loadDisconnectedServerPlayers();
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:clearDisconnected",
  async () => {
    return clearDisconnectedPlayerHistory();
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:bannedPlayers",
  async () => {
    return loadServerBans();
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:addBan",
  async (_event, request) => {
    return addServerBan(request);
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:removeBan",
  async (_event, steamID) => {
    return removeServerBan(steamID);
  }
);
import_electron9.ipcMain.handle(
  "playeradmin:kickPlayer",
  async (_event, steamID, reason) => {
    return kickServerPlayer(
      steamID,
      reason
    );
  }
);
import_electron9.ipcMain.handle("AdminUser:load", () => {
  try {
    return loadServerAdmins();
  } catch (error) {
    console.error(
      "[RSM] Failed to load Rust administrators:",
      error
    );
    throw error;
  }
});
import_electron9.ipcMain.handle(
  "AdminUser:add",
  async (_event, user, revision2) => {
    try {
      const settings = await addServerAdminManaged(
        user,
        revision2
      );
      return {
        success: true,
        settings
      };
    } catch (error) {
      console.error(
        "[RSM] Failed to add administrator:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "AdminUser:update",
  async (_event, originalSteamID, user, revision2) => {
    try {
      const settings = await updateServerAdminManaged(
        originalSteamID,
        user,
        revision2
      );
      return {
        success: true,
        settings
      };
    } catch (error) {
      console.error(
        "[RSM] Failed to update administrator:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        recoveryRequired: error instanceof AdminRecoveryRequiredError
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "AdminUser:remove",
  async (_event, steamID, revision2) => {
    try {
      const settings = await removeServerAdminManaged(
        steamID,
        revision2
      );
      return {
        success: true,
        settings
      };
    } catch (error) {
      console.error(
        "[RSM] Failed to remove administrator:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        recoveryRequired: error instanceof AdminRecoveryRequiredError
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "WhitelistUser:connectedPlayers",
  async () => {
    try {
      const players = await getConnectedRustPlayers();
      return {
        success: true,
        players
      };
    } catch (error) {
      console.error(
        "[RSM Whitelist] Failed to retrieve connected players:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
import_electron9.ipcMain.handle(
  "WhitelistUser:checkPlayers",
  async () => {
    try {
      if (!import_fs2.default.existsSync(userWhitelistUserPath)) {
        throw new Error(
          "Whitelist configuration has not been saved."
        );
      }
      const raw = import_fs2.default.readFileSync(
        userWhitelistUserPath,
        "utf8"
      );
      const settings = JSON.parse(
        raw
      );
      if (!settings || typeof settings.enable !== "boolean") {
        throw new Error(
          "Saved whitelist configuration is invalid."
        );
      }
      const result = await checkConnectedPlayerWhitelist(settings);
      return {
        success: true,
        result
      };
    } catch (error) {
      console.error(
        "[RSM Whitelist] Authorisation check failed:",
        error
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
);
import_electron9.ipcMain.handle("WhitelistUser:load", () => {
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
import_electron9.ipcMain.handle("WhitelistUser:save", async (_event, settings) => {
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
import_electron9.ipcMain.handle("serverMessages:load", () => {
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
import_electron9.ipcMain.handle("serverMessages:save", async (_event, settings) => {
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
var tray = null;
var trayEnabled = true;
var trayTitle = "Rust Server Manager";
var quittingAllowed = false;
var activeThemeIcon = import_electron9.nativeImage.createEmpty();
var activeThemeIdPath = import_path2.default.join(
  consolidatedDataRoot,
  "activeTheme.json"
);
function loadSavedActiveThemeId() {
  try {
    if (!import_fs2.default.existsSync(activeThemeIdPath)) {
      return null;
    }
    const saved = JSON.parse(
      import_fs2.default.readFileSync(activeThemeIdPath, "utf8")
    );
    return typeof saved.id === "string" ? saved.id : null;
  } catch (error) {
    console.warn(
      "[RSM] Unable to load active theme ID:",
      error
    );
    return null;
  }
}
function resolveActiveThemeLogo(themeId) {
  const theme = loadThemesFromDisk().find(
    (item) => item.id === themeId
  );
  if (!theme?.logo) {
    return null;
  }
  const logo = theme.logo;
  if (logo.startsWith("http://") || logo.startsWith("https://")) {
    return null;
  }
  let filePath;
  if (logo.startsWith("theme://")) {
    const prefix = `theme://${themeId}/`;
    if (!logo.startsWith(prefix)) {
      return null;
    }
    filePath = import_path2.default.join(
      userThemesDir,
      themeId,
      decodeURIComponent(logo.slice(prefix.length))
    );
  } else if (logo.startsWith("file://")) {
    filePath = (0, import_url.fileURLToPath)(logo);
  } else {
    filePath = import_path2.default.join(
      userThemesDir,
      themeId,
      logo.replace(/^\/+/, "")
    );
  }
  const themeRoot = import_path2.default.resolve(
    userThemesDir,
    themeId
  );
  const resolvedPath = import_path2.default.resolve(filePath);
  if (!resolvedPath.startsWith(themeRoot + import_path2.default.sep)) {
    return null;
  }
  if (!import_fs2.default.existsSync(resolvedPath)) {
    return null;
  }
  return resolvedPath;
}
async function applyActiveThemeIcon(themeId) {
  const logoPath = resolveActiveThemeLogo(themeId);
  let icon = logoPath ? import_electron9.nativeImage.createFromPath(logoPath) : import_electron9.nativeImage.createEmpty();
  if (icon.isEmpty()) {
    icon = await import_electron9.app.getFileIcon(
      process.execPath,
      { size: "large" }
    );
  }
  activeThemeIcon = icon;
  if (tray) {
    tray.setImage(
      activeThemeIcon.resize({
        width: 32,
        height: 32
      })
    );
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIcon(activeThemeIcon);
  }
}
import_electron9.ipcMain.handle(
  "themes:setActiveIcon",
  async (_event, themeId) => {
    if (typeof themeId !== "string" || !themeId.trim()) {
      throw new Error(
        "A valid theme ID is required."
      );
    }
    const exists = loadThemesFromDisk().some(
      (theme) => theme.id === themeId
    );
    if (!exists) {
      throw new Error(
        "The selected theme does not exist."
      );
    }
    await applyActiveThemeIcon(themeId);
    import_fs2.default.writeFileSync(
      activeThemeIdPath,
      JSON.stringify({ id: themeId }, null, 2),
      "utf8"
    );
    return true;
  }
);
function restoreMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  mainWindow.show();
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
}
async function applyTraySettings(settings) {
  trayEnabled = settings.trayEnabled;
  trayTitle = settings.trayTitle.trim() || "Rust Server Manager";
  if (!trayEnabled) {
    if (tray) {
      tray.destroy();
      tray = null;
    }
    restoreMainWindow();
    return;
  }
  if (!tray) {
    const icon = activeThemeIcon.isEmpty() ? await import_electron9.app.getFileIcon(
      process.execPath,
      { size: "small" }
    ) : activeThemeIcon.resize({
      width: 32,
      height: 32
    });
    if (!trayEnabled || quittingAllowed) {
      return;
    }
    tray = new import_electron9.Tray(icon);
    tray.on("double-click", () => {
      restoreMainWindow();
    });
    tray.on("click", () => {
      restoreMainWindow();
    });
  }
  tray.setToolTip(trayTitle);
  tray.setContextMenu(
    import_electron9.Menu.buildFromTemplate([
      {
        label: "Open RSM",
        click: restoreMainWindow
      },
      {
        type: "separator"
      },
      {
        label: "Exit RSM",
        click: () => {
          restoreMainWindow();
          import_electron9.app.quit();
        }
      }
    ])
  );
}
function createWindow() {
  mainWindow = new import_electron9.BrowserWindow({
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
  mainWindow.on("close", (event) => {
    if (quittingAllowed) {
      return;
    }
    if (trayEnabled) {
      event.preventDefault();
      mainWindow?.hide();
      return;
    }
    const status = getServerProcessStatus();
    if (status.state === "starting" || status.state === "running" || status.state === "stopping" || status.state === "restarting") {
      event.preventDefault();
      import_electron9.dialog.showMessageBoxSync({
        type: "warning",
        title: "Rust Server Manager",
        message: "A Rust server process is still active.",
        detail: "Stop the Rust server gracefully before exiting RSM.",
        buttons: ["OK"]
      });
    }
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}
import_electron9.app.whenReady().then(() => {
  configureApiServicesStorage(userApiServicesPath);
  try {
    const savedSettings = loadApiServicesFromDisk();
    trayEnabled = savedSettings.manager.trayEnabled;
    trayTitle = savedSettings.manager.trayTitle;
  } catch (error) {
    console.error(
      "[RSM] Unable to load tray settings:",
      error
    );
  }
  registerSteamCredentialChangedCallback(
    invalidateSteamPlayerCache
  );
  configurePlayerHistoryStorage(userPlayerHistoryPath);
  migrateThemesOnStartup();
  startPlayerHistoryCollector();
  registerThemeProtocol();
  registerInstallationHandlers();
  registerSteamCMDHandlers(getInstallationStatus);
  registerRustServerHandlers(getInstallationStatus);
  registerFrameworkHandlers();
  registerServerConfigHandlers();
  registerServerProcessHandlers();
  registerServerConsoleHandlers();
  createWindow();
  const savedThemeId = loadSavedActiveThemeId();
  if (savedThemeId) {
    void applyActiveThemeIcon(savedThemeId).catch(
      (error) => {
        console.error(
          "[RSM] Failed to restore theme icon:",
          error
        );
      }
    );
  }
  void applyTraySettings({
    trayEnabled,
    trayTitle
  }).catch((error) => {
    console.error(
      "[RSM] Failed to initialise system tray:",
      error
    );
    trayEnabled = false;
  });
  registerManagerSettingsChangedCallback((settings) => {
    void applyTraySettings(settings).catch((error) => {
      console.error(
        "[RSM] Failed to update tray settings:",
        error
      );
    });
  });
  startWhitelistMonitor(
    loadWhitelistMonitorSettings
  );
  import_electron9.app.on("activate", () => {
    if (import_electron9.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
import_electron9.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") import_electron9.app.quit();
});
import_electron9.app.on("before-quit", (event) => {
  const status = getServerProcessStatus();
  if (status.state === "starting" || status.state === "running" || status.state === "stopping" || status.state === "restarting") {
    event.preventDefault();
    import_electron9.dialog.showMessageBoxSync({
      type: "warning",
      title: "Rust Server Manager",
      message: "A Rust server process is still active.",
      detail: "Stop the Rust server gracefully before exiting RSM.\n\nThe application will remain open.",
      buttons: ["OK"],
      defaultId: 0
    });
    return;
  }
  quittingAllowed = true;
  stopWhitelistMonitor();
  stopPlayerHistoryCollector();
  if (tray) {
    tray.destroy();
    tray = null;
  }
});
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  resolveThemeUrl
});
