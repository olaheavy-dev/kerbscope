import type { ExamplePart } from "../partWords";

export const examples = {
  disc: {
    title: "Brake disc wear",
    good: "Good disc",
    bad: "Worn disc",
    intact: "Flat, smooth surface",
    damage: "Grooves and a raised edge",
    zoom: "Zoom in",
    hint: "Drag either disc to turn both together.",
    detail: "Drag either disc to turn both together.",
    explanation:
      "When you brake, the pads press against the disc to slow the wheel. In this example, the pads have worn grooves into the disc and left a raised lip at the edge.",
    question:
      "Has a garage checked the front discs since the MOT? Can I see the report or invoice?",
  },
  tyre: {
    title: "Tyre tread wear",
    good: "Good tyre",
    bad: "Worn tyre",
    intact: "Deep grooves",
    damage: "Tread level with the bars",
    zoom: "Wear bars",
    hint: "Drag either tyre to turn both together.",
    detail: "The rings mark the wear bars. Drag to change the angle.",
    explanation:
      "The grooves help clear water from under the tyre. Small bars sit inside the grooves. On the worn tyre, the tread is level with these bars.",
    question: "Has this tyre been replaced since the MOT? Can I see the invoice?",
  },
  spring: {
    title: "Coil springs",
    good: "Good spring",
    bad: "Broken spring",
    intact: "Bottom coil intact",
    damage: "Lower end snapped",
    zoom: "See the break",
    hint: "Drag either spring to turn both together.",
    detail: "The rough end shows where the coil broke.",
    explanation:
      "Coil springs support the car’s weight and compress over bumps. In this example, part of the bottom coil has snapped off, leaving a rough end.",
    question: "Has the broken spring been replaced since the MOT? Can I see the invoice?",
  },
  bush: {
    title: "Suspension bushes",
    good: "Good bush",
    bad: "Worn bush",
    intact: "Rubber intact",
    damage: "Rubber split",
    zoom: "See the split",
    hint: "Drag either bush to turn both together.",
    detail: "Follow the split in the rubber on the right.",
    explanation:
      "A bush cushions a joint in the suspension and helps reduce vibration. In this example, the rubber between the two metal sleeves has split.",
    question: "Has this bush been replaced since the MOT? Can I see the invoice?",
  },
} satisfies Record<ExamplePart, Record<string, string>>;
