import { ATTACH_BUTTON_SELECTOR } from "@/components/file-input";

const nearestAttachButton = (tile: Element): HTMLElement | null => {
  for (let area = tile.parentElement; area; area = area.parentElement) {
    const button = area.querySelector<HTMLElement>(ATTACH_BUTTON_SELECTOR);
    if (button) return button;
  }
  return null;
};

/** The next image, else the one before it, else the button that adds images. */
export const focusTargetAfter = (tile: Element): HTMLElement | null => {
  const neighbour = tile.nextElementSibling ?? tile.previousElementSibling;
  return neighbour?.querySelector("button") ?? nearestAttachButton(tile);
};
