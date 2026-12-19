export interface AdminUser {
    id: string;
    steamID: string;
    username: string;
}

export interface AdminSettings {
    entries: AdminUser[];
}