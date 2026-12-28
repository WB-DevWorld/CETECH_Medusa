// Who may use Medusa Admin (CM-067, SECURITY.md):
// - a person must be an Admin user at the moment of each request;
// - with STAFF_SECOND_STEP=required, a person who has not confirmed this sign-in with a code from their phone
//   reaches only their own profile, where the second step is switched on;
// - a staff sign-in is made only for an address that was invited, with a password that is not easy to guess.
// Medusa's own second step (TOTP) does the rest: the code, the recovery codes, and at most ten wrong codes in
// 15 minutes for one person. API keys, the Commerce Bridge's too, belong to programs and have no second step.
//
// This file needs no Medusa, so the tests can run it directly.

export const PASSWORD_LENGTH = 12

export const secondStepRequired = (env: Record<string, string | undefined> = process.env) => env.STAFF_SECOND_STEP?.trim() === "required"

type Auth = { actor_id?: string; actor_type?: string; mfa_challenge_completed_at?: string | null } | undefined

/** A person signed in to Admin; not a key, and not somebody who is only accepting an invitation. */
export const isPerson = (auth: Auth): auth is { actor_id: string; actor_type: string } => auth?.actor_type === "user" && !!auth.actor_id

export const passedSecondStep = (auth: Auth) => !!auth?.mfa_challenge_completed_at

// What Admin's own frame and the profile page read. Without the layouts the profile page never finishes loading.
// None of it is about orders, customers or products.
const PROFILE_READS = /^\/admin\/(?:users\/me|stores|locales|feature-flags|plugins|modules|layouts\/configurations|layouts\/[\w.-]+\/configuration)$/

/** What a person may still ask when the second step is required and this sign-in has not passed it. */
export function openWithoutSecondStep(method: string, url: string): boolean {
  const path = String(url || "").split("?")[0].replace(/\/+$/, "")
  return (method === "GET" || method === "HEAD") && PROFILE_READS.test(path)
}

export const SECOND_STEP_MESSAGE = "Your sign-in needs a second step. Open your profile (your name, bottom left), switch on two-factor authentication, then sign out and sign in again with the code from your phone."

const EASY = /^(.)\1*$|password|qwerty|12345|cetech|medusa|matlao/i

/** Why a new staff password is refused, in words for the person, or null. */
export function passwordProblem(password: unknown, email?: unknown): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_LENGTH) return `Choose a password of at least ${PASSWORD_LENGTH} characters. Three or four words together work well.`
  const name = typeof email === "string" ? email.trim().toLowerCase().split("@")[0] : ""
  if (EASY.test(password) || (name.length >= 4 && password.toLowerCase().includes(name))) return "This password is easy to guess. Leave out names, the shop's name, and words like \"password\"."
  return null
}

type Invite = { email?: string | null; accepted?: boolean | null; expires_at?: Date | string | null }

/** Whether this address has an invitation that is still open. */
export function isInvited(email: unknown, invites: Invite[], now = Date.now()): boolean {
  const wanted = typeof email === "string" ? email.trim().toLowerCase() : ""
  return !!wanted && invites.some((i) => !i.accepted && i.email?.trim().toLowerCase() === wanted && !!i.expires_at && new Date(i.expires_at).getTime() > now)
}
