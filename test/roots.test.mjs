// Round-trip tests for the managed-root logic, on throwaway fixtures.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'

import {
  DISABLED_SUFFIX, LEGACY_TRASH_DIR_NAMES, SKILL_FILE, TRASH_DIR_NAME, isInside,
  listSkills, managedRoots, moveToTrash, purgeTrash, restoreFromTrash, setDisabled,
  sweepTrash,
} from '../lib/roots.js'

/** Build an isolated workspace plus an isolated DSH home. */
function fixture() {
  const workspace = mkdtempSync(join(tmpdir(), 'owned-skills-test-'))
  const home = mkdtempSync(join(tmpdir(), 'owned-skills-home-'))
  const skillDir = join(workspace, '.dsh', 'skills', 'demo')
  mkdirSync(skillDir, { recursive: true })
  writeFileSync(
    join(skillDir, SKILL_FILE),
    '---\nname: demo\ndescription: fixture\ndisable-model-invocation: true\n---\n\nbody\n',
  )
  return {
    workspace,
    home,
    skillDir,
    roots: managedRoots([workspace], { home }),
    list: () => listSkills([workspace], { home }),
    dispose() {
      rmSync(workspace, { recursive: true, force: true })
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('managed roots cover only the DSH user and project directories', () => {
  const f = fixture()
  try {
    assert.deepEqual(f.roots.map((root) => root.scope), ['user', 'project'])
    assert.ok(f.roots.some((root) => root.root === join(f.workspace, '.dsh', 'skills')))
    assert.ok(!f.roots.some((root) => root.root.includes('.agents')))
  } finally {
    f.dispose()
  }
})

test('listed metadata reflects the frontmatter', () => {
  const f = fixture()
  try {
    const [skill] = f.list()
    assert.equal(skill.name, 'demo')
    assert.equal(skill.description, 'fixture')
    assert.equal(skill.disabled, false)
    assert.equal(skill.modelInvocable, false)
    assert.equal(skill.path, f.skillDir)
  } finally {
    f.dispose()
  }
})

test('disable renames in place and enable restores the file', () => {
  const f = fixture()
  try {
    setDisabled(f.skillDir, true, f.roots)
    assert.ok(existsSync(join(f.skillDir, SKILL_FILE + DISABLED_SUFFIX)))
    assert.ok(!existsSync(join(f.skillDir, SKILL_FILE)))
    assert.equal(f.list()[0].disabled, true)

    setDisabled(f.skillDir, false, f.roots)
    assert.ok(existsSync(join(f.skillDir, SKILL_FILE)))
    assert.equal(f.list()[0].disabled, false)
  } finally {
    f.dispose()
  }
})

test('delete moves to trash, restore brings it back, purge removes it', () => {
  const f = fixture()
  try {
    const entry = moveToTrash(f.skillDir, f.roots)
    assert.ok(!existsSync(f.skillDir))
    assert.equal(f.list().length, 0)

    restoreFromTrash(entry)
    assert.ok(existsSync(f.skillDir))

    const again = moveToTrash(f.skillDir, f.roots)
    purgeTrash(again)
    assert.ok(!existsSync(f.skillDir))
  } finally {
    f.dispose()
  }
})

test('paths outside the managed roots are refused', () => {
  const f = fixture()
  try {
    assert.throws(() => setDisabled(f.workspace, true, f.roots), /protected-path/u)
    assert.throws(() => moveToTrash(tmpdir(), f.roots), /protected-path/u)
    assert.ok(!isInside(join(f.workspace, '.dsh', 'skills'), tmpdir()))
  } finally {
    f.dispose()
  }
})

test('a directory without SKILL.md is not a skill', () => {
  const f = fixture()
  try {
    mkdirSync(join(f.workspace, '.dsh', 'skills', 'not-a-skill'), { recursive: true })
    assert.equal(f.list().length, 1)
  } finally {
    f.dispose()
  }
})

test('a disabled skill can be named by its SKILL.md.disabled file', () => {
  const f = fixture()
  try {
    setDisabled(f.skillDir, true, f.roots)
    const [skill] = f.list()
    assert.equal(skill.disabled, true)
    assert.equal(skill.name, 'demo')
  } finally {
    f.dispose()
  }
})

test('a linked skill refuses both disable and delete, and the link target survives', (t) => {
  const f = fixture()
  try {
    // A real skill directory outside the managed roots, linked into the root.
    const outside = mkdtempSync(join(tmpdir(), 'owned-skills-outside-'))
    writeFileSync(join(outside, SKILL_FILE), '---\nname: linked\ndescription: external\n---\n\nbody\n')
    const linkPath = join(f.workspace, '.dsh', 'skills', 'linked')
    try {
      symlinkSync(outside, linkPath, 'junction')
    } catch {
      t.skip('junction creation not permitted here')
      rmSync(outside, { recursive: true, force: true })
      return
    }

    const linked = f.list().find((skill) => skill.name === 'linked')
    assert.ok(linked, 'linked skill should be listed')
    assert.equal(linked.linked, true)

    assert.throws(() => setDisabled(linkPath, true, f.roots), /linked-skill/u)
    assert.throws(() => moveToTrash(linkPath, f.roots), /linked-skill/u)

    // The external directory and its file must be untouched.
    assert.ok(existsSync(outside), 'link target directory must survive')
    assert.ok(existsSync(join(outside, SKILL_FILE)), 'link target SKILL.md must survive')

    rmSync(linkPath, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  } finally {
    f.dispose()
  }
})

test('a folded block description is read as text, not as the >- marker', () => {
  const f = fixture()
  try {
    writeFileSync(join(f.skillDir, SKILL_FILE), [
      '---',
      'name: folded',
      'description: >-',
      '  first part of the text,',
      '  continuing on the next line.',
      'user-invocable: true',
      '---',
      '',
      'body',
    ].join('\n'))
    const [skill] = f.list()
    assert.equal(skill.name, 'folded')
    assert.equal(skill.description, 'first part of the text, continuing on the next line.')
    assert.equal(skill.userInvocable, true)
  } finally {
    f.dispose()
  }
})

test('a literal block description keeps its line breaks', () => {
  const f = fixture()
  try {
    writeFileSync(join(f.skillDir, SKILL_FILE), [
      '---',
      'name: literal',
      'description: |',
      '  line one',
      '  line two',
      '---',
      '',
      'body',
    ].join('\n'))
    const [skill] = f.list()
    assert.equal(skill.description, 'line one\nline two')
  } finally {
    f.dispose()
  }
})

test('a quoted description keeps single-line semantics', () => {
  const f = fixture()
  try {
    writeFileSync(join(f.skillDir, SKILL_FILE), '---\nname: quoted\ndescription: "a plain value"\n---\n\nbody\n')
    const [skill] = f.list()
    assert.equal(skill.description, 'a plain value')
  } finally {
    f.dispose()
  }
})

test('a sweep clears both the current and the pre-2.0 trash directories', () => {
  const f = fixture()
  try {
    // The trash sits beside each skill root, not beside the workspace itself.
    const parents = f.roots.map((entry) => dirname(entry.root))
    const created = { current: [], legacy: [] }
    for (const parent of parents) {
      for (const [kind, name] of [
        ['current', TRASH_DIR_NAME],
        ['legacy', LEGACY_TRASH_DIR_NAMES[0]],
      ]) {
        const dir = join(parent, name)
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, 'leftover.txt'), 'stale')
        created[kind].push(dir)
      }
    }

    sweepTrash(f.roots)

    for (const dir of [...created.current, ...created.legacy]) {
      assert.ok(!existsSync(dir), `${dir} should be gone`)
    }
  } finally {
    f.dispose()
  }
})

test('the current trash name is not also listed as a legacy name', () => {
  assert.ok(!LEGACY_TRASH_DIR_NAMES.includes(TRASH_DIR_NAME))
})

test('purging a trashed link removes only the link, never the target', () => {
  const f = fixture()
  const outside = mkdtempSync(join(tmpdir(), 'owned-skills-outside-'))
  try {
    writeFileSync(join(outside, SKILL_FILE), '---\nname: linked\n---\n\nbody\n')
    const trashDir = join(f.workspace, '.dsh', '.dsh-owned-skills-trash')
    mkdirSync(trashDir, { recursive: true })
    const trashedLink = join(trashDir, 'linked.stale')
    symlinkSync(outside, trashedLink, 'junction')

    purgeTrash({ id: 'stale', trashPath: trashedLink })

    assert.ok(!existsSync(trashedLink), 'trashed link should be gone')
    assert.ok(existsSync(outside), 'link target must survive the purge')
    assert.ok(existsSync(join(outside, SKILL_FILE)), 'target file must survive the purge')
  } finally {
    rmSync(outside, { recursive: true, force: true })
    f.dispose()
  }
})
