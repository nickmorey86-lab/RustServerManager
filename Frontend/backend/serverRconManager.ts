// Frontend/backend/serverRconManager.ts

import { getServerLaunchConfig } from "./serverConfigManager";
import { addConsoleEntry } from "./serverConsoleManager";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type RconConnectionState =
    | "disconnected"
    | "connecting"
    | "connected"
    | "failed";

export interface RconStatus {
    state: RconConnectionState;
    message: string;
}

interface RconResponse {
    Identifier: number;
    Message: string;
    Name?: string;
    Type?: string;
}

interface PendingCommand {
    resolve: (response: RconResponse) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
    silent: boolean;
}


// -------------------------------------------------------
// CONNECTION STATE
// -------------------------------------------------------

let socket: WebSocket | null = null;

let connectionState: RconConnectionState = "disconnected";

let connectionMessage = "WebRCON disconnected.";

let connectionPromise: Promise<void> | null = null;

let nextIdentifier = 1;

const pendingCommands = new Map<number, PendingCommand>();

const CONNECTION_TIMEOUT = 10000;
const COMMAND_TIMEOUT = 15000;

// -------------------------------------------------------
// STATUS
// -------------------------------------------------------

export function getRconStatus(): RconStatus {
    return {
        state: connectionState,
        message: connectionMessage
    };
}

function updateRconStatus(
    state: RconConnectionState,
    message: string
): void {

    connectionState = state;
    connectionMessage = message;

    console.log(
        `[RSM WebRCON] ${state}: ${message}`
    );
}

// -------------------------------------------------------
// PENDING COMMAND CLEANUP
// -------------------------------------------------------

function rejectPendingCommands(message: string): void {

    for (const [identifier, pending] of pendingCommands) {

        clearTimeout(pending.timeout);

        pending.reject(new Error(message));

        pendingCommands.delete(identifier);
    }
}

// -------------------------------------------------------
// DISCONNECT
// -------------------------------------------------------

export function disconnectRcon(): void {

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
            // Connection may already be closed.
        }
    }

    updateRconStatus(
        "disconnected",
        "WebRCON disconnected."
    );
}

// -------------------------------------------------------
// HANDLE INCOMING MESSAGES
// -------------------------------------------------------

function handleRconMessage(data: unknown): void {

    if (typeof data !== "string") {
        return;
    }

    let response: RconResponse;

    try {
        response = JSON.parse(data) as RconResponse;
    } catch {
        console.warn(
            "[RSM WebRCON] Received invalid JSON."
        );
        return;
    }

    if (
        typeof response.Identifier !== "number" ||
        typeof response.Message !== "string"
    ) {
        return;
    }

    const pending = pendingCommands.get(
        response.Identifier
    );

    // ---------------------------------------------------
    // FORWARD ALL RCON OUTPUT TO CONSOLE HISTORY
    // ---------------------------------------------------

    if (
        response.Message.trim() &&
        !pending?.silent
    ) {

        addConsoleEntry(
            "rcon",
            response.Message
        );
    }


    // ---------------------------------------------------
    // HANDLE UNSOLICITED SERVER MESSAGES
    // ---------------------------------------------------

    if (!pending) {
        return;
    }

    // ---------------------------------------------------
    // RESOLVE MATCHING COMMAND RESPONSE
    // ---------------------------------------------------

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

// -------------------------------------------------------
// OPEN CONNECTION
// -------------------------------------------------------

async function openConnection(): Promise<void> {

    const config = getServerLaunchConfig();

    const host =
        config.rconIP === "0.0.0.0"
            ? "127.0.0.1"
            : config.rconIP;

    const address =
        `ws://${host}:${config.rconPort}/` +
        encodeURIComponent(config.rconPassword);

    updateRconStatus(
        "connecting",
        "Connecting to Rust WebRCON..."
    );

    await new Promise<void>((resolve, reject) => {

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

        candidate.addEventListener("message", event => {

            handleRconMessage(event.data);
        });

        candidate.addEventListener("close", event => {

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

// -------------------------------------------------------
// SEND COMMAND AND WAIT FOR RESPONSE
// -------------------------------------------------------

export async function sendRconCommand(
    command: string,
    options: { silent?: boolean } = {}
): Promise<RconResponse> {

    const activeSocket = socket;

    if (
        !activeSocket ||
        activeSocket.readyState !== WebSocket.OPEN
    ) {

        throw new Error(
            "WebRCON is not connected."
        );
    }

    const identifier = nextIdentifier++;

    return new Promise<RconResponse>((resolve, reject) => {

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
                error instanceof Error
                    ? error
                    : new Error(String(error))
            );
        }
    });
}

// -------------------------------------------------------
// SEND COMMAND WITHOUT REQUIRING A RESPONSE
// Used for commands that terminate the connection.
// -------------------------------------------------------

export function sendRconCommandWithoutResponse(
    command: string
): void {

    const activeSocket = socket;

    if (
        !activeSocket ||
        activeSocket.readyState !== WebSocket.OPEN
    ) {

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

// -------------------------------------------------------
// CONNECT AND VERIFY AUTHENTICATION
// -------------------------------------------------------

export async function connectRcon(): Promise<void> {

    if (
        connectionState === "connected" &&
        socket?.readyState === WebSocket.OPEN
    ) {
        return;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = (async () => {

        try {

            await openConnection();

            // A successful WebSocket handshake alone is
            // not enough to prove command execution.

            await sendRconCommand("status");

            updateRconStatus(
                "connected",
                "WebRCON authenticated and connected."
            );

        } catch (error) {

            disconnectRcon();

            updateRconStatus(
                "failed",
                error instanceof Error
                    ? error.message
                    : String(error)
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

// -------------------------------------------------------
// EXECUTE OWNER COMMAND
// -------------------------------------------------------

export async function executeServerCommand(
    command: string
): Promise<{ success: boolean; response?: string; error?: string }> {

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

        const message =
            error instanceof Error
                ? error.message
                : String(error);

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

// -------------------------------------------------------
// SEND SERVER CHAT MESSAGE
// -------------------------------------------------------

export async function sendServerChat(
    message: string
): Promise<{ success: boolean; error?: string }> {

    const trimmed = message.trim();

    if (!trimmed) {
        return {
            success: false,
            error: "Please enter a chat message."
        };
    }

    // Escape characters that could interfere with
    // Rust's quoted command argument.
    const escaped = trimmed
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/[\r\n]+/g, " ");

    const command = `say "${escaped}"`;

    const result = await executeServerCommand(command);

    return result.success
        ? { success: true }
        : {
            success: false,
            error: result.error
        };
}