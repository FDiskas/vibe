import { notifyError } from "@/lib/notify";
export function isSpendLimit(name: string, message: string) {
  return /\b402\b|quota|spend(?:ing)?[ _-]*(?:cap|limit)|billing[ _-]*hard|insufficient[ _-]*(?:funds|credits)|credit balance|out of credits|monthly budget|can only afford/i.test(
    name + " " + message,
  );
}
export function announceLimit(message: string) {
  notifyError("DI darbai sustabdyti · pasiekta tiekėjo riba", { description: message });
}
