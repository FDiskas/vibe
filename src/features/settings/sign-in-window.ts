const SIGN_IN_WINDOW = "popup,width=560,height=760";

/**
 * Browsers open a window only during a click, so it opens empty and gets its address later.
 * Returns null when the browser blocks it.
 */
export const openSignInWindow = (): Window | null => window.open("", "_blank", SIGN_IN_WINDOW);

/** Opens the page where the user creates a key. That page gets no access to this one. */
export const openKeyPage = (url: string): void => {
  window.open(url, "_blank", `${SIGN_IN_WINDOW},noopener,noreferrer`);
};

/** Ends the sign-in window after it passed its result on. The text stays if it cannot close. */
export const closeSignInWindow = (): void => {
  history.replaceState(null, "", location.pathname);
  document.body.textContent = "Grįžkite į „Vibe idėjos“. Šį langą galite uždaryti.";
  window.close();
};
