const ALL = ["tower", "ground", "air", "block", "wind", "sun", "arch", "foot", "first", "second", "third", "antenna", "names", "lattice", "board"];
const CLOSE = ALL.filter((id) => id !== "board");
const CALM = { temp: 10, sun: 0 };
export const STEPS = [
  { tab: "The question", title: "Iron against air", variant: "tube", reveal: ALL,
    narration: "This is the Eiffel Tower, 330 meters tall. Now put a round tube around it that just touches the corners of its base. Which is heavier: all the iron, or the air in the tube?",
    camera: { preset: "hero", zoom: 1 }, sim: CALM, callouts: [] },
  { tab: "Four legs", title: "Start at the ground", variant: "tube", reveal: CLOSE,
    narration: "The base is a square, 125 meters on each side. Four legs lean inward and carry the tower. The big arches between them are 74 meters wide, but they are mostly decoration.",
    camera: { preset: "base", zoom: 1 }, sim: CALM, callouts: [{ target: "arch", label: "Arch, 74 m wide", place: "bottom" }, { target: "foot", label: "Stone foot", place: "right" }] },
  { tab: "Three floors", title: "Go up floor by floor", variant: "tube", reveal: CLOSE,
    narration: "The floors are at about 57, 115 and 276 meters. Above the second floor the four legs join into one. The names of 72 scientists and engineers are written around the first floor.",
    camera: { preset: "floors", zoom: 1 }, sim: CALM, callouts: [{ target: "second", label: "Second floor, 115 m", place: "right" }, { target: "first", label: "First floor, 57 m", place: "right" }] },
  { tab: "The answer", title: "The air is heavier", variant: "tube", reveal: ALL,
    narration: "At 10 degrees the air in the tube weighs about 9,900 tonnes. The iron weighs 7,300. Look at the small dark block on the ground. That is all the iron, melted into one cube. The rest is empty space.",
    camera: { preset: "hero", zoom: 1 }, sim: CALM, callouts: [{ target: "block", label: "All the iron", place: "right" }] },
  { tab: "The wind", title: "Why it has this shape", variant: "tube", reveal: ALL,
    narration: "The tower must stand in strong wind. In one plan, Eiffel let the wind push twice as hard at the top as at the ground. The curve of the tower follows the force of the wind. The lower part, in yellow, was made extra strong.",
    camera: { preset: "hero", zoom: 1 }, sim: CALM, callouts: [] },
  { tab: "A smaller box", title: "Change the shape, change the answer", variant: "box", reveal: ALL,
    narration: "Now use a square box in place of the tube. It holds about 6,300 tonnes of air, and the iron wins. So the famous sentence is true for the round tube, but not for every shape.",
    camera: { preset: "hero", zoom: 1 }, sim: CALM, callouts: [] },
  { tab: "The sun", title: "Make the tower lean", variant: "sun", reveal: ALL,
    narration: "The sun warms one side, that side gets longer, and the top moves away from the sun. In August 1894 the top was 15 centimeters from its normal place. Open Tune and make it move that far.",
    camera: { preset: "hero", zoom: 1 }, sim: CALM, callouts: [],
    tryOut: {
      prompt: "Stay on Sun on one side. Make the sunny side warmer until the top moves 14 to 16 cm.",
      checkSrc: "(sim) => sim.way === 'sun' && sim.lean >= 14 && sim.lean <= 16",
      successText: "Right. In this model, 12 or 13 degrees between the two sides is enough.",
    } },
].map((s, step) => ({ step, focus: null, tryOut: null, ...s }));
