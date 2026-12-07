/** Which login message an error code from Supabase's sign-in deserves. */
export function signInError(code: string | null): "not-invited" | "link" | "google" {
  if (code === "signup_disabled" || code === "user_banned") return "not-invited";
  return code === "otp_expired" ? "link" : "google";
}
