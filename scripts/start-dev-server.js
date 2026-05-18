#!/usr/bin/env node
/**
 * Custom start script that keeps the standard webpack-dev-server flow for
 * local development but gracefully degrades to `webpack --watch` when the
 * host platform (e.g., restricted CI sandboxes) cannot bind to TCP ports.
 * It also patches os.networkInterfaces() so WDS does not crash when the
 * underlying runtime refuses to enumerate interfaces (uv_interface_addresses).
 */
const os = require('os');
const net = require('net');
const { spawn } = require('child_process');

const WEBPACK_DEV_SERVER_BIN = require.resolve('webpack-dev-server/bin/webpack-dev-server');
const WEBPACK_BIN = require.resolve('webpack/bin/webpack');
const args = process.argv.slice(2);

const originalNetworkInterfaces = os.networkInterfaces;

os.networkInterfaces = function patchedNetworkInterfaces(...runtimeArgs) {
  try {
    return originalNetworkInterfaces.apply(this, runtimeArgs);
  } catch (error) {
    if (
      error &&
      (error.code === 'ERR_SYSTEM_ERROR' || error.syscall === 'uv_interface_addresses')
    ) {
      console.warn(
        '[start-dev-server] os.networkInterfaces() failed; using loopback-only fallback.',
      );
      return {
        lo: [
          { address: '127.0.0.1', family: 'IPv4', internal: true },
          { address: '::1', family: 'IPv6', internal: true },
        ],
      };
    }

    throw error;
  }
};

const hostCandidates = Array.from(
  new Set([
    process.env.HOST,
    '127.0.0.1',
    '0.0.0.0',
    '::1',
  ].filter(Boolean)),
);

function tryBind(host) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', (error) => {
      server.close();
      resolve({ ok: false, host, error });
    });

    server.listen(0, host, () => {
      server.close(() => resolve({ ok: true, host }));
    });
  });
}

async function environmentSupportsTcpSockets() {
  let lastError;

  for (const host of hostCandidates) {
    // eslint-disable-next-line no-await-in-loop
    const result = await tryBind(host);

    if (result.ok) {
      return { ok: true };
    }

    lastError = result.error;
  }

  return { ok: false, error: lastError };
}

function runWebpackWatch(error) {
  const watchArgs = args.includes('--watch') ? args : ['--watch', ...args];
  console.warn(
    '[start-dev-server] Falling back to `webpack --watch` because TCP ports are unavailable.',
  );
  if (error) {
    console.warn(
      `[start-dev-server] Last socket error: ${error.code || error.name || 'UNKNOWN'} (${error.message})`,
    );
  }
  console.warn(
    '[start-dev-server] Your bundle will rebuild, but you must serve /dist with your own HTTP server.',
  );
  const child = spawn(process.execPath, [WEBPACK_BIN, ...watchArgs], {
    stdio: 'inherit',
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

(async () => {
  const { ok, error } = await environmentSupportsTcpSockets();

  if (!ok) {
    runWebpackWatch(error);
    return;
  }

  // When TCP sockets are available we hand off to the regular dev-server CLI.
  require(WEBPACK_DEV_SERVER_BIN);
})();
