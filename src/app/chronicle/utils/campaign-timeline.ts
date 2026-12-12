import type { Campaign } from '@guild/models/campaign.model';
import type { LocalizedText } from '@guild/models/language.model';
import type { Session } from '@guild/models/session.model';

export interface TimelineArc {
  readonly id: string;
  readonly title?: LocalizedText;
  readonly sessions: ReadonlyArray<Session>;
}

/** Source order within each session and session number across sessions are canonical. */
export function campaignTimeline(
  sessions: ReadonlyArray<Session>,
  campaign: Campaign | undefined,
): ReadonlyArray<TimelineArc> {
  const declared = new Map(
    (campaign?.timelineArcs ?? []).map(({ startsAtSessionId, title }) => [
      startsAtSessionId,
      title,
    ]),
  );
  const phases = new Set(
    (campaign?.narrativeMood?.phases ?? []).map(({ startsAtSessionId }) => startsAtSessionId),
  );
  const arcs: Array<{ id: string; title?: LocalizedText; sessions: Array<Session> }> = [];
  for (const session of [...sessions].sort((a, b) => a.sessionNumber - b.sessionNumber)) {
    const title = declared.get(session.id) ?? (phases.has(session.id) ? session.title : undefined);
    const opening = session.sessionNumber === 0;
    const last = arcs.at(-1);
    if (last === undefined || title !== undefined || opening || last.id === 'prologue') {
      arcs.push({ id: opening ? 'prologue' : 'arc:' + session.id, title, sessions: [session] });
    } else {
      last.sessions.push(session);
    }
  }
  return arcs;
}

/** Explicit editorial state wins. Unpublished boundaries never close an arc. */
export function arcCompleted(
  arc: TimelineArc,
  arcs: ReadonlyArray<TimelineArc>,
  campaign?: Campaign,
): boolean {
  const declared = campaign?.timelineArcs?.find(
    (item) => item.startsAtSessionId === arc.sessions[0]?.id,
  );
  return (
    declared?.completed ??
    (arc.id !== arcs.at(-1)?.id ||
      arc.sessions.some((session) => session.id === campaign?.epilogueSessionId))
  );
}
