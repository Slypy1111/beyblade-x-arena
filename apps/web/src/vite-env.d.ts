/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_ENABLE_WEBAUTHN?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_APP_BUILD_NUMBER?: string;
  readonly VITE_WEB_BUILD_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __APP_VERSION__: string;
declare const __APP_BUILD_NUMBER__: number;
declare const __WEB_BUILD_ID__: string;
