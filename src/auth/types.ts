import { proto, type AuthenticationState, type SignalDataTypeMap } from "@whiskeysockets/baileys";

/** One account's live auth state, as Baileys needs it, plus how to persist and (optionally) erase it. */
export type AuthStateHandle = {
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
  /** Deletes the stored state, for unlinking. Backends that cannot erase leave it out. */
  clear?: () => Promise<void>;
};

/** Supplies auth state for an account. Pass one to connectWhatsApp, pairWhatsApp or diagnoseWhatsApp to bring your own store. */
export type AuthStateFactory = (accountId: string) => Promise<AuthStateHandle>;

/**
 * Turns a key read back from storage into what Baileys expects. An app-state sync key saved from a protobuf
 * message is serialised by its toJSON, which writes keyData as base64 text; handed back as text, every
 * app-state sync after a restart fails with "decryption failed". fromObject restores the bytes.
 */
export function reviveKey<T extends keyof SignalDataTypeMap>(type: T, value: unknown): SignalDataTypeMap[T] {
  return (
    type === "app-state-sync-key" ? proto.Message.AppStateSyncKeyData.fromObject(value as Record<string, unknown>) : value
  ) as SignalDataTypeMap[T];
}
