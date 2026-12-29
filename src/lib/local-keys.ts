/** Names of values that stay on this device only. */
export const LOCAL_KEYS = {
  deviceId: "vibe.device-id",
  publicConfig: "vibe.public-config",
  theme: "vibe.theme",
  onboardingDone: "vibe.onboarding-done",
  draftPrefix: "vibe.draft.",
  localModel: "vibe.local-model",
  localModelHealth: "vibe.local-model-health",
  runningLocalModel: "vibe.running-local-model",
  knownLocalModels: "vibe.known-local-models",
} as const;
