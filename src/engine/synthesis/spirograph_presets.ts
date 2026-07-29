import type { SpirographParams } from "./spirograph_raw";

export interface SpirographPreset {
  name: string;
  description: string;
  params: SpirographParams;
}

/**
 * Well-known spirograph patterns.
 * Outer radius is in mm. Wheels use the compound hypotrochoid formula.
 * For single-wheel: penOffset close to radius = sharp cusps, small = smooth.
 * Symmetry degree = r / gcd(R, r) for single wheel.
 */
export const SPIROGRAPH_PRESETS: SpirographPreset[] = [
  {
    name: "Deltoid",
    description: "Classic 3-cusped hypocycloid (Steiner curve)",
    params: {
      outerRadius: 90,
      wheels: [{ radius: 30, penOffset: 30 }],
      revolutions: 3,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Astroid",
    description: "4-cusped star-like hypocycloid",
    params: {
      outerRadius: 80,
      wheels: [{ radius: 20, penOffset: 20 }],
      revolutions: 4,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "5-Petal Flower",
    description: "Classic Spirograph 5-petal bloom",
    params: {
      outerRadius: 96,
      wheels: [{ radius: 52, penOffset: 42 }],
      revolutions: 5,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Triangle",
    description: "Rounded triangular shape",
    params: {
      outerRadius: 96,
      wheels: [{ radius: 64, penOffset: 56 }],
      revolutions: 3,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Square",
    description: "Rounded square with 4 lobes",
    params: {
      outerRadius: 96,
      wheels: [{ radius: 72, penOffset: 60 }],
      revolutions: 4,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "8-Point Star",
    description: "Sharp 8-pointed star",
    params: {
      outerRadius: 96,
      wheels: [{ radius: 36, penOffset: 30 }],
      revolutions: 8,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Lotus",
    description: "7-lobed flower with pointed tips",
    params: {
      outerRadius: 105,
      wheels: [{ radius: 45, penOffset: 35 }],
      revolutions: 7,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Ring",
    description: "Near-circular with gentle 8-fold waves",
    params: {
      outerRadius: 96,
      wheels: [{ radius: 84, penOffset: 60 }],
      revolutions: 8,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Lace",
    description: "Intricate nested compound pattern",
    params: {
      outerRadius: 80,
      wheels: [
        { radius: 60, penOffset: 0 },
        { radius: 30, penOffset: 24 },
      ],
      revolutions: 10,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Double Rose",
    description: "Layered double-bloom compound",
    params: {
      outerRadius: 100,
      wheels: [
        { radius: 70, penOffset: 0 },
        { radius: 40, penOffset: 28 },
      ],
      revolutions: 10,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Fibonacci",
    description: "Golden-ratio inspired spiral compound",
    params: {
      outerRadius: 89,
      wheels: [
        { radius: 55, penOffset: 0 },
        { radius: 34, penOffset: 21 },
      ],
      revolutions: 10,
      resolution: 240,
      autoRevolutions: true,
    },
  },
  {
    name: "Knotwork",
    description: "Tightly-wound intricate knot",
    params: {
      outerRadius: 75,
      wheels: [
        { radius: 50, penOffset: 0 },
        { radius: 25, penOffset: 22 },
      ],
      revolutions: 15,
      resolution: 240,
      autoRevolutions: true,
    },
  },
];
