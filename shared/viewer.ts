/** The app as one file to read: what is written in it, and where. */
import type { Box, PlacedFrame } from "./guide";

/** The id of the element that holds the data. */
export const VIEWER_ID = "datacatalog";

/** What the app gives to make the file: its rows by sheet, and the pictures of the workbook they show. */
export interface ViewerSource {
  name: string;
  data: Record<string, Record<string, string>[]>;
  images: Record<string, string>;
}

export interface ViewerFile extends ViewerSource {
  /** The whole pages of the report, by `placeKey`. */
  pages: Record<string, { image: string; w: number; h: number }>;
  /** The part of its page each section is on, by `placeKey`, with the frames of its visuals. */
  sections: Record<string, { zone: Box; frames: PlacedFrame[] }>;
}

/** Report, page, and maybe section. */
export const placeKey = (...names: string[]) => JSON.stringify(names);
