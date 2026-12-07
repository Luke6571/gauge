# Multiple users

Replaces the "Multi-user" non-goal in `2026-12-04-gauge-design.md`. Sharing and collaboration stay non-goals.

## Why

The user wants other people to be able to use Gauge, at no extra cost. They haven't said who or how
many; this assumes a handful of people they know.

Success: an invited person clicks "Continue with Google" and has their own empty Gauge. They can't
see anyone else's work, and the user's own Gauge is unchanged.

## Decided with the user

- **Notes:** everyone sees only their own notes and map.
- **Joining:** only people the user invites.
- **Sign-in:** Google for invited people.
- **Claude:** everyone can connect their own Claude, limited to their own notes.
- **Storage:** one shared pool (about 20 GB), first come, first served. No new provider for now.

## What people see

Settings, for the user (the admin):

```
People
  you@example.com       You
  sam@gmail.com         Joined              Remove
  alex@gmail.com        Not signed in yet   Remove
  [ email address               ] [ Invite ]

Claude
  Your key was made on 8 Dec.   [ Replace ] [ Turn off ]

Storage (shared by everyone)
  R2 ...  B2 ...  Total ...

[ Sign out ]
```

Everyone else sees the same page without "People". Login gains a "Continue with Google" button above
the email form.

Invite sends no email: the page says "Send them this address: <app URL>". A Google account that
isn't invited lands on login with "That account hasn't been invited."

## Approaches

**Sign-in**
- **Google (chosen).** No emails to lose, no passwords to reset. Needs one Google Cloud setup, and a Google account each.
- Emailed links. Supabase's built-in email only reaches the project's team, so this needs a mailbox connected to send them.
- Passwords. No email needed, but the user resets forgotten ones by hand.

**Knowing who is invited** (builder's call)
- **A mark on the Supabase account (chosen).** The mark travels in the sign-in token, so checking it needs no database call; round 5 made sign-in checks local for speed. Cost: removing someone can take up to an hour to apply.
- A members table checked on every request. Removal is instant, but every page load waits for it.

**Keeping the connector to one person's notes** (builder's call)
- **A wrapper around the database client that always applies the owner (chosen).** One place to get right.
- Adding an owner filter to each query by hand. One forgotten filter leaks notes.

## Design

### Accounts
- `ALLOWED_USER_ID` stays, meaning the admin. A member is the admin, or an account whose
  `app_metadata.gauge_member` is true. Only the service role can write `app_metadata`.
- `requireOwner` becomes `requireMember`; new `requireAdmin` guards the People actions. `proxy.ts` and
  `ReviewCount` use the same member check.
- Invite: create the account (email confirmed, marked as a member). Supabase sign-ups stay off.
  Google sign-in should attach to that account by its matching email.
- Remove: clear the mark and ban the account. Their notes are kept, and inviting them again restores
  everything. The admin can't be removed.

**Check first:** Supabase documents matching by email, but not together with sign-ups turned off.
Test this before building the rest. If it fails, stop and agree another sign-in method.

### Privacy
Row-level security already limits each table to its owner's rows. One migration closes the gaps:
- A row may only point at rows with the same owner (a page's parent, a note's page, a link's two
  ends, a file's page and note).
- A file's storage key must start with its owner's id.

### Storage
A database function returns everyone's total bytes per bucket and nothing else. Uploads and the
Settings meter both use it, so the existing 9.5 GB per-bucket limits apply to everyone together.
Two uploads at the same moment can pass the check together; the space left under each 10 GB
allowance absorbs small overlaps, but isn't a guarantee.

### Claude connector
- New table `mcp_tokens`: one key per person, stored only as a hash. A key is shown once. Only the
  server can read the table.
- A request's key identifies its person; banned or removed people are refused.
- Every tool runs through the owner-applying wrapper. `search_headings` gains an owner filter, since
  the wrapper can't reach inside a database function.
- The existing `GAUGE_MCP_TOKEN` keeps working, limited to the admin's notes.

### Shared computers
Signing out clears Gauge's saved layout (open sidebar items, tabs) from that browser.

## Goals
Invite and remove people; Google sign-in; private maps; correct shared storage limit; a Claude key each.

## Non-goals
Sharing or editing together; per-person storage limits; open sign-up; invitation emails; permanently
deleting a removed person's notes; more storage.

## Anti-goals
- Anyone seeing, changing or linking to someone else's notes or files, including through Claude.
- The user losing access to their account or notes.
- Uploads passing the free storage because each person's use is counted separately.
- Pages loading more slowly.

## Constraints
- Free plans only. Supabase's free 500 MB for written notes is also shared by everyone.
- Ask before applying the migration to the live database.
- The user sets up Google themselves (Google Cloud and Supabase dashboards), with written steps in the README.
- Others can only reach Gauge at a public web address. Whether it's deployed yet isn't recorded in the repo.

## Testing
- Database tests with two people: neither can read, change, or point at the other's rows; totals include both.
- Connector tests with two keys: every tool, including search, reading files and marking as processed.
- Sign-in tests: admin, member, removed member, and uninvited account.
- By hand: one real invite through Google.

## Left to the builder
Wording and layout within the sketch above, key format, names in code.
