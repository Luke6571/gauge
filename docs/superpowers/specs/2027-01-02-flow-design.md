# Flow: finding, moving and picking up again

## Why
The user wants Gauge to be better than Notion: elegant, beautiful, quick. Gauge already has its own look (field lines, the
map, serif notes). What lets it down is moving through 900 notes: search is an A–Z of names, the sidebar is empty while it
loads, nothing leads to the next note, and home forgets where you were.

## Decided with the user
- Better than Notion, in every way; elegant and beautiful. Builder decides the design and shows it.

## My calls
- Keep the look (gold foil and litmus, the fonts, field lines). Improve how it flows, and quieten the frame.
- **⌘K** opens on what you read last. Typing finds names (best match first, with field and colour), words inside notes, and
  commands. The chosen row is previewed: its first lines and first formula.
- **Hovering a link** shows the same preview.
- **The sidebar** is drawn at once from what this browser remembers, then refreshed. ⌘\ hides it.
- **The header stays** while scrolling and names the note you are in.
- **Previous and next** at the foot of a note, in the sidebar's order; [ and ] do the same.
- **Home** offers the last few notes. **?** lists the shortcuts.
- Loading shows the shape of what is coming, not the word "Loading".

## Approaches
- *Refine the flow, keep the identity (chosen).* Most gain in daily use, nothing to relearn.
- A new look from scratch. Striking, but throws away what already makes Gauge unlike anything else.
- Copy Notion's layout. Familiar, and by definition not better.

## Not now
Working offline; several people in one note; tests made from your notes.

## Constraints
No database change. What is remembered stays in this browser under `gauge:` keys, which logging out clears.
