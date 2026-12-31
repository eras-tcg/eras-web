import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The Windows app: what it gives and how to install it (beside its "Descargar"). */
@Component({
  selector: 'eras-windows-guide',
  template: `
    <p class="lead">
      ERAS en su propia ventana, con acceso directo en el escritorio: juega contra el bot sin conexión y se actualiza sola.
      No está en la Microsoft Store: se descarga de esta página.
    </p>
    <ol class="steps">
      <li>Toca <strong>Descargar</strong> y abre el archivo <strong>ERAS-Setup.exe</strong> cuando termine.</li>
      <li>
        Windows puede avisar que el programa no es reconocido: elige <strong>Más información</strong> y luego
        <strong>Ejecutar de todas formas</strong>.
      </li>
      <li>Se instala sola y abre ERAS. Inicia sesión una vez con internet; después juegas sin conexión.</li>
    </ol>
  `,
  styleUrl: './guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WindowsGuideComponent {}
