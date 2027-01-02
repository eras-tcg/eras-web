import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ServerAccess, isServerRequest } from '@core/server/server-access';
import { ServerWarmupService } from '@core/server/server-warmup.service';
import { AppStart } from '@core/start/app-start';
import { VersionTagComponent } from '@core/version/version-tag.component';
import { EditionsStore } from '@data/editions/editions.store';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { StartFlow, StartStep } from './start-flow';
import { startProgress } from './start-rules';

const STEP_LABEL: Record<StartStep, string> = {
  update: 'Buscando actualizaciones…',
  server: 'Encendiendo el servidor…',
  account: 'Revisando tu cuenta…',
  cards: 'Poniendo al día las cartas…',
};

/**
 * What the installed app opens with (AppStart): the artwork, "Jugar" (or "Iniciar sesión") and, under it, "Jugar sin
 * conexión". Nothing is asked to the server until one is tapped; then a single bar tells how it goes, on this screen.
 */
@Component({
  selector: 'eras-start-page',
  imports: [AlertComponent, ButtonComponent, VersionTagComponent],
  templateUrl: './start.page.html',
  styleUrl: './start.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StartPage {
  protected readonly flow = inject(StartFlow);
  private readonly warmup = inject(ServerWarmupService);
  private readonly access = inject(ServerAccess);
  private readonly editions = inject(EditionsStore);

  protected readonly state = this.flow.state;
  protected readonly mainLabel = this.flow.signedIn() ? 'Jugar' : 'Iniciar sesión';
  /** An edition's cover kept on the device (never one the server would have to give). */
  protected readonly art = signal<string | null>(null);

  protected readonly step = computed(() => {
    const state = this.state();
    return state.kind === 'working' ? state.step : null;
  });
  protected readonly label = computed(() => {
    const step = this.step();
    return step && STEP_LABEL[step];
  });
  protected readonly progress = computed(() => {
    const step = this.step();
    return step ? startProgress(step, this.warmup.waited()) : 0;
  });
  /** Only while it really has to start: an awake server answers at once. */
  protected readonly waking = computed(() => this.step() === 'server' && this.warmup.state() === 'waking');

  constructor() {
    if (!this.access.allowed()) void this.editions.load();
    effect(() => {
      const covers = this.editions.editions().flatMap((e) => (e.editionImage && !isServerRequest(e.editionImage) ? [e.editionImage] : []));
      untracked(() => {
        if (!this.art() && covers.length) this.art.set(covers[Math.floor(Math.random() * covers.length)]);
      });
    });
    // Reloaded with a new version in the middle of "Jugar": it goes on
    if (inject(AppStart).takeResume()) void this.flow.play();
  }
}
