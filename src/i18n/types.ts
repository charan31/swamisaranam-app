// The shape of a Deeksha Guide chapter's text. A chapter has paragraphs (body) and may have a list of points
// (each with a bold label), numbered steps, numbered rules (**text** is bold), a closing paragraph and an
// important note. A step marked mantra shows the chapter's Maala mantra.
export type GuidePoint = { label: string; text: string };
export type GuideStep = { title: string; intro?: string; points: string[]; after?: string; mantra?: boolean };
export type GuidePart = {
  short: string;
  title: string;
  body: string[];
  pointsIntro?: string;
  points?: GuidePoint[];
  steps?: GuideStep[];
  rules?: string[];
  after?: string;
  note?: { title: string; text: string };
};
