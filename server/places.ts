/**
 * Where the visuals of a report page really are. Power BI's embedding library gives a grouped visual its place within
 * its group, not on the page: each visual is found again in the drawing, by its size and its place in what holds it.
 */
import type { Box } from "@shared/guide";

export interface NamedBox extends Box {
  id: string;
}
/** A visual as drawn (page pixels), and the origin of what holds it: the page, or its group. */
export interface DrawnBox extends Box {
  hx: number;
  hy: number;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 4;

/** The place on the page of each visual; `missing` counts those not found, left where the library says. */
export function matchPlaces(visuals: NamedBox[], drawn: DrawnBox[]): { places: Map<string, Box>; missing: number } {
  const places = new Map<string, Box>();
  const taken = new Set<DrawnBox>();
  const same = (v: NamedBox, d: DrawnBox) => !taken.has(d) && near(d.w, v.w) && near(d.h, v.h);
  const take = (v: NamedBox, d: DrawnBox | undefined) => {
    if (!d) return;
    taken.add(d);
    places.set(v.id, { x: Math.round(d.x), y: Math.round(d.y), w: v.w, h: v.h });
  };
  // The certain ones first: held by the page itself, exactly where the library says.
  for (const v of visuals)
    take(
      v,
      drawn.find((d) => same(v, d) && near(d.hx, 0) && near(d.hy, 0) && near(d.x, v.x) && near(d.y, v.y)),
    );
  // Then those of groups. Two groups can hold visuals alike (a row of slicers): each drawn one is taken once, in order.
  for (const v of visuals)
    if (!places.has(v.id))
      take(
        v,
        drawn.find((d) => same(v, d) && near(d.x - d.hx, v.x) && near(d.y - d.hy, v.y)),
      );
  const missing = visuals.filter((v) => !places.has(v.id));
  for (const v of missing) places.set(v.id, { x: v.x, y: v.y, w: v.w, h: v.h });
  return { places, missing: missing.length };
}
