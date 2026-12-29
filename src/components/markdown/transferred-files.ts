/** Documents put a picture of the text next to the text itself. The text is wanted then. */
const hasFormattedText = (data: DataTransfer): boolean => {
  const html = data.getData("text/html");
  if (!html) return false;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  return (body.textContent ?? "").trim() !== "";
};

/** Files that a person pasted or dropped, or none when the text beside them matters. */
export const transferredFiles = (data: DataTransfer | null): File[] =>
  data && data.files.length > 0 && !hasFormattedText(data) ? [...data.files] : [];
