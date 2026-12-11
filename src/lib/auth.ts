export interface StoredUser {
  name: string;
  email: string;
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

export interface SessionUser {
  name: string;
  email: string;
  signedInAt: string;
}

const USERS_STORAGE_KEY = 'ada_users_v1';
const SESSION_STORAGE_KEY = 'ada_session_v1';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256SaltedHex(saltHex: string, password: string): Promise<string> {
  const encoder = new TextEncoder();
  const payload = encoder.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function readStoredUsers(): StoredUser[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredUsers(users: StoredUser[]): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionUser>;
    if (typeof parsed.name === 'string' && typeof parsed.email === 'string') {
      return {
        name: parsed.name,
        email: parsed.email,
        signedInAt: parsed.signedInAt ?? new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
}

function setSession(user: SessionUser): void {
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> {
  const trimmedName = params.name.trim();
  const normalizedEmail = normalizeEmail(params.email);
  const password = params.password;

  if (!trimmedName) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (!isValidEmail(normalizedEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }

  const users = readStoredUsers();
  const existing = users.find((u) => normalizeEmail(u.email) === normalizedEmail);
  if (existing) {
    return { ok: false, error: 'An account with this email already exists.' };
  }

  const saltHex = generateSaltHex();
  const hashHex = await sha256SaltedHex(saltHex, password);

  const newUser: StoredUser = {
    name: trimmedName,
    email: normalizedEmail,
    saltHex,
    hashHex,
    createdAt: new Date().toISOString(),
  };

  writeStoredUsers([...users, newUser]);

  const session: SessionUser = {
    name: newUser.name,
    email: newUser.email,
    signedInAt: new Date().toISOString(),
  };
  setSession(session);
  return { ok: true, user: session };
}

export async function loginUser(params: {
  email: string;
  password: string;
}): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> {
  const normalizedEmail = normalizeEmail(params.email);
  const password = params.password;

  if (!isValidEmail(normalizedEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your password.' };
  }

  const users = readStoredUsers();
  const user = users.find((u) => normalizeEmail(u.email) === normalizedEmail);
  if (!user) {
    return { ok: false, error: 'No account found for that email address.' };
  }

  const candidateHash = await sha256SaltedHex(user.saltHex, password);
  if (candidateHash !== user.hashHex) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const session: SessionUser = {
    name: user.name,
    email: user.email,
    signedInAt: new Date().toISOString(),
  };
  setSession(session);
  return { ok: true, user: session };
}
