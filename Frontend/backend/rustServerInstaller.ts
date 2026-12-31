import { ipcMain, type WebContents } from "electron";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";


const RUST_APP_ID = "258550";

let busy = false;

interface RustReadyRecord {
    serverPath: string;
    exeSize: number;
    exeModified: number;
    verifiedAt: string;
}


function getRustReadyRecordPath(serverPath: string): string {
    const workspacePath = path.dirname(path.dirname(serverPath));

    return path.join(
        workspacePath,
        "UserPreferences",
        "rust-server-ready.json"
    );
}


export function isRustServerReady(serverPath: string): boolean {
    try {
        const executable = path.join(
            serverPath,
            "RustDedicated.exe"
        );

        const recordPath = getRustReadyRecordPath(serverPath);

        const record = JSON.parse(
            fs.readFileSync(recordPath, "utf8")
        ) as RustReadyRecord;

        const stat = fs.statSync(executable);

        return (
            stat.isFile() &&
            path.resolve(record.serverPath) === path.resolve(serverPath) &&
            record.exeSize === stat.size &&
            record.exeModified === stat.mtimeMs
        );

    } catch {
        return false;
    }
}


function markRustServerReady(serverPath: string): void {
    const executable = path.join(
        serverPath,
        "RustDedicated.exe"
    );

    const stat = fs.statSync(executable);

    const recordPath = getRustReadyRecordPath(serverPath);

    const record: RustReadyRecord = {
        serverPath: path.resolve(serverPath),
        exeSize: stat.size,
        exeModified: stat.mtimeMs,
        verifiedAt: new Date().toISOString()
    };

    fs.mkdirSync(
        path.dirname(recordPath),
        { recursive: true }
    );

    const temporaryPath = recordPath + ".tmp";

    fs.writeFileSync(
        temporaryPath,
        JSON.stringify(record, null, 2),
        "utf8"
    );

    fs.renameSync(
        temporaryPath,
        recordPath
    );
}


type Progress = {
    stage: string;
    message: string;
    percent?: number;
};

type Result =
    | { success: true }
    | { success: false; error: string };


interface InstallationPaths {
    configured: boolean;
    steamCMDInstalled: boolean;
    steamCMDPath: string;
    serverPath: string;
    rustInstalled: boolean;
}


function emit(
    sender: WebContents,
    progress: Progress
): void {
    if (!sender.isDestroyed()) {
        sender.send("rustserver:progress", progress);
    }
}


function isFile(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}


function isDirectory(directory: string): boolean {
    try {
        return fs.statSync(directory).isDirectory();
    } catch {
        return false;
    }
}


function runSteamCMD(
    executable: string,
    args: string[],
    sender?: WebContents
): Promise<void> {

    return new Promise((resolve, reject) => {

        const child = spawn(executable, args, {
            windowsHide: true,
            shell: false,
            cwd: path.dirname(executable)
        });

        let recentOutput = "";
        let pendingLine = "";
        let confirmedSuccess = false;
        let settled = false;

        function processLine(line: string): void {
            const text = line.trim();

            if (!text) return;

            recentOutput = (recentOutput + "\n" + text).slice(-4000);

            if (/Success!\s*App ['"]?258550['"]? fully installed/i.test(text)) {
                confirmedSuccess = true;
            }

            const progressMatch = text.match(
                /progress:\s*(\d+(?:\.\d+)?)/i
            );

            if (sender) {

                if (progressMatch) {

                    const percent = Number(progressMatch[1]);

                    emit(sender, {
                        stage: "downloading",
                        message: text.slice(0, 240),
                        percent: Math.max(0, Math.min(100, percent))
                    });

                } else {

                    emit(sender, {
                        stage: "installing",
                        message: text.slice(0, 240)
                    });

                }

            }
        }

        function consume(chunk: Buffer): void {
            pendingLine += chunk.toString("utf8");

            const lines = pendingLine.split(/\r?\n/);
            pendingLine = lines.pop() ?? "";

            for (const line of lines) {
                processLine(line);
            }
        }

        child.stdout?.on("data", consume);
        child.stderr?.on("data", consume);

        child.once("error", error => {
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
                    `SteamCMD exited with code ${code ?? "unknown"}` +
                    `${signal ? ` (${signal})` : ""}. ` +
                    recentOutput.slice(-700)
                ));
                return;
            }

            if (!confirmedSuccess) {
                reject(new Error(
                    "SteamCMD exited without confirming that Rust Dedicated Server was installed successfully. " +
                    recentOutput.slice(-700)
                ));
                return;
            }

            resolve();
        });

    });
}


async function installRustServer(
    paths: InstallationPaths,
    sender: WebContents
): Promise<Result> {

    if (busy) {
        return {
            success: false,
            error: "A Rust Dedicated Server installation is already running."
        };
    }

    busy = true;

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

        if (
            !path.isAbsolute(paths.steamCMDPath) ||
            !path.isAbsolute(paths.serverPath)
        ) {
            throw new Error(
                "The configured installation paths are invalid."
            );
        }

        const steamCMDPath = path.resolve(paths.steamCMDPath);
        const serverPath = path.resolve(paths.serverPath);

        if (
            serverPath === steamCMDPath ||
            serverPath.startsWith(steamCMDPath + path.sep)
        ) {
            throw new Error(
                "Rust cannot be installed inside the SteamCMD directory."
            );
        }

        const executable = path.join(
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

        emit(sender, {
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

        emit(sender, {
            stage: "connecting",
            message: "Starting SteamCMD..."
        });

        await runSteamCMD(
            executable,
            args,
            sender
        );

        emit(sender, {
            stage: "verifying",
            message: "Verifying Rust Dedicated Server installation..."
        });

        const rustExecutable = path.join(
            serverPath,
            "RustDedicated.exe"
        );

        if (!isFile(rustExecutable)) {
            throw new Error(
                "SteamCMD completed, but RustDedicated.exe was not found."
            );
        }

        markRustServerReady(serverPath);

        emit(sender, {
            stage: "complete",
            message: "Rust Dedicated Server installed and verified successfully.",
            percent: 100
        });

        return { success: true };


    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        emit(sender, {
            stage: "error",
            message
        });

        return {
            success: false,
            error: message
        };

    } finally {

        busy = false;

    }
}

// -------------------------------------------------------
// VALIDATE EXISTING RUST SERVER
// -------------------------------------------------------

export async function validateExistingRustServer(
    steamCMDPath: string,
    serverPath: string
): Promise<void> {

    // ---------------------------------------------------
    // PREVENT CONCURRENT STEAMCMD OPERATIONS
    // ---------------------------------------------------

    if (busy) {

        throw new Error(
            "Another Rust installation or validation is already running."
        );

    }

    busy = true;

    try {

        // ---------------------------------------------------
        // PLATFORM
        // ---------------------------------------------------

        if (process.platform !== "win32") {

            throw new Error(
                "Rust validation currently supports Windows only."
            );

        }

        // ---------------------------------------------------
        // VALIDATE PATHS
        // ---------------------------------------------------

        if (
            !path.isAbsolute(steamCMDPath) ||
            !path.isAbsolute(serverPath)
        ) {

            throw new Error(
                "The configured SteamCMD or Rust server path is invalid."
            );

        }

        const steamExecutable = path.join(
            steamCMDPath,
            "steamcmd.exe"
        );

        const rustExecutable = path.join(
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

        // ---------------------------------------------------
        // RUN STEAMCMD VALIDATION
        // ---------------------------------------------------

        const args = [
            "+force_install_dir",
            path.resolve(serverPath),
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

        // ---------------------------------------------------
        // VERIFY RUST EXECUTABLE
        // ---------------------------------------------------

        if (!isFile(rustExecutable)) {

            throw new Error(
                "SteamCMD completed, but RustDedicated.exe is missing."
            );

        }

        // ---------------------------------------------------
        // UPDATE INSTALLATION RECORD
        // ---------------------------------------------------

        markRustServerReady(serverPath);

        console.log(
            "[RSM Rust] Existing Rust installation validated successfully."
        );

    } finally {

        busy = false;

    }

}


export function registerRustServerHandlers(
    getPaths: () => InstallationPaths
): void {

    ipcMain.handle(
        "rustserver:install",
        async (event): Promise<Result> => {

            try {

                const status = getPaths();

                return await installRustServer(
                    status,
                    event.sender
                );

            } catch (error) {

                return {
                    success: false,
                    error:
                        error instanceof Error
                            ? error.message
                            : String(error)
                };

            }

        }
    );

}