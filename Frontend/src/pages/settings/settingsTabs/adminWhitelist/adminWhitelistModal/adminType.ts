export type AdminRole = "owner" | "moderator";

export interface AdminUser {
    id: string;
    steamID: string;
    username: string;
    role: AdminRole;
    reason: string;
}

export interface AdminSettings {
    entries: AdminUser[];
    revision: string;
}
