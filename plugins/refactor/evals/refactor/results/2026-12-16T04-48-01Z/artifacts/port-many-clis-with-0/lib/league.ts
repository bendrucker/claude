import { readFileSync } from "node:fs";

export interface Match {
  date: string;
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
}

export interface Row {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  diff: number;
  points: number;
}

export function loadResults(file: string): Match[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("date,"))
    .map((line) => {
      const [date, home, away, homeGoals, awayGoals] = line.split(",");
      return { date, home, away, homeGoals: Number(homeGoals), awayGoals: Number(awayGoals) };
    });
}

export function table(matches: Match[]): Row[] {
  const rows = new Map<string, Row>();
  const row = (team: string) => {
    if (!rows.has(team)) rows.set(team, { team, played: 0, won: 0, drawn: 0, lost: 0, diff: 0, points: 0 });
    return rows.get(team)!;
  };
  for (const m of matches) {
    const [h, a] = [row(m.home), row(m.away)];
    h.played++;
    a.played++;
    h.diff += m.homeGoals - m.awayGoals;
    a.diff += m.awayGoals - m.homeGoals;
    if (m.homeGoals > m.awayGoals) [h.won, a.lost, h.points] = [h.won + 1, a.lost + 1, h.points + 3];
    else if (m.homeGoals < m.awayGoals) [a.won, h.lost, a.points] = [a.won + 1, h.lost + 1, a.points + 3];
    else [h.drawn, a.drawn, h.points, a.points] = [h.drawn + 1, a.drawn + 1, h.points + 1, a.points + 1];
  }
  return [...rows.values()].toSorted((x, y) => y.points - x.points || y.diff - x.diff || x.team.localeCompare(y.team));
}
