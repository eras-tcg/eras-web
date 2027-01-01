import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import { apiErrorMessage, fieldErrors } from './api-error';

const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('apiErrorMessage', () => {
  it('without internet, the service worker\'s 504 is not a failure of the server', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(apiErrorMessage(http(504, null), 'No se pudo guardar')).toContain('Sin internet');
    online.mockReturnValue(true);
    expect(apiErrorMessage(http(504, null), 'No se pudo guardar')).toBe('No se pudo guardar: error del servidor');
    online.mockRestore();
  });

  it('reads string, error and message bodies, translating known server messages', () => {
    expect(apiErrorMessage(http(401, 'Error: Invalid credentials'))).toBe('Invalid credentials');
    expect(apiErrorMessage(http(400, { error: 'Email should be valid' }))).toBe('Ingresa un correo válido');
    expect(apiErrorMessage(http(400, '{"message":"Password is required"}'))).toBe('Ingresa una contraseña');
  });

  it('translates "Error: "-prefixed service errors', () => {
    expect(apiErrorMessage(http(500, 'Error: Old password is incorrect'))).toBe('La contraseña actual no es correcta');
    expect(apiErrorMessage(http(400, { error: 'Invalid verification token' }))).toBe('El enlace de verificación es inválido o ya se usó.');
  });

  it('explains network, auth and server failures without technical text', () => {
    expect(apiErrorMessage(http(0, null))).toBe('No hay conexión con el servidor');
    expect(apiErrorMessage(http(403, null))).toBe('No tienes permiso para hacer esto.');
    expect(apiErrorMessage(http(401, ''))).toContain('Vuelve a iniciar sesión');
    expect(apiErrorMessage(http(502, null), 'No se pudo guardar')).toBe('No se pudo guardar: error del servidor');
  });
});

describe('fieldErrors', () => {
  it('maps Spring validation errors per field, also from unparsed text bodies', () => {
    expect(fieldErrors(http(400, '{"username":"Username must be between 3 and 20 characters","email":"Email is required"}'))).toEqual({
      username: 'El usuario debe tener entre 3 y 20 caracteres',
      email: 'Ingresa tu correo',
    });
  });

  it('ignores generic errors and other statuses', () => {
    expect(fieldErrors(http(400, { error: 'Username already exists' }))).toEqual({});
    expect(fieldErrors(http(500, { username: 'x' }))).toEqual({});
  });
});
