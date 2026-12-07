import { createServerSupabase } from "@/lib/supabase/server";
import { SignOut } from "./SignOut";

/** "Log out" in the header, when someone is signed in. Read from the sign-in token, with no call to Supabase. */
export async function HeaderLogOut() {
  const { data } = await (await createServerSupabase()).auth.getClaims();
  return data?.claims?.sub ? <SignOut /> : null;
}
