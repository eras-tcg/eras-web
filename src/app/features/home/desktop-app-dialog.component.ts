import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { WindowsGuideComponent } from './download/windows-guide.component';

/** "Descargar ERAS" on Windows: the installer from the site (not in the Microsoft Store) and how to install it. */
@Component({
  selector: 'eras-desktop-app-dialog',
  imports: [ModalComponent, ButtonComponent, IconComponent, WindowsGuideComponent],
  template: `
    <eras-modal title="ERAS para Windows" (closed)="ref.close()">
      <eras-windows-guide />
      <ng-container modal-footer>
        <button erasButton variant="secondary" type="button" (click)="ref.close()">Cerrar</button>
        <a erasButton [href]="exe" download="ERAS-Setup.exe" (click)="ref.close()"><eras-icon name="download" /> Descargar</a>
      </ng-container>
    </eras-modal>
  `,
  styles: `
    eras-icon { display: inline-block; inline-size: 1rem; block-size: 1rem; vertical-align: -0.15em; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DesktopAppDialogComponent {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly exe = inject<string>(DIALOG_DATA);
}
