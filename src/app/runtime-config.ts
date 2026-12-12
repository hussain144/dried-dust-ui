interface DriedDustRuntimeConfig {
  apiBaseUrl?: string;
}

declare global {
  interface Window {
    __DRIED_DUST_CONFIG__?: DriedDustRuntimeConfig;
  }
}

export const API_BASE_URL =
  window.__DRIED_DUST_CONFIG__?.apiBaseUrl?.trim().replace(/\/+$/, '') ||
  'http://localhost:8080/api';
