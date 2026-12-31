import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '@ui/primitives/icon/icon.component';

/** How the page is installed: the browser's prompt, iPhone and iPad, Android's browser menu, or a computer's by hand. */
export type InstallGuide = 'prompt' | 'ios' | 'android' | 'manual';

/** ERAS installed from the browser (the PWA): what it gives and the steps. */
@Component({
  selector: 'eras-install-guide',
  imports: [IconComponent],
  template: `
    <p class="lead">
      ERAS como aplicación: con su propio ícono, en su propia ventana y a pantalla completa, sin la barra del navegador.
      Se actualiza sola y, una vez descargado, juegas contra el bot sin conexión.
    </p>
    <ol class="steps">
      @switch (kind()) {
        @case ('prompt') {
          <li>Toca <strong>Instalar</strong>.</li>
          <li>El navegador pide confirmarlo: elige <strong>Instalar</strong> en su ventana.</li>
          <li>ERAS se abre en su propia ventana y queda con su ícono en el escritorio o el menú de inicio.</li>
        }
        @case ('android') {
          <li>Toca el menú <strong>⋮</strong> del navegador, arriba a la derecha.</li>
          <li>Elige <strong>Instalar app</strong> (en algunos teléfonos, <strong>Agregar a pantalla principal</strong>).</li>
          <li>Abre ERAS desde su ícono.</li>
        }
        @case ('manual') {
          <li>Abre esta página en <strong>Chrome</strong>, <strong>Edge</strong> o, en una Mac, <strong>Safari</strong>.</li>
          <li>
            En Chrome o Edge, elige <strong>Instalar</strong> en la barra de direcciones o en el menú del navegador. En Safari, abre el
            menú <strong>Archivo</strong> y elige <strong>Agregar al Dock</strong>.
          </li>
          <li>Abre ERAS desde su ícono.</li>
        }
        @default {
          <li>En Safari, toca <strong>Compartir</strong> <eras-icon name="share" /> (en algunas versiones está dentro del menú <strong>•••</strong>).</li>
          <li>Elige <strong>Agregar a inicio</strong> <eras-icon name="square-plus" />.</li>
          <li>Abre ERAS desde su ícono.</li>
        }
      }
    </ol>
  `,
  styleUrl: './guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallGuideComponent {
  readonly kind = input.required<InstallGuide>();
}
