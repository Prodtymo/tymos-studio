import type { ProjectRow } from "./types.ts";

export type Stage = "mix" | "master";
export type Status = "mixing" | "mastering" | "finished";

export const STAGES: readonly Stage[] = ["mix", "master"];
export const STATUSES: readonly Status[] = ["mixing", "mastering", "finished"];

export const isStage = (value: unknown): value is Stage => value === "mix" || value === "master";
export const isStatus = (value: unknown): value is Status => value === "mixing" || value === "mastering" || value === "finished";

// "Mix v2", "Master v1": what both people see.
export const stageLabel = (stage: string, stageNumber: number): string => `${stage === "master" ? "Master" : "Mix"} v${stageNumber}`;

// The columns every project query needs, in one place.
export const PROJECT_COLUMNS =
  "id, slug, artist, artist_id, title, created_at, status, share_slug, mix_approved_at, mix_approved_by, mix_approved_version, master_approved_at, master_approved_by, master_approved_version";

export type Approval = { at: string; by: string; version: number };

export function approvalOf(p: ProjectRow, stage: Stage): Approval | null {
  const at = stage === "master" ? p.master_approved_at : p.mix_approved_at;
  if (!at) return null;
  return {
    at,
    by: (stage === "master" ? p.master_approved_by : p.mix_approved_by) ?? "",
    version: (stage === "master" ? p.master_approved_version : p.mix_approved_version) ?? 0,
  };
}

export const approvalsOf = (p: ProjectRow) => ({ mix: approvalOf(p, "mix"), master: approvalOf(p, "master") });

export const MAX_APPROVER_NAME = 80;
