/**
 * Topup supplier credentials. ENV (Render Environment) always wins; otherwise the value saved in
 * Admin -> Services is used. Values are secrets: never log them or return them over HTTP.
 */
import { getSettings } from "./store.js";

const clean = (v) => String(v ?? "").replace(/[\s\u200b\ufeff]+/g, "").replace(/^["'`]+|["'`]+$/g, "");

/** @param {string[]} envNames  @param {string} settingKey */
export function cred(envNames, settingKey) {
  for (const n of envNames) {
    const v = clean(process.env[n]);
    if (v) return v;
  }
  try {
    return clean(getSettings()?.[settingKey]);
  } catch {
    return "";
  }
}

export function credSource(envNames, settingKey) {
  for (const n of envNames) if (clean(process.env[n])) return "env";
  try {
    if (clean(getSettings()?.[settingKey])) return "admin";
  } catch {}
  return "none";
}

/** Settings keys managed from Admin -> Services (secret = masked in responses, scrubbed from backups). */
export const TOPUP_SECRET_FIELDS = ["khmerTopupApiKey", "foxApiKey", "foxApiSecret", "bay2gameApiKey"];
export const TOPUP_PLAIN_FIELDS = ["foxUid"];
