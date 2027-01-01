// Frontend/backend/serverConfigManager.ts
// Single-server configuration manager. Does not start or stop Rust.
import { ipcMain, safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { createHash } from "node:crypto";
import { getInstallationStatus } from "./installationManager";

// -------------------------------------------------------
// CUSTOM SERVER VARIABLES
// -------------------------------------------------------

export interface CustomServerVariable {
    name: string;
    value: string;
}

export interface ServerInfoConfig {
    customVariables: CustomServerVariable[];
    serverName: string;
    serverTags: string[];
    serverDescription: string;
    serverURL: string;
    serverBannerURL: string;
    rustPlusLogo: string;
    serverMap: string;
    customMapURL: string;
    mapSize: number;
    mapSeed: number;
    maxPlayers: number;
    gameMode: string;
    serverIP: string;
    rconIP: string;
    appIP: string;
    serverPort: number;
    rconPort: number;
    appPort: number;
    queryPort: number;
    rconPassword: string;
    appPubIP: string;
    favListendpoint: string;
    showNativeConsole: boolean;
}

interface LaunchRecord {
    identity: string;
    values: Pick<ServerInfoConfig,
        "serverMap" | "customMapURL" | "mapSize" | "mapSeed" | "gameMode" |
        "serverIP" | "rconIP" | "appIP" | "serverPort" | "rconPort" |
        "appPort" | "queryPort" | "appPubIP" | "showNativeConsole">;
    secret?: string;
}

const IDENTITY = "server1"; // Stable for the first managed server. Never derive from display name.
const DEFAULTS: ServerInfoConfig = {
    customVariables: [], serverName: "", serverTags: [], serverDescription: "", serverURL: "",
    serverBannerURL: "", rustPlusLogo: "", serverMap: "Procedural Map",
    customMapURL: "", mapSize: 4000, mapSeed: 1234, maxPlayers: 50,
    gameMode: "", serverIP: "0.0.0.0", rconIP: "127.0.0.1", appIP: "",
    serverPort: 28015, rconPort: 28016, appPort: 28082, queryPort: 28017,
    rconPassword: "", appPubIP: "", favListendpoint: "", showNativeConsole: false
};

// These are saved in Rust's server.cfg, not in the RSM launch record.
const CFG_KEYS = {
    serverName: "server.hostname",
    serverTags: "server.tags",
    serverDescription: "server.description",
    serverURL: "server.url",
    serverBannerURL: "server.headerimage",
    rustPlusLogo: "server.logoimage",
    maxPlayers: "server.maxplayers",
    favListendpoint: "server.favoritesEndpoint"
} as const;
type CfgField = keyof typeof CFG_KEYS;

// -------------------------------------------------------
// RSM-MANAGED CONFIGURATION KEYS
// -------------------------------------------------------

const RESERVED_CFG_KEYS = new Set<string>([
    ...Object.values(CFG_KEYS).map(key => key.toLowerCase()),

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
    const cfgPath = path.join(status.serverPath, "server", IDENTITY, "cfg", "server.cfg");
    const launchPath = path.join(status.userPreferencesPath, "server-launch.json");
    return { cfgPath, launchPath };
}
function readOptional(file: string): string {
    try { return fs.readFileSync(file, "utf8"); }
    catch (err) { if ((err as NodeJS.ErrnoException).code === "ENOENT") return ""; throw err; }
}
function digest(s: string): string { return createHash("sha256").update(s).digest("hex"); }
function revision(cfg: string, launch: string): string { return digest(cfg + "\0" + launch); }
function parseCfg(text: string): Map<string, string> {
    const parsed = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z][\w.]*)\s+(.*)\s*$/);
        if (!m) continue;
        let val = m[2].trim();
        if (val.startsWith('"') && val.endsWith('"')) {
            try { val = JSON.parse(val); } catch { val = val.slice(1, -1); }
        }
        parsed.set(m[1].toLowerCase(), val);
    }
    return parsed;
}
function updateCfg(
    text: string,
    serv: ServerInfoConfig,
    originalCustomVariables: CustomServerVariable[]
): string {
    const updates = new Map<string, string>();
    for (const [field, key] of Object.entries(CFG_KEYS)) {
        const raw = serv[field as CfgField];
        const value = Array.isArray(raw) ? raw.join(",") : String(raw);
        updates.set(key.toLowerCase(), value.trim() ? `${key} ${JSON.stringify(value)}` : "");
    }
    // -------------------------------------------------------
    // CUSTOM SERVER VARIABLE UPDATES
    // -------------------------------------------------------

    for (const variable of serv.customVariables) {

        updates.set(
            variable.name.toLowerCase(),
            `${variable.name} ${JSON.stringify(variable.value)}`
        );

    }

    // -------------------------------------------------------
    // REMOVE DELETED CUSTOM VARIABLES
    // -------------------------------------------------------

    const submittedNames = new Set(
        serv.customVariables.map(
            variable => variable.name.toLowerCase()
        )
    );

    for (const variable of originalCustomVariables) {

        const name = variable.name.toLowerCase();

        if (!submittedNames.has(name)) {
            updates.set(name, "");
        }

    }
    const seen = new Set<string>();
    const result: string[] = [];
    for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z][\w.]*)\s+/);
        const key = m?.[1].toLowerCase();
        if (key && updates.has(key)) {
            // Replace a managed value once; remove duplicate managed assignments.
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
function parseLaunch(text: string): LaunchRecord | null {
    if (!text) return null;
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !("identity" in parsed) ||
        parsed.identity !== IDENTITY || !("values" in parsed) ||
        !parsed.values || typeof parsed.values !== "object") {
        throw new Error("RSM launch configuration is invalid; nothing was overwritten.");
    }
    return parsed as LaunchRecord;
}
function startupFields(serv: ServerInfoConfig): LaunchRecord["values"] {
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

// -------------------------------------------------------
// VALIDATE CUSTOM SERVER VARIABLES
// -------------------------------------------------------

function validateCustomVariables(
    variables: CustomServerVariable[]
): CustomServerVariable[] {

    if (!Array.isArray(variables)) {
        throw new Error(
            "Custom server variables must be a list."
        );
    }

    const seen = new Set<string>();

    return variables.map((variable, index) => {

        if (
            !variable ||
            typeof variable.name !== "string" ||
            typeof variable.value !== "string"
        ) {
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

function validate(input: ServerInfoConfig): ServerInfoConfig {

    if (!input || typeof input !== "object") {
        throw new Error("Invalid server configuration.");
    }

    const errors: string[] = [];

    const s: ServerInfoConfig = {
        ...input,

        serverTags: Array.isArray(input.serverTags)
            ? [...input.serverTags]
            : [],

        customVariables: validateCustomVariables(
            input.customVariables
        )
    };

    const textFields: (keyof ServerInfoConfig)[] = [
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

        (s as unknown as Record<string, unknown>)[field] =
            value.trim();
    }

    const checkInteger = (
        value: unknown,
        minimum: number,
        maximum: number,
        label: string
    ) => {

        if (
            !Number.isSafeInteger(value) ||
            (value as number) < minimum ||
            (value as number) > maximum
        ) {
            errors.push(
                `${label} must be a whole number between ${minimum} and ${maximum}.`
            );
        }
    };

    const checkURL = (
        value: string,
        label: string,
        required = false
    ) => {

        if (!value.trim()) {

            if (required) {
                errors.push(`Please enter ${label}.`);
            }

            return;
        }

        try {

            const parsed = new URL(value);

            if (
                parsed.protocol !== "http:" &&
                parsed.protocol !== "https:"
            ) {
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
    } else if (s.serverDescription.length > 2000) {
        errors.push("Server Description cannot exceed 2000 characters.");
    }

    s.serverTags = s.serverTags
        .map(tag => String(tag).trim())
        .filter(Boolean);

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

    } else if (
        !["Procedural Map", "Custom Map"].includes(s.serverMap)
    ) {

        errors.push(
            "Please select a supported Map Type."
        );

    }

    if (s.serverMap === "Procedural Map") {

        checkInteger(
            s.mapSize,
            1000,
            6000,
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
        1000,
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

    const checkIP = (
        value: string,
        label: string,
        required = false
    ) => {

        if (!value.trim()) {

            if (required) {
                errors.push(`Please enter ${label}.`);
            }

            return;
        }

        if (net.isIP(value) === 0) {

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
        10000,
        65535,
        "Application Port"
    );
    const ports = [
        s.serverPort,
        s.rconPort,
        s.queryPort,
        s.appPort
    ];

    if (
        ports.every(
            port =>
                Number.isSafeInteger(port) &&
                port >= 1 &&
                port <= 65535
        )
    ) {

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

        if (
            s.rconPassword.includes("\r") ||
            s.rconPassword.includes("\n")
        ) {

            errors.push(
                "RCON Password cannot contain line breaks."
            );

        }

    }

    if (
        s.favListendpoint &&
        !/^[A-Za-z0-9.-]+$/.test(s.favListendpoint)
    ) {

        errors.push(
            "Favourites Endpoint must be a valid DNS hostname."
        );

    }

    // -------------------------------------------------------
    // NATIVE CONSOLE PREFERENCE
    // -------------------------------------------------------

    if (typeof s.showNativeConsole !== "boolean") {

        errors.push(
            "Show Native Rust Console must be enabled or disabled."
        );
    }

    if (errors.length > 0) {

        throw new Error(
            "Please correct the following:\n- " +
            errors.join("\n- ")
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
    const customVariables: CustomServerVariable[] = [];

    for (const [name, value] of cfg.entries()) {

        if (RESERVED_CFG_KEYS.has(name)) {
            continue;
        }

        customVariables.push({
            name,
            value
        });

    }

    const serv: ServerInfoConfig = {
        ...DEFAULTS,
        ...launch?.values,

        customVariables,

        showNativeConsole:
            typeof launch?.values.showNativeConsole === "boolean"
                ? launch.values.showNativeConsole
                : false
    };
    for (const [field, key] of Object.entries(CFG_KEYS)) {
        const value = cfg.get(key.toLowerCase());
        if (value === undefined) continue;
        if (field === "serverTags") serv.serverTags = value.split(",").map(v => v.trim()).filter(Boolean);
        else if (field === "maxPlayers") {
            const n = Number(value);
            if (Number.isSafeInteger(n)) serv.maxPlayers = n;
        } else (serv as unknown as Record<string, unknown>)[field] = value;
    }
    // Password never crosses IPC on load. Empty password in a save means keep existing secret.
    serv.rconPassword = "";
    return { serv, revision: revision(cfgText, launchText), rconPasswordConfigured: Boolean(launch?.secret) };
}
function writeAtomically(file: string, data: string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.rsm-tmp`;
    try {
        fs.writeFileSync(tmp, data, { encoding: "utf8", flag: "w" });
        fs.renameSync(tmp, file);
    } finally { try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* ignore cleanup */ } }
}
function saveConfig(input: ServerInfoConfig, expectedRevision: string) {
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
        if (!safeStorage.isEncryptionAvailable()) {
            throw new Error("Secure password storage is unavailable; RCON password was not saved.");
        }
        secret = safeStorage.encryptString(serv.rconPassword).toString("base64");
    }
    if (!secret) throw new Error("Set an RCON password before saving.");
    const launch: LaunchRecord = { identity: IDENTITY, values: startupFields(serv), secret };
    const existingVariables: CustomServerVariable[] = [];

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
    // Both files are individual atomic writes. On a second-file failure we attempt rollback.
    try {
        writeAtomically(cfgPath, nextCfg);
        writeAtomically(launchPath, nextLaunch);
    } catch (error) {
        try {
            if (oldCfg) writeAtomically(cfgPath, oldCfg);
            else if (fs.existsSync(cfgPath)) fs.unlinkSync(cfgPath);
            if (oldLaunch) writeAtomically(launchPath, oldLaunch);
            else if (fs.existsSync(launchPath)) fs.unlinkSync(launchPath);
        } catch (rollbackError) {
            throw new Error(`Could not finish saving or fully restore the original files. Check server.cfg and server-launch.json. ${String(rollbackError)}`);
        }
        throw error;
    }
    return loadConfig();
}

// A single backend service can later supply launch args to serverProcessManager.
// Only call this server-side; do not send the password to the renderer.
export function getServerLaunchConfig() {
    const { launchPath } = locations();
    const launch = parseLaunch(readOptional(launchPath));
    if (!launch) throw new Error("Save Server Info before starting Rust.");
    if (!launch.secret || !safeStorage.isEncryptionAvailable()) {
        throw new Error("Saved RCON credentials are unavailable.");
    }
    return {
        identity: launch.identity,
        ...launch.values,
        rconPassword: safeStorage.decryptString(Buffer.from(launch.secret, "base64"))
    };
}

export function registerServerConfigHandlers(): void {
    ipcMain.handle("serverinfo:load", () => {
        try { return { success: true as const, ...loadConfig() }; }
        catch (error) { return { success: false as const, error: error instanceof Error ? error.message : String(error) }; }
    });
    ipcMain.handle("serverinfo:save", (_event, serv: ServerInfoConfig, expectedRevision: string) => {
        try { return { success: true as const, ...saveConfig(serv, expectedRevision) }; }
        catch (error) { return { success: false as const, error: error instanceof Error ? error.message : String(error) }; }
    });
}
