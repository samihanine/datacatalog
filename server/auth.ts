/**
 * Microsoft sign-in with a device code, through Microsoft Office's public client: no app registration, no admin
 * consent. The user types a code on Microsoft's page and the server receives a refresh token, kept in `.local/`
 * (never committed). Everything runs as that one user, on their computer.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CLIENT_ID = "d3590ed6-52b3-4102-aeff-aad2292ab01c";
const LOGIN = "https://login.microsoftonline.com/organizations/oauth2/v2.0";
const SCOPE = "https://analysis.windows.net/powerbi/api/.default offline_access openid profile";
const DIR = join(import.meta.dir, "..", ".local");
const FILE = join(DIR, "microsoft.json");

interface Kept {
  refreshToken: string;
  account: string;
  name?: string;
}
interface Pending {
  userCode: string;
  verificationUri: string;
  expiresAt: number;
  error?: string;
}
type Answer = Record<string, string | number | undefined>;

export interface AuthStatus {
  signedIn: boolean;
  account?: string;
  name?: string;
  signIn?: Pending;
  error?: string;
}

export class SignInRequired extends Error {
  constructor() {
    super("Not signed in to Microsoft: sign in from Settings.");
  }
}

let pending: Pending | undefined;
let access: { token: string; expiresAt: number } | undefined;

const kept = (): Kept | undefined => {
  try {
    return existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Kept) : undefined;
  } catch {
    return undefined;
  }
};
const keep = (value: Kept) => {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(value), { mode: 0o600 });
  chmodSync(FILE, 0o600);
};

const post = async (endpoint: string, params: Record<string, string>) =>
  (await (await fetch(`${LOGIN}/${endpoint}`, { method: "POST", body: new URLSearchParams(params) })).json()) as Answer;

const claimsOf = (token: string) =>
  JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as Record<string, string>;

const accept = (answer: Answer) => {
  access = {
    token: String(answer.access_token),
    // Asked again five minutes before it ends.
    expiresAt: Date.now() + (Number(answer.expires_in) - 300) * 1000,
  };
  return access.token;
};

let refreshing: Promise<string> | undefined;

/** A Power BI access token. Throws SignInRequired when nobody is signed in, or no longer. */
export async function accessToken(): Promise<string> {
  if (access && access.expiresAt > Date.now()) return access.token;
  refreshing ??= (async () => {
    const user = kept();
    if (!user) throw new SignInRequired();
    const answer = await post("token", {
      client_id: CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: user.refreshToken,
      scope: SCOPE,
    });
    if (!answer.access_token) {
      if (/invalid_grant|interaction_required/.test(String(answer.error))) throw new SignInRequired();
      throw new Error(String(answer.error_description ?? answer.error ?? "Microsoft refused the sign-in"));
    }
    if (answer.refresh_token) keep({ ...user, refreshToken: String(answer.refresh_token) });
    return accept(answer);
  })().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

/** The organization of the signed-in user. */
export const tenant = async () => claimsOf(await accessToken()).tid;

export async function authStatus(): Promise<AuthStatus> {
  const waiting = pending && pending.expiresAt > Date.now() ? pending : undefined;
  const user = kept();
  if (!user) return { signedIn: false, signIn: waiting };
  try {
    await accessToken();
    return { signedIn: true, account: user.account, name: user.name };
  } catch (error) {
    if (error instanceof SignInRequired) return { signedIn: false, signIn: waiting };
    return { signedIn: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Starts a sign-in and returns the code to type; the rest happens in the background. */
export async function signIn(): Promise<Pending> {
  if (pending && pending.expiresAt > Date.now() && !pending.error) return pending;
  const device = await post("devicecode", { client_id: CLIENT_ID, scope: SCOPE });
  if (!device.device_code) throw new Error(String(device.error_description ?? "Could not start the sign-in"));
  const mine: Pending = {
    userCode: String(device.user_code),
    verificationUri: String(device.verification_uri),
    expiresAt: Date.now() + Number(device.expires_in) * 1000,
  };
  pending = mine;
  void waitForUser(mine, String(device.device_code), Number(device.interval ?? 5));
  return mine;
}

async function waitForUser(mine: Pending, deviceCode: string, every: number) {
  let interval = every;
  while (pending === mine && mine.expiresAt > Date.now()) {
    await Bun.sleep(interval * 1000);
    if (pending !== mine) return;
    const answer = await post("token", {
      client_id: CLIENT_ID,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code: deviceCode,
    }).catch((): Answer => ({ error: "authorization_pending" }));
    if (answer.error === "authorization_pending") continue;
    if (answer.error === "slow_down") {
      interval += 5;
      continue;
    }
    // Signed out or started again meanwhile: this answer is no longer wanted.
    if (pending !== mine) return;
    if (!answer.access_token || !answer.refresh_token) {
      mine.error = String(answer.error_description ?? "The sign-in failed");
      return;
    }
    const claims = claimsOf(accept(answer));
    keep({
      refreshToken: String(answer.refresh_token),
      account: claims.upn ?? claims.unique_name ?? claims.oid ?? "Signed in",
      name: claims.name,
    });
    pending = undefined;
  }
}

export function signOut() {
  pending = undefined;
  access = undefined;
  rmSync(FILE, { force: true });
}
