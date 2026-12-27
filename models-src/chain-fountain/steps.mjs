const ALL = ["jar", "chain", "floor", "board", "top"];
const top = [{ target: "top", label: "Chain top", place: "top" }];
export const STEPS = [
  { tab: "Overview", title: "A jar, a chain and gravity",
    narration: "A long chain lies in a jar 3 meters above the floor. One end hangs over the edge and starts to fall. Its weight pulls the rest out. Can the chain rise above the jar all by itself? Make a guess, then watch.",
    variant: "ball", sim: { drop: 3 }, callouts: [{ target: "jar", label: "Jar", place: "right" }] },
  { tab: "The jump", title: "The chain leaps up",
    narration: "Yes. The chain speeds up, lifts off the edge and forms an arch in the air. With a jar 3 meters up, the arch grows to 43 centimeters above the jar. The chain runs at about 6 meters per second.",
    variant: "ball", sim: { drop: 3 }, callouts: top },
  { tab: "Lower jar", title: "Less drop, smaller arch",
    narration: "Put the jar only 1 meter above the floor. The arch is now about 14 centimeters high. The measured rule is simple: the chain rises by about 14 percent of the drop.",
    variant: "ball", sim: { drop: 1 }, callouts: top },
  { tab: "Measured", title: "Real chains did this",
    narration: "The black squares are measured fountains, made with a 50 meter chain of small metal balls. The line is the model. Its two force numbers were fitted to this kind of chain, so the model does not prove the cause.",
    variant: "ball", sim: { drop: 4 }, callouts: [{ target: "top", label: "Chain top", place: "top" }] },
  { tab: "The cause", title: "A push from below?",
    narration: "Being pulled is not enough to make an arch. The leading idea is a push: each piece tips up as it is pulled, and its other end presses on the pile below. The pile presses back. A later paper says the push is not always needed. The cause is still debated.",
    variant: "ball", sim: { drop: 3 }, callouts: [{ target: "push", label: "Push idea", place: "top" }] },
  { tab: "Other chain", title: "Not every chain does it",
    narration: "Now try heavy beads with long pieces of thin thread between them. A bead cannot tip and press on the pile. In the experiment this chain ran out of the jar, but it made no fountain.",
    variant: "loose", sim: { drop: 3 }, callouts: top },
  { tab: "Try it", title: "Make the arch half a meter high",
    narration: "Use the ball chain. How high must the jar be, so that the chain rises half a meter, which is 50 centimeters, above it?",
    variant: "ball", sim: { drop: 2 }, callouts: top,
    tryOut: {
      prompt: "Ball chain: make it rise at least 50 cm above the jar.",
      checkSrc: "(sim) => sim.push === 1 && sim.riseCm >= 50",
      successText: "The jar must be at least 3.5 meters up. More drop, more speed, higher arch.",
    } },
].map((s, step) => ({ step, focus: null, reveal: ALL, tryOut: null, camera: { preset: "hero", zoom: 0.96 }, ...s }));
STEPS[4].reveal = [...ALL, "push"];
