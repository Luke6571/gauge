# Lattice: tables inside a note

Status: approved 2026-12-08. "My call" marks choices the user hasn't made.

## Intent

The user wants Notion-style databases in Gauge, under Gauge's own name. A **lattice** is a block called
up inside a note with `/lattice`, the way `/tabs` works today. This round is the table only.
They haven't said what they will keep in one first, so nothing here assumes a particular use.

## Decided with the user

- The name is **Lattice**. A column is an **observable**.
- Observable types keep their ordinary names: Text, Number, Select, Multi-select, Status, Date, Person,
  Files & media, Checkbox, URL, Email, Formula, ID.
- A new lattice has **one column: Name (Text)**. Columns are added freely and can be renamed.
- Lattices and their rows never appear on the map.
- One lattice holds many tables, shown as tabs.
- Rows can be sorted and filtered by their observables.
- A button at the bottom adds a row.

## What people see

A new lattice:

    [ Table 1 ] [ + ]                     Filter   Sort
    | Name                          |  +  |
    |                               |     |
    | + New row                           |

After some use:

    [ Particles ] [ Experiments ] [ + ]   Filter 1   Sort 1
    | ID   | Name     |  Mass | Discovered | Progress |  +  |
    | PZ-1 | Electron | 0.511 | 1897       | Done     |     |
    | PZ-2 | Muon     | 105.7 | 1936       | Doing    |     |
    | + New row                                             |

- **`/lattice`** also answers to "table" and "database". BlockNote's plain Table stays.
- **`+` after the last column** lists the types. Choosing one adds a column named after its type,
  ready to rename.
- **A column's heading** opens: rename, change type, sort, filter, move left or right, delete, and the
  type's own settings. Its edge drags to resize.
- **A row** has a menu: duplicate, delete.
- **A wide table** scrolls sideways inside the note.
- **Tabs** copy Gauge's `/tabs`: `+` adds, right-click renames or deletes, and the open one is remembered in
  this browser. Each tab is a separate table with its own columns, rows, sorts and filters (my reading
  of "hold many tables"; Notion's tabs are usually views of one table).
- **Name** can be renamed but not deleted or changed to another type (my call; Notion does the same).
- **A new lattice** starts with one empty row (my call).
- **Keyboard** (my call): Enter edits, or saves and moves down; Tab moves right; Escape cancels.

## Observables

| Type | A cell holds | Settings |
|---|---|---|
| Text | Writing | |
| Number | A number | Plain, comma or percent |
| Select | One option | Options: name, colour, order |
| Multi-select | Several options | Same |
| Status | One option in To-do, In progress or Complete. Starts with Not started, In progress, Done | Options in each group |
| Date | A day, with optional end and time | |
| Person | One or more names | The column's list of names |
| Files & media | Uploads or links; pictures show small | |
| Checkbox | Ticked or not | |
| URL | A link that opens in a new tab | |
| Email | An address that opens the mail app | |
| Formula | A worked-out value, not editable | The formula |
| ID | A number given automatically, not editable | Prefix |

- **Person** is a list of names typed by the user, because accounts can't see one another.
- **ID** counts from 1 in each table. Adding the column numbers existing rows. Deleted numbers are not
  reused. A table has at most one ID column.
- **URL**: only `http`, `https` and `mailto` addresses become clickable.
- **Files** count towards the shared storage and have the limits Gauge already applies.
- **Changing a type** converts what it can. If any values would be lost, it says how many and asks first.

### Formula

- Columns are used by name: `Mass * 2`. Names with spaces or symbols use `prop("Half life")`.
- Renaming a column updates its formulas. Deleting one makes them show an error.
- Formulas may use other formulas; a loop shows an error.
- Results are text, a number, a date, or true/false (shown as a checkbox).
- Operators: `+ - * / % ^`, `== != > >= < <=`, `and or not`, `a ? b : c`.
- Functions: `if`, `empty`, `length`, `contains`, `replace`, `lower`, `upper`, `concat`, `format`,
  `toNumber`, `round`, `floor`, `ceil`, `abs`, `sqrt`, `min`, `max`, `sum`, `now`, `today`, `dateAdd`,
  `dateSubtract`, `dateBetween`, `formatDate`, `year`, `month`, `day`.
- The formula box shows the first row's result while typing, or what's wrong.

### Sort

Any number of sorts, applied in order, each ascending or descending. Select, Multi-select and Status
follow their option order. Empty cells come last. Sorting doesn't change the rows' own order.

### Filter

Rules joined by "all" or "any", plus groups of rules one level deep (my call; Notion allows three).

| Types | Rules |
|---|---|
| Text, URL, Email | is, is not, contains, doesn't contain, starts with, ends with |
| Number, ID | =, ≠, >, ≥, <, ≤ |
| Select, Status | is, is not (any of several) |
| Multi-select, Person | contains, doesn't contain |
| Date | is, before, after, between; today, past week, next week |
| Checkbox | is ticked, is not ticked |
| Formula | The rules for its result |

All but Checkbox and ID, and including Files & media, also have "is empty" and "is not empty". Sorts and filters
are saved with the table. A row added while a filter is on stays visible until the filter, sort or tab
changes, so it doesn't vanish while being filled in.

## Non-goals this round

- Board, calendar, gallery, list, timeline and chart views.
- Links between lattices, rollups and grouping.
- **Rows opening as their own pages.** Suggested earlier, left out now (my call): each would need its own
  note with its own links and search. The design below leaves room for it.
- Claude editing lattices, live collaboration, spreadsheet import or export.

## Anti-goals

- Losing a cell's contents: by closing the page mid-edit, by changing a type, or by editing in two windows.
- Slowing down notes that have no lattice.
- Running a formula as program code.

## Approaches

The user decided lattices are blocks off the map. How they're stored is my call.

- **Inside the note's own saved content (chosen).** Gauge's autosave, "changed in another window" check,
  undo, copy and paste, privacy and file clean-up all apply already. No database change. Cost: each edit
  saves the whole note, so it suits hundreds of rows, not tens of thousands.
- Separate database tables for rows and cells. Handles huge lattices, but needs its own saving, undo,
  conflict, copying and deletion rules, plus a change to the live database.
- Each row as a particle. Ruled out by the user.

## Constraints

- `@blocknote` 0.57, React 19, Next 16; read the bundled Next docs first. No new paid services.
- Every cell is tied to ids, not names: tables, columns, rows and options each have one.
- File cells store `/api/files/<id>`, the form the clean-up in `src/lib/notes.ts` looks for.
- A lattice's text joins the note's plain text, so search and Claude can read it.
- Damaged or unknown lattice data shows a message and is kept, never overwritten.
- Target: 500 rows by 10 columns stays smooth to type in, and fits the server's limit on one save.

## Done means

- Everything above works in the browser, in light and dark, including inside a `/tabs` tab.
- Tests cover formulas, sorting, filtering, type changes, ID numbering and file retention; browser tests
  cover creating, editing, reloading, undo, and closing the page mid-edit.

## Left to the builder

File layout, exact look within Gauge's style, formula error wording, and limits on lengths and counts.
