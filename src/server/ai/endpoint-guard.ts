import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { ProviderError } from "./provider-error";

const privateRanges = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  privateRanges.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  privateRanges.addSubnet(network, prefix, "ipv6");
}

const MAPPED_IPV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

export const isPrivateAddress = (address: string): boolean => {
  const ipv4 = MAPPED_IPV4.exec(address)?.[1] ?? address;
  return privateRanges.check(ipv4, isIP(ipv4) === 6 ? "ipv6" : "ipv4");
};

/** Stops the public proxy from being used to reach hosts inside the server's network. */
export const assertAllowedEndpoint = async (
  baseUrl: string | null,
  allowPrivate: boolean,
): Promise<void> => {
  if (!baseUrl || !URL.canParse(baseUrl)) {
    throw new ProviderError("MissingBaseUrl", "The endpoint address is missing or invalid.");
  }
  if (allowPrivate) return;
  const { protocol, hostname } = new URL(baseUrl);
  if (protocol !== "https:") {
    throw new ProviderError("EndpointNotAllowed", "The endpoint address must start with https://.");
  }
  const addresses = await lookup(hostname.replace(/^\[|\]$/g, ""), {
    all: true,
  });
  if (addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new ProviderError(
      "EndpointNotAllowed",
      "The endpoint is in a private network. Set ALLOW_PRIVATE_AI_ENDPOINTS=true to allow it.",
    );
  }
};
