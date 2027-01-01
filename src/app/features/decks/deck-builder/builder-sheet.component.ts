import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, inject } from '@angular/core';
import { SheetComponent } from '@ui/surfaces/sheet/sheet.component';

export interface BuilderSheetData {
  title: string;
  /** What it holds, from the builder's own page (its options keep working live). */
  body: TemplateRef<unknown>;
}

/** Phones: a part of the builder (the quick filters, the metrics) in a sheet from the bottom, off the cards' room. */
@Component({
  selector: 'eras-builder-sheet',
  imports: [SheetComponent, NgTemplateOutlet],
  template: `
    <eras-sheet [title]="data.title" (closed)="ref.close()">
      <div class="body"><ng-container [ngTemplateOutlet]="data.body" /></div>
    </eras-sheet>
  `,
  styles: `
    /* Almost the whole width: there is no table to keep in sight around it */
    :host eras-sheet { --sheet-width: 94vw; --sheet-max-block-size: 82vh; }
    /* Side by side as they fit: a phone in landscape is wide and low */
    .body { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr)); gap: var(--space-2) var(--space-4); align-items: end; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuilderSheetComponent {
  protected readonly data = inject<BuilderSheetData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
}
