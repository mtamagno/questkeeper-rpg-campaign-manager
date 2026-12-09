import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { BilingualTextPipe } from '@guild/components/bilingual-text/bilingual-text.pipe';
import { LanguageToggleComponent } from '@guild/components/language-toggle/language-toggle.component';
import { CampaignService } from '@guild/services/campaign.service';
import { DataService } from '@guild/services/data.service';
import { UiTextService } from '@guild/services/uiText.service';

type NoteKind = 'suspect' | 'question' | 'theory';
type TheoryStatus = 'open' | 'supported' | 'dismissed';
const statuses: TheoryStatus[] = ['open', 'supported', 'dismissed'];
interface Note {
  id: string;
  kind: NoteKind;
  text: string;
  sessionId: string;
  evidenceId?: string;
  relatedId?: string;
  updates?: { sessionId: string; status: TheoryStatus }[];
}
const key = (id: string) => 'questkeeper:clue-board:v1:' + id;
function readNotes(id: string): Note[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key(id)) ?? '[]');
    return Array.isArray(rows)
      ? rows.filter(
          (n): n is Note =>
            n &&
            typeof n.id === 'string' &&
            typeof n.text === 'string' &&
            typeof n.sessionId === 'string' &&
            ['suspect', 'question', 'theory'].includes(n.kind) &&
            (n.kind !== 'theory' ||
              (typeof n.evidenceId === 'string' &&
                (n.relatedId === undefined || typeof n.relatedId === 'string') &&
                Array.isArray(n.updates) &&
                n.updates.every(
                  (u: Partial<{ sessionId: string; status: TheoryStatus }> | null) =>
                    u && typeof u.sessionId === 'string' && u.status && statuses.includes(u.status),
                ))),
        )
      : [];
  } catch {
    return [];
  }
}
@Component({
  selector: 'app-clue-board',
  imports: [RouterLink, BilingualTextPipe, LanguageToggleComponent],
  templateUrl: './clue-board.component.html',
  styleUrl: './clue-board.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClueBoardComponent {
  readonly data = inject(DataService);
  readonly ui = inject(UiTextService);
  readonly campaign = inject(CampaignService).activeCampaignId;
  readonly sessions = computed(() =>
    this.data.isCurrentCampaignLoaded()
      ? [...this.data.sessions()].sort((a, b) => a.sessionNumber - b.sessionNumber)
      : [],
  );
  readonly cutoff = linkedSignal(() => this.sessions()[0]?.id ?? '');
  readonly allowed = computed(() => {
    const sessions = this.sessions(),
      index = sessions.findIndex((s) => s.id === this.cutoff());
    return new Set(sessions.slice(0, index + 1).map((s) => s.id));
  });
  readonly evidence = computed(() =>
    this.data.maps().flatMap((map) =>
      map.discoveries.flatMap((item, index) =>
        this.allowed().has(item.sessionId)
          ? [
              {
                map,
                item,
                index,
                id: JSON.stringify([
                  map.id,
                  item.sessionId,
                  Object.entries(item.title).sort(([a], [b]) => a.localeCompare(b)),
                ]),
              },
            ]
          : [],
      ),
    ),
  );
  readonly notes = linkedSignal(() => {
    const id = this.campaign();
    return id ? readNotes(id) : [];
  });
  readonly visibleNotes = computed(() =>
    this.notes().filter((n) => n.kind !== 'theory' && this.allowed().has(n.sessionId)),
  );
  readonly statuses = statuses;
  readonly theories = computed(() => {
    const evidence = new Map(this.evidence().map((e) => [e.id, e]));
    const notes = new Map(this.visibleNotes().map((n) => [n.id, n]));
    const order = new Map(this.sessions().map((s, i) => [s.id, i]));
    return this.notes().flatMap((n) => {
      if (n.kind !== 'theory' || !this.allowed().has(n.sessionId)) return [];
      const source = evidence.get(n.evidenceId ?? '');
      const related = notes.get(n.relatedId ?? '');
      const history = (n.updates ?? [])
        .filter((u) => this.allowed().has(u.sessionId))
        .sort((a, b) => order.get(a.sessionId)! - order.get(b.sessionId)!);
      return [
        {
          n,
          source,
          related,
          status: history.at(-1)?.status ?? 'open',
          history: history.map((u) => ({
            status: u.status,
            number: this.sessions()[order.get(u.sessionId)!].sessionNumber,
          })),
        },
      ];
    });
  });
  addTheory(text: string, evidenceId: string, relatedId: string): boolean {
    if (
      !text.trim() ||
      text.trim().length > 500 ||
      !this.evidence().some((e) => e.id === evidenceId) ||
      (relatedId && !this.visibleNotes().some((n) => n.id === relatedId))
    )
      return false;
    this.save([
      ...this.notes(),
      {
        id: crypto.randomUUID(),
        kind: 'theory',
        text: text.trim(),
        sessionId: this.cutoff(),
        evidenceId,
        relatedId,
        updates: [{ sessionId: this.cutoff(), status: 'open' }],
      },
    ]);
    return true;
  }
  setStatus(id: string, value: string) {
    const status = statuses.find((s) => s === value);
    if (!status || !this.theories().some((t) => t.n.id === id)) return;
    this.save(
      this.notes().map((n) =>
        n.id === id
          ? {
              ...n,
              updates: [
                ...(n.updates ?? []).filter((u) => u.sessionId !== this.cutoff()),
                { sessionId: this.cutoff(), status },
              ],
            }
          : n,
      ),
    );
  }
  readonly storageError = signal(false);
  add(kind: string, text: string): boolean {
    if (
      !['suspect', 'question'].includes(kind) ||
      !text.trim() ||
      text.trim().length > 500 ||
      !this.allowed().has(this.cutoff())
    )
      return false;
    this.save([
      ...this.notes(),
      {
        id: crypto.randomUUID(),
        sessionId: this.cutoff(),
        kind: kind as NoteKind,
        text: text.trim(),
      },
    ]);
    return true;
  }
  remove(id: string) {
    this.save(this.notes().filter((n) => n.id !== id));
  }
  private save(notes: Note[]) {
    const id = this.campaign();
    if (!id) return;
    this.notes.set(notes);
    try {
      localStorage.setItem(key(id), JSON.stringify(notes));
      this.storageError.set(false);
    } catch {
      this.storageError.set(true);
    }
  }
}
