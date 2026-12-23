export type Role = "Student" | "Faculty";

export type Contact = {
  name: string;
  email: string;
  phone: string;
};

export type DemoUser = Contact & {
  id: string;
  role: Role;
  department: string;
  campusId: string;
  photo?: string;
};

type DemoAccount = DemoUser & { salt: string; verifier: string };

export const accountsKey = "campusfind.accounts.v1";
export const sessionKey = "campusfind.session.v1";
export const accountEvent = "campusfind:account";

export class AccountError extends Error {}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function isDemoEmail(email: string) {
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+example$/i.test(email);
}

function validateContact(contact: Contact): Contact {
  const name = contact.name.trim();
  const email = normalizeEmail(contact.email);
  const phone = contact.phone.trim();
  const digits = phone.replace(/[\s().-]/g, "");
  if (name.length < 2 || name.length > 80) throw new AccountError("Enter a fictional full name between 2 and 80 characters.");
  if (email.length > 140 || !isDemoEmail(email)) throw new AccountError("Use a fictional college email ending in .example, such as alex@campus.example.");
  if (!/^(?:\+?1)?[2-9]\d{2}55501\d{2}$/.test(digits)) throw new AccountError("Enter a fictional phone number in the reserved 555-0100 to 555-0199 range, such as 202-555-0142.");
  return { name, email, phone };
}

export function readAccounts(raw: string | null): DemoAccount[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(data) ? data.filter((entry) =>
      entry && ["id", "name", "email", "phone", "department", "campusId", "salt", "verifier"]
        .every((field) => typeof entry[field] === "string") &&
      (entry.role === "Student" || entry.role === "Faculty")
    ) : [];
  } catch {
    return [];
  }
}

export function getDemoUser(raw: string | null, id: string | null): DemoUser | null {
  const account = readAccounts(raw).find((entry) => entry.id === id);
  if (!account) return null;
  const { name, email, phone, role, department, campusId, photo } = account;
  return { id: account.id, name, email, phone, role, department, campusId, photo: isLocalPhoto(photo) ? photo : undefined };
}

function isLocalPhoto(photo: unknown): photo is string {
  return typeof photo === "string" && photo.length < 500_000 && /^data:image\/(webp|png);base64,/.test(photo);
}

function toHex(bytes: Uint8Array<ArrayBuffer>) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function passwordVerifier(password: string, salt: string) {
  if (!globalThis.crypto?.subtle) throw new AccountError("Open CampusFind on localhost or HTTPS to use demo sign-in.");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600_000, salt: encoder.encode(salt),
  }, key, 256);
  return toHex(new Uint8Array(bits));
}

function saveAccounts(accounts: DemoAccount[]) {
  localStorage.setItem(accountsKey, JSON.stringify(accounts));
  window.dispatchEvent(new Event(accountEvent));
}

function withAccountWrite<T>(update: () => T): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(accountsKey, update);
  }
  return Promise.resolve().then(update);
}

export async function registerDemoUser(fields: Contact & { role: Role; department: string; campusId: string }, password: string, confirmation: string) {
  const contact = validateContact(fields);
  const department = fields.department.trim();
  const campusId = fields.campusId.trim();
  if (fields.role !== "Student" && fields.role !== "Faculty") throw new AccountError("Choose Student or Faculty.");
  if (!department || department.length > 80) throw new AccountError("Enter a department of up to 80 characters.");
  if (!/^[a-z0-9][a-z0-9 /-]{1,39}$/i.test(campusId)) {
    throw new AccountError(fields.role === "Student" ? "Enter a fictional roll number of 2 to 40 characters." : "Enter a fictional employee ID of 2 to 40 characters.");
  }
  if (password.length < 8 || password.length > 128) throw new AccountError("Use a demo password between 8 and 128 characters.");
  if (password !== confirmation) throw new AccountError("The passwords do not match.");

  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const verifier = await passwordVerifier(password, salt);
  await withAccountWrite(() => {
    const accounts = readAccounts(localStorage.getItem(accountsKey));
    if (accounts.some((account) => account.email === contact.email)) throw new AccountError("That college email already has a demo account. Log in with it instead.");
    const id = toHex(crypto.getRandomValues(new Uint8Array(16)));
    saveAccounts([...accounts, { ...contact, role: fields.role, department, campusId, id, salt, verifier }]);
  });
}

export async function loginDemoUser(emailInput: string, password: string) {
  const email = normalizeEmail(emailInput);
  if (!isDemoEmail(email)) throw new AccountError("Enter your fictional college email ending in .example.");
  if (!password || password.length > 128) throw new AccountError("Enter your demo password.");
  const account = readAccounts(localStorage.getItem(accountsKey)).find((entry) => entry.email === email);
  if (!account || await passwordVerifier(password, account.salt) !== account.verifier) {
    throw new AccountError("That email and password did not match a demo account in this browser.");
  }
  await withAccountWrite(() => {
    if (!readAccounts(localStorage.getItem(accountsKey)).some((entry) => entry.id === account.id && entry.email === email)) {
      throw new AccountError("That email has changed. Try logging in with the updated address.");
    }
    localStorage.setItem(sessionKey, account.id);
    window.dispatchEvent(new Event(accountEvent));
  });
}

export function logoutDemoUser() {
  localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event(accountEvent));
}

export async function updateDemoUser(id: string, fields: Contact & { photo?: string }) {
  const contact = validateContact(fields);
  if (fields.photo !== undefined && !isLocalPhoto(fields.photo)) throw new AccountError("Choose a smaller fictional profile image.");
  await withAccountWrite(() => {
    const accounts = readAccounts(localStorage.getItem(accountsKey));
    const account = accounts.find((entry) => entry.id === id);
    if (!account || localStorage.getItem(sessionKey) !== id) throw new AccountError("Log in again to save your profile.");
    if (accounts.some((entry) => entry.id !== id && entry.email === contact.email)) {
      throw new AccountError("That college email is already used by another demo account.");
    }
    saveAccounts(accounts.map((entry) => entry.id === id ? { ...entry, ...contact, photo: fields.photo } : entry));
  });
}
