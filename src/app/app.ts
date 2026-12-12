import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { API_BASE_URL } from './runtime-config';
import { Msg91OtpState, Msg91ResendOption } from './msg91-otp-core.js';
import { Msg91OtpService, Msg91ShopSession } from './msg91-otp.service';

interface Product {
  id?: number;
  name: string;
  category: string;
  description: string;
  price: number;
  offerPrice?: number | null;
  weight: string;
  imageUrl: string;
  stock: number;
  badge?: string;
}

interface CartItem {
  product: Product;
  quantity: number;
}

type Session = Msg91ShopSession;

interface StoreSettings {
  deliveryCharge: number;
  freeDeliveryThreshold: number;
}

interface CustomerOrder {
  id: number;
  status: string;
  subtotal: number;
  deliveryCharge: number;
  total: number;
  createdAt: string;
  items: Array<{ productName: string; quantity: number; unitPrice: number }>;
}

interface MessageResponse {
  message: string;
}

interface PourSlide {
  label: string;
  theme: string;
  eyebrow: string;
  title: string;
  copy: string;
  sceneDescription: string;
}

type ResendStatus = 'idle' | 'sending' | 'sent' | 'failed';

const SAMPLE_PRODUCTS: Product[] = [
  { id: 1, name: 'Beetroot Powder', category: 'Fruit & vegetable', description: 'Earthy, naturally vibrant beetroot, gently dried and finely milled.', price: 349, offerPrice: 299, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1577003833619-76bbd7f82948?auto=format&fit=crop&w=800&q=85', stock: 24, badge: 'BESTSELLER' },
  { id: 2, name: 'Moringa Leaf Powder', category: 'Herbal greens', description: 'A wonderfully green everyday blend made from carefully dried leaves.', price: 299, offerPrice: 249, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=800&q=85', stock: 31, badge: 'DAILY RITUAL' },
  { id: 3, name: 'Rose Petal Powder', category: 'Flowers & botanicals', description: 'Fragrant rose petals transformed into a soft, delicate powder.', price: 399, offerPrice: 349, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=800&q=85', stock: 16, badge: 'SMALL BATCH' },
  { id: 4, name: 'Amla Fruit Powder', category: 'Fruit & vegetable', description: 'Traditional amla, dried low and slow to preserve its bright character.', price: 329, offerPrice: null, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=800&q=85', stock: 20 },
  { id: 5, name: 'Spinach Leaf Powder', category: 'Herbal greens', description: 'Pure leafy goodness, with nothing added and nothing taken away.', price: 279, offerPrice: 239, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=85', stock: 18 },
  { id: 6, name: 'Hibiscus Flower Powder', category: 'Flowers & botanicals', description: 'A jewel-toned, tart botanical powder made from dried hibiscus.', price: 379, offerPrice: null, weight: '100 g', imageUrl: 'https://images.unsplash.com/photo-1563241527-3004b7be0ffd?auto=format&fit=crop&w=800&q=85', stock: 12 },
];

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly msg91Otp = inject(Msg91OtpService);
  @ViewChild('captchaContainer') private captchaContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('otpCodeInput') private otpCodeInput?: ElementRef<HTMLInputElement>;
  readonly apiUrl = API_BASE_URL;
  readonly whatsappNumber = '910000000000';
  products: Product[] = [];
  cart: CartItem[] = [];
  categories = ['All powders', 'Fruit & vegetable', 'Herbal greens', 'Flowers & botanicals'];
  activeCategory = 'All powders';
  readonly pourSlides: PourSlide[] = [
    {
      label: 'Beetroot',
      theme: 'pour-beetroot',
      eyebrow: 'ROOTED, DRIED, FINELY MILLED',
      title: 'A little beetroot brilliance.',
      copy: 'Deep berry colour meets a gentle, earthy pour — just one ingredient, made to brighten everyday rituals.',
      sceneDescription: 'A scoop of berry-red beetroot powder gently pouring into a small bowl.',
    },
    {
      label: 'Moringa',
      theme: 'pour-moringa',
      eyebrow: 'LEAF-GREEN AND GENTLY MADE',
      title: 'A greener kind of good.',
      copy: 'Soft green leaves, slowly dried and ground into a beautifully simple powder with nothing added.',
      sceneDescription: 'A scoop of leafy green moringa powder gently pouring into a small bowl.',
    },
    {
      label: 'Rose petal',
      theme: 'pour-rose',
      eyebrow: 'A PETAL-SOFT LITTLE RITUAL',
      title: 'Rose, in its own time.',
      copy: 'A fragrant botanical moment in blush and rose — thoughtfully prepared in small, honest batches.',
      sceneDescription: 'A scoop of rosy pink rose petal powder gently pouring into a small bowl.',
    },
  ];
  readonly pourParticles = Array.from({ length: 18 }, (_, index) => ({
    x: 45 + ((index * 13) % 14),
    delay: -((index % 6) * 0.28),
  }));
  activePourSlide = 0;
  searchTerm = '';
  isCartOpen = false;
  isLoginOpen = false;
  isOrdersOpen = false;
  isAdminView = false;
  isLoading = true;
  connectionMessage = '';
  checkoutError = '';
  whatsappCheckoutUrl = '';
  whatsappOrderId: number | null = null;
  orderError = '';
  orders: CustomerOrder[] = [];
  ordersBusy = false;
  settings: StoreSettings = { deliveryCharge: 49, freeDeliveryThreshold: 799 };
  settingsDraft: StoreSettings = { ...this.settings };
  session: Session | null = this.loadSession();
  email = '';
  password = '';
  authError = '';
  authMode: 'login' | 'register' | 'request-reset' | 'reset' | 'resend' = 'login';
  authBusy = false;
  authMessage = '';
  resetToken = '';
  otpActive = false;
  otpState: Msg91OtpState | null = null;
  otpMethod: 'mobile' | 'email' = 'mobile';
  otpIdentifier = '';
  readonly defaultPhoneCountryCode = '+91';
  otpCode = '';
  otpWidgetLoading = false;
  otpVerifying = false;
  otpError = '';
  resendStatus: ResendStatus = 'idle';
  resendChannelName = '';
  retryOptionsAfterFailure: Msg91ResendOption[] = [];
  private otpSettingsLoaded = false;
  private captchaElementsBefore = new Set<Element>();
  private captchaInjectedRoots = new Set<Element>();
  private captchaObserver: MutationObserver | null = null;
  adminMessage = '';
  adminError = '';
  uploadBusy = false;
  editingId: number | null = null;
  productDraft: Product = this.emptyProduct();

  ngOnInit(): void {
    this.loadProducts();
    this.loadSettings();
    this.handleEmailLink();
  }

  get visibleProducts(): Product[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.products.filter((product) => {
      const matchesCategory = this.activeCategory === 'All powders' || product.category === this.activeCategory;
      const matchesQuery = !query || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }

  get currentPourSlide(): PourSlide {
    return this.pourSlides[this.activePourSlide];
  }

  showPourSlide(index: number): void {
    if (index >= 0 && index < this.pourSlides.length) this.activePourSlide = index;
  }

  nextPourSlide(): void {
    this.activePourSlide = (this.activePourSlide + 1) % this.pourSlides.length;
  }

  previousPourSlide(): void {
    this.activePourSlide = (this.activePourSlide - 1 + this.pourSlides.length) % this.pourSlides.length;
  }

  get cartCount(): number {
    return this.cart.reduce((count, item) => count + item.quantity, 0);
  }

  get subtotal(): number {
    return this.cart.reduce((sum, item) => sum + this.priceOf(item.product) * item.quantity, 0);
  }

  get deliveryCharge(): number {
    return this.subtotal >= this.settings.freeDeliveryThreshold || this.subtotal === 0
      ? 0 : this.settings.deliveryCharge;
  }

  get total(): number {
    return this.subtotal + this.deliveryCharge;
  }

  priceOf(product: Product): number {
    return product.offerPrice && product.offerPrice < product.price ? product.offerPrice : product.price;
  }

  loadProducts(): void {
    this.isLoading = true;
    this.http.get<Product[]>(`${this.apiUrl}/products`).subscribe({
      next: (products) => {
        this.products = products;
        this.connectionMessage = '';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.products = SAMPLE_PRODUCTS.map((product) => ({ ...product }));
        this.connectionMessage = 'Previewing sample powders. Start the API to load live inventory and place orders.';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  loadSettings(): void {
    this.http.get<StoreSettings>(`${this.apiUrl}/settings`).subscribe({
      next: (settings) => {
        this.settings = settings;
        this.settingsDraft = { ...settings };
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.connectionMessage = 'Previewing sample powders. Start the API to load live inventory and place orders.';
        this.changeDetector.markForCheck();
      },
    });
  }

  findPowder(): void {
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
  }

  selectCategory(category: string): void {
    this.activeCategory = category;
    this.isAdminView = false;
  }

  addToCart(product: Product): void {
    this.whatsappCheckoutUrl = '';
    this.whatsappOrderId = null;
    const found = this.cart.find((item) => item.product.id === product.id);
    if (found) {
      found.quantity += 1;
    } else {
      this.cart = [...this.cart, { product, quantity: 1 }];
    }
    this.isCartOpen = true;
  }

  changeQuantity(item: CartItem, change: number): void {
    item.quantity += change;
    if (item.quantity <= 0) this.cart = this.cart.filter((entry) => entry !== item);
  }

  openLogin(): void {
    if (this.otpActive) this.closeOtpWidget();
    this.authMode = 'login';
    this.resetToken = '';
    this.authError = '';
    this.authMessage = '';
    this.otpError = '';
    this.isLoginOpen = true;
  }

  login(): void {
    this.authBusy = true;
    this.authError = '';
    this.authMessage = '';
    if (this.authMode === 'login') {
      this.http.post<Session>(`${this.apiUrl}/auth/login`, { email: this.email, password: this.password }).subscribe({
        next: (session) => {
          this.acceptSession(session);
          this.authBusy = false;
        },
        error: (error: HttpErrorResponse) => this.handleAuthError(error),
      });
      return;
    }

    const endpoint = this.authMode === 'register' ? 'register'
      : this.authMode === 'request-reset' ? 'password-reset/request'
        : this.authMode === 'resend' ? 'verification/request'
          : 'password-reset/confirm';
    const body = this.authMode === 'register'
      ? { email: this.email, password: this.password }
      : this.authMode === 'request-reset' || this.authMode === 'resend'
        ? { email: this.email }
        : { token: this.resetToken, password: this.password };
    this.http.post<MessageResponse>(`${this.apiUrl}/auth/${endpoint}`, body).subscribe({
      next: (session) => {
        this.authMessage = session.message;
        this.authMode = 'login';
        this.password = '';
        this.authBusy = false;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => this.handleAuthError(error),
    });
  }

  setAuthMode(mode: 'login' | 'register' | 'request-reset' | 'reset' | 'resend'): void {
    if (this.otpActive) this.closeOtpWidget();
    this.authMode = mode;
    this.authError = '';
    this.authMessage = '';
    this.password = '';
  }

  openOtpLogin(): void {
    if (this.otpActive) return;
    this.otpActive = true;
    this.otpState = null;
    this.otpIdentifier = '';
    this.otpCode = '';
    this.otpMethod = 'mobile';
    this.otpSettingsLoaded = false;
    this.resendStatus = 'idle';
    this.resendChannelName = '';
    this.retryOptionsAfterFailure = [];
    this.otpError = '';
    this.otpWidgetLoading = true;
    this.captureCaptchaArtifacts();
    void this.msg91Otp.open({
      apiUrl: this.apiUrl,
      captchaContainer: () => this.captchaContainer?.nativeElement ?? null,
      onChange: (state) => {
        const previousPhase = this.otpState?.phase;
        this.otpState = state;
        if (state.phase === 'code' && previousPhase !== 'code' && !state.settings?.isMagicLink) {
          setTimeout(() => {
            const input = this.otpCodeInput?.nativeElement;
            if (!input) return;
            input.scrollIntoView({ behavior: 'smooth', block: 'center' });
            input.focus({ preventScroll: true });
          });
        }
        if (state.settings && !this.otpSettingsLoaded) {
          this.otpMethod = state.settings.defaultMethod;
          this.otpIdentifier = this.otpMethod === 'mobile' ? `${this.defaultPhoneCountryCode} ` : '';
          this.otpSettingsLoaded = true;
        }
        if (state.error) this.otpError = state.error;
        else if (state.phase === 'identifier') this.otpError = '';
        if ((state.phase === 'code' && previousPhase !== 'code')
          || state.phase === 'verified' || state.phase === 'closed') {
          this.cleanupCaptchaArtifacts();
        }
        if (state.verifyLocked || state.resend.hidden) this.retryOptionsAfterFailure = [];
        this.changeDetector.markForCheck();
      },
      onSessionVerifying: (verifying) => {
        this.otpVerifying = verifying;
        this.changeDetector.markForCheck();
      },
      onAuthenticated: (session) => this.acceptSession(session),
      onFailure: (error) => this.handleOtpFailure(error),
    }).then((state) => {
      this.otpState = state;
      this.otpWidgetLoading = false;
      this.changeDetector.markForCheck();
    }).catch((error: unknown) => {
      this.otpWidgetLoading = false;
      this.otpError = this.messageFrom(error) || 'Could not load the MSG91 widget.';
      this.changeDetector.markForCheck();
    });
  }

  closeLogin(): void {
    if (this.otpActive) this.closeOtpWidget();
    else this.msg91Otp.destroy();
    this.isLoginOpen = false;
    this.changeDetector.markForCheck();
  }

  closeOtpWidget(): void {
    if (this.otpActive) this.msg91Otp.close();
    else this.msg91Otp.destroy();
    this.cleanupCaptchaArtifacts();
    this.otpActive = false;
    this.otpState = null;
    this.otpCode = '';
    this.otpWidgetLoading = false;
    this.otpVerifying = false;
    this.retryOptionsAfterFailure = [];
    this.changeDetector.markForCheck();
  }

  setOtpMethod(method: 'mobile' | 'email'): void {
    this.otpMethod = method;
    this.otpIdentifier = method === 'mobile' ? `${this.defaultPhoneCountryCode} ` : '';
    this.otpError = '';
  }

  get isOtpIdentifierValid(): boolean {
    const value = this.otpIdentifier.trim();
    if (this.otpMethod === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    return /^\+?[0-9\s().-]{8,24}$/.test(value);
  }

  get isOtpCodeValid(): boolean {
    const length = this.otpState?.settings?.otpLength;
    return typeof length === 'number' && new RegExp(`^\\d{${length}}$`).test(this.otpCode);
  }

  get otpExpired(): boolean {
    return /verification expired|otp.{0,12}expired|expired.{0,12}otp/i
      .test(this.otpState?.error ?? this.otpError);
  }

  get resendOptions(): Msg91ResendOption[] {
    const current = this.otpState?.resend.options ?? [];
    if (current.length) return current;
    return this.resendStatus === 'failed' && !this.resendIsOver
      ? this.retryOptionsAfterFailure
      : [];
  }

  get resendIsOver(): boolean {
    const state = this.otpState;
    return !state || state.verifyLocked || state.resend.hidden
      || (state.settings !== null && state.resend.used >= state.settings.retryCount);
  }

  async sendOtp(): Promise<void> {
    if (!this.isOtpIdentifierValid || this.otpState?.busy || !this.otpState?.settings?.uiAllowed) {
      this.otpError = this.isOtpIdentifierValid ? '' : 'Enter a valid email address or international mobile number.';
      return;
    }
    this.otpError = '';
    this.resendStatus = 'idle';
    this.retryOptionsAfterFailure = [];
    this.otpCode = '';
    const identifier = this.otpMethod === 'mobile'
      ? this.otpIdentifier.trim().replace(/[\s().-]/g, '')
      : this.otpIdentifier.trim();
    const result = await this.msg91Otp.send(identifier);
    this.otpState = this.msg91Otp.getState();
    if (result.reason === 'captcha-pending') this.otpError = 'Complete the captcha to continue.';
    else if (!result.sent) this.otpError = this.otpState?.error ?? this.otpError;
    this.changeDetector.markForCheck();
  }

  async verifyOtp(): Promise<void> {
    const settings = this.otpState?.settings;
    if (!settings || settings.isMagicLink || this.otpState?.busy || this.otpState?.verifyLocked) return;
    if (!this.isOtpCodeValid) {
      this.otpError = `Enter the ${settings.otpLength}-digit code.`;
      return;
    }
    this.otpError = '';
    await this.msg91Otp.verify(this.otpCode);
    this.otpState = this.msg91Otp.getState();
    this.otpError = this.otpState?.error ?? '';
    this.changeDetector.markForCheck();
  }

  async resendOtp(option: Msg91ResendOption): Promise<void> {
    if (this.otpState?.busy || this.resendIsOver) return;
    const choices = this.resendOptions;
    this.resendChannelName = option.name;
    this.resendStatus = 'sending';
    this.otpError = '';
    const result = await this.msg91Otp.retry(option.channel);
    this.otpState = this.msg91Otp.getState();
    if (result.resent) {
      this.resendStatus = 'sent';
      this.retryOptionsAfterFailure = [];
    } else {
      this.resendStatus = 'failed';
      this.otpError = this.otpState?.error || this.otpError || 'The resend request failed.';
      this.retryOptionsAfterFailure = this.resendIsOver ? [] : choices;
    }
    this.changeDetector.markForCheck();
  }

  backToSignIn(): void {
    this.closeOtpWidget();
    this.otpError = '';
  }

  restartOtpLogin(): void {
    this.closeOtpWidget();
    this.openOtpLogin();
  }

  private acceptSession(session: Session): void {
    this.session = session;
    localStorage.setItem('dried-dust-session', JSON.stringify(session));
    this.isLoginOpen = false;
    this.isAdminView = session.role === 'ADMIN';
    this.otpActive = false;
    this.otpState = null;
    this.otpError = '';
    this.otpVerifying = false;
    this.msg91Otp.destroy();
    this.cleanupCaptchaArtifacts();
    this.changeDetector.markForCheck();
  }

  private handleOtpFailure(error: unknown): void {
    if (typeof error === 'object' && error !== null && 'closeByUser' in error && error.closeByUser === true) {
      this.otpActive = false;
      this.cleanupCaptchaArtifacts();
      this.changeDetector.markForCheck();
      return;
    }
    const message = this.messageFrom(error);
    this.otpError = message || 'MSG91 could not complete this request.';
    this.otpWidgetLoading = false;
    this.changeDetector.markForCheck();
  }

  private captureCaptchaArtifacts(): void {
    this.captchaElementsBefore = new Set(document.querySelectorAll(
      '.grecaptcha-badge, iframe[src*="recaptcha"], iframe[src*="hcaptcha"]',
    ));
    this.captchaElementsBefore = new Set([
      ...this.captchaElementsBefore,
      ...document.body.querySelectorAll('*'),
    ]);
    this.captchaInjectedRoots.clear();
    this.captchaObserver?.disconnect();
    this.captchaObserver = new MutationObserver((records) => {
      this.rememberCaptchaRoots(records);
    });
    this.captchaObserver.observe(document.body, { childList: true, subtree: true });
  }

  private cleanupCaptchaArtifacts(): void {
    const pendingMutations = this.captchaObserver?.takeRecords();
    if (pendingMutations?.length) this.rememberCaptchaRoots(pendingMutations);
    this.captchaObserver?.disconnect();
    this.captchaObserver = null;
    this.captchaInjectedRoots.forEach((element) => element.remove());
    const providerElements = document.querySelectorAll(
      '.grecaptcha-badge, iframe[src*="recaptcha"], iframe[src*="hcaptcha"]',
    );
    providerElements.forEach((element) => {
      if (!this.captchaElementsBefore.has(element)) element.remove();
    });
    this.captchaElementsBefore.clear();
    this.captchaInjectedRoots.clear();
  }

  private containsCaptchaArtifact(element: Element): boolean {
    return element.matches('.grecaptcha-badge, iframe[src*="recaptcha"], iframe[src*="hcaptcha"]')
      || element.querySelector('.grecaptcha-badge, iframe[src*="recaptcha"], iframe[src*="hcaptcha"]') !== null;
  }

  private rememberCaptchaRoots(records: MutationRecord[]): void {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (!(node instanceof Element) || !this.containsCaptchaArtifact(node)) return;
        let root = node;
        while (root.parentElement && root.parentElement !== document.body
          && !this.captchaElementsBefore.has(root.parentElement)) {
          root = root.parentElement;
        }
        if (!this.captchaElementsBefore.has(root)) this.captchaInjectedRoots.add(root);
      });
    }
  }

  private messageFrom(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value instanceof Error) return value.message;
    if (typeof value === 'object' && value !== null) {
      const message = (value as Record<string, unknown>)['message'];
      if (typeof message === 'string') return message;
    }
    return '';
  }

  private handleEmailLink(): void {
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get('verifyEmail');
    const passwordToken = params.get('resetToken');
    if (!verificationToken && !passwordToken) return;

    window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`);
    this.isLoginOpen = true;
    if (passwordToken) {
      this.resetToken = passwordToken;
      this.authMode = 'reset';
      return;
    }

    this.authBusy = true;
    this.http.post<MessageResponse>(`${this.apiUrl}/auth/verify-email`, { token: verificationToken }).subscribe({
      next: (result) => {
        this.authMessage = result.message;
        this.authBusy = false;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.authError = error.status === 0 ? 'The API is not connected yet. Start the Spring Boot server and try again.' : (error.error?.message || 'This verification link is invalid or has expired.');
        this.authBusy = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  private handleAuthError(error: HttpErrorResponse): void {
    this.authError = error.status === 0
      ? 'The API is not connected yet. Start the Spring Boot server and try again.'
      : (error.error?.message || 'That request could not be completed. Please try again.');
    this.authBusy = false;
    this.changeDetector.markForCheck();
  }

  openOrders(): void {
    if (!this.session) {
      this.openLogin();
      return;
    }
    this.ordersBusy = true;
    this.orderError = '';
    this.isOrdersOpen = true;
    this.http.get<CustomerOrder[]>(`${this.apiUrl}/orders/mine`, {
      headers: { Authorization: `Bearer ${this.session.token}` },
    }).subscribe({
      next: (orders) => {
        this.orders = orders;
        this.ordersBusy = false;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.orderError = error.status === 0 ? 'Order tracking is not available while the API is offline.' : 'We could not load your orders.';
        this.ordersBusy = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  logout(): void {
    this.msg91Otp.destroy();
    this.session = null;
    this.isAdminView = false;
    localStorage.removeItem('dried-dust-session');
  }

  goToAdmin(): void {
    if (this.session?.role === 'ADMIN') {
      this.isAdminView = true;
      this.adminMessage = '';
      this.adminError = '';
    } else {
      this.openLogin();
    }
  }

  checkout(): void {
    this.checkoutError = '';
    if (!this.session) {
      this.isCartOpen = false;
      this.openLogin();
      this.authError = 'Sign in to save your order before continuing to WhatsApp.';
      return;
    }
    const items = this.cart.map(({ product, quantity }) => ({ productId: product.id, quantity }));
    this.http.post<CustomerOrder>(`${this.apiUrl}/orders`, { items }, {
      headers: { Authorization: `Bearer ${this.session.token}` },
    }).subscribe({
      next: (order) => {
        const lines = this.cart.map(({ product, quantity }) => `${product.name} x ${quantity} — ₹${this.priceOf(product) * quantity}`);
        const message = `Hello Dried Dust! I'd like to complete order #${order.id}:\n${lines.join('\n')}\nDelivery: ₹${this.deliveryCharge}\nTotal: ₹${this.total}\nPlease share payment details.`;
        this.whatsappCheckoutUrl = `https://wa.me/${this.whatsappNumber}?text=${encodeURIComponent(message)}`;
        this.whatsappOrderId = order.id;
        this.orders = [order, ...this.orders];
        this.cart = [];
        this.checkoutError = '';
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.checkoutError = error.status === 0 ? 'Could not reach the API. Your cart is still here; please try again when the service is online.' : (error.error?.message || 'We could not save this order. Please try again.');
        this.changeDetector.markForCheck();
      },
    });
  }

  startEdit(product: Product): void {
    this.editingId = product.id ?? null;
    this.productDraft = { ...product };
    this.adminMessage = '';
    this.adminError = '';
  }

  newProduct(): void {
    this.editingId = null;
    this.productDraft = this.emptyProduct();
    this.adminMessage = '';
    this.adminError = '';
  }

  saveProduct(): void {
    if (!this.session || !this.productDraft.name.trim() || !this.productDraft.imageUrl.trim()) return;
    const headers = { Authorization: `Bearer ${this.session.token}` };
    const request = this.editingId
      ? this.http.put<Product>(`${this.apiUrl}/products/${this.editingId}`, this.productDraft, { headers })
      : this.http.post<Product>(`${this.apiUrl}/products`, this.productDraft, { headers });
    request.subscribe({
      next: (saved) => {
        this.products = this.editingId
          ? this.products.map((product) => product.id === saved.id ? saved : product)
          : [...this.products, saved];
        this.adminMessage = `${saved.name} saved to inventory.`;
        this.adminError = '';
        this.newProduct();
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.adminError = error.status === 0 ? 'The API is not connected. Inventory changes need the Spring Boot service.' : (error.error?.message || 'Could not save product.');
        this.changeDetector.markForCheck();
      },
    });
  }

  saveSettings(): void {
    if (!this.session) return;
    this.http.put<StoreSettings>(`${this.apiUrl}/admin/settings`, this.settingsDraft, {
      headers: { Authorization: `Bearer ${this.session.token}` },
    }).subscribe({
      next: (settings) => {
        this.settings = settings;
        this.settingsDraft = { ...settings };
        this.adminMessage = 'Delivery charges saved.';
        this.adminError = '';
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.adminError = error.status === 0 ? 'The API is not connected. Delivery settings could not be saved.' : (error.error?.message || 'Could not save delivery settings.');
        this.changeDetector.markForCheck();
      },
    });
  }

  uploadImage(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.session) return;
    if (!file.type.startsWith('image/')) {
      this.adminError = 'Choose an image file to upload.';
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    this.uploadBusy = true;
    this.http.post<{ url: string }>(`${this.apiUrl}/admin/images`, formData, {
      headers: { Authorization: `Bearer ${this.session.token}` },
    }).subscribe({
      next: ({ url }) => {
      this.productDraft.imageUrl = new URL(url, this.apiUrl).toString();
        this.adminError = '';
        this.uploadBusy = false;
        this.changeDetector.markForCheck();
      },
      error: (error) => {
        this.adminError = error.status === 0 ? 'The API is not connected. Start it before uploading images.' : (error.error?.message || 'Image upload failed.');
        this.uploadBusy = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  private emptyProduct(): Product {
    return { name: '', category: this.categories[1], description: '', price: 0, offerPrice: null, weight: '100 g', imageUrl: '', stock: 0 };
  }

  private loadSession(): Session | null {
    try {
      const saved = localStorage.getItem('dried-dust-session');
      return saved ? JSON.parse(saved) as Session : null;
    } catch {
      return null;
    }
  }
}
