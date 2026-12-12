export interface Msg91ResendOption {
  channel: string | null;
  name: string;
}

export interface Msg91WidgetSettings {
  showMobile: boolean;
  showEmail: boolean;
  defaultMethod: 'mobile' | 'email';
  otpLength: number;
  isMagicLink: boolean;
  retryTime: number;
  retryCount: number;
  widgetType: string;
  captchaType: number | null;
  captchaProvider: 'none' | 'hcaptcha' | 'recaptcha-enterprise' | 'recaptcha' | 'unsupported';
  truecallerEnabled: boolean;
  oneTapVerification: boolean;
  uiAllowed: boolean;
  defaultCountry: string;
}

export interface Msg91OtpState {
  phase: 'idle' | 'loading' | 'load-error' | 'truecaller' | 'identifier' | 'code' | 'verified' | 'closed';
  busy: boolean;
  settings: Msg91WidgetSettings | null;
  error: string | null;
  warnings: string[];
  identifier: string;
  requestId: string | null;
  captcha: {
    provider: string;
    mode: string | null;
    ready: boolean;
    awaitingUser: boolean;
  };
  truecaller: { status: string };
  resend: {
    secondsLeft: number;
    options: Msg91ResendOption[];
    used: number;
    hidden: boolean;
  };
  verifyLocked: boolean;
}

export interface Msg91OtpWidget {
  load(): Promise<Msg91OtpState>;
  send(identifier: string): Promise<{ sent: boolean; reason?: string; requestId?: string; verified?: boolean }>;
  verify(otp: string): Promise<{ verified: boolean; reason?: string }>;
  retry(channel?: string | null): Promise<{ resent: boolean; reason?: string }>;
  close(): void;
  destroy(): void;
  getState(): Msg91OtpState;
  getWidgetData(): Record<string, unknown> | null;
}

export interface Msg91OtpOptions {
  widgetId: string;
  tokenAuth: string;
  environment: 'production' | 'test';
  captchaContainer?: () => HTMLElement | null;
  onChange?: (state: Msg91OtpState) => void;
  onSuccess: (payload: unknown) => void;
  onFailure?: (error: unknown) => void;
}

export function createOtpWidgetCore(options: Msg91OtpOptions): Msg91OtpWidget;
