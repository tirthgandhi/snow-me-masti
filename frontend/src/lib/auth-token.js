const STORAGE_KEY = "snowmasti:token:v1";

let memoryToken = null;

export function getAuthToken() {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = window.localStorage.getItem(STORAGE_KEY) || null;
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export function setAuthToken(token) {
  memoryToken = token || null;
  try {
    if (token) window.localStorage.setItem(STORAGE_KEY, token);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private mode; the in-memory token still works this session.
  }
}
