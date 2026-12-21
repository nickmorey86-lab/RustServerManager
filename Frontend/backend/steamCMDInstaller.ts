// Frontend/backend/steamCMDInstaller.ts
// Windows-only SteamCMD bootstrapper. Does not install Rust server files.
import { ipcMain, type WebContents } from "electron";
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import os from "node:os";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";

const OFFICIAL_ZIP = "https://client-update.steamstatic.com/installer/steamcmd.zip";
const MAX_BYTES = 20 * 1024 * 1024;
let busy = false;

function getSteamCMDReadyRecordPath(steamCMDPath: string): string {
    return path.join(path.dirname(steamCMDPath), "UserPreferences", "steamcmd-ready.json");
}

export function isSteamCMDReady(steamCMDPath: string): boolean {
    try {
        const exePath = path.join(steamCMDPath, "steamcmd.exe");
        const record = JSON.parse(fs.readFileSync(getSteamCMDReadyRecordPath(steamCMDPath), "utf8"));
        const stat = fs.statSync(exePath);
        return stat.isFile() &&
            record.exeSize === stat.size &&
            record.exeModified === stat.mtimeMs;
    } catch {
        return false;
    }
}

function markSteamCMDReady(steamCMDPath: string): void {
    const exePath = path.join(steamCMDPath, "steamcmd.exe");
    const stat = fs.statSync(exePath);
    const recordPath = getSteamCMDReadyRecordPath(steamCMDPath);
    fs.mkdirSync(path.dirname(recordPath), { recursive: true });
    fs.writeFileSync(recordPath + ".tmp", JSON.stringify({
        exeSize: stat.size,
        exeModified: stat.mtimeMs
    }, null, 2), "utf8");
    fs.renameSync(recordPath + ".tmp", recordPath);
}


type Progress = { stage: string; message: string; percent?: number };
type Result = { success: true } | { success: false; error: string };

function emit(sender: WebContents, progress: Progress) {
    if (!sender.isDestroyed()) sender.send("steamcmd:progress", progress);
}

function runProgram(executable: string, args: string[], onLine: (line: string) => void): Promise<void> {
    return new Promise((resolve, reject) => {
        const child = spawn(executable, args, {
            windowsHide: true,
            shell: false,
            cwd: path.isAbsolute(executable)
                ? path.dirname(executable)
                : undefined
        });
        let recent = "";
        function consume(chunk: Buffer) {
            const output = chunk.toString("utf8");
            recent = (recent + output).slice(-4000);
            output.split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(onLine);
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

async function downloadArchive(target: string, sender: WebContents): Promise<void> {
    const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
        const request = https.get(OFFICIAL_ZIP, { timeout: 30000 }, resolve);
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
    response.on("data", (chunk: Buffer) => {
        downloaded += chunk.length;
        if (downloaded > MAX_BYTES) response.destroy(new Error("SteamCMD archive exceeded the download safety limit."));
        if (total > 0) emit(sender, { stage: "download", message: "Downloading SteamCMD from Valve...", percent: Math.min(100, Math.floor(downloaded * 100 / total)) });
    });
    await pipeline(response, fs.createWriteStream(target, { flags: "wx" }));
    if (downloaded === 0) throw new Error("The downloaded archive was empty.");
}

async function installSteamCMD(steamCMDPath: string, sender: WebContents): Promise<Result> {
    if (busy) return { success: false, error: "SteamCMD setup is already in progress." };
    busy = true;
    let tempDir: string | undefined;
    try {
        if (process.platform !== "win32") {
            throw new Error("This version supports Windows SteamCMD only.");
        }
        if (!path.isAbsolute(steamCMDPath)) {
            throw new Error("Invalid SteamCMD installation directory.");
        }
        fs.mkdirSync(steamCMDPath, { recursive: true });
        const exePath = path.join(steamCMDPath, "steamcmd.exe");

        // Do not download again when recovering the user's existing installation.
        if (!fs.existsSync(exePath)) {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "rsm-steamcmd-"));
            const zipPath = path.join(tempDir, `steamcmd-${randomUUID()}.zip`);
            const extractDir = path.join(tempDir, "extracted");
            fs.mkdirSync(extractDir);
            emit(sender, { stage: "download", message: "Downloading SteamCMD from Valve..." });
            await downloadArchive(zipPath, sender);
            emit(sender, { stage: "extract", message: "Extracting SteamCMD..." });
            const psQuote = (value: string) => "'" + value.replace(/'/g, "''") + "'";
            const expandCommand = `Expand-Archive -LiteralPath ${psQuote(zipPath)} -DestinationPath ${psQuote(extractDir)} -ErrorAction Stop`;
            await runProgram("powershell.exe", [
                "-NoProfile", "-NonInteractive", "-Command", expandCommand
            ], () => { });
            const extractedExe = path.join(extractDir, "steamcmd.exe");
            if (!fs.existsSync(extractedExe) || !fs.statSync(extractedExe).isFile()) {
                throw new Error("Valve's archive did not contain steamcmd.exe.");
            }
            fs.copyFileSync(extractedExe, exePath, fs.constants.COPYFILE_EXCL);
        } else {
            emit(sender, { stage: "initialise", message: "Existing SteamCMD files found. Trying to finish setup..." });
        }

        // Never claim success solely because steamcmd.exe exists.
        // The initial bootstrap can end with exit code 7 after updating itself.
        let completed = false;
        let lastError: unknown;
        for (let attempt = 1; attempt <= 2; attempt++) {
            let sawSteamAPI = false;
            let sawSelfUpdate = false;
            emit(sender, {
                stage: "initialise",
                message: `Checking SteamCMD initialisation (attempt ${attempt} of 2)...`
            });
            try {
                await runProgram(exePath, ["+quit"], line => {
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
            try { fs.rmSync(tempDir, { recursive: true, force: true }); }
            catch (err) { console.warn("Could not clean up SteamCMD download files", err); }
        }
        busy = false;
    }
}


export function registerSteamCMDHandlers(getPaths: () => { configured: boolean; steamCMDPath: string }) {
    ipcMain.handle("steamcmd:install", async (event): Promise<Result> => {
        try {
            const status = getPaths();
            if (!status.configured) return { success: false, error: "Save a workspace directory before installing SteamCMD." };
            return await installSteamCMD(status.steamCMDPath, event.sender);
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : String(error) };
        }
    });
}
