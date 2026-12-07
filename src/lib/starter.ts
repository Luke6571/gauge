import type { SampleSet } from "./samples";

/**
 * A first notebook for people who have never met Gauge, or physics: a tour of the app in plain words, then two
 * everyday subjects to look around in. Marked as samples, like the sample universe, so it can be removed in one go.
 */
export const STARTER: SampleSet = {
  ordered: true,
  nodes: [
    // The tour
    { key: "start", title: "Start here", kind: "field", parent: null, description: "A two-minute tour of Gauge. No physics needed.", colour: "#4FC3E0" },
    {
      key: "blocks",
      title: "The five building blocks",
      kind: "hadron",
      parent: "start",
      text: "Gauge borrows its names from physics, but you don't need to know any. Think of a school notebook.\nA subject is a [[f|field]], a chapter is a [[h|hadron]], and each section of a chapter is a [[q|quark]]. A note that doesn't belong to any chapter is a [[l|lepton]], and a small side note is a [[nu|neutrino]].\nTogether they're called particles. The boxes below are this chapter's sections: click one to open it.",
    },
    { key: "f", title: "Field = a subject", kind: "quark", parent: "blocks", text: "The biggest box, such as Biology, French or Cooking. Everything you write lives inside a field.\nTo make one, go to the home screen (click Gauge, top left) and use New field." },
    { key: "h", title: "Hadron = a chapter", kind: "quark", parent: "blocks", text: "A big theme inside a subject, such as Cells in Biology. It has its own notes, and can hold sections called [[q|quarks]].\nThe one you came from, [[blocks]], is a hadron." },
    { key: "q", title: "Quark = a section", kind: "quark", parent: "blocks", text: "One idea inside a chapter. You're reading one now. Most of your notes will be quarks." },
    { key: "l", title: "Lepton = a note on its own", kind: "quark", parent: "blocks", text: "Something that belongs to the subject but not to any one chapter, such as a key date or a golden rule. [[taste]] is one." },
    { key: "nu", title: "Neutrino = a side note", kind: "quark", parent: "blocks", text: "A short extra that hangs off some words, like a note in the margin. Click these words to see [[nuex|one]]." },
    { key: "nuex", title: "I'm a neutrino", kind: "neutrino", parent: "nu", text: "I open beside what you're reading. Use me for examples, reminders and quick facts." },
    { key: "try", title: "Three things to try", kind: "hadron", parent: "start", text: "The quickest way to learn Gauge is to use it. Each box below takes about a minute, and you can't break anything." },
    { key: "write", title: "1. Write something", kind: "quark", parent: "try", text: "Click at the end of this sentence and start typing.\nType / on an empty line to add a heading, a list, a picture or a PDF. Everything saves by itself." },
    { key: "connect", title: "2. Connect two ideas", kind: "quark", parent: "try", text: "Select a few words, then choose Interact in the bar that appears. Pick a particle, and those words become a link, like this one to [[test]].\nLinks are the point of Gauge: they show how what you know fits together." },
    { key: "look", title: "3. Look at your map", kind: "quark", parent: "try", text: "Click Map at the top. Scroll to zoom in: subjects open into chapters, then sections. Every line is a link you made, such as [[connect|the one you just tried]].\nDouble-click anything to open it." },
    { key: "clear", title: "When you're done here", kind: "lepton", parent: "start", text: "Keep these samples as long as you like. To clear them, go to the home screen, scroll to the bottom and choose Remove samples. That deletes everything in them, including anything you typed, so put notes you want to keep in a field of your own.\nLost something? Press ⌘K on a Mac, or Ctrl+K on Windows, to find or make anything." },

    // An everyday subject: studying
    { key: "learn", title: "Learning well", kind: "field", parent: null, description: "How to study less and remember more.", colour: "#5FCB8E" },
    { key: "remember", title: "Remembering things", kind: "hadron", parent: "learn", text: "Reading something again feels useful, but it fades quickly. These habits feel harder and work better." },
    { key: "test", title: "Test yourself", kind: "quark", parent: "remember", text: "Close the book and say what you remember. The effort of pulling an answer out is what makes it stick, so try [[cards|flashcards]]. It works best when you also [[space|spread it out]]." },
    { key: "cards", title: "Good flashcards", kind: "neutrino", parent: "test", text: "One question, one answer. Say the answer out loud before you turn the card over." },
    { key: "space", title: "Spread it out", kind: "quark", parent: "remember", text: "Four half-hours on different days beat two hours in one go. Nearly forgetting, then remembering, strengthens the memory." },
    { key: "explain", title: "Explain it simply", kind: "quark", parent: "remember", text: "Pretend you're teaching a friend. Wherever you get stuck is what to study next, which makes this another way to [[test|test yourself]]." },
    { key: "focus", title: "Staying focused", kind: "hadron", parent: "learn", text: "Attention runs out. Plan for that instead of fighting it." },
    { key: "phone", title: "Put your phone away", kind: "quark", parent: "focus", text: "In another room works better than face down on the desk." },
    { key: "breaks", title: "Take real breaks", kind: "quark", parent: "focus", text: "Short, regular breaks keep you going for longer. A popular pattern is [[pomo|25 minutes on, 5 off]]. Stand up, and leave [[phone|your phone]] where it is." },
    { key: "pomo", title: "25 minutes on, 5 off", kind: "neutrino", parent: "breaks", text: "It's called the Pomodoro technique, after a kitchen timer shaped like a tomato." },
    { key: "sleep", title: "Sleep", kind: "lepton", parent: "learn", text: "Your brain files away the day's learning while you sleep. An early night often helps more than another hour of notes." },

    // Another, so there is something to connect
    { key: "cook", title: "Cooking", kind: "field", parent: null, description: "Simple ideas that make most food taste better.", colour: "#F0A43A" },
    { key: "flavour", title: "Building flavour", kind: "hadron", parent: "cook", text: "If a dish tastes flat, it usually needs one of these." },
    { key: "salt", title: "Salt", kind: "quark", parent: "flavour", text: "Brings out the flavours already there. Add a little at a time, and [[taste|taste]] in between. If it seems salty enough but still dull, try [[acid|something sour]]." },
    { key: "acid", title: "Something sour", kind: "quark", parent: "flavour", text: "Lemon, vinegar or yoghurt makes rich food taste lighter. Often all it needs is [[lemon|a squeeze of lemon]]." },
    { key: "lemon", title: "A squeeze of lemon", kind: "neutrino", parent: "acid", text: "Add it at the end. Cooking dulls the fresh taste." },
    { key: "brown", title: "Browning", kind: "quark", parent: "flavour", text: "Golden-brown food tastes of more. Dry it first and don't crowd the pan, or it steams instead." },
    { key: "eggs", title: "Eggs", kind: "hadron", parent: "cook", text: "Cheap, quick and good practice. Nearly everything about cooking eggs is about heat." },
    { key: "boil", title: "Boiled eggs", kind: "quark", parent: "eggs", text: "Lower them into boiling water: about 6 minutes for a runny yolk, 10 for a firm one. Then cool them in cold water." },
    { key: "scramble", title: "Scrambled eggs", kind: "quark", parent: "eggs", text: "Low heat, keep stirring, and take them off just before they look done. They keep cooking in the pan. Finish with a pinch of [[salt|salt]]." },
    { key: "taste", title: "Taste as you go", kind: "lepton", parent: "cook", text: "The one habit that improves everything. It's the same idea as when you [[test|test yourself]]: find out how you're doing while you can still fix it." },
  ],
};
