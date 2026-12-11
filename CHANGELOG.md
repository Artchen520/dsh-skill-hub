# Changelog

本项目的所有重要变更都记录在此文件。

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

暂无。

## [1.0.0] - 2026-12-11

首个可用版本。

> 版本链接暂指向 `main` 分支的提交历史——仓库目前还没有打 tag。将来发版时再补
> `v1.0.0` 之类的 tag，并把下面的链接换成对应的 compare / release 地址。

### 新增

- **设置页「技能管理」面板**，按来源分组列出 DSH 自己的技能：名称、描述、来源级别
  （用户级 / 项目级）、完整路径、大小、文件数、当前状态、模型可调用性。
- **扫描范围严格限定为 DSH 自己的两个目录**，这是刻意的设计约束：
  - 用户级：`$DSH_HOME/skills`
  - 项目级：`<工作区>/.dsh/skills`，工作区列表取自 DSH 的 `workspaceRegistry`，
    不靠猜测目录
  - 不检测：`~/.agents/skills`、`<项目>/.agents/skills`、随发行版内置的技能，
    以及 Codex / Claude 等其他 AI 工具的技能目录
- **禁用（归档）**：把目录内的 `SKILL.md` 改名为 `SKILL.md.disabled`。目录和附带资源
  留在原处，DSH 的文件监听会热生效，模型目录和 `/` 菜单立刻不再收录该技能；随时
  可以「启用」改回原名恢复。
- **删除**：整个技能目录移入同根同级的 `.dsh-skill-hub-trash` 回收目录，本次运行内
  可「恢复」或「彻底删除」。宿主重启后回收目录被清理。
- **搜索**：按名称、描述、路径实时过滤。
- 中文界面，随浏览器语言在中文 / 英文之间切换。

### 修复

开发期实测发现并修掉的三个问题，都会影响正确性：

- **YAML 折叠块描述被显示成标记本身。** `description: >-` 这类多行写法是真实技能里
  最常见的描述形式，原解析器只读单行，导致界面显示一个孤立的 `>-`。现已支持
  `>`、`|` 及其 `-` / `+` 变体。
- **Windows 上链接型技能被完全漏掉。** 目录 junction 的 `dirent.isDirectory()` 返回
  `false`，而 `lstat().isSymbolicLink()` 对 **Node 自己创建的 junction 也返回 `false`**
  （外部工具创建的才返回 `true`）。只依赖任一单一探测都会让这类技能从列表中消失、
  从而绕过所有防护。现在同时检查 lstat 与 readdir 的 dirent。
- **技能开关后浏览器不更新。** `skills/change` **不在**浏览器转发事件白名单里，所以
  `/` 菜单的缓存永远收不到通知，必须手动刷新页面。现在每次写操作后发出
  `plugin-manager/changed`——它在白名单内，且正是客户端技能缓存监听的事件。

### 安全

- 写操作只允许发生在受管的两个根目录内，越界一律拒绝（`protected-path`）。
- **链接型技能（junction / 符号链接）拒绝禁用和删除**（`linked-skill`）。删除的彻底
  清理是递归删除，会顺着链接删到链接目标本体——那是外部工具自己的安装目录。删链接
  本身虽小，但配套的彻底清理必然出问题，因此整类拒绝，不提供半套方案。
- `purgeTrash` 另有一层防御：万一回收站里存在历史遗留的链接条目，只解除链接，绝不
  递归删除。Windows 上目录型 junction 必须用 `rmdirSync`——`unlinkSync` 报 EPERM，
  而 `rmSync(recursive)` 会删掉目标内容。
- HTTP 路由只接受回环地址（127.0.0.1 / ::1）的请求。
- 插件本身不发起任何网络访问，不保存任何凭据。

### 说明

- 设计参考了 [tuogusa/dsh-skill-manager](https://github.com/tuogusa/dsh-skill-manager)
  （MIT），但本项目是**独立实现、非 fork**。逐行比对，宿主侧重合约 0.4%、浏览器侧
  约 0.7%，重合的每一行都是 DSH 插件框架本身的样板写法。借用的是两点设计思路
  （改名实现禁用、回收站实现删除），两者在 DSH 插件生态里都是通用做法。
  完整归属说明见 [LICENSE](LICENSE)。

[Unreleased]: https://github.com/Artchen520/dsh-skill-hub/commits/main
[1.0.0]: https://github.com/Artchen520/dsh-skill-hub/commits/main
