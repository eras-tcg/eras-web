import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';
import { ModalComponent } from '@ui/surfaces/modal/modal.component';
import { AndroidGuideComponent } from './download/android-guide.component';

/** "Descargar la app para Android": the APK from the site (not in Google Play) and how to install it. */
@Component({
  selector: 'eras-android-app-dialog',
  imports: [ModalComponent, ButtonComponent, IconComponent, AndroidGuideComponent],
  template: `
    <eras-modal title="App de ERAS para Android" (closed)="ref.close()">
      <eras-android-guide />
      <ng-container modal-footer>
        <button erasButton variant="secondary" type="button" (click)="ref.close()">Cerrar</button>
        <a erasButton [href]="apk" download="ERAS.apk" (click)="ref.close()"><eras-icon name="download" /> Descargar</a>
      </ng-container>
    </eras-modal>
  `,
  styles: `
    eras-icon { display: inline-block; inline-size: 1rem; block-size: 1rem; vertical-align: -0.15em; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AndroidAppDialogComponent {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly apk = inject<string>(DIALOG_DATA);
}
