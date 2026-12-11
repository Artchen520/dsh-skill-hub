// dsh-owned-skills — 浏览器侧：设置 → 技能管理。
// 只看、只管理 DSH 自己管理的 skill：用户级 <DSH_HOME>/skills 与项目级 <工作区>/.dsh/skills。
window.__ModuleLoader__.load({
  id: 'dsh-owned-skills',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement
    const mod = { exports: {} }

    const API = '/api/owned-skills'

    const STRINGS = {
      zh: {
        nav: '技能管理',
        title: '技能管理',
        intro: '这里只管理 DSH 自己的技能：用户级目录和项目级目录。其他 AI 工具的技能不在此列。',
        refresh: '刷新',
        loading: '正在读取技能…',
        failed: '读取失败',
        retry: '重试',
        empty: '这两个目录里还没有技能。',
        emptySearch: '没有匹配的技能。',
        search: '搜索名称、描述或路径',
        scopeUser: '用户级',
        scopeProject: '项目级',
        enabled: '启用中',
        disabled: '已禁用',
        linked: '链接安装',
        modelOn: '模型可调用',
        modelOff: '仅手动调用',
        disable: '禁用',
        enable: '启用',
        delete: '删除',
        copied: '已复制路径',
        copyPath: '复制路径',
        disableHint: '禁用会把 SKILL.md 改名为 SKILL.md.disabled，文件保留在原处，随时可以启用回来。',
        linkedHint: '链接安装的技能：文件和禁用/删除都可能影响链接目标本体，请在安装它的那个工具里处理。',
        deleteHint: '删除会先移入本会话回收站，重启前都可以恢复。',
        confirmDisable: (name) => `禁用「${name}」？从技能列表和 / 菜单里消失，但文件保留。`,
        confirmDelete: (name) => `删除「${name}」？会移入本会话回收站，可以恢复。`,
        confirmPurge: (name) => `彻底删除「${name}」？此操作不可撤销。`,
        confirmRestore: (name) => `恢复「${name}」？`,
        disabled2: (name) => `已禁用：${name}`,
        enabled2: (name) => `已启用：${name}`,
        deleted: (name) => `已删除（可恢复）：${name}`,
        restored: (name) => `已恢复：${name}`,
        purged: (name) => `已彻底删除：${name}`,
        actionFailed: '操作失败',
        total: (n) => `共 ${n} 个技能`,
        trashTitle: '最近删除（本次运行可恢复）',
        trashEmpty: '没有待恢复的删除。',
        restore: '恢复',
        purge: '彻底删除',
        rootMissing: '目录不存在',
        files: '个文件',
      },
      en: {
        nav: 'Skills',
        title: 'Skill manager',
        intro: 'Only the skills DeepSeek Harness itself owns: the user-level directory and project-level directories. Other AI tools\' skills are not listed.',
        refresh: 'Refresh',
        loading: 'Loading skills…',
        failed: 'Could not load skills',
        retry: 'Retry',
        empty: 'No skills in these directories yet.',
        emptySearch: 'No matching skills.',
        search: 'Search name, description, or path',
        scopeUser: 'User',
        scopeProject: 'Project',
        enabled: 'Enabled',
        disabled: 'Disabled',
        linked: 'Linked',
        modelOn: 'Model-invocable',
        modelOff: 'Manual only',
        disable: 'Disable',
        enable: 'Enable',
        delete: 'Delete',
        copied: 'Path copied',
        copyPath: 'Copy path',
        disableHint: 'Disabling renames SKILL.md to SKILL.md.disabled. Files stay in place and it can be enabled again at any time.',
        linkedHint: 'Linked skill: its files, disabling, and deleting could affect the link target. Manage it in the tool that installed it.',
        deleteHint: 'Deleting moves the skill to this run\'s trash; it can be restored until the host restarts.',
        confirmDisable: (name) => `Disable "${name}"? It disappears from the catalog and the / menu, but its files stay.`,
        confirmDelete: (name) => `Delete "${name}"? It moves to this run's trash and can be restored.`,
        confirmPurge: (name) => `Permanently delete "${name}"? This cannot be undone.`,
        confirmRestore: (name) => `Restore "${name}"?`,
        disabled2: (name) => `Disabled: ${name}`,
        enabled2: (name) => `Enabled: ${name}`,
        deleted: (name) => `Deleted (restorable): ${name}`,
        restored: (name) => `Restored: ${name}`,
        purged: (name) => `Permanently deleted: ${name}`,
        actionFailed: 'Action failed',
        total: (n) => `${n} skill${n === 1 ? '' : 's'}`,
        trashTitle: 'Recently deleted (restorable this run)',
        trashEmpty: 'Nothing to restore.',
        restore: 'Restore',
        purge: 'Delete permanently',
        rootMissing: 'Directory missing',
        files: 'files',
      },
    }

    const locale = typeof navigator !== 'undefined' && /^zh\b/u.test(navigator.language ?? '') ? 'zh' : 'en'
    const dict = STRINGS[locale]
    const t = (key, ...args) => {
      const value = dict[key] ?? key
      return typeof value === 'function' ? value(...args) : value
    }

    const CSS = `
.skh-root { display: flex; flex-direction: column; gap: 14px; padding: 4px 2px 24px; color: var(--dsw-alias-label-primary); }
.skh-head { display: flex; flex-direction: column; gap: 6px; }
.skh-title { font-size: 16px; font-weight: 600; margin: 0; }
.skh-sub { font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); margin: 0; }
.skh-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.skh-search { flex: 1 1 240px; min-width: 160px; font: inherit; font-size: 13px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.skh-search:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }
.skh-count { font-size: 12px; color: var(--dsw-alias-label-tertiary); margin: 0; }
.skh-btn { font: inherit; font-size: 12px; line-height: 20px; padding: 4px 12px; border-radius: 14px; cursor: pointer; flex: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
.skh-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); }
.skh-btn:disabled { opacity: .45; cursor: default; }
.skh-btn-danger { border-color: var(--dsw-alias-state-error-primary); background: transparent; color: var(--dsw-alias-state-error-primary); }
.skh-btn-primary { border-color: var(--dsw-alias-brand-primary); background: transparent; color: var(--dsw-alias-brand-primary); }
.skh-notice { font-size: 13px; margin: 0; color: var(--dsw-alias-label-secondary); }
.skh-notice-error { color: var(--dsw-alias-state-error-primary); }
.skh-group { display: flex; flex-direction: column; gap: 8px; }
.skh-group-head { display: flex; align-items: baseline; gap: 8px; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.skh-group-path { font-weight: 400; color: var(--dsw-alias-label-tertiary); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skh-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.skh-row { display: flex; align-items: center; gap: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 10px 12px; background: var(--dsw-alias-bg-layer-1); }
.skh-row-off { border-style: dashed; }
.skh-main { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 2px; }
.skh-name-line { display: flex; align-items: center; gap: 6px; min-width: 0; }
.skh-name { font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skh-name-off { color: var(--dsw-alias-label-tertiary); }
.skh-tag { font-size: 11px; line-height: 16px; padding: 0 6px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-tertiary); flex: none; }
.skh-tag-on { border-color: var(--dsw-static-deepseek-500); color: var(--dsw-static-deepseek-500); }
.skh-desc { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skh-path { font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skh-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.skh-trash { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 12px; }
.skh-trash-row { display: flex; align-items: center; gap: 10px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; padding: 8px 12px; background: var(--dsw-alias-bg-layer-1); }
.skh-muted { font-size: 13px; color: var(--dsw-alias-label-tertiary); margin: 0; }
`

    function ensureCss() {
      const id = 'skh-style'
      if (typeof document === 'undefined' || document.getElementById(id) !== null) return
      const style = document.createElement('style')
      style.id = id
      style.textContent = CSS
      document.head.appendChild(style)
    }

    function formatSize(bytes) {
      if (bytes < 1024) return bytes + ' B'
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
    }

    /** The plugin context, held for the component so it can subscribe to remotes. */

    async function call(path, body) {
      const init = body === undefined
        ? { method: 'GET' }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      const response = await fetch(API + path, init)
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) {
        const error = new Error((payload && payload.error) || `HTTP ${response.status}`)
        error.code = payload && payload.error
        throw error
      }
      return payload
    }

    function OwnedSkillsPage() {
      const [data, setData] = React.useState(null)
      const [trash, setTrash] = React.useState([])
      const [error, setError] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const [noticeError, setNoticeError] = React.useState(false)
      const [busy, setBusy] = React.useState(null)
      const [query, setQuery] = React.useState('')

      const refresh = React.useCallback(() => {
        setError(null)
        Promise.all([call('/list'), call('/trash')]).then(
          ([list, deleted]) => {
            setData(list)
            setTrash((deleted && deleted.deleted) || [])
          },
          (e) => setError(String((e && e.message) || e)),
        )
      }, [])

      React.useEffect(() => { refresh() }, [refresh])

      const say = (message, isError = false) => {
        setNotice(message)
        setNoticeError(isError)
      }

      const act = (key, task, success) => {
        setBusy(key)
        setNotice(null)
        task().then(
          () => { say(success); refresh() },
          (e) => say(`${t('actionFailed')}: ${String((e && e.message) || e)}`, true),
        ).finally(() => setBusy(null))
      }

      const onToggle = (skill) => () => {
        const disable = !skill.disabled
        if (disable && !window.confirm(t('confirmDisable', skill.name))) return
        act(
          skill.path,
          () => call(disable ? '/disable' : '/enable', { path: skill.path }),
          disable ? t('disabled2', skill.name) : t('enabled2', skill.name),
        )
      }

      const onDelete = (skill) => () => {
        if (!window.confirm(t('confirmDelete', skill.name))) return
        act(skill.path, () => call('/delete', { path: skill.path }), t('deleted', skill.name))
      }

      const onRestore = (item) => () => {
        if (!window.confirm(t('confirmRestore', item.name))) return
        act(`restore:${item.id}`, () => call('/restore', { id: item.id }), t('restored', item.name))
      }

      const onPurge = (item) => () => {
        if (!window.confirm(t('confirmPurge', item.name))) return
        act(`purge:${item.id}`, () => call('/purge', { id: item.id }), t('purged', item.name))
      }

      const onCopy = (skill) => () => {
        try {
          navigator.clipboard.writeText(skill.path)
          say(`${t('copied')}: ${skill.path}`)
        } catch {
          /* clipboard unavailable */
        }
      }

      const skills = (data && data.skills) || []
      const roots = (data && data.roots) || []
      const needle = query.trim().toLocaleLowerCase()
      const visible = needle === ''
        ? skills
        : skills.filter((s) => [s.name, s.description, s.path]
          .some((field) => String(field || '').toLocaleLowerCase().includes(needle)))

      const row = (skill) => {
        const rowBusy = busy === skill.path
        const tags = []
        tags.push(h('span', {
          key: 'state',
          className: `skh-tag${skill.disabled ? '' : ' skh-tag-on'}`,
        }, skill.disabled ? t('disabled') : t('enabled')))
        if (skill.linked) tags.push(h('span', { key: 'link', className: 'skh-tag' }, t('linked')))
        tags.push(h('span', { key: 'model', className: 'skh-tag' },
          skill.modelInvocable ? t('modelOn') : t('modelOff')))

        const actions = [
          h('button', {
            key: 'copy',
            type: 'button',
            className: 'skh-btn',
            onClick: onCopy(skill),
          }, t('copyPath')),
        ]

        // A linked skill owns its files elsewhere. Renaming inside it would edit
        // the link target, and a recursive delete could destroy the target's
        // directory, so both mutating actions stay disabled on purpose.
        if (skill.linked) {
          actions.push(h('button', {
            key: 'toggle',
            type: 'button',
            className: 'skh-btn',
            disabled: true,
            title: t('linkedHint'),
          }, skill.disabled ? t('enable') : t('disable')))
        } else {
          actions.push(h('button', {
            key: 'toggle',
            type: 'button',
            className: skill.disabled ? 'skh-btn skh-btn-primary' : 'skh-btn',
            disabled: rowBusy,
            title: t('disableHint'),
            onClick: onToggle(skill),
          }, skill.disabled ? t('enable') : t('disable')))
        }

        actions.push(h('button', {
          key: 'delete',
          type: 'button',
          className: 'skh-btn skh-btn-danger',
          disabled: rowBusy || skill.linked,
          title: skill.linked ? t('linkedHint') : t('deleteHint'),
          onClick: onDelete(skill),
        }, t('delete')))

        return h('li', {
          key: skill.path,
          className: `skh-row${skill.disabled ? ' skh-row-off' : ''}`,
        },
          h('div', { className: 'skh-main' },
            h('div', { className: 'skh-name-line' },
              h('span', { className: `skh-name${skill.disabled ? ' skh-name-off' : ''}` }, skill.name),
              ...tags,
            ),
            skill.description !== ''
              ? h('div', { className: 'skh-desc' }, skill.description)
              : null,
            h('div', { className: 'skh-path', title: skill.path },
              `${skill.path} · ${formatSize(skill.size)} · ${skill.fileCount} ${t('files')}`),
          ),
          h('div', { className: 'skh-actions' }, ...actions),
        )
      }

      let body
      if (error !== null) {
        body = h('div', { className: 'skh-bar' },
          h('p', { className: 'skh-muted' }, `${t('failed')}: ${error}`),
          h('button', { type: 'button', className: 'skh-btn', onClick: refresh }, t('retry')),
        )
      } else if (data === null) {
        body = h('p', { className: 'skh-muted' }, t('loading'))
      } else if (skills.length === 0) {
        body = h('p', { className: 'skh-muted' }, t('empty'))
      } else if (visible.length === 0) {
        body = h('p', { className: 'skh-muted' }, t('emptySearch'))
      } else {
        const groups = roots
          .map((entry) => ({
            ...entry,
            items: visible.filter((s) => s.root === entry.root),
          }))
          .filter((entry) => entry.items.length > 0)
        body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
          ...groups.map((group) => h('div', { key: group.root, className: 'skh-group' },
            h('div', { className: 'skh-group-head' },
              h('span', null, `${group.label ?? group.scope} (${group.items.length})`),
              h('span', { className: 'skh-group-path', title: group.root }, group.root),
            ),
            h('ul', { className: 'skh-list' }, ...group.items.map(row)),
          )),
        )
      }

      return h('div', { className: 'skh-root' },
        h('div', { className: 'skh-head' },
          h('h2', { className: 'skh-title' }, t('title')),
          h('p', { className: 'skh-sub' }, t('intro')),
        ),
        h('div', { className: 'skh-bar' },
          h('input', {
            className: 'skh-search',
            type: 'search',
            value: query,
            placeholder: t('search'),
            onChange: (event) => setQuery(event.currentTarget.value),
          }),
          h('button', { type: 'button', className: 'skh-btn', onClick: refresh }, t('refresh')),
          data !== null ? h('p', { className: 'skh-count' }, t('total', visible.length)) : null,
        ),
        notice !== null
          ? h('p', { className: `skh-notice${noticeError ? ' skh-notice-error' : ''}` }, notice)
          : null,
        body,
        trash.length === 0 ? null : h('div', { className: 'skh-trash' },
          h('div', { className: 'skh-group-head' }, `${t('trashTitle')} (${trash.length})`),
          h('ul', { className: 'skh-list' }, ...trash.map((item) => h('li', {
            key: item.id,
            className: 'skh-trash-row',
          },
            h('div', { className: 'skh-main' },
              h('div', { className: 'skh-name-line' }, h('span', { className: 'skh-name' }, item.name)),
              h('div', { className: 'skh-path', title: item.originalPath }, item.originalPath),
            ),
            h('div', { className: 'skh-actions' },
              h('button', {
                type: 'button',
                className: 'skh-btn skh-btn-primary',
                disabled: busy === `restore:${item.id}`,
                onClick: onRestore(item),
              }, t('restore')),
              h('button', {
                type: 'button',
                className: 'skh-btn skh-btn-danger',
                disabled: busy === `purge:${item.id}`,
                onClick: onPurge(item),
              }, t('purge')),
            ),
          ))),
        ),
      )
    }

    function apply(ctx) {
      ensureCss()
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        {
          name: 'settings.section',
          id: 'owned-skills',
          order: 21,
          label: () => t('nav'),
        },
        OwnedSkillsPage,
      ))
    }

    mod.exports.name = 'owned-skills'
    mod.exports.inject = ['slots']
    mod.exports.apply = apply
    return mod.exports  },
})
