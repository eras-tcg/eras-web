import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PASSWORD_MIN_LENGTH } from '@core/auth/password-rules';
import { Router, RouterLink } from '@angular/router';
import { detectAppMode } from '@core/pwa/app-mode';
import { OnlineStatus } from '@core/server/online-status';
import { AuthService } from '@core/auth/auth.service';
import { VersionTagComponent } from '@core/version/version-tag.component';
import { apiErrorMessage } from '@core/http/api-error';
import { AlertComponent } from '@ui/feedback/alert/alert.component';
import { FormFieldComponent } from '@ui/forms/form-field/form-field.component';
import { AuthLayoutComponent } from '@ui/layout/auth-layout/auth-layout.component';
import { StackComponent } from '@ui/layout/stack/stack.component';
import { ButtonComponent } from '@ui/primitives/button/button.component';
import { IconComponent } from '@ui/primitives/icon/icon.component';

@Component({
  selector: 'eras-login-page',
  imports: [ReactiveFormsModule, AuthLayoutComponent, StackComponent, FormFieldComponent, AlertComponent, ButtonComponent, IconComponent, RouterLink, VersionTagComponent],
  templateUrl: './login.page.html',
  styles: `
    .download {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      margin-block-end: var(--space-2);
      color: inherit;
    }
    .download eras-icon { flex-shrink: 0; inline-size: 1rem; block-size: 1rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  /** Page that sent the user here (?returnUrl=), opened again after signing in. */
  readonly returnUrl = input<string>();

  protected readonly auth = inject(AuthService);
  protected readonly network = inject(OnlineStatus);
  private readonly router = inject(Router);

  /** Inside the installed app there is nothing to download. */
  protected readonly installed = detectAppMode() === 'app';
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', Validators.required],
    password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN_LENGTH)]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.auth.login(this.form.getRawValue());
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (e) {
      this.error.set(apiErrorMessage(e, 'No se pudo iniciar sesión'));
    } finally {
      this.loading.set(false);
    }
  }
}

/** Only same-site paths: never follow an absolute or protocol-relative URL from the query string. */
function safeReturnUrl(url: string | undefined): string {
  return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login') ? url : '/home';
}
