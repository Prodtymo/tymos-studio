// Shapes of the public review API, shared by the page and the notes board.
export type Stage = "mix" | "master";
export type Status = "mixing" | "mastering" | "finished";

export type ReviewNote = {
  id: string;
  time: number | null; // seconds, null = overall note
  body: string;
  createdAt: string;
  sent: boolean;
  round: number | null;
};

export type ReviewVersion = {
  number: number;
  stage: Stage;
  stageNumber: number; // Mix v1, v2... and Master v1... are counted separately
  note: string;
  size: number;
  createdAt: string;
  format: string;
  peaks: string | null;
  audioUrl: string;
  downloadUrl: string;
  notes: ReviewNote[];
};

export type Approval = { at: string; by: string; version: number } | null;

export type Review = {
  project: { artist: string; title: string; status: Status };
  approvals: { mix: Approval; master: Approval };
  revisions: { stage: Stage; used: number; included: number };
  stageApproved: boolean; // the stage of the newest version is signed off: notes and feedback are closed
  share: { url: string } | null;
  versions: ReviewVersion[];
};

export const versionLabel = (v: { stage: Stage; stageNumber: number }): string => `${v.stage === "master" ? "Master" : "Mix"} v${v.stageNumber}`;

export const formatClock = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
