import { createHubClient, initProxySupport, type HubClient, type HubModeOption } from '@gpro-hub/core';
import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app.js';

export { createServerApp, type CreateServerAppOptions } from './app.js';

export interface StartServerOptions {
  port?: number;
  demo?: boolean;
  mode?: HubModeOption;
  sidecar?: boolean;
  staticDir?: string;
  vaultDir?: string;
  registerSignalHandlers?: boolean;
}

export interface RunningServer {
  url: string;
  port: number;
  mode: 'demo' | 'live';
  hub: HubClient;
  close: () => Promise<void>;
}

export async function startHttpServer(options: StartServerOptions = {}): Promise<RunningServer> {
  const {
    port = 4776,
    demo = false,
    mode = demo ? 'demo' : 'auto',
    sidecar = false,
    staticDir,
    vaultDir,
    registerSignalHandlers = true,
  } = options;

  initProxySupport();
  const hub = createHubClient({ mode, vaultDir });
  const app = createServerApp({ hub, staticDir });

  const server = await new Promise<ReturnType<typeof serve>>((resolve, reject) => {
    let instance: ReturnType<typeof serve>;
    instance = serve(
      {
        fetch: app.fetch,
        hostname: '127.0.0.1',
        port,
      },
      () => resolve(instance)
    );
    instance.once('error', reject);
  });

  const address = server.address() as AddressInfo | null;
  const boundPort = address?.port ?? port;
  const url = `http://127.0.0.1:${boundPort}`;
  const activeMode = hub.getMode();

  const close = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

  if (registerSignalHandlers) {
    const shutdown = () => {
      close().finally(() => process.exit(0));
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }

  if (sidecar) {
    process.stdout.write(
      JSON.stringify({
        event: 'ready',
        url,
        port: boundPort,
        mode: activeMode,
      }) + '\n'
    );
  }

  return {
    url,
    port: boundPort,
    mode: activeMode,
    hub,
    close,
  };
}
