/** Controller colours by palette slot (`territoryView.factionSlot`); the legend names each one, so colour is never the only cue. */
export const FACTION_STYLE: { fill: string; stroke: string; swatch: string }[] = [
  { fill: 'fill-violet-400', stroke: 'stroke-violet-300', swatch: 'bg-violet-400' },
  { fill: 'fill-orange-400', stroke: 'stroke-orange-300', swatch: 'bg-orange-400' },
  { fill: 'fill-fuchsia-400', stroke: 'stroke-fuchsia-300', swatch: 'bg-fuchsia-400' },
  { fill: 'fill-yellow-300', stroke: 'stroke-yellow-200', swatch: 'bg-yellow-300' },
];

export const styleOf = (slot: number) => FACTION_STYLE[slot] ?? FACTION_STYLE[0]!;
