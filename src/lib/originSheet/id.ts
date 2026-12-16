// Ids for new origin sheets, e.g. os_1771044763888_q0umcm1.
export function generateOriginSheetId(): string {
  return `os_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
