const MARK = "(?:(?<!\\*)\\*\\*(?!\\*)|(?<!_)__(?!_)|`+)";
const OPENING = `(?<=^|[\\s\\p{P}])${MARK}(?=\\S|$)`;
const CLOSING = `(?<=^|\\S)${MARK}(?=$|[\\s\\p{P}])`;
const STRAY_MARK = new RegExp(`${OPENING}|${CLOSING}`, "gu");

/**
 * Drops marks that lost their other half. A statement can be one sentence out of a bold passage,
 * and then only one of the two marks comes with it. Signs between words, as in "2**3", stay.
 */
export const withoutStrayMarks = (text: string): string => text.replace(STRAY_MARK, "");
