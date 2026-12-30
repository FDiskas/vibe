export type BlockShape =
  | "paragraph"
  | "heading"
  | "bullet"
  | "numbered"
  | "task"
  | "done-task"
  | "table-header"
  | "table-row"
  | "code"
  | "rule";

/** How a block looks, without its words. */
export interface BlockFormat {
  readonly shape: BlockShape;
  /** 1–6 for a heading, 0 for every other shape. */
  readonly level: number;
  readonly indent: number;
  readonly quoteDepth: number;
  readonly alignment: string;
}

export const PLAIN_FORMAT: BlockFormat = {
  shape: "paragraph",
  level: 0,
  indent: 0,
  quoteDepth: 0,
  alignment: "",
};

const SHAPE_NAMES: Readonly<Record<Exclude<BlockShape, "heading">, string>> = {
  paragraph: "paprasta pastraipa",
  bullet: "sąrašo punktas",
  numbered: "numeruotas punktas",
  task: "neatlikta užduotis",
  "done-task": "atlikta užduotis",
  "table-header": "lentelės antraštė",
  "table-row": "lentelės eilutė",
  code: "kodas",
  rule: "skiriamoji linija",
};

const nameShape = ({ shape, level }: BlockFormat): string =>
  shape === "heading" ? `${level} lygio antraštė` : SHAPE_NAMES[shape];

/** Names each difference in plain words. An empty list means that the blocks look the same. */
export const describeFormatChange = (before: BlockFormat, after: BlockFormat): string[] => {
  const [oldName, newName] = [nameShape(before), nameShape(after)];
  return [
    ...(oldName === newName ? [] : [`${oldName} → ${newName}`]),
    ...(before.indent === after.indent ? [] : ["įtrauka"]),
    ...(before.quoteDepth === after.quoteDepth ? [] : ["citata"]),
    ...(before.alignment === after.alignment ? [] : ["lygiuotė"]),
  ];
};
