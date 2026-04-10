import { cartClinicReportSchema, type CartClinicReport } from "./schemas";

/** Bumped when report shape is incompatible (e.g. multi-pillar v2). */
export const CARTCLINIC_REPORT_STORAGE_KEY = "cartclinic:lastAudit:v2";
/** Prior audit in this tab (for same-session deltas). */
export const CARTCLINIC_PREVIOUS_REPORT_KEY = "cartclinic:previousAudit:v2";
const LEGACY_REPORT_STORAGE_KEY = "storescore:lastAudit";

export function persistReportClient(report: CartClinicReport): void {
  if (typeof window === "undefined") return;
  try {
    const existingRaw = window.sessionStorage.getItem(CARTCLINIC_REPORT_STORAGE_KEY);
    if (existingRaw) {
      const prev = cartClinicReportSchema.safeParse(JSON.parse(existingRaw));
      if (prev.success) {
        window.sessionStorage.setItem(CARTCLINIC_PREVIOUS_REPORT_KEY, existingRaw);
      }
    }
    window.sessionStorage.setItem(
      CARTCLINIC_REPORT_STORAGE_KEY,
      JSON.stringify(report),
    );
  } catch {
    /* quota / private mode */
  }
}

export function loadReportClient(): CartClinicReport | null {
  if (typeof window === "undefined") return null;
  const raw =
    window.sessionStorage.getItem(CARTCLINIC_REPORT_STORAGE_KEY) ??
    window.sessionStorage.getItem(LEGACY_REPORT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const res = cartClinicReportSchema.safeParse(parsed);
    if (!res.success) return null;
    if (!window.sessionStorage.getItem(CARTCLINIC_REPORT_STORAGE_KEY)) {
      persistReportClient(res.data);
      window.sessionStorage.removeItem(LEGACY_REPORT_STORAGE_KEY);
    }
    return res.data;
  } catch {
    return null;
  }
}

export function loadPreviousReportClient(): CartClinicReport | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(CARTCLINIC_PREVIOUS_REPORT_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const res = cartClinicReportSchema.safeParse(parsed);
    return res.success ? res.data : null;
  } catch {
    return null;
  }
}
