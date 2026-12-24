/** The people of a collection, read from its contacts. */
import { picturesOf, withoutPictures } from "@shared/guide";
import { type Paragraph, paragraphs } from "./text";

/** The person a line names: "**Name** – what they are in charge of". */
export interface Person {
  name: string;
  role: Paragraph[];
  /** The name of their picture, written on the line before. */
  photo?: string;
}

/** The people of a block of contacts; undefined when some of its lines are something else. */
export function peopleOf(markdown: string): Person[] | undefined {
  const people: Person[] = [];
  let photoName: string | undefined;
  for (const raw of markdown.split("\n")) {
    const row = raw.replace(/^\s*[-*]\s+/, "").trim();
    if (!row) continue;
    photoName = picturesOf(row)[0] ?? photoName;
    const rest = withoutPictures(row);
    if (!rest) continue;
    const [, name, role] = /^\*\*(.+?)\*\*\s*[–—:-]?\s*(.*)$/.exec(rest) ?? [];
    if (!name) return undefined;
    people.push({ name, role: paragraphs(role ?? ""), photo: photoName });
    photoName = undefined;
  }
  return people.length ? people : undefined;
}
