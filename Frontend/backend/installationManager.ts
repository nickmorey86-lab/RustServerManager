import { app, dialog, ipcMain } from "electron";
import fs from "fs";
import path from "path";
import { isSteamCMDReady } from "./steamCMDInstaller";
import { isRustServerReady } from "./rustServerInstaller";

interface WorkspaceConfiguration {
    workspacePath: string;
    serverName: string;
}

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

type SaveResult =
    | { success: true; status: InstallationStatus }
    | { success: false; error: string };

const DEFAULT_SERVER_NAME = "Server1";

function getConfigurationPath(): string {
    return path.join(app.getPath("userData"), "Rust Server Manager", "serverInfo", "workspace.json");
}

function getDefaultWorkspacePath(): string {
    return path.join(app.getPath("documents"), "RustServerManager");
}

function validateServerName(value: string): string {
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

function loadConfiguration(): WorkspaceConfiguration | null {
    const configPath = getConfigurationPath();
    if (!fs.existsSync(configPath)) return null;
    const parsed: unknown = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || !("workspacePath" in parsed) ||
        typeof parsed.workspacePath !== "string" || !path.isAbsolute(parsed.workspacePath)) {
        throw new Error("The saved workspace configuration is invalid.");
    }
    // Existing workspace.json files only contained the path. Preserve their Server1 folder.
    const storedName = "serverName" in parsed ? parsed.serverName : DEFAULT_SERVER_NAME;
    const serverName = validateServerName(storedName as string);
    return { workspacePath: path.resolve(parsed.workspacePath), serverName };
}

function buildWorkspacePaths(workspacePath: string, serverName: string) {
    const root = path.resolve(workspacePath);
    const rustServersPath = path.join(root, "RustServers");
    return {
        workspacePath: root,
        serverName,
        steamCMDPath: path.join(root, "SteamCMD"),
        rustServersPath,
        serverPath: path.join(rustServersPath, serverName),
        userPreferencesPath: path.join(root, "UserPreferences")
    };
}

export function getInstallationStatus(): InstallationStatus {
    const config = loadConfiguration();

    const paths = buildWorkspacePaths(
        config?.workspacePath ?? getDefaultWorkspacePath(),
        config?.serverName ?? DEFAULT_SERVER_NAME
    );

    function isFile(filePath: string): boolean {
        try {
            return fs.statSync(filePath).isFile();
        } catch {
            return false;
        }
    }

    function hasRustFiles(directory: string): boolean {
        try {
            if (!fs.statSync(directory).isDirectory()) {
                return false;
            }

            return fs.readdirSync(directory).length > 0;

        } catch {
            return false;
        }
    }

    return {
        configured: config !== null,
        ...paths,

        workspaceExists: fs.existsSync(paths.workspacePath),

        steamCMDPresent: isFile(
            path.join(paths.steamCMDPath, "steamcmd.exe")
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

async function selectWorkspaceDirectory(): Promise<string | null> {
    const current = getInstallationStatus();
    const result = await dialog.showOpenDialog({
        title: "Select RSM Workspace Directory",
        defaultPath: fs.existsSync(current.workspacePath) ? current.workspacePath : app.getPath("documents"),
        buttonLabel: "Select Folder",
        properties: ["openDirectory"]
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
}

function saveWorkspaceDirectory(
    workspacePath: string,
    proposedServerName: string
): SaveResult {
    let renamedFrom: string | null = null;
    let renamedTo: string | null = null;

    try {
        if (
            typeof workspacePath !== "string" ||
            !workspacePath.trim() ||
            !path.isAbsolute(workspacePath.trim())
        ) {
            throw new Error("Please select an absolute workspace directory.");
        }

        const root = path.resolve(workspacePath.trim());
        const name = validateServerName(proposedServerName);

        if (!fs.statSync(root).isDirectory()) {
            throw new Error("The selected workspace path is not a directory.");
        }

        const existing = loadConfiguration();
        const paths = buildWorkspacePaths(root, name);

        // In this milestone, changing the workspace drive is not a migration.
        if (existing && existing.workspacePath !== root) {
            throw new Error(
                "Changing the workspace location needs a separate migration. The existing workspace was not changed."
            );
        }

        const nameChanged = existing !== null && existing.serverName !== name;
        const oldPath = existing
            ? buildWorkspacePaths(root, existing.serverName).serverPath
            : null;

        if (nameChanged) {
            if (!oldPath || !fs.existsSync(oldPath) || !fs.statSync(oldPath).isDirectory()) {
                throw new Error("The current server folder is missing. Nothing was renamed.");
            }

            if (fs.existsSync(paths.serverPath)) {
                throw new Error(
                    "A folder already exists with that name. Choose a different name."
                );
            }

            // We cannot yet determine whether an installed Rust process is running.
            // Keep this deliberately restrictive until Server Manager is implemented.
            if (fs.existsSync(path.join(oldPath, "RustDedicated.exe"))) {
                throw new Error(
                    "An installed Rust server cannot be renamed until server process handling is implemented."
                );
            }
        } else if (fs.existsSync(paths.serverPath)) {
            if (!fs.statSync(paths.serverPath).isDirectory()) {
                throw new Error("The server path is not a directory.");
            }
            if (!existing && fs.readdirSync(paths.serverPath).length > 0) {
                throw new Error(
                    "The chosen server directory already contains files. Importing existing servers is not supported yet."
                );
            }
        }

        // Create missing supporting folders without deleting existing content.
        for (const directory of [
            paths.steamCMDPath,
            paths.rustServersPath,
            paths.userPreferencesPath
        ]) {
            fs.mkdirSync(directory, { recursive: true });
        }

        if (nameChanged && oldPath) {
            fs.renameSync(oldPath, paths.serverPath);
            renamedFrom = oldPath;
            renamedTo = paths.serverPath;
        } else {
            fs.mkdirSync(paths.serverPath, { recursive: true });
        }

        const configPath = getConfigurationPath();
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
        const temporaryPath = configPath + ".tmp";
        fs.writeFileSync(
            temporaryPath,
            JSON.stringify({ workspacePath: root, serverName: name }, null, 2),
            "utf8"
        );
        fs.renameSync(temporaryPath, configPath);

        return { success: true, status: getInstallationStatus() };
    } catch (err) {
        // Restore the old folder name if writing the configuration failed.
        if (renamedFrom && renamedTo && fs.existsSync(renamedTo) && !fs.existsSync(renamedFrom)) {
            try {
                fs.renameSync(renamedTo, renamedFrom);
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


export function registerInstallationHandlers() {
    ipcMain.handle("installation:getStatus", () => getInstallationStatus());
    ipcMain.handle("installation:selectDirectory", () => selectWorkspaceDirectory());
    ipcMain.handle("installation:saveDirectory", (_event, workspacePath: string, serverName: string) =>
        saveWorkspaceDirectory(workspacePath, serverName)
    );
}
