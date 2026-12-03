import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { JourneyMemoryService } from '@guild/services/journeyMemory.service';
import { UiTextService } from '@guild/services/uiText.service';

@Component({
  selector: 'app-reading-list',
  imports: [RouterLink],
  templateUrl: './reading-list.component.html',
  styleUrl: './reading-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReadingListComponent {
  readonly journey = inject(JourneyMemoryService);
  readonly uiText = inject(UiTextService);
  readonly router = inject(Router);

  destinationDetail(url: string): string {
    const route = this.router.parseUrl(url);
    const event = route.queryParamMap.get('event');
    if (event) return this.uiText.text('readingList.event', { number: event });
    if (route.queryParamMap.has('session')) return this.uiText.text('readingList.timelineSession');
    const discovery = route.fragment?.match(/^discovery-(\d+)$/);
    return discovery
      ? this.uiText.text('readingList.mapDiscovery', { number: Number(discovery[1]) + 1 })
      : '';
  }
}
