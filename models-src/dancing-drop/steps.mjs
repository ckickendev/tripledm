const ALL = ["mine", "rival", "board"];
const both = [{ target: "mine", label: "Your plate", place: "top" }];
export const STEPS = [
  { tab: "Overview", title: "Two hot plates, two drops",
    narration: "Two equal drops of water land on two hot metal plates. The left plate is at 190 degrees Celsius. The right plate is hotter, at 220 degrees. Does the drop on the hotter plate vanish first? Make a guess, then watch.",
    variant: "cool", sim: { temp: 220 }, callouts: both },
  { tab: "Cooler", title: "Warm plates sizzle it away",
    narration: "Set the right plate to 180 degrees. Both drops spread out, sizzle and are gone in seconds: 7 seconds on your plate and 10 seconds on the other. The water touches the metal, so heat flows in fast.",
    variant: "cool", sim: { temp: 180 }, callouts: both },
  { tab: "The jump", title: "Then the drop refuses",
    narration: "Now go up to 220 degrees. The drop does not spread. It rolls up into a bead, slides around and lasts 73 seconds. The cooler plate dries its drop in 10 seconds.",
    variant: "cool", sim: { temp: 220 }, callouts: both },
  { tab: "Why", title: "It floats on its own steam",
    narration: "The bottom of the drop turns to steam at once. This steam layer is only about 0.2 millimeters thick, but it holds the drop up. Steam carries heat badly, so the rest of the drop boils away slowly.",
    variant: "cool", sim: { temp: 220 }, callouts: [{ target: "steam", label: "Steam layer", place: "top" }] },
  { tab: "Too hot", title: "Very hot is faster again",
    narration: "Heat has the last word. At 350 degrees the drop still floats, but it lasts only 43 seconds. That is less than at 220 degrees, and still far more than at 190 degrees.",
    variant: "hot", sim: { temp: 220 }, callouts: both },
  { tab: "The surface", title: "The jump is not a fixed number",
    narration: "This curve comes from one plate. In another lab the jump came near 171 degrees on polished aluminum and near 250 degrees on a rougher one. So your pan at home can behave differently.",
    variant: "cool", sim: { temp: 205 }, callouts: [{ target: "board", label: "One plate only", place: "bottom" }] },
  { tab: "Try it", title: "Keep the drop alive",
    narration: "Move the slider and find the plate temperature where your drop lasts the longest: 73 seconds.",
    variant: "cool", sim: { temp: 190 }, callouts: both,
    tryOut: {
      prompt: "Make your drop last 73 seconds.",
      checkSrc: "(sim) => sim.life >= 73",
      successText: "That is the peak of the measured curve. A cooler plate and a much hotter plate both dry the drop sooner.",
    } },
].map((s, step) => ({ step, focus: null, reveal: ALL, tryOut: null, camera: { preset: "hero", zoom: 0.92 }, ...s }));
STEPS[3].reveal = [...ALL, "steam"];
