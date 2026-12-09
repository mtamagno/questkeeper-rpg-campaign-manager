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

type NoteKind = 'suspect' | 'question';
interface Note {
  id: string;
  kind: NoteKind;
  text: string;
  sessionId: string;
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
            ['suspect', 'question'].includes(n.kind),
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
    this.data
      .maps()
      .flatMap((map) =>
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
    this.notes().filter((n) => this.allowed().has(n.sessionId)),
  );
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
