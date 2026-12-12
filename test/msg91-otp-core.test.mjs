import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const corePath = new URL('../src/app/msg91-otp-core.js', import.meta.url);
const coreSource = await readFile(corePath, 'utf8');
const core = await import(`data:text/javascript;base64,${Buffer.from(coreSource).toString('base64')}`);

const widgetId = 'test-widget-id';
const tokenAuth = 'test-widget-token';

function settings(overrides = {}) {
  return {
    type: 'success',
    data: {
      widgetType: { value: '2' },
      processType: { value: '1' },
      otpLength: 4,
      verificationType: '1',
      captchaValidations: false,
      truecaller: 0,
      oneTapVerification: false,
      iFrame: true,
      defaultCountry: { iso2: 'in' },
      retryTime: 1,
      retryCount: 2,
      processes: [
        { processVia: { value: '5' }, channel: { value: '11', name: 'SMS' } },
        { processVia: { value: '5' }, channel: { value: '4', name: 'CALL' } },
      ],
      ...overrides,
    },
  };
}

function element() {
  return {
    children: [],
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren() {
      this.children = [];
    },
    remove() {
      this.removed = true;
    },
  };
}

function harness({ settingsResponses = [settings()], respond, onSuccess = () => {}, onFailure = () => {} } = {}) {
  const calls = [];
  const intervals = new Map();
  const hcaptchaRenders = [];
  const recaptchaRenders = [];
  const captchaContainer = element();
  let settingsIndex = 0;
  let intervalId = 0;
  const document = {
    head: { appendChild: (node) => node },
    body: element(),
    visibilityState: 'visible',
    createElement: () => element(),
    addEventListener() {},
    removeEventListener() {},
  };
  const window = {
    self: null,
    top: null,
    parent: null,
    location: { assign() {} },
    matchMedia: () => ({ matches: false }),
    hcaptcha: {
      render(_target, options) {
        hcaptchaRenders.push(options);
        return hcaptchaRenders.length;
      },
      reset() {},
      execute: async () => ({ response: 'invisible-captcha-token' }),
    },
    grecaptcha: {
      ready(callback) {
        callback();
      },
      render(_target, options) {
        recaptchaRenders.push(options);
        return recaptchaRenders.length;
      },
      reset() {},
    },
  };
  window.self = window;
  window.top = window;
  window.parent = window;
  const fetch = async (url, init = {}) => {
    const request = { url: new URL(url), method: init.method || 'GET', headers: init.headers || {} };
    if (init.body) request.body = JSON.parse(init.body);
    calls.push(request);
    if (request.url.pathname.endsWith('/widget/getWidgetProcess')) {
      const current = settingsResponses[Math.min(settingsIndex, settingsResponses.length - 1)];
      settingsIndex += 1;
      return jsonResponse(current);
    }
    return respond ? respond(request, calls) : jsonResponse({ type: 'success', message: 'request-1' });
  };
  const widget = core.createOtpWidgetCore({
    widgetId,
    tokenAuth,
    environment: 'production',
    captchaContainer: () => captchaContainer,
    onSuccess,
    onFailure,
    deps: {
      fetch,
      window,
      document,
      navigator: { userAgent: 'Desktop test browser', maxTouchPoints: 0 },
      screen: { width: 1440, height: 900 },
      setInterval(callback) {
        const id = ++intervalId;
        intervals.set(id, callback);
        return id;
      },
      clearInterval(id) {
        intervals.delete(id);
      },
      setTimeout() {
        return ++intervalId;
      },
      clearTimeout() {},
    },
  });
  return { widget, calls, intervals, captchaContainer, hcaptchaRenders, recaptchaRenders };
}

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

function tick(harnessResult) {
  const callback = harnessResult.intervals.values().next().value;
  assert.equal(typeof callback, 'function', 'a resend countdown should be active');
  callback();
}

test('loads live-shaped settings on every load and switches captcha provider', async () => {
  const { widget, calls, captchaContainer, hcaptchaRenders, recaptchaRenders } = harness({
    settingsResponses: [
      settings({ captchaValidations: true, widgetMeta: { captcha_type: 1, captcha_site_key: 'site-a' } }),
      settings({
        otpLength: 6,
        retryTime: 3,
        captchaValidations: true,
        widgetMeta: { captcha_type: 3, captcha_site_key: 'site-b' },
      }),
    ],
  });

  const first = await widget.load();
  assert.equal(first.settings?.captchaProvider, 'hcaptcha');
  assert.equal(hcaptchaRenders.length, 1);
  assert.equal(calls.filter((call) => call.url.pathname.endsWith('/widget/getWidgetProcess')).length, 1);

  const second = await widget.load();
  assert.equal(second.settings?.captchaProvider, 'recaptcha');
  assert.equal(second.settings?.otpLength, 6);
  assert.equal(second.settings?.retryTime, 3);
  assert.equal(recaptchaRenders.length, 1);
  assert.equal(captchaContainer.children.length, 1);
  assert.equal(calls.filter((call) => call.url.pathname.endsWith('/widget/getWidgetProcess')).length, 2);
  assert.equal(calls.some((call) => /Truecaller|oneTap/i.test(call.url.pathname)), false);
  widget.destroy();
});

test('waits for visible captcha before sending and clears it immediately on verified success', async () => {
  let result;
  let successSawClearedCaptcha = false;
  let successPayload;
  result = harness({
    settingsResponses: [
      settings({ captchaValidations: true, widgetMeta: { captcha_type: 1, captcha_site_key: 'site-a' } }),
    ],
    onSuccess(payload) {
      successSawClearedCaptcha = result.captchaContainer.children.length === 0;
      successPayload = payload;
    },
    respond(request) {
      if (request.url.pathname.endsWith('/widget/sendOtp')) {
        return jsonResponse({ type: 'success', message: 'request-1' });
      }
      if (request.url.pathname.endsWith('/widget/verifyOtp')) {
        return jsonResponse({ type: 'success', message: 'verified-token' });
      }
      throw new Error(`Unexpected API request: ${request.url.pathname}`);
    },
  });

  const state = await result.widget.load();
  assert.equal(state.captcha.provider, 'hcaptcha');
  const pending = await result.widget.send('+919999999999');
  assert.equal(pending.reason, 'captcha-pending');
  assert.equal(result.calls.some((call) => call.url.pathname.endsWith('/widget/sendOtp')), false);

  result.hcaptchaRenders[0].callback('captcha-token');
  await result.widget.send('+919999999999');
  const verifyResult = await result.widget.verify('1234');
  assert.equal(verifyResult.verified, true);
  assert.equal(result.captchaContainer.children.length, 0);
  assert.equal(result.widget.getState().phase, 'verified');
  assert.equal(successPayload.message, 'verified-token');
  const sendCall = result.calls.find((call) => call.url.pathname.endsWith('/widget/sendOtp'));
  assert.deepEqual(Object.keys(sendCall.body).sort(), ['identifier', 'token', 'tokenAuth', 'widgetId']);
  assert.equal(sendCall.body.token, 'captcha-token');
  assert.equal(sendCall.headers.tokenAuth, tokenAuth);
  const verifyCall = result.calls.find((call) => call.url.pathname.endsWith('/widget/verifyOtp'));
  assert.deepEqual(Object.keys(verifyCall.body).sort(), ['otp', 'reqId', 'tokenAuth', 'widgetId']);
  assert.equal(successSawClearedCaptcha, true);
});

test('keeps API failures visible, permits another verify attempt, and sends CALL as channel 4', async () => {
  let verifyCalls = 0;
  let retryCalls = 0;
  const result = harness({
    respond(request) {
      if (request.url.pathname.endsWith('/widget/sendOtp')) {
        return jsonResponse({ type: 'success', message: 'request-1' });
      }
      if (request.url.pathname.endsWith('/widget/verifyOtp')) {
        verifyCalls += 1;
        if (verifyCalls === 1) return jsonResponse({ type: 'error', message: 'Incorrect OTP' });
        if (verifyCalls === 2) return jsonResponse({ type: 'error', message: 'Request rejected' }, 400);
        return jsonResponse({ type: 'success', message: 'verified-token' });
      }
      if (request.url.pathname.endsWith('/widget/retryOtp')) {
        retryCalls += 1;
        return retryCalls === 1
          ? jsonResponse({ type: 'error', message: 'Call could not be placed' })
          : jsonResponse({ type: 'success', message: 'OTP resent' });
      }
      throw new Error(`Unexpected API request: ${request.url.pathname}`);
    },
  });
  await result.widget.load();
  await result.widget.send('919999999999');
  tick(result);
  assert.ok(result.widget.getState().resend.options.some((option) => option.name === 'CALL' && option.channel === '4'));

  const failedResend = await result.widget.retry('4');
  assert.equal(failedResend.resent, false);
  assert.equal(result.widget.getState().error, 'Call could not be placed');
  const firstRetry = result.calls.find((call) => call.url.pathname.endsWith('/widget/retryOtp'));
  assert.equal(firstRetry.body.retryChannel, '4');
  assert.deepEqual(Object.keys(firstRetry.body).sort(), ['reqId', 'retryChannel', 'tokenAuth', 'widgetId']);
  const repeatedResend = await result.widget.retry('4');
  assert.equal(repeatedResend.resent, true);
  const retryCallsMade = result.calls.filter((call) => call.url.pathname.endsWith('/widget/retryOtp'));
  assert.deepEqual(retryCallsMade.map((call) => call.body.retryChannel), ['4', '4']);

  const failedVerify = await result.widget.verify('0000');
  assert.equal(failedVerify.verified, false);
  assert.equal(result.widget.getState().error, 'Incorrect OTP');
  const httpFailure = await result.widget.verify('0000');
  assert.equal(httpFailure.verified, false);
  assert.equal(result.widget.getState().error, 'Request rejected');
  const passedVerify = await result.widget.verify('1234');
  assert.equal(passedVerify.verified, true);
  assert.equal(verifyCalls, 3);
});

test('Magic Link has no need for a code and still exposes dashboard resend channels', async () => {
  let closePayload;
  const result = harness({
    settingsResponses: [settings({ verificationType: '2' })],
    respond(request) {
      if (request.url.pathname.endsWith('/widget/sendOtp')) {
        return jsonResponse({ type: 'success', message: 'request-1' });
      }
      if (request.url.pathname.endsWith('/widget/retryOtp')) {
        return jsonResponse({ type: 'success', message: 'OTP resent' });
      }
      throw new Error(`Unexpected API request: ${request.url.pathname}`);
    },
    onFailure(error) {
      closePayload = error;
    },
  });
  const state = await result.widget.load();
  assert.equal(state.settings?.isMagicLink, true);
  await result.widget.send('919999999999');
  tick(result);
  assert.deepEqual(result.widget.getState().resend.options.map((option) => option.name), ['SMS', 'CALL']);
  await result.widget.retry('4');
  assert.equal(result.calls.find((call) => call.url.pathname.endsWith('/widget/retryOtp')).body.retryChannel, '4');
  tick(result);
  assert.deepEqual(result.widget.getState().resend.options.map((option) => option.name), ['SMS', 'CALL']);
  assert.equal(result.calls.some((call) => call.url.pathname.endsWith('/widget/verifyOtp')), false);
  result.widget.close();
  assert.equal(closePayload.magicLinkSent, true);
});

test('fails closed on configuration errors and does not issue undeclared requests', async () => {
  let failures = 0;
  const result = harness({ settingsResponses: [{ type: 'error', message: 'Invalid widget' }] });
  const widget = core.createOtpWidgetCore({
    widgetId,
    tokenAuth,
    environment: 'production',
    onSuccess() {},
    onFailure() {
      failures += 1;
    },
    deps: {
      fetch: async (url, init) => {
        result.calls.push({ url: new URL(url), method: init.method || 'GET', headers: init.headers || {} });
        return jsonResponse({ type: 'error', message: 'Invalid widget' });
      },
      window: {},
      document: {},
      navigator: {},
      screen: {},
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    },
  });
  const state = await widget.load();
  assert.equal(state.phase, 'load-error');
  assert.match(state.error || '', /Failed to load widget/);
  assert.equal(failures, 1);
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].url.pathname, '/api/v5/widget/getWidgetProcess');
  assert.equal(result.calls[0].method, 'GET');
  assert.deepEqual([...result.calls[0].url.searchParams.keys()], ['widgetId']);
  assert.equal(result.calls[0].headers.tokenAuth, tokenAuth);
  widget.destroy();
});
