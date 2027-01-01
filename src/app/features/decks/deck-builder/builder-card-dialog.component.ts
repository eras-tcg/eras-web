import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, inject } from '@angular/core';
import { DetailFrameComponent } from '@ui/surfaces/detail-frame/detail-frame.component';

export interface BuilderCardData {
  /** The picked card's detail, from the builder's own page (its copies and its buttons keep working live). */
  body: TemplateRef<unknown>;
}

/** Phones: the card picked in the deck or in the search, in a dialog, as the builder has no pane for it there. */
@Component({
  selector: 'eras-builder-card-dialog',
  imports: [DetailFrameComponent, NgTemplateOutlet],
  template: `
    <eras-detail-frame (closed)="ref.close()">
      <ng-container [ngTemplateOutlet]="data.body" />
    </eras-detail-frame>
  `,
  styles: `
    /* The column of buttons reaches the edge, under the close button */
    eras-detail-frame { --detail-frame-end: var(--space-4); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuilderCardDialogComponent {
  protected readonly data = inject<BuilderCardData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
}
