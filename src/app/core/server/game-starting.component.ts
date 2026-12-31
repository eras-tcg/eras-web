import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { SpinnerComponent } from '@ui/primitives/spinner/spinner.component';
import { GameServerService } from './game-server.service';

/** Over the site while the rooms start (GameServerService) and the player waits for one. */
@Component({
  selector: 'eras-game-starting',
  imports: [SpinnerComponent, ButtonComponent],
  template: `
    <section class="panel" role="status">
      <eras-spinner size="lg" label="Preparando la sala" />
      <p class="title">Preparando la sala…</p>
      <p class="muted">
        Las salas se apagan cuando nadie juega. Tardan cerca de medio minuto en volver.
        @if (game.waited() > 0) {
          <br />Llevamos {{ game.waited() }} s.
        }
      </p>
      <button erasButton variant="secondary" type="button" data-while-busy (click)="game.cancel()">Cancelar</button>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 1100;
      display: grid;
      place-content: center;
      padding: var(--space-4);
      background: rgb(0 0 0 / 60%);
    }
    .panel {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      max-inline-size: 28rem;
      padding: var(--space-4);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      text-align: center;
    }
    .title { margin: 0; font-weight: 600; }
    .muted { margin: 0; color: var(--color-text-muted); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameStartingComponent {
  protected readonly game = inject(GameServerService);
}
