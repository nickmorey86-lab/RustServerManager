// Frontend/backend/serverConsoleManager.ts

import { BrowserWindow, ipcMain } from "electron";

import {
    executeServerCommand,
    sendServerChat,
    getRconStatus,
    sendRconCommand
} from "./serverRconManager";

import {
    getServerProcessStatus
} from "./serverProcessManager";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type ConsoleSource =
    | "stdout"
    | "stderr"
    | "rcon"
    | "system";

export interface ConsoleEntry {
    id: number;
    timestamp: string;
    source: ConsoleSource;
    message: string;
}

// -------------------------------------------------------
// CONSOLE HISTORY
// -------------------------------------------------------

const MAX_CONSOLE_ENTRIES = 5000;

const consoleHistory: ConsoleEntry[] = [];

let nextEntryId = 1;

// -------------------------------------------------------
// BROADCAST
// -------------------------------------------------------

function broadcastConsoleEntry(entry: ConsoleEntry): void {

    for (const window of BrowserWindow.getAllWindows()) {

        if (!window.isDestroyed()) {

            window.webContents.send(
                "serverconsole:output",
                entry
            );
        }
    }
}

// -------------------------------------------------------
// ADD CONSOLE ENTRY
// -------------------------------------------------------

export function addConsoleEntry(
    source: ConsoleSource,
    message: string
): void {

    if (!message) {
        return;
    }

    const entry: ConsoleEntry = {
        id: nextEntryId++,
        timestamp: new Date().toISOString(),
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

// -------------------------------------------------------
// GET CONSOLE HISTORY
// -------------------------------------------------------

export function getConsoleHistory(): ConsoleEntry[] {

    return [...consoleHistory];
}

// -------------------------------------------------------
// CLEAR CONSOLE HISTORY
// -------------------------------------------------------

export function clearConsoleHistory(): void {

    consoleHistory.length = 0;

    for (const window of BrowserWindow.getAllWindows()) {

        if (!window.isDestroyed()) {

            window.webContents.send(
                "serverconsole:cleared"
            );
        }
    }
}

// -------------------------------------------------------
// SERVER STATISTICS
// -------------------------------------------------------

export interface ServerStatistics {
    Hostname: string;
    MaxPlayers: number;
    Players: number;
    Sleepers: number | null;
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

export async function getServerStatistics():
    Promise<ServerStatistics | null> {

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

        const data: unknown = JSON.parse(response.Message);

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            return null;
        }

        const info = data as Record<string, unknown>;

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

        if (
            typeof info.Hostname !== "string" ||
            typeof info.GameTime !== "string" ||
            typeof info.Map !== "string" ||
            !requiredNumbers.every(
                key =>
                    typeof info[key] === "number" &&
                    Number.isFinite(info[key])
            )
        ) {
            return null;
        }

        // Retrieve the sleeping player count separately.
// Keep the response out of the console history.

let sleepers: number | null = null;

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
    ...(info as unknown as Omit<ServerStatistics, "Sleepers">),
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

// -------------------------------------------------------
// ELECTRON IPC HANDLERS
// -------------------------------------------------------

export function registerServerConsoleHandlers(): void {

    ipcMain.handle(
        "serverconsole:statistics",
        () => getServerStatistics()
    );

    ipcMain.handle(
        "serverconsole:history",
        () => getConsoleHistory()
    );

    ipcMain.handle(
        "serverconsole:clear",
        () => {
            clearConsoleHistory();
            return { success: true };
        }
    );

    ipcMain.handle(
        "serverconsole:execute",
        (_event, command: string) =>
            executeServerCommand(command)
    );

    ipcMain.handle(
        "serverconsole:chat",
        (_event, message: string) =>
            sendServerChat(message)
    );

    ipcMain.handle(
        "serverconsole:rconStatus",
        () => getRconStatus()
    );
}