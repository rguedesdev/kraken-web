const TOKEN_KEY = "tako_auth_token";
const LEGACY_TOKEN_KEY = "token";
const COOKIE_KEY = "tako_auth_token";

export function getAuthToken() {
  return null;
}

export function saveAuthToken(_token?: string) {
  window.dispatchEvent(new Event("tako-auth-changed"));
}

export function clearAuthToken() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  window.localStorage.removeItem("userID");
  window.dispatchEvent(new Event("tako-auth-changed"));
}

export function isAuthStorageKey(key: string | null) {
  return key === null || key === TOKEN_KEY || key === LEGACY_TOKEN_KEY;
}
