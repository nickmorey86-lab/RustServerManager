import { BrowserWindow, ipcMain } from "electron";

import {
    spawn,
    execFile,
    execFileSync,
    type ChildProcess
} from "node:child_process";

import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

import fs from "node:fs";
import path from "node:path";

import { getInstallationStatus } from "./installationManager";

import { getServerLaunchConfig } from "./serverConfigManager";

import {
    connectRcon,
    disconnectRcon,
    getRconStatus,
    sendRconCommand,
    sendRconCommandWithoutResponse
} from "./serverRconManager";

import {
    addConsoleEntry
} from "./serverConsoleManager";

// -------------------------------------------------------
// TYPES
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

type ProcessResult =
    | {
        success: true;
        status: ServerProcessStatus;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// PROCESS STATE
// -------------------------------------------------------

let serverProcess: ChildProcess | null = null;
let nativeConsoleWrapperActive = false;
let nativeRustPid: number | null = null;

let currentState: ServerProcessState = "stopped";

let startedAt: string | null = null;

let lastExitCode: number | null = null;

let statusMessage = "Server is stopped.";

let operationInProgress = false;

let frameworkOperationInProgress = false;

let expectedShutdown = false;

let exitPromise: Promise<void> | null = null;

let resolveExit: (() => void) | null = null;

const SHUTDOWN_TIMEOUT = 90000;
const RCON_STARTUP_TIMEOUT = 180000;
const RCON_RETRY_INTERVAL = 3000;

// -------------------------------------------------------
// WEBRCON CONNECTION RECOVERY
// -------------------------------------------------------

const RCON_RECOVERY_INTERVAL = 10000;

let rconRecoveryTimer:
    ReturnType<typeof setInterval> | null = null;

let rconRecoveryInProgress = false;

// -------------------------------------------------------
// FRAMEWORK OPERATION LOCK
// -------------------------------------------------------

export function beginFrameworkFileOperation(): void {

    if (frameworkOperationInProgress) {
        throw new Error(
            "Another framework operation is already in progress."
        );
    }

    assertServerStoppedForFileEditing();

    frameworkOperationInProgress = true;
}


export function endFrameworkFileOperation(): void {

    frameworkOperationInProgress = false;

}

// -------------------------------------------------------
// STATUS
// -------------------------------------------------------

export function getServerProcessStatus(): ServerProcessStatus {

    return {
        state: currentState,
        pid: nativeConsoleWrapperActive
            ? nativeRustPid
            : serverProcess?.pid ?? null,

        startedAt,
        lastExitCode,
        message: statusMessage
    };
}

// -------------------------------------------------------
// OFFLINE CONFIGURATION SAFETY
// -------------------------------------------------------

// -------------------------------------------------------
// DETECT ANY RUNNING RUST DEDICATED PROCESS
// -------------------------------------------------------

function isRustDedicatedRunning(): boolean {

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

        const output = execFileSync(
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
                timeout: 8000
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
            "Unable to verify whether Rust Dedicated Server is running. " +
            "Administrator file modifications have been blocked."
        );
    }
}

export function assertServerStoppedForFileEditing(): void {

    // ---------------------------------------------------
    // CHECK RSM MANAGED SERVER STATE
    // ---------------------------------------------------

    if (
        operationInProgress ||
        serverProcess !== null ||
        currentState !== "stopped"
    ) {

        throw new Error(
            "Rust must be completely stopped before modifying " +
            "server configuration files. Stop the server and " +
            "wait for shutdown to complete before trying again."
        );
    }

    // ---------------------------------------------------
    // CHECK WINDOWS FOR EXTERNAL RUST PROCESSES
    // ---------------------------------------------------

    if (isRustDedicatedRunning()) {

        throw new Error(
            "RustDedicated.exe is currently running on this computer. " +
            "Stop the Rust server before modifying server files."
        );

    }
}

function broadcast(
    channel: string,
    payload: unknown
): void {

    for (const window of BrowserWindow.getAllWindows()) {

        if (!window.isDestroyed()) {

            window.webContents.send(
                channel,
                payload
            );
        }
    }
}

// -------------------------------------------------------
// STOP WEBRCON RECOVERY
// -------------------------------------------------------

function stopRconRecovery(): void {

    if (rconRecoveryTimer !== null) {

        clearInterval(rconRecoveryTimer);

        rconRecoveryTimer = null;
    }
}


// -------------------------------------------------------
// START WEBRCON RECOVERY
// -------------------------------------------------------

function startRconRecovery(): void {

    if (rconRecoveryTimer !== null) {
        return;
    }

    rconRecoveryTimer = setInterval(() => {

        // Only recover connections for a running server.

        if (
            currentState !== "running" ||
            serverProcess === null
        ) {
            return;
        }

        // Don't interfere with an existing connection
        // or another recovery attempt.

        const rconStatus = getRconStatus();

        if (
            rconStatus.state === "connected" ||
            rconStatus.state === "connecting" ||
            rconRecoveryInProgress
        ) {
            return;
        }

        rconRecoveryInProgress = true;

        void (async () => {

            try {

                console.log(
                    "[RSM WebRCON] Attempting connection recovery..."
                );

                await connectRcon();

                // The server may have stopped while
                // the connection attempt was running.

                if (
                    currentState !== "running" ||
                    serverProcess === null
                ) {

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
                    error instanceof Error
                        ? error.message
                        : String(error)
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

function updateStatus(
    state: ServerProcessState,
    message: string
): void {

    currentState = state;
    statusMessage = message;

    // ---------------------------------------------------
    // MANAGE WEBRCON RECOVERY
    // ---------------------------------------------------

    if (state === "running") {

        startRconRecovery();

    } else {

        stopRconRecovery();
    }

    // ---------------------------------------------------
    // BROADCAST SERVER STATUS
    // ---------------------------------------------------

    broadcast(
        "serverprocess:status",
        getServerProcessStatus()
    );
}


function sendConsoleOutput(message: string): void {

    broadcast(
        "serverprocess:console",
        message
    );
}

// -------------------------------------------------------
// BUILD RUST STARTUP ARGUMENTS
// -------------------------------------------------------

function buildLaunchArguments(
    config: ReturnType<typeof getServerLaunchConfig>
): string[] {

    const args: string[] = [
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

// -------------------------------------------------------
// WINDOWS CMD LAUNCH ARGUMENTS
// -------------------------------------------------------

function buildWindowsCmdCommand(
    executable: string,
    args: string[]
): string {

    const values = [executable, ...args];

    for (const value of values) {

        // CMD interprets these characters specially.
        // Reject them for this controlled experiment
        // rather than risk changing the launch command.
        if (/["&|<>^%!()\r\n]/.test(value)) {

            throw new Error(
                "Native console launch contains characters " +
                "that require additional CMD escaping. " +
                "No server process was started."
            );
        }
    }

    const command = values
        .map(value => `"${value}"`)
        .join(" ");

    return `"${command}"`;
}

// -------------------------------------------------------
// NATIVE RUST PROCESS PID DETECTION
// -------------------------------------------------------

async function findNativeRustPid(
    wrapperPid: number
): Promise<number | null> {

    const script = `
        $process = Get-CimInstance Win32_Process `
        + `-Filter "ParentProcessId = ${wrapperPid} AND Name = 'RustDedicated.exe'" `
        + `-ErrorAction Stop | Select-Object -First 1;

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
            timeout: 8000
        }
    );

    const pid = Number(stdout.trim());

    return Number.isSafeInteger(pid) && pid > 0
        ? pid
        : null;
}


// -------------------------------------------------------
// CAPTURE NATIVE RUST PID
// -------------------------------------------------------

async function captureNativeRustPid(
    child: ChildProcess
): Promise<void> {

    const wrapperPid = child.pid;

    if (!wrapperPid) {
        return;
    }

    // Rust may take a moment to appear as a child
    // of the CMD wrapper.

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
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        await new Promise<void>(resolve => {
            setTimeout(resolve, 1000);
        });
    }

    if (serverProcess === child) {

        console.warn(
            "[RSM] Could not identify the native Rust PID."
        );
    }
}

// -------------------------------------------------------
// NATIVE CONSOLE STARTUP MONITOR
// -------------------------------------------------------

async function waitForNativeServerReady(
    child: ChildProcess
): Promise<void> {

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

            if (
                typeof response.Message === "string" &&
                response.Message.includes("hostname:")
            ) {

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
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        await new Promise<void>(resolve => {
            setTimeout(resolve, RCON_RETRY_INTERVAL);
        });
    }
}

// -------------------------------------------------------
// START SERVER
// -------------------------------------------------------

async function startServerInternal(): Promise<void> {

    if (serverProcess) {

        throw new Error(
            "A Rust server process is already being managed."
        );
    }

    const installation = getInstallationStatus();

    if (
        !installation.configured ||
        !installation.rustInstalled
    ) {

        throw new Error(
            "Install Rust Dedicated Server before starting."
        );
    }

    const executable = path.join(
        installation.serverPath,
        "RustDedicated.exe"
    );

    if (!fs.existsSync(executable)) {

        throw new Error(
            "RustDedicated.exe could not be found."
        );
    }

    const config = getServerLaunchConfig();

    const args = buildLaunchArguments(config);

    const showNativeConsole =
        process.platform === "win32" &&
        config.showNativeConsole === true;

    disconnectRcon();

    expectedShutdown = false;

    lastExitCode = null;

    updateStatus(
        "starting",
        "Starting Rust Dedicated Server..."
    );

    const child = showNativeConsole

        ? spawn(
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
        )

        : spawn(executable, args, {

            cwd: installation.serverPath,

            windowsHide: true,

            shell: false,

            stdio: ["pipe", "pipe", "pipe"]

        });

    serverProcess = child;
    nativeConsoleWrapperActive = showNativeConsole;
    nativeRustPid = null;

    exitPromise = new Promise<void>(resolve => {
        resolveExit = resolve;
    });

    if (!showNativeConsole) {

        child.stdout?.setEncoding("utf8");
        child.stderr?.setEncoding("utf8");

    }

    // ---------------------------------------------------
    // CONSOLE OUTPUT
    // ---------------------------------------------------

    let recentConsoleOutput = "";

    const handleConsoleData = (
        data: string,
        source: "stdout" | "stderr"
    ) => {

        sendConsoleOutput(data);

        addConsoleEntry(source, data);

        recentConsoleOutput =
            (recentConsoleOutput + data).slice(-4096);

        if (
            currentState === "starting" &&
            /server startup complete/i.test(recentConsoleOutput)
        ) {

            updateStatus(
                "running",
                "Rust Dedicated Server has completed startup."
            );

            // Establish WebRCON after Rust finishes startup.
            // Do not incorrectly mark Rust as stopped if
            // its RCON connection fails.

            void connectRcon().catch(error => {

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

        child.stdout?.on("data", (data: string) => {
            handleConsoleData(data, "stdout");
        });

        child.stderr?.on("data", (data: string) => {
            handleConsoleData(data, "stderr");
        });

    }

    // ---------------------------------------------------
    // PROCESS ERROR
    // ---------------------------------------------------

    child.on("error", error => {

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

    // ---------------------------------------------------
    // PROCESS EXIT
    // ---------------------------------------------------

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

    // ---------------------------------------------------
    // CONFIRM PROCESS LAUNCH
    // ---------------------------------------------------

    try {

        await new Promise<void>((resolve, reject) => {

            child.once(
                "spawn",
                () => resolve()
            );

            child.once(
                "error",
                error => reject(error)
            );
        });

        startedAt = new Date().toISOString();

        if (showNativeConsole) {

            void captureNativeRustPid(child);

        }

        updateStatus(
            "starting",
            showNativeConsole
                ? "Rust launched with native console. Waiting for WebRCON..."
                : "Rust process launched. Waiting for server startup."
        );

        if (showNativeConsole) {

            void waitForNativeServerReady(child).catch(error => {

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

// -------------------------------------------------------
// GRACEFUL STOP
// -------------------------------------------------------

async function stopServerInternal(): Promise<void> {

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

    let shutdownTimeout:
        ReturnType<typeof setTimeout> | null = null;

    try {

        // ---------------------------------------------------
        // CONNECT TO WEBRCON
        // ---------------------------------------------------

        await connectRcon();

        if (!serverProcess) {

            throw new Error(
                "Rust exited before shutdown could begin."
            );
        }

        // ---------------------------------------------------
        // SAVE SERVER
        // ---------------------------------------------------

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

        // ---------------------------------------------------
        // REQUEST SHUTDOWN
        // ---------------------------------------------------

        expectedShutdown = true;

        sendRconCommandWithoutResponse(
            "quit"
        );

        quitSubmitted = true;

        updateStatus(
            "stopping",
            "Graceful shutdown requested. Waiting for Rust to exit..."
        );

        // ---------------------------------------------------
        // WAIT FOR EXIT
        // ---------------------------------------------------

        const timeoutPromise = new Promise<never>(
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

                // Rust may still be processing the quit command.
                // Do not allow a duplicate server launch.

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

// -------------------------------------------------------
// PUBLIC OPERATIONS
// -------------------------------------------------------

function errorMessage(error: unknown): string {

    return error instanceof Error
        ? error.message
        : String(error);
}

export async function startServer(): Promise<ProcessResult> {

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

export async function stopServer(): Promise<ProcessResult> {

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

export async function restartServer(): Promise<ProcessResult> {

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

// -------------------------------------------------------
// FRAMEWORK RESTORATION STARTUP
// -------------------------------------------------------

export async function runFrameworkRestorationStartup(): Promise<void> {

    if (!frameworkOperationInProgress) {
        throw new Error(
            "Framework restoration requires an active framework operation."
        );
    }

    if (
        operationInProgress ||
        serverProcess !== null ||
        currentState !== "stopped"
    ) {
        throw new Error(
            "Rust must be stopped before framework restoration."
        );
    }

    operationInProgress = true;

    try {

        // -----------------------------------------------
        // START RUST
        // -----------------------------------------------

        await startServerInternal();

        // -----------------------------------------------
        // WAIT FOR SERVER STARTUP
        // -----------------------------------------------

        const timeout = 180000;
        const started = Date.now();

        while (true) {

            const status = getServerProcessStatus();

            if (status.state === "running") {
                break;
            }

            if (
                status.state === "failed" ||
                status.state === "stopped" ||
                serverProcess === null
            ) {
                throw new Error(
                    "Rust exited before restoration startup completed."
                );
            }

            if (Date.now() - started >= timeout) {
                throw new Error(
                    "Rust did not complete restoration startup within three minutes."
                );
            }

            await new Promise<void>(resolve => {
                setTimeout(resolve, 1000);
            });

        }

        console.log(
            "[RSM Framework] Vanilla Rust startup verified."
        );

        // -----------------------------------------------
        // STOP RUST GRACEFULLY
        // -----------------------------------------------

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

// -------------------------------------------------------
// ELECTRON IPC
// -------------------------------------------------------

export function registerServerProcessHandlers(): void {

    ipcMain.handle(
        "serverprocess:status",
        () => getServerProcessStatus()
    );

    ipcMain.handle(
        "serverprocess:start",
        () => startServer()
    );

    ipcMain.handle(
        "serverprocess:stop",
        () => stopServer()
    );

    ipcMain.handle(
        "serverprocess:restart",
        () => restartServer()
    );
}