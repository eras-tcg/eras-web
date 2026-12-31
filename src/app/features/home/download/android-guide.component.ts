import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The Android app: what it gives and how to install the APK (beside its "Descargar"). */
@Component({
  selector: 'eras-android-guide',
  template: `
    <p class="lead">
      La app se abre siempre en horizontal y a pantalla completa, juega contra el bot sin conexión y se actualiza sola.
      No está en Google Play: se descarga de esta página.
    </p>
    <ol class="steps">
      <li>Toca <strong>Descargar</strong> y abre el archivo <strong>ERAS.apk</strong> cuando termine.</li>
      <li>
        La primera vez Android pide permiso para <strong>instalar apps de origen desconocido</strong> desde el navegador:
        actívalo y vuelve atrás.
      </li>
      <li>
        En Xiaomi (MIUI/HyperOS) puede aparecer un aviso de seguridad o un análisis: elige <strong>Instalar de todos modos</strong>.
      </li>
      <li>Abre ERAS desde su ícono. Inicia sesión una vez con internet; después juegas sin conexión.</li>
    </ol>
    <p class="note">Si ya usas ERAS instalada desde el navegador, puedes quitarla: la app la reemplaza.</p>
  `,
  styleUrl: './guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AndroidGuideComponent {}
