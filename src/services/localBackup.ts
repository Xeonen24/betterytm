export const BACKUP_FORMAT_ID = "betterytm-local-backup";
export const BACKUP_SCHEMA_VERSION = 1;

export const BACKUP_STORAGE_KEYS: string[] = [
  "betterytm.theme",
  "betterytm.settings",
  "betterytm.viewMode",
  "betterytm.audioFx",
  "betterytm.customHotkeys",
  "betterytm.listeningStats",
  "betterytm.lyricsOverlay",
  "betterytm.pinnedPlaylists",
];

export interface LocalBackupFile {
  format: string;
  version: number;
  exportedAt: string;
  entries: Record<string, string>;
}

export interface BackupImportResult {
  restoredCount: number;
  restoredKeys: string[];
  exportedAt: string | null;
}

export interface BackupValidationError {
  message: string;
}

export interface ParsedBackupResult {
  backup: LocalBackupFile | null;
  error: BackupValidationError | null;
}

export interface RestoreBackupOutcome {
  result: BackupImportResult | null;
  error: BackupValidationError | null;
}

export function createLocalBackupPayload(storage: Storage = window.localStorage): LocalBackupFile {
  const entries: Record<string, string> = {};
  for (const key of BACKUP_STORAGE_KEYS) {
    const value = storage.getItem(key);
    if (value !== null) {
      entries[key] = value;
    }
  }
  return {
    format: BACKUP_FORMAT_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

export function serializeLocalBackup(storage: Storage = window.localStorage): string {
  return JSON.stringify(createLocalBackupPayload(storage), null, 2);
}

export function buildBackupFileName(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `betterytm-backup-${year}-${month}-${day}.json`;
}

export function parseLocalBackup(rawText: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (_error) {
    return { backup: null, error: { message: "File is not valid JSON." } };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { backup: null, error: { message: "Backup file must be a JSON object." } };
  }

  const record = parsed as Partial<Record<keyof LocalBackupFile, unknown>>;
  if (record.format !== BACKUP_FORMAT_ID) {
    return { backup: null, error: { message: "Not a BetterYTM backup file." } };
  }
  if (typeof record.version !== "number" || record.version < 1 || record.version > BACKUP_SCHEMA_VERSION) {
    return { backup: null, error: { message: "Unsupported backup file version." } };
  }
  if (typeof record.entries !== "object" || record.entries === null || Array.isArray(record.entries)) {
    return { backup: null, error: { message: "Backup file is missing its entries section." } };
  }

  const allowedKeys = new Set<string>(BACKUP_STORAGE_KEYS);
  const validatedEntries: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.entries as Record<string, unknown>)) {
    if (!allowedKeys.has(key)) continue;
    if (typeof value !== "string") {
      return { backup: null, error: { message: `Invalid value stored for "${key}".` } };
    }
    validatedEntries[key] = value;
  }

  const exportedAt = typeof record.exportedAt === "string" ? record.exportedAt : "";
  return {
    backup: {
      format: BACKUP_FORMAT_ID,
      version: record.version,
      exportedAt,
      entries: validatedEntries,
    },
    error: null,
  };
}

export function restoreLocalBackup(
  rawText: string,
  storage: Storage = window.localStorage
): RestoreBackupOutcome {
  const { backup, error } = parseLocalBackup(rawText);
  if (!backup || error) {
    return { result: null, error };
  }

  const restoredKeys = Object.keys(backup.entries);
  if (restoredKeys.length === 0) {
    return { result: null, error: { message: "Backup file contains no BetterYTM data." } };
  }

  // Validate JSON-backed entries before overwriting current storage
  for (const key of restoredKeys) {
    if (key === "betterytm.theme" || key === "betterytm.viewMode") continue;
    try {
      JSON.parse(backup.entries[key]);
    } catch (_error) {
      return { result: null, error: { message: `Corrupted data inside "${key}".` } };
    }
  }

  for (const key of restoredKeys) {
    storage.setItem(key, backup.entries[key]);
  }

  return {
    result: {
      restoredCount: restoredKeys.length,
      restoredKeys,
      exportedAt: backup.exportedAt || null,
    },
    error: null,
  };
}

export function downloadLocalBackupFile(): string {
  const fileName = buildBackupFileName();
  const payload = serializeLocalBackup();
  const blob = new Blob([payload], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return fileName;
}
