import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  createOtpWidgetCore,
  Msg91OtpState,
  Msg91OtpWidget,
} from './msg91-otp-core.js';
import { MSG91_WIDGET_CONFIG } from './msg91-widget.config';

export interface Msg91ShopSession {
  token: string;
  email: string | null;
  role: 'USER' | 'ADMIN';
  identifier: string;
}

export interface Msg91OtpCallbacks {
  apiUrl: string;
  captchaContainer: () => HTMLElement | null;
  onChange: (state: Msg91OtpState) => void;
  onSessionVerifying?: (verifying: boolean) => void;
  onAuthenticated: (session: Msg91ShopSession) => void;
  onFailure: (error: unknown) => void;
}

@Injectable({ providedIn: 'root' })
export class Msg91OtpService {
  private readonly http = inject(HttpClient);
  private widget: Msg91OtpWidget | null = null;
  private callbacks: Msg91OtpCallbacks | null = null;
  private operationId = 0;

  async open(callbacks: Msg91OtpCallbacks): Promise<Msg91OtpState> {
    this.destroy();
    this.callbacks = callbacks;
    const operationId = this.operationId;
    this.widget = createOtpWidgetCore({
      ...MSG91_WIDGET_CONFIG,
      captchaContainer: callbacks.captchaContainer,
      onChange: (state) => callbacks.onChange(state),
      onSuccess: (payload) => this.authenticate(payload, operationId),
      onFailure: (error) => callbacks.onFailure(error),
    });
    return this.widget.load();
  }

  getState(): Msg91OtpState | null {
    return this.widget?.getState() ?? null;
  }

  getWidgetData(): Record<string, unknown> | null {
    return this.widget?.getWidgetData() ?? null;
  }

  send(identifier: string) {
    return this.requireWidget().send(identifier);
  }

  verify(otp: string) {
    return this.requireWidget().verify(otp);
  }

  retry(channel: string | null) {
    return this.requireWidget().retry(channel);
  }

  close(): void {
    if (!this.widget) return;
    this.widget.close();
    this.widget.destroy();
    this.widget = null;
    this.callbacks = null;
    this.operationId += 1;
  }

  destroy(): void {
    this.widget?.destroy();
    this.widget = null;
    this.callbacks?.onSessionVerifying?.(false);
    this.callbacks = null;
    this.operationId += 1;
  }

  private async authenticate(payload: unknown, operationId: number): Promise<void> {
    this.widget?.destroy();
    const accessToken = this.accessTokenFrom(payload);
    const callbacks = this.callbacks;
    if (!accessToken) {
      callbacks?.onFailure(new Error('MSG91 verified the request but returned no access token.'));
      return;
    }

    callbacks?.onSessionVerifying?.(true);
    try {
      const session = await firstValueFrom(
        this.http.post<Msg91ShopSession>(`${callbacks?.apiUrl}/auth/msg91/verify`, { accessToken }),
      );
      if (operationId === this.operationId) callbacks?.onAuthenticated(session);
    } catch (error: unknown) {
      if (operationId === this.operationId) callbacks?.onFailure(this.errorForUser(error));
    } finally {
      if (operationId === this.operationId) callbacks?.onSessionVerifying?.(false);
    }
  }

  private accessTokenFrom(payload: unknown): string | null {
    if (typeof payload === 'string') return payload.trim() || null;
    if (typeof payload !== 'object' || payload === null) return null;
    const record = payload as Record<string, unknown>;
    const token = typeof record['message'] === 'string' ? record['message'] : record['token'];
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  }

  private errorForUser(error: unknown): Error {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      return new Error(typeof message === 'string' ? message : 'We could not verify your MSG91 session.');
    }
    return error instanceof Error ? error : new Error('We could not verify your MSG91 session.');
  }

  private requireWidget(): Msg91OtpWidget {
    if (!this.widget) throw new Error('Open the MSG91 widget before using it.');
    return this.widget;
  }
}
