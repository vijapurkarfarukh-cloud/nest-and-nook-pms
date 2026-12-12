export interface PropertyColor {
  solid: string;
  soft: string;
  ink: string;
}

/**
 * Distinct, calm colors for an open-ended property list.
 * Index 0 is the oldest home, then each newer home takes the next color.
 * The list cycles after eight, so a fourth or fifth home still gets its own color.
 */
export const PROPERTY_PALETTE: PropertyColor[] = [
  { solid: "#1B6B45", soft: "#E5F4EB", ink: "#0E3D27" },
  { solid: "#8C5A0C", soft: "#F8F1DE", ink: "#5C3A08" },
  { solid: "#1E5E86", soft: "#E5F1F8", ink: "#12344C" },
  { solid: "#8A3B2E", soft: "#F8EBE7", ink: "#5C261C" },
  { solid: "#68407A", soft: "#F3EAF6", ink: "#3B2346" },
  { solid: "#0F6E68", soft: "#E3F4F2", ink: "#0A3F3B" },
  { solid: "#5A632C", soft: "#F1F3E4", ink: "#33381A" },
  { solid: "#3A4688", soft: "#E9EBF6", ink: "#222850" },
];

export const NEUTRAL_PROPERTY_COLOR: PropertyColor = {
  solid: "#6E675C",
  soft: "#F3F0EA",
  ink: "#3C3832",
};

export function propertyColorMap(
  properties: Array<{ id: string; created_at?: string | null }>,
): Map<string, PropertyColor> {
  const sorted = [...properties].sort((a, b) => {
    const left = a.created_at ?? "";
    const right = b.created_at ?? "";

    if (left < right) return -1;
    if (left > right) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });

  const colors = new Map<string, PropertyColor>();

  sorted.forEach((property, index) => {
    colors.set(
      property.id,
      PROPERTY_PALETTE[index % PROPERTY_PALETTE.length],
    );
  });

  return colors;
}
