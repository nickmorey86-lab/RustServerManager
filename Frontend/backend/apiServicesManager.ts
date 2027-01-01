// Frontend/backend/apiServicesManager.ts

import fs from "node:fs";
import path from "node:path";
import { safeStorage } from "electron";
import crypto from "node:crypto";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export interface ApiServicesSettings {
    api: {
        steamKey: string;
        rustMapsKey: string;
        codeflingKey: string;
        umodLoggedIn: boolean;
    };

    rsmApi: {
        enabled: boolean;
        listenIp: string;
        port: string;
        apiKey: string;
        tlsEnabled: boolean;
        certFile: string;
        keyFile: string;
    };

    manager: {
        trayEnabled: boolean;
        trayTitle: string;
    };
}


// -------------------------------------------------------
// PUBLIC API SERVICES SETTINGS
// SAFE TO RETURN TO THE RENDERER
// -------------------------------------------------------

export interface PublicApiServicesSettings
    extends ApiServicesSettings {

    api: ApiServicesSettings["api"] & {
        steamKeyConfigured: boolean;
    };

}

// -------------------------------------------------------
// SECURE API SERVICES SAVE REQUEST
// -------------------------------------------------------

// -------------------------------------------------------
// SECURE API SERVICES SAVE REQUEST
// -------------------------------------------------------

export interface SaveApiServicesRequest {

    settings: ApiServicesSettings;

    steamCredential:
    | {
        action: "keep";
    }
    | {
        action: "replace";
        newKey: string;
    }
    | {
        action: "remove";
    };

}
// -------------------------------------------------------
// STORAGE
// -------------------------------------------------------

let apiServicesPath: string | null = null;

// -------------------------------------------------------
// MANAGER SETTINGS CHANGE NOTIFICATION
// -------------------------------------------------------

let managerSettingsChangedCallback:
    ((settings: ApiServicesSettings["manager"]) => void) | null = null;


export function registerManagerSettingsChangedCallback(
    callback: (settings: ApiServicesSettings["manager"]) => void
): void {

    managerSettingsChangedCallback = callback;

}

// -------------------------------------------------------
// STEAM CREDENTIAL CHANGE NOTIFICATION
// -------------------------------------------------------

let steamCredentialChangedCallback:
    (() => void) | null = null;


export function registerSteamCredentialChangedCallback(
    callback: () => void
): void {

    steamCredentialChangedCallback = callback;

}


function notifySteamCredentialChanged(): void {

    steamCredentialChangedCallback?.();

}

export function configureApiServicesStorage(
    filePath: string
): void {

    if (!filePath.trim()) {
        throw new Error(
            "API Services storage path cannot be empty."
        );
    }

    apiServicesPath = filePath;
}

function getStoragePath(): string {

    if (!apiServicesPath) {
        throw new Error(
            "API Services storage has not been configured."
        );
    }

    return apiServicesPath;
}

// -------------------------------------------------------
// DEFAULT SETTINGS
// -------------------------------------------------------

function createDefaultSettings(): ApiServicesSettings {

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

// -------------------------------------------------------
// VALIDATE SETTINGS
// -------------------------------------------------------

function isRecord(
    value: unknown
): value is Record<string, unknown> {

    return (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value)
    );
}

function isApiServicesSettings(
    value: unknown
): value is ApiServicesSettings {

    if (!isRecord(value)) return false;

    const { api, rsmApi, manager } = value;

    if (
        !isRecord(api) ||
        !isRecord(rsmApi) ||
        !isRecord(manager)
    ) {
        return false;
    }

    return (
        typeof api.steamKey === "string" &&
        typeof api.rustMapsKey === "string" &&
        typeof api.codeflingKey === "string" &&
        typeof api.umodLoggedIn === "boolean" &&

        typeof rsmApi.enabled === "boolean" &&
        typeof rsmApi.listenIp === "string" &&
        typeof rsmApi.port === "string" &&
        typeof rsmApi.apiKey === "string" &&
        typeof rsmApi.tlsEnabled === "boolean" &&
        typeof rsmApi.certFile === "string" &&
        typeof rsmApi.keyFile === "string" &&

        typeof manager.trayEnabled === "boolean" &&
        typeof manager.trayTitle === "string"
    );
}

// -------------------------------------------------------
// LOAD EXISTING SETTINGS
// -------------------------------------------------------

export function loadApiServicesFromDisk():
    ApiServicesSettings {

    const filePath = getStoragePath();

    if (!fs.existsSync(filePath)) {
        return createDefaultSettings();
    }

    const raw = fs.readFileSync(
        filePath,
        "utf8"
    );

    const parsed: unknown = JSON.parse(raw);

    if (!isApiServicesSettings(parsed)) {
        throw new Error(
            "Saved API Services configuration is invalid."
        );
    }

    return parsed;
}

// -------------------------------------------------------
// SAVE SETTINGS
// -------------------------------------------------------

export function saveApiServicesToDisk(
    settings: ApiServicesSettings
): void {

    if (!isApiServicesSettings(settings)) {
        throw new Error(
            "Cannot save invalid API Services settings."
        );
    }

    const filePath = getStoragePath();

    fs.mkdirSync(
        path.dirname(filePath),
        { recursive: true }
    );

    const temporaryPath =
        `${filePath}.${process.pid}.${Date.now()}.tmp`;

    try {

        fs.writeFileSync(
            temporaryPath,
            JSON.stringify(settings, null, 2),
            "utf8"
        );

        fs.renameSync(
            temporaryPath,
            filePath
        );

    } catch (error) {

        try {
            if (fs.existsSync(temporaryPath)) {
                fs.unlinkSync(temporaryPath);
            }
        } catch {
            // Preserve the original error.
        }

        throw error;
    }
}

// -------------------------------------------------------
// PROTECTED STEAM API CREDENTIAL STORAGE
// -------------------------------------------------------

function getSteamCredentialPath(): string {

    const settingsPath = getStoragePath();

    return path.join(
        path.dirname(settingsPath),
        "steamCredential.dat"
    );
}


// -------------------------------------------------------
// CHECK ENCRYPTION AVAILABILITY
// -------------------------------------------------------

function requireEncryption(): void {

    if (!safeStorage.isEncryptionAvailable()) {
        throw new Error(
            "Secure credential storage is unavailable."
        );
    }
}


// -------------------------------------------------------
// SAVE PROTECTED STEAM API KEY
// -------------------------------------------------------

// -------------------------------------------------------
// SAVE PROTECTED STEAM API KEY
// -------------------------------------------------------

export async function saveProtectedSteamKey(
    key: string
): Promise<void> {

    // ---------------------------------------------------
    // VALIDATE INPUT
    // ---------------------------------------------------

    if (
        typeof key !== "string" ||
        !key.trim()
    ) {
        throw new Error(
            "A Steam API key is required."
        );
    }

    requireEncryption();

    const cleanKey = key.trim();

    const filePath = getSteamCredentialPath();

    // ---------------------------------------------------
    // CHECK EXISTING CREDENTIAL
    // ---------------------------------------------------

    if (fs.existsSync(filePath)) {

        try {

            const existingEncrypted =
                fs.readFileSync(filePath);

            safeStorage.decryptString(
                existingEncrypted
            );

        } catch {

            throw new Error(
                "The existing Steam credential cannot be decrypted. " +
                "It has not been overwritten."
            );

        }

    }

    // ---------------------------------------------------
    // ENCRYPT NEW CREDENTIAL
    // ---------------------------------------------------

    const encrypted =
        safeStorage.encryptString(cleanKey);

    // Verify encryption before writing anything.

    const verification =
        safeStorage.decryptString(encrypted);

    if (verification !== cleanKey) {

        throw new Error(
            "Steam credential encryption verification failed."
        );

    }

    // ---------------------------------------------------
    // PREPARE STORAGE
    // ---------------------------------------------------

    fs.mkdirSync(
        path.dirname(filePath),
        { recursive: true }
    );

    const temporaryPath =
        `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;

    try {

        // ------------------------------------------------
        // WRITE ENCRYPTED CREDENTIAL
        // ------------------------------------------------

        fs.writeFileSync(
            temporaryPath,
            encrypted,
            { flag: "wx" }
        );

        // ------------------------------------------------
        // VERIFY FILE CONTENTS
        // ------------------------------------------------

        const savedEncrypted =
            fs.readFileSync(temporaryPath);

        const savedDecrypted =
            safeStorage.decryptString(savedEncrypted);

        if (savedDecrypted !== cleanKey) {

            throw new Error(
                "Saved Steam credential verification failed."
            );

        }

        // ------------------------------------------------
        // REPLACE EXISTING CREDENTIAL
        // ------------------------------------------------

        fs.renameSync(
            temporaryPath,
            filePath
        );

    } catch (error) {

        // ------------------------------------------------
        // CLEAN UP TEMPORARY FILE
        // ------------------------------------------------

        try {

            if (fs.existsSync(temporaryPath)) {

                fs.unlinkSync(temporaryPath);

            }

        } catch {
            // Preserve the original error.
        }

        throw error;

    }

}


// -------------------------------------------------------
// LOAD PROTECTED STEAM API KEY
// -------------------------------------------------------

export async function loadProtectedSteamKey():
    Promise<string | null> {

    const filePath = getSteamCredentialPath();

    if (!fs.existsSync(filePath)) {
        return null;
    }

    requireEncryption();

    const encrypted = fs.readFileSync(filePath);

    const decrypted =
        safeStorage.decryptString(encrypted);

    return decrypted;
}


// -------------------------------------------------------
// CHECK WHETHER A PROTECTED KEY EXISTS
// -------------------------------------------------------

export function hasProtectedSteamKey(): boolean {

    return fs.existsSync(
        getSteamCredentialPath()
    );
}

// -------------------------------------------------------
// MIGRATE LEGACY PLAINTEXT STEAM API KEY
// -------------------------------------------------------

export async function migrateSteamCredential():
    Promise<boolean> {

    const settingsPath = getStoragePath();

    // ---------------------------------------------------
    // CHECK EXISTING CONFIGURATION
    // ---------------------------------------------------

    if (!fs.existsSync(settingsPath)) {
        return false;
    }

    const settings = loadApiServicesFromDisk();

    const legacyKey = settings.api.steamKey.trim();

    // No plaintext key means no migration is needed.

    if (!legacyKey) {
        return false;
    }

    // ---------------------------------------------------
    // CHECK FOR EXISTING PROTECTED CREDENTIAL
    // ---------------------------------------------------

    if (hasProtectedSteamKey()) {

        const existingKey =
            await loadProtectedSteamKey();

        if (existingKey !== legacyKey) {

            throw new Error(
                "Steam credential migration stopped: " +
                "the plaintext and encrypted credentials differ. " +
                "Neither credential has been changed."
            );

        }

    }

    // ---------------------------------------------------
    // CREATE RECOVERY BACKUP
    // ---------------------------------------------------

    const backupPath =
        `${settingsPath}.migration-backup`;

    if (fs.existsSync(backupPath)) {

        throw new Error(
            "An API Services migration backup already exists. " +
            "Migration has been stopped to protect existing data."
        );

    }

    fs.copyFileSync(
        settingsPath,
        backupPath,
        fs.constants.COPYFILE_EXCL
    );

    // Restrict backup permissions where supported.
    fs.chmodSync(backupPath, 0o600);

    // ---------------------------------------------------
    // MIGRATE CREDENTIAL
    // ---------------------------------------------------

    try {

        // Encrypt only when a protected credential
        // does not already exist.

        if (!hasProtectedSteamKey()) {

            await saveProtectedSteamKey(legacyKey);

        }

        // ------------------------------------------------
        // VERIFY PROTECTED CREDENTIAL
        // ------------------------------------------------

        const verifiedKey =
            await loadProtectedSteamKey();

        if (verifiedKey !== legacyKey) {

            throw new Error(
                "Steam credential verification failed."
            );

        }

        // ------------------------------------------------
        // REMOVE PLAINTEXT KEY FROM JSON
        // ------------------------------------------------

        const updatedSettings: ApiServicesSettings = {

            ...settings,

            api: {
                ...settings.api,
                steamKey: ""
            }

        };

        saveApiServicesToDisk(updatedSettings);

        // ------------------------------------------------
        // VERIFY UPDATED CONFIGURATION
        // ------------------------------------------------

        const verifiedSettings =
            loadApiServicesFromDisk();

        if (verifiedSettings.api.steamKey !== "") {

            throw new Error(
                "Plaintext Steam credential removal failed."
            );

        }

        // ------------------------------------------------
        // REMOVE MIGRATION BACKUP
        // ------------------------------------------------

        fs.unlinkSync(backupPath);

        return true;

    } catch (error) {

        // Preserve the backup for recovery.
        // Do not automatically overwrite either file.

        console.error(
            "[RSM Security] Steam credential migration failed."
        );

        throw error;

    }

}

// -------------------------------------------------------
// LOAD API SERVICES SETTINGS FOR FRONTEND
// -------------------------------------------------------

export async function loadPublicApiServicesSettings():
    Promise<PublicApiServicesSettings> {

    // ---------------------------------------------------
    // CHECK FOR INTERRUPTED OPERATIONS
    // ---------------------------------------------------

    requireHealthySteamCredentialStorage();

    // ---------------------------------------------------
    // MIGRATE LEGACY CREDENTIALS FIRST
    // ---------------------------------------------------

    await migrateSteamCredential();

    // ---------------------------------------------------
    // LOAD SAVED SETTINGS
    // ---------------------------------------------------

    const settings = loadApiServicesFromDisk();

    // ---------------------------------------------------
    // VERIFY PROTECTED CREDENTIAL
    // ---------------------------------------------------

    let steamKeyConfigured = false;

    if (hasProtectedSteamKey()) {

        const protectedKey =
            await loadProtectedSteamKey();

        if (!protectedKey) {

            throw new Error(
                "The stored Steam API credential is empty or invalid."
            );

        }

        steamKeyConfigured = true;

    }

    // ---------------------------------------------------
    // BUILD SAFE FRONTEND SETTINGS
    // ---------------------------------------------------

    const publicSettings: PublicApiServicesSettings = {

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

// -------------------------------------------------------
// SECURE API SERVICES SAVE
// -------------------------------------------------------

export async function savePublicApiServicesSettings(
    request: SaveApiServicesRequest
): Promise<void> {

    // ---------------------------------------------------
    // CHECK FOR INTERRUPTED OPERATIONS
    // ---------------------------------------------------

    requireHealthySteamCredentialStorage();

    // ---------------------------------------------------
    // VALIDATE REQUEST
    // ---------------------------------------------------

    if (
        !request ||
        !isRecord(request) ||
        !isApiServicesSettings(request.settings)
    ) {
        throw new Error(
            "Invalid API Services save request."
        );
    }

    const credential = request.steamCredential;

    if (
        !credential ||
        (
            credential.action !== "keep" &&
            credential.action !== "replace" &&
            credential.action !== "remove"
        )
    ) {
        throw new Error(
            "Invalid Steam credential action."
        );
    }

    // ---------------------------------------------------
    // VALIDATE NEW CREDENTIAL
    // ---------------------------------------------------

    let replacementKey: string | null = null;

    if (credential.action === "replace") {

        if (
            typeof credential.newKey !== "string" ||
            !credential.newKey.trim()
        ) {
            throw new Error(
                "A new Steam API key is required."
            );
        }

        replacementKey = credential.newKey.trim();

    }

    // ---------------------------------------------------
    // MIGRATE EXISTING CREDENTIAL FIRST
    // ---------------------------------------------------

    await migrateSteamCredential();

    // ---------------------------------------------------
    // CHECK EXISTING CREDENTIAL
    // ---------------------------------------------------

    if (hasProtectedSteamKey()) {

        const existingKey =
            await loadProtectedSteamKey();

        if (!existingKey) {
            throw new Error(
                "The existing Steam credential is invalid."
            );
        }

    }

    // ---------------------------------------------------
    // PREPARE SETTINGS WITHOUT PLAINTEXT KEY
    // ---------------------------------------------------

    const safeSettings: ApiServicesSettings = {

        ...request.settings,

        api: {

            ...request.settings.api,

            steamKey: ""

        }

    };

    // Validate before changing either file.

    if (!isApiServicesSettings(safeSettings)) {
        throw new Error(
            "API Services settings validation failed."
        );
    }

    // ---------------------------------------------------
    // PREPARE CREDENTIAL TRANSACTION
    // ---------------------------------------------------

    const credentialPath = getSteamCredentialPath();

    const previousCredential = fs.existsSync(credentialPath)
        ? fs.readFileSync(credentialPath)
        : null;

    const removalBackupPath =
        `${credentialPath}.${crypto.randomUUID()}.removal`;

    let credentialChanged = false;
    let credentialStagedForRemoval = false;

    try {

        // ------------------------------------------------
        // REPLACE CREDENTIAL
        // ------------------------------------------------

        if (replacementKey !== null) {

            credentialChanged = true;

            await saveProtectedSteamKey(replacementKey);

            const verifiedKey =
                await loadProtectedSteamKey();

            if (verifiedKey !== replacementKey) {

                throw new Error(
                    "Steam credential verification failed after saving."
                );

            }

        }

        // ------------------------------------------------
        // STAGE CREDENTIAL REMOVAL
        // ------------------------------------------------

        if (credential.action === "remove") {

            if (previousCredential !== null) {

                // Move the encrypted credential aside.
                // Do not delete it until JSON saving succeeds.

                fs.renameSync(
                    credentialPath,
                    removalBackupPath
                );

                credentialStagedForRemoval = true;

            }

        }

        // ------------------------------------------------
        // SAVE ORDINARY SETTINGS
        // ------------------------------------------------

        saveApiServicesToDisk(safeSettings);

    } catch (error) {

        // ------------------------------------------------
        // ROLLBACK CREDENTIAL REPLACEMENT
        // ------------------------------------------------

        if (credentialChanged) {

            try {

                if (previousCredential !== null) {

                    fs.writeFileSync(
                        credentialPath,
                        previousCredential
                    );

                } else if (fs.existsSync(credentialPath)) {

                    fs.unlinkSync(credentialPath);

                }

            } catch (rollbackError) {

                throw new Error(
                    "API Services saving failed and the previous " +
                    "Steam credential could not be restored.",
                    {
                        cause: {
                            saveError: error,
                            rollbackError
                        }
                    }
                );

            }

        }

        // ------------------------------------------------
        // ROLLBACK CREDENTIAL REMOVAL
        // ------------------------------------------------

        if (credentialStagedForRemoval) {

            try {

                fs.renameSync(
                    removalBackupPath,
                    credentialPath
                );

            } catch (rollbackError) {

                throw new Error(
                    "API Services saving failed and the removed " +
                    "Steam credential could not be restored. " +
                    "Manual recovery may be required.",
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

    // ---------------------------------------------------
    // FINALISE CREDENTIAL REMOVAL
    // ---------------------------------------------------

    if (credentialStagedForRemoval) {

        try {

            fs.unlinkSync(removalBackupPath);

        } catch {

            throw new Error(
                "API Services settings were saved, but the staged " +
                "Steam credential could not be deleted. " +
                "Manual cleanup is required."
            );

        }

    }

    // -------------------------------------------------------
    // INVALIDATE STEAM DATA AFTER CREDENTIAL CHANGES
    // -------------------------------------------------------

    if (
        replacementKey !== null ||
        credential.action === "remove"
    ) {

        notifySteamCredentialChanged();

    }

    // ---------------------------------------------------
    // APPLY MANAGER SETTINGS
    // ---------------------------------------------------

    managerSettingsChangedCallback?.(
        safeSettings.manager
    );

}



// -------------------------------------------------------
// STEAM CREDENTIAL RECOVERY INSPECTION
// -------------------------------------------------------

export interface SteamCredentialRecoveryStatus {

    recoveryRequired: boolean;

    reason: string | null;

    files: string[];

}


export function inspectSteamCredentialRecovery():
    SteamCredentialRecoveryStatus {

    const credentialPath = getSteamCredentialPath();

    const credentialDirectory =
        path.dirname(credentialPath);

    const credentialName =
        path.basename(credentialPath);

    const settingsPath = getStoragePath();

    const recoveryFiles: string[] = [];

    // ---------------------------------------------------
    // CHECK CREDENTIAL DIRECTORY
    // ---------------------------------------------------

    if (fs.existsSync(credentialDirectory)) {

        const files =
            fs.readdirSync(credentialDirectory);

        for (const file of files) {

            // Detect interrupted credential removal.

            if (
                file.startsWith(`${credentialName}.`) &&
                file.endsWith(".removal")
            ) {

                recoveryFiles.push(file);

            }

        }

    }

    // ---------------------------------------------------
    // CHECK MIGRATION BACKUP
    // ---------------------------------------------------

    const migrationBackup =
        `${settingsPath}.migration-backup`;

    if (fs.existsSync(migrationBackup)) {

        recoveryFiles.push(
            path.basename(migrationBackup)
        );

    }

    // ---------------------------------------------------
    // RETURN RECOVERY STATUS
    // ---------------------------------------------------

    if (recoveryFiles.length > 0) {

        return {

            recoveryRequired: true,

            reason:
                "An interrupted Steam credential operation " +
                "has been detected. Recovery must be completed " +
                "before API Services settings can be modified.",

            files: recoveryFiles

        };

    }

    return {

        recoveryRequired: false,

        reason: null,

        files: []

    };

}

// -------------------------------------------------------
// REQUIRE HEALTHY CREDENTIAL STORAGE
// -------------------------------------------------------

export function requireHealthySteamCredentialStorage():
    void {

    const recovery =
        inspectSteamCredentialRecovery();

    if (recovery.recoveryRequired) {

        throw new Error(
            recovery.reason ??
            "Steam credential recovery is required."
        );

    }

}
