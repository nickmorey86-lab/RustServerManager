export interface WhitelistUser {
    id: string;
    steamID: string;
    username: string;
}

export interface WhitelistSettings {
    enable: boolean;
    kickReason: string;
    entries: WhitelistUser[];
}