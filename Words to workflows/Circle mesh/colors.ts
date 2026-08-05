export const colors = [
  "pink",
  "purple",
  "teal",
  "green",
  "orange",
  "red",
  "sky",
] as const;

export type Color = (typeof colors)[number];
