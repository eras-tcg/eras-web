import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { InstallPrompt } from '@core/pwa/install-prompt';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { InstallGuideComponent } from './download/install-guide.component';

/**
 * "Descargar ERAS" as the installed page: what it gives, then how. Where the browser can install it (`prompt`: Chrome,
 * Edge), "Instalar" asks it (the browser confirms with its own small window); on iPhone and iPad (Safari has no prompt)
 * and on Android when the browser has not offered it, the steps by hand.
 */
@Component({
  selector: 'eras-install-app-dialog',
  imports: [ModalComponent, ButtonComponent, IconComponent, InstallGuideComponent],
  template: `
    <eras-modal title="Descargar ERAS" (closed)="ref.close()">
      <eras-install-guide [kind]="platform" />
      <ng-container modal-footer>
        @if (platform === 'prompt') {
          <button erasButton variant="secondary" type="button" (click)="ref.close()">Cerrar</button>
          <button erasButton type="button" [loading]="busy()" (click)="install()"><eras-icon name="download" /> Instalar</button>
        } @else {
          <button erasButton type="button" (click)="ref.close()">Entendido</button>
        }
      </ng-container>
    </eras-modal>
  `,
  styles: `
    eras-icon { display: inline-block; inline-size: 1rem; block-size: 1rem; vertical-align: -0.15em; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallAppDialogComponent {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly platform = inject<'prompt' | 'ios' | 'android' | null>(DIALOG_DATA, { optional: true }) ?? 'ios';
  private readonly installer = inject(InstallPrompt);
  protected readonly busy = signal(false);

  /** The browser's own confirmation; installed (or dismissed), this window closes. */
  protected async install(): Promise<void> {
    this.busy.set(true);
    try {
      await this.installer.install();
    } finally {
      this.busy.set(false);
      this.ref.close();
    }
  }
}
