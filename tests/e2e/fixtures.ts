import { test as base, expect } from '@playwright/test'
import { spawn, type ChildProcess } from 'child_process'
import { once } from 'events'
import { mkdtempSync, rmSync } from 'fs'
import { createServer } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'

export { expect }

interface App {
  url: string
  restart(): Promise<void>
}

async function freePort(): Promise<number> {
  const server = createServer().listen(0)
  await once(server, 'listening')
  const address = server.address()
  server.close()
  if (!address || typeof address === 'string') throw new Error('No free port')
  return address.port
}

async function start(port: number, dataDir: string): Promise<ChildProcess> {
  const server = spawn(
    process.execPath,
    ['scripts/next.cjs', 'start', '-H', 'localhost', '-p', String(port)],
    { env: { ...process.env, JOBTRAIL_DATA_DIR: dataDir }, stdio: 'inherit' },
  )
  try {
    await expect
      .poll(async () => (await fetch(`http://localhost:${port}`).catch(() => null))?.ok, {
        timeout: 20_000,
      })
      .toBe(true)
  } catch (err) {
    await stop(server)
    throw err
  }
  return server
}

async function stop(server: ChildProcess) {
  if (server.exitCode !== null || server.signalCode !== null) return
  const exited = once(server, 'exit')
  server.kill()
  await exited
}

export const test = base.extend<{ app: App; blocked: string[] }>({
  // A production server with its own empty data folder and port. Removed even when a test fails.
  // Playwright requires a destructured first argument.
  // eslint-disable-next-line no-empty-pattern
  app: async ({}, provide) => {
    const dataDir = mkdtempSync(join(tmpdir(), 'jobtrail-e2e-'))
    let server: ChildProcess | undefined
    try {
      const port = await freePort()
      server = await start(port, dataDir)
      await provide({
        url: `http://localhost:${port}`,
        async restart() {
          await stop(server!)
          server = await start(port, dataDir)
        },
      })
    } finally {
      if (server) await stop(server)
      rmSync(dataDir, { recursive: true, force: true })
    }
  },

  // Aborts every request that leaves the app, then fails the test that made it.
  blocked: [
    async ({ context, app }, provide) => {
      const blocked: string[] = []
      const isApp = (url: string) => new URL(url).host === new URL(app.url).host
      await context.route('**/*', (route) => {
        const url = route.request().url()
        if (isApp(url)) return route.continue()
        blocked.push(url)
        return route.abort('blockedbyclient')
      })
      await context.routeWebSocket(/.*/, (socket) => {
        if (isApp(socket.url())) return void socket.connectToServer()
        blocked.push(socket.url())
        void socket.close()
      })
      await provide(blocked)
      expect(blocked, 'requests that tried to leave the app').toEqual([])
    },
    { auto: true },
  ],
})
