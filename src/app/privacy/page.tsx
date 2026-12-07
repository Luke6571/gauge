import type { Metadata } from "next";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = { title: `Privacy · ${APP_NAME}` };

const SECTIONS: [string, string][] = [
  ["What is kept", "Your email address, the basic profile Google shares when you sign in with it (your name and picture), and the notes and files you add."],
  ["What it is used for", "Signing you in and showing you your own notes. Nothing is sold, used for advertising, or shared for anyone else’s purposes. Your Google information is used only for signing in."],
  ["Where it is kept", "With the services that run the app: Supabase (accounts and notes), Cloudflare and Backblaze (files) and Vercel (the website). It may be stored outside your country."],
  ["Who can see it", "Other people who use the app can’t see your notes. The person who runs it and invited you manages the database and file storage, so they could technically reach them."],
  ["Claude", "If you make a Claude key and connect your own Claude account, what Claude reads from your notes is sent to Anthropic under your agreement with them. You can turn the key off in Settings."],
  ["Cookies", "Cookies and browser storage keep you signed in and remember your layout. There is no advertising or tracking."],
  ["Leaving", "If you are removed, your account and notes are kept in case you come back. To have them deleted, ask the person who invited you. You can also disconnect the app in your Google account."],
];

/** Open to everyone: Google asks for it before strangers may see the sign-in screen. */
export default function Privacy() {
  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p className="text-[var(--muted)]">{APP_NAME} is a private, invite-only app for study notes. Last updated 8 December 2026.</p>
      {SECTIONS.map(([title, body]) => (
        <section key={title} className="space-y-1">
          <h2 className="font-semibold">{title}</h2>
          <p>{body}</p>
        </section>
      ))}
    </main>
  );
}
