import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  effect,
  HostListener,
  inject,
  input,
  signal,
} from '@angular/core';
import { UiTextService } from '@guild/services/uiText.service';

const modes = ['anonymous', 'owner', 'gm', 'editor', 'player', 'viewer', 'inactive'] as const;
type Mode = (typeof modes)[number];
@Component({
  selector: 'app-campaign-entry',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<details>
    <summary>{{ ui.text('campaignEntry.heading') }}</summary>
    <p role="status">{{ ui.text('campaignEntry.' + mode()) }}</p>
    @if (manage()) {
      <a [href]="manage()">{{ ui.text('campaignEntry.manage') }}</a>
    }
    @if (mode() === 'offline') {
      <button type="button" (click)="refresh()">{{ ui.text('campaignEntry.retry') }}</button>
    }
  </details>`,
})
export class CampaignEntryComponent {
  readonly campaignId = input.required<string>();
  readonly ui = inject(UiTextService);
  private readonly doc = inject(DOCUMENT);
  private readonly tick = signal(0);
  readonly mode = signal<Mode | 'loading' | 'offline'>('loading');
  readonly manage = signal('');
  @HostListener('window:focus') @HostListener('window:online') refresh() {
    this.tick.update((n) => n + 1);
  }
  constructor() {
    effect((onCleanup) => {
      const id = this.campaignId();
      this.tick();
      this.manage.set('');
      this.mode.set('loading');
      const controller = new AbortController();
      const endpoint = new URL('api/campaign-entry/' + encodeURIComponent(id), this.doc.baseURI);
      let expiry: ReturnType<typeof setTimeout> | undefined;
      const refreshTimer = setInterval(() => this.refresh(), 60000);
      onCleanup(() => {
        controller.abort();
        clearTimeout(expiry);
        clearInterval(refreshTimer);
      });
      fetch(endpoint, {
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw Error();
          const entry = await response.json();
          if (entry.campaignId !== id || !modes.includes(entry.mode)) throw Error();
          if (controller.signal.aborted) return;
          if (entry.expiresAt) {
            const ttl = Date.parse(entry.expiresAt) - Date.now();
            if (!Number.isFinite(ttl) || ttl <= 0) {
              this.mode.set('inactive');
              return;
            }
            if (ttl < 60000) expiry = setTimeout(() => this.refresh(), ttl);
          }
          this.mode.set(entry.mode);
          if (
            ['owner', 'gm', 'editor'].includes(entry.mode) &&
            typeof entry.managePath === 'string'
          ) {
            const url = new URL(entry.managePath, this.doc.baseURI);
            if (url.origin === endpoint.origin && ['https:', 'http:'].includes(url.protocol))
              this.manage.set(url.href);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            this.manage.set('');
            this.mode.set('offline');
          }
        });
    });
  }
}
