export interface Issue { id: number; title: string; updatedAt: Date; assignee?: string }

export interface State { issues: Issue[]; fetchedAt: Date }

export function snapshot(state: State): State {
  return JSON.parse(JSON.stringify(state));
}

export function age(state: State, now: Date): number {
  return now.getTime() - new Date(state.fetchedAt).getTime();
}
