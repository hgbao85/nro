// Biến công khai duy nhất của client (ARCHITECTURE.md mục 15.1): vite.config.ts gắn từ apps/client/package.json.
interface ImportMetaEnv {
  readonly VITE_APP_VERSION: string;
}
