interface HashedContent {
  readonly sha256: string;
  readonly originalSha256: string | null;
}

/** A reduced image is the same image as its original, so both hashes stand for it. */
export const hashesOf = ({ sha256, originalSha256 }: HashedContent): string[] =>
  originalSha256 ? [sha256, originalSha256] : [sha256];
