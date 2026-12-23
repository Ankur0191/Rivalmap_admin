export type Member = { id: string; name: string; role: string };
export type Visit = {
  member_id: string; session_id: string; visit_id: string; screen: string;
  started_at: string; last_at: string; active_ms: number; actions: Record<string, number>;
};

export function duration(ms: number) {
  if (!ms) return "0s";
  const seconds = Math.round(ms / 1000);
  if (!seconds) return "<1s";
  return [seconds >= 3600 ? Math.floor(seconds / 3600) + "h" : "",
    seconds >= 60 ? Math.floor(seconds / 60) % 60 + "m" : "", seconds % 60 + "s"].filter(Boolean).join(" ");
}

export function summarize(visits: Visit[]) {
  const actions = new Map<string, number>();
  const screens = new Map<string, number>();
  let ms = 0;
  let interactions = 0;
  let last = "";
  for (const visit of visits) {
    ms += visit.active_ms;
    screens.set(visit.screen, (screens.get(visit.screen) || 0) + visit.active_ms);
    if (visit.last_at > last) last = visit.last_at;
    for (const [label, count] of Object.entries(visit.actions)) {
      actions.set(label, (actions.get(label) || 0) + count);
      interactions += count;
    }
  }
  return { ms, interactions, last, visits: visits.length,
    actions: [...actions].sort((a,b) => b[1]-a[1]),
    screens: [...screens].sort((a,b) => b[1]-a[1]) };
}

// Each ordered step must occur within the same member and app session.
export function funnel(visits: Visit[], steps: string[]) {
  const progress = new Map<string, number>();
  const totals = steps.map(() => 0);
  for (const visit of [...visits].sort((a,b) => Date.parse(a.started_at)-Date.parse(b.started_at))) {
    const key = visit.member_id + ":" + visit.session_id;
    const index = progress.get(key) ?? 0;
    const screen = visit.screen.startsWith("Competitor · ") ? "Competitors detail" : visit.screen;
    if (screen === steps[index]) {
      totals[index]++;
      progress.set(key, index+1);
    }
  }
  return totals;
}
