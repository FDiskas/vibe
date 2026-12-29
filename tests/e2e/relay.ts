import net from "node:net";
import { $ } from "bun";
import { waitUntilReady } from "./wait-until-ready";

const RELAY_IMAGE = "docker.io/evoluhq/relay:4.3.7";

interface RelayOptions {
  readonly name: string;
  /** The address that the app uses. */
  readonly port: number;
  readonly containerPort: number;
}

export interface Relay {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  remove(): Promise<void>;
}

/**
 * Runs a relay behind a small proxy, so a test can cut the connection and restore it.
 * A restart of the container is not reliable for that: Docker Desktop can leave its
 * port open but dead while a browser keeps reconnecting to it.
 */
export const createRelay = ({ name, port, containerPort }: RelayOptions): Relay => {
  const sockets = new Set<net.Socket>();
  let proxy: net.Server | null = null;

  const removeContainer = () => $`docker rm -f ${name}`.quiet().nothrow();

  const join = (client: net.Socket): void => {
    const relay = net.connect(containerPort, "127.0.0.1");
    for (const [socket, other] of [
      [client, relay],
      [relay, client],
    ] as const) {
      sockets.add(socket);
      socket.on("error", () => other.destroy());
      socket.on("close", () => {
        sockets.delete(socket);
        other.destroy();
      });
      socket.pipe(other);
    }
  };

  const disconnect = async (): Promise<void> => {
    if (!proxy) return;
    const closed = Promise.withResolvers<void>();
    proxy.close(() => closed.resolve());
    proxy = null;
    for (const socket of sockets) socket.destroy();
    await closed.promise;
  };

  const startContainer = async (): Promise<void> => {
    await removeContainer(); // An interrupted run may have left its relay behind.
    await $`docker run -d --rm --name ${name} -p ${containerPort}:4000 ${RELAY_IMAGE}`.quiet();
  };
  let container: Promise<void> | null = null;

  return {
    connect: async () => {
      container ??= startContainer();
      await container;
      proxy = net.createServer(join).listen(port);
      await waitUntilReady(`http://localhost:${port}`);
    },
    disconnect,
    remove: async () => {
      await disconnect();
      await removeContainer();
    },
  };
};
