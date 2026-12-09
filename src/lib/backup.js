import { todayStr } from "./format.js";

export function downloadFile(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function buildBackupJSON({ entries, debts, accounts, settings }) {
  return JSON.stringify(
    { exported_at: new Date().toISOString(), entries, debts, accounts: accounts || [], settings },
    null,
    2
  );
}

export function exportBackup(data) {
  downloadFile(`paisa-backup-${todayStr()}.json`, buildBackupJSON(data), "application/json");
}

// nudge when there's meaningful data and no backup in the last 30 days
export function backupOverdue(settings, entryCount, today) {
  if (entryCount < 10) return false;
  const last = settings.lastBackupAt;
  if (!last) return true;
  return (new Date(today + "T00:00:00") - new Date(last)) / 86400000 > 30;
}
