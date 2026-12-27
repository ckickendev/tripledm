const ALL = ["stone", "table", "board"];
const lab = [{ target: "stone", label: "Stone", place: "top" }];
export const STEPS = [
  { tab: "Overview", title: "A stone on a flat table",
    narration: "This smooth stone rests on its round belly. We spin it to the left, 30 turns per minute, and let go. Nobody touches it again. Can it stop and turn back the other way? Make a guess, then watch.",
    variant: "stubborn", sim: { skew: 1.72 }, callouts: lab },
  { tab: "It turns", title: "It shakes, stops and turns back",
    narration: "Yes. The stone begins to rock. The spin gets slower and stops. Then the stone turns the other way. In the model this takes 3.6 seconds.",
    variant: "stubborn", sim: { skew: 1.72 }, callouts: lab },
  { tab: "Other way", title: "The other way looks calm",
    narration: "Now spin it to the right. It keeps going for a long time. Without friction it would also turn back, but only after 25.9 seconds. A real stone has usually lost its spin to friction before that.",
    variant: "smooth", sim: { skew: 1.72 }, callouts: lab },
  { tab: "The secret", title: "The weight is a little crooked",
    narration: "The orange bar shows how the weight lies. It is turned by only 1.72 degrees against the shape of the belly. In the picture the angle is drawn 8 times larger. This tiny twist links the spinning and the rocking.",
    variant: "stubborn", sim: { skew: 1.72 }, callouts: [{ target: "weight", label: "Crooked weight", place: "top" }] },
  { tab: "Straight", title: "No twist, no turning back",
    narration: "Set the angle to 0. The weight now lies straight along the stone. It just keeps spinning and never turns back, whichever way you spin it.",
    variant: "stubborn", sim: { skew: 0 }, callouts: lab },
  { tab: "The energy", title: "Where does the spin go?",
    narration: "Spin turns into rocking, and rocking turns into spin the other way. The table pushes sideways on the stone at the point where they touch. So the stone breaks no law of physics.",
    variant: "stubborn", sim: { skew: 2.5 }, callouts: [{ target: "table", label: "The table pushes", place: "bottom" }] },
  { tab: "Try it", title: "Make it turn faster",
    narration: "Spin the stone to the left. Find a weight angle that makes it turn back in less than 2 seconds.",
    variant: "stubborn", sim: { skew: 1.72 }, callouts: lab,
    tryOut: {
      prompt: "Spin it left: make it turn back in less than 2 seconds.",
      checkSrc: "(sim) => sim.way === 1 && sim.turns === 1 && sim.turnTime < 2",
      successText: "A bigger angle links spinning and rocking more strongly. So the stone turns back sooner.",
    } },
].map((s, step) => ({ step, focus: null, reveal: ALL, tryOut: null, camera: { preset: "hero", zoom: 0.86 }, ...s }));
STEPS[3].reveal = [...ALL, "weight"];
