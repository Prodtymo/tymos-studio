// Every timed note gets its own colour, used for its dot on the waveform and its chip in the list.
// Colours follow the order the notes were written in, so adding a note never recolours older ones.
export const NOTE_COLORS = ["#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#38bdf8", "#fb923c", "#a3e635", "#f87171"];

export type Marker = { id: string; time: number; color: string; text: string };

type TimedNote = { id: string; time: number | null; body: string; createdAt: string };

export function colorMap(notes: TimedNote[]): Map<string, string> {
  const timed = notes.filter((n) => n.time !== null).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return new Map(timed.map((n, i) => [n.id, NOTE_COLORS[i % NOTE_COLORS.length]]));
}

export function noteMarkers(notes: TimedNote[]): Marker[] {
  const colors = colorMap(notes);
  return notes
    .filter((n) => n.time !== null)
    .map((n) => ({ id: n.id, time: n.time as number, color: colors.get(n.id) ?? NOTE_COLORS[0], text: n.body }));
}
