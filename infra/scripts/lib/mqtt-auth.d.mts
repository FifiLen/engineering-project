/** Typy `mqtt-auth.mjs` dla testu zgodności w `packages/shared`. */
export declare const FIXED_ACCOUNTS: string[];
export declare function mqttPassword(secret: string, username: string): string;
export declare function scooterUsername(number: number): string;
export declare function passwdLine(username: string, password: string): string;
export declare const ACL: string;
