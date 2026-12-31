/**
 * Where installed packages live, resolved without relying on shell-only
 * environment variables: the Host process launched by the Desktop app does not
 * inherit `DSH_PROFILE_DIR` or `DSH_INSTALL_DIR`.
 */
import { existsSync, readFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'

// DSH 0.4 stores directory resources on the default environment. Keep one
// selectable row per workspace, even if its environment is being removed.
export function workspaceRows(registry, owners) {
  let list
  try { list = registry?.list?.() ?? [] } catch { return [] }
  return list.map(workspace => {
    const { id, title, defaultEnvironmentId } = workspace
    const space = { id, title, directories: [] }
    try {
      const environments = registry.environments
      const environment = environments.get(defaultEnvironmentId)
      if (environment) {
        const main = environments.mainDirectory(defaultEnvironmentId)
        const dirs = environment.resources.filter(item => item.kind === 'dir').map(item => item.path)
        space.directories = [...new Set([main, ...dirs])].filter(path => typeof path === 'string' && isAbsolute(path))
        space.path = space.directories[0]
      }
    } catch { /* A failed environment lookup must not hide other projects. */ }
    space.title ||= space.path || id
    if (owners) {
      for (const key of workspace.sessionIds ?? []) if (!owners.has(key)) owners.set(key, space)
    }
    return space
  })
}

/** The harness home that owns sessions, caches, and profiles. */
export function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv
  return join(homedir(), '.dsh')
}

/** `<...>/node_modules` of the running installation. */
function installRoots() {
  const roots = []
  const install = process.env.DSH_INSTALL_DIR
  if (typeof install === 'string' && install.length > 0) roots.push(dirname(dirname(install)))
  const resources = process.resourcesPath
    ?? (typeof process.execPath === 'string' ? join(dirname(process.execPath), 'resources') : undefined)
  if (typeof resources === 'string') {
    roots.push(join(resources, 'app.asar', 'dsh', 'node_modules'))
    roots.push(join(resources, 'app.asar', 'node_modules'))
    roots.push(join(resources, 'app', 'node_modules'))
  }
  roots.push(join(dirname(dirname(process.argv[1] ?? '')), 'node_modules'))
  return roots
}

/** `<...>/node_modules` of every profile. */
async function profileRoots() {
  const roots = []
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit.length > 0) roots.push(join(explicit, 'node_modules'))
  const profiles = join(dshHome(), 'profiles')
  let names = []
  try {
    names = await readdir(profiles)
  } catch {
    return roots
  }
  const active = process.env.DSH_PROFILE
  for (const name of names) {
    if (typeof active === 'string' && active.length > 0 && name !== active) continue
    roots.push(join(profiles, name, 'node_modules'))
  }
  return roots
}

/** Existing package roots, most specific first. */
export async function packageRoots() {
  const seen = new Set()
  for (const root of [...(await profileRoots()), ...installRoots()]) {
    if (typeof root !== 'string' || root.length === 0) continue
    if (!existsSync(root)) continue
    seen.add(root)
  }
  return [...seen]
}

/** Resolve one package directory by npm name across the roots. */
export function resolvePackageDir(roots, name) {
  const segments = String(name).split('/')
  for (const root of roots) {
    const candidate = join(root, ...segments)
    if (existsSync(join(candidate, 'package.json'))) return candidate
  }
  return undefined
}

// Read the running installation, never an unrelated profile dependency.
export function runtimeInfo(roots = installRoots()) {
  let hostVersion
  for (const root of roots) {
    try {
      const path = join(root, '@deepseek-ai', 'dsh-workspace', 'package.json')
      const manifest = JSON.parse(readFileSync(path, 'utf8'))
      if (typeof manifest.version === 'string') { hostVersion = manifest.version; break }
    } catch { /* Try the next installation layout. */ }
  }
  let pluginVersion
  try {
    pluginVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  } catch { /* Bundlers may not expose the original module URL. */ }
  let checkout
  // Capture the local branch at load time, even if the checkout later changes.
  // Published packages have no .git directory. Never run Git in the host.
  try {
    const head = readFileSync(new URL('../.git/HEAD', import.meta.url), 'utf8').trim()
    checkout = /^ref: refs\/heads\/([\w./-]+)$/.exec(head)?.[1]
    if (!checkout && /^[a-f0-9]{40,64}$/.test(head)) checkout = head.slice(0, 8)
  } catch { /* Installed package. */ }
  return { hostVersion, pluginVersion, checkout }
}
