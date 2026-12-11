/**
 * @module dsh-owned-skills/roots
 *
 * Discovers, parses, and mutates DSH-owned skill directories only.
 *
 * Managed roots (deliberately just these two):
 *   - user level:    <DSH_HOME>/skills
 *   - project level: <workspace>/.dsh/skills   (for every registered workspace)
 *
 * Never touched: ~/.agents/skills, <project>/.agents/skills, bundled/runtime
 * skills, or any other agent's skill tree (.claude, .codex, ...).
 *
 * Editing our own module keeps network/filesystem policy in one place; this
 * file never performs network access.
 */
import {
  existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync,
  rmdirSync, rmSync, statSync, unlinkSync,
} from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'

/** Marker written next to SKILL.md when a skill is disabled (archived). */
export const DISABLED_SUFFIX = '.disabled'
/** Skill instruction filename the DSH filesystem provider looks for. */
export const SKILL_FILE = 'SKILL.md'

/** Trash directory name created beside each skill root. */
export const TRASH_DIR_NAME = '.dsh-owned-skills-trash'

/**
 * Trash directory names used by earlier releases.
 *
 * Version 2 renamed the package and the mount id, and the trash directory was
 * renamed with it. Directories left behind by a pre-2.0 run would otherwise sit
 * beside the skill roots forever, so every sweep clears the old names too.
 */
export const LEGACY_TRASH_DIR_NAMES = ['.dsh-skill-hub-trash']

/** Resolve the DSH config root the same way the host does. */
export function dshHome() {
  const fromEnv = process.env.DSH_HOME?.trim()
  return fromEnv !== undefined && fromEnv !== '' ? fromEnv : join(homedir(), '.dsh')
}

/** Normalize a path for comparison and containment checks. */
function norm(path) {
  const absolute = resolve(path)
  return absolute.endsWith(sep) && absolute.length > 1 ? absolute.slice(0, -1) : absolute
}

/** True when `child` is `parent` itself or lives inside it. */
export function isInside(parent, child) {
  const p = norm(parent)
  const c = norm(child)
  if (p === c) return true
  const withSep = p.endsWith(sep) ? p : p + sep
  return c.startsWith(withSep)
}

/**
 * Build the managed root list.
 * @param workspaces Absolute workspace directories to scan for project skills.
 * @param options Overrides for tests; `home` replaces the resolved DSH root.
 */
export function managedRoots(workspaces = [], options = {}) {
  const roots = []
  const seen = new Set()
  const push = (root, scope, label) => {
    const key = norm(root).toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    roots.push({ root: norm(root), scope, label })
  }
  const home = options.home ?? dshHome()
  push(join(home, 'skills'), 'user', 'DSH 用户级')
  for (const workspace of workspaces) {
    if (typeof workspace !== 'string' || workspace === '') continue
    push(join(workspace, '.dsh', 'skills'), 'project', 'DSH 项目级')
  }
  return roots
}

/** Return the managed root containing `target`, or undefined when outside all of them. */
export function rootFor(target, roots) {
  return roots.find((entry) => isInside(entry.root, target))
}

/**
 * Read the frontmatter of one skill directory.
 * @returns Parsed metadata, or null when the directory holds no usable SKILL.md.
 */
export function readSkillMeta(dir) {
  for (const file of [SKILL_FILE, SKILL_FILE + DISABLED_SUFFIX]) {
    const path = join(dir, file)
    if (!existsSync(path)) continue
    let text = ''
    try {
      text = readFileSync(path, 'utf8')
    } catch {
      continue
    }
    const front = readFrontmatter(text)
    const name = front.name ?? basename(dir)
    return {
      name,
      description: front.description ?? '',
      disabled: file !== SKILL_FILE,
      modelInvocable: front.disableModelInvocation !== true,
      userInvocable: front.userInvocable !== false,
      path: dir,
    }
  }
  return null
}

/**
 * Minimal frontmatter reader: enough for the fields the UI shows.
 *
 * Handles YAML block scalars (`>-`, `|`, `|-`, `>`) as well as plain values,
 * because a folded multi-line `description` is common: reading only the first
 * line would show the literal `>-` marker instead of the text.
 */
function readFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (match === null) return {}
  const out = {}
  const lines = match[1].split(/\r?\n/u)
  for (let index = 0; index < lines.length; index += 1) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/u.exec(lines[index])
    if (field === null) continue
    const key = field[1]
    const raw = field[2].trim()

    // A block scalar continues on the following, more-indented lines.
    const block = /^([>|])([+-]?)$/u.exec(raw)
    if (block !== null) {
      const collected = []
      for (let next = index + 1; next < lines.length; next += 1) {
        const line = lines[next]
        if (line.trim() === '') {
          collected.push('')
          continue
        }
        if (!/^\s+/u.test(line)) break
        collected.push(line.trim())
        index = next
      }
      const joined = block[1] === '>'
        ? collected.join(' ').replace(/\s+/gu, ' ').trim()
        : collected.join('\n').trim()
      if (key === 'name' || key === 'description') out[key] = joined
      continue
    }

    if (key === 'name' || key === 'description') {
      out[key] = raw.replace(/^['"]|['"]$/gu, '')
    } else if (raw === 'true' || raw === 'false') {
      out[key] = raw === 'true'
    }
  }
  return {
    name: typeof out.name === 'string' && out.name !== '' ? out.name : undefined,
    description: typeof out.description === 'string' ? out.description : undefined,
    disableModelInvocation: out['disable-model-invocation'],
    userInvocable: out['user-invocable'],
  }
}

/** Directory size and file count, for the row detail line. */
function dirInfo(dir) {
  let size = 0
  let files = 0
  const walk = (current) => {
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(current, entry.name)
      // statSync follows junctions; a broken link or denied path is skipped.
      try {
        const info = statSync(path)
        if (info.isDirectory()) walk(path)
        else {
          size += info.size
          files += 1
        }
      } catch {
        /* unreadable entry */
      }
    }
  }
  walk(dir)
  return { size, files }
}

/**
 * Detect whether a skill directory is a link rather than a real directory.
 *
 * A directory junction must be disabled through its own owner, because
 * renaming or deleting inside it acts on the link target instead of this
 * skill root.
 *
 * Two probes are needed on Windows: `lstat().isSymbolicLink()` is true for
 * junctions made by external tools but FALSE for junctions Node itself
 * creates, while the `readdir` dirent tags those as symbolic links. Either
 * signal is treated as a link.
 */
export function isLinked(dir) {
  try {
    if (lstatSync(dir).isSymbolicLink()) return true
  } catch {
    return false
  }
  try {
    const parent = dirname(dir)
    const name = basename(dir)
    const entry = readdirSync(parent, { withFileTypes: true }).find((item) => item.name === name)
    return entry !== undefined && entry.isSymbolicLink()
  } catch {
    return false
  }
}

/**
 * Every managed skill, both enabled and disabled.
 * @param workspaces Absolute workspace directories.
 * @param options Root overrides; see {@link managedRoots}.
 */
export function listSkills(workspaces = [], options = {}) {
  const roots = managedRoots(workspaces, options)
  const skills = []
  for (const entry of roots) {
    let dirents
    try {
      dirents = readdirSync(entry.root, { withFileTypes: true })
    } catch {
      continue // root absent or unreadable
    }
    for (const dirent of dirents) {
      const dir = join(entry.root, dirent.name)
      // A junction reports isDirectory() === false and isSymbolicLink() === true,
      // so both cases must be admitted here.
      const linked = isLinked(dir)
      if (!dirent.isDirectory() && !linked) continue
      let isDir = false
      try {
        isDir = statSync(dir).isDirectory()
      } catch {
        continue // broken link
      }
      if (!isDir) continue
      const meta = readSkillMeta(dir)
      if (meta === null) continue
      const info = dirInfo(dir)
      skills.push({
        ...meta,
        scope: entry.scope,
        root: entry.root,
        linked,
        size: info.size,
        fileCount: info.files,
      })
    }
  }
  skills.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path))
  return skills
}

/**
 * Toggle one skill by renaming SKILL.md to SKILL.md.disabled and back.
 *
 * The DSH filesystem provider only reads `SKILL.md` (directory skills) or
 * `*.md` files directly inside a root, so a `.disabled` suffix removes the
 * skill from the catalog without moving anything. The catalog watcher picks
 * the rename up without a restart.
 */
export function setDisabled(target, disabled, roots) {
  const owner = rootFor(target, roots)
  if (owner === undefined) throw fail('protected-path', target)
  if (isLinked(target)) throw fail('linked-skill', target)
  const meta = readSkillMeta(target)
  if (meta === null) throw fail('skill-not-found', target)
  const enabled = join(target, SKILL_FILE)
  const disabledPath = join(target, SKILL_FILE + DISABLED_SUFFIX)
  if (disabled === true) {
    if (existsSync(disabledPath)) throw fail('already-disabled', target)
    if (!existsSync(enabled)) throw fail('skill-not-found', target)
    renameSync(enabled, disabledPath)
  } else {
    if (existsSync(enabled)) return { path: target, disabled: false }
    if (!existsSync(disabledPath)) throw fail('skill-not-found', target)
    renameSync(disabledPath, enabled)
  }
  return { path: target, disabled }
}

/**
 * Moves one skill directory into the trash beside its own root.
 *
 * Linked skills are refused outright. Moving the link itself would be safe,
 * but the trash is later purged with `rmSync(..., { recursive: true })`, and a
 * recursive delete that follows a junction or symlink destroys the link
 * TARGET — an external tool's install directory — rather than the link. There
 * is no safe second half to offer, so neither half is offered.
 */
export function moveToTrash(target, roots) {
  const owner = rootFor(target, roots)
  if (owner === undefined) throw fail('protected-path', target)
  if (isLinked(target)) throw fail('linked-skill', target)
  const meta = readSkillMeta(target)
  if (meta === null) throw fail('skill-not-found', target)
  const trash = join(dirname(owner.root), TRASH_DIR_NAME)
  mkdirSync(trash, { recursive: true })
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const destination = join(trash, `${basename(target)}.${id}`)
  renameSync(target, destination)
  return {
    id,
    name: meta.name,
    originalPath: target,
    trashPath: destination,
    scope: owner.scope,
    deletedAt: Date.now(),
  }
}

/** Restores a trashed skill to its original path. */
export function restoreFromTrash(entry) {
  if (existsSync(entry.originalPath)) throw fail('target-exists', entry.originalPath)
  mkdirSync(dirname(entry.originalPath), { recursive: true })
  renameSync(entry.trashPath, entry.originalPath)
  return entry
}

/**
 * Removes a trashed skill directory for good.
 *
 * Defence in depth: `moveToTrash` already refuses linked skills, but an entry
 * could survive from an older build, so a link reaching this point is unlinked
 * instead of being deleted recursively. On Windows a DIRECTORY junction must be
 * removed with `rmdirSync`; `unlinkSync` fails there with EPERM, and
 * `rmSync(recursive)` would delete the target's contents.
 */
export function purgeTrash(entry) {
  if (isLinked(entry.trashPath)) {
    try {
      rmdirSync(entry.trashPath)
    } catch {
      unlinkSync(entry.trashPath) // a non-directory link
    }
  } else {
    rmSync(entry.trashPath, { recursive: true, force: true })
  }
  return entry
}

/** Remove trash directories left behind by an earlier run. */
export function sweepTrash(roots) {
  const parents = new Set(roots.map((entry) => dirname(entry.root)))
  for (const parent of parents) {
    for (const trashName of [TRASH_DIR_NAME, ...LEGACY_TRASH_DIR_NAMES]) {
      const trash = join(parent, trashName)
      try {
        rmSync(trash, { recursive: true, force: true })
      } catch {
        /* absent or locked */
      }
    }
  }
}

/** Create an error carrying a stable code for the HTTP layer. */
export function fail(code, detail) {
  const error = new Error(code)
  error.code = code
  if (detail !== undefined) error.detail = detail
  return error
}
