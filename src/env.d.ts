/// <reference types="vite/client" />
declare const __VERSION__: string;
/** Server address known when the app was built. app.json in the repo can change it later. */
declare const __SERVER__: string;
declare const __DZLIST__: string;
interface ImportMetaEnv { readonly VITE_SERVER?: string }
