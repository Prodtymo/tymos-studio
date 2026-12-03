// Shapes of the public review API, shared by the page and the notes board.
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
  note: string;
  size: number;
  createdAt: string;
  format: string;
  peaks: string | null;
  audioUrl: string;
  downloadUrl: string;
  notes: ReviewNote[];
};

export type Review = {
  project: { artist: string; title: string };
  revisions: { used: number; included: number };
  versions: ReviewVersion[];
};

export const formatClock = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
