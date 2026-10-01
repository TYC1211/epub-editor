# OpenCode 会话导出与 Mac 开发迁移

适用于 **OpenCode V2**。命令根据官方文档核对于 2026-10-01；以后使用时，先确认两台电脑安装兼容的 V2 版本，优先使用相同版本。

**代码和会话需要分别迁移：GitHub 保存项目代码，OpenCode 的会话记录要单独导出和导入。`git clone` 不会带走聊天记录。**

## 1. 迁移前准备

- 等当前 OpenCode 回复及工具执行结束，再导出会话。导出文件只包含导出时的数据，不会自动同步后续对话。
- 检查项目修改，确认需要保留的代码已提交并推送到私有仓库；未提交文件不会随克隆迁移。
- 两台电脑都需要 OpenCode V2。Mac 还需要 Git、GitHub CLI、Node.js 22.12+（或兼容的新版本）及 npm。
- 模型服务登录、GitHub 认证、MCP 和本机配置需要在 Mac 上重新核对或配置，不能把会话 JSON 当成完整环境备份。

在当前电脑检查代码状态：

```bash
cd /home/tyc/epub-editor
git status --short --branch
git log -1 --oneline
```

如仍有需要迁移的修改，先检查是否包含密钥或真实书籍，再自行提交并执行 `git push`。不要仅为迁移会话而把敏感文件加入 Git。

## 2. 在当前电脑导出会话

在运行原会话的用户账户下执行，不要使用 `sudo`。查看会话列表，按标题和时间找到要迁移的会话，复制其 `ses_...` ID：

```bash
opencode session list
```

将下面的 `ses_xxx` 替换成实际 ID。备份放在项目目录之外，文件名带时间，文件仅当前用户可读写：

```bash
mkdir -p "$HOME/opencode-backups"
chmod 700 "$HOME/opencode-backups"

SESSION_ID="ses_xxx"
EXPORT_FILE="$HOME/opencode-backups/epub-editor-session-$(date +%Y%m%d-%H%M%S).json"

(
  umask 077
  opencode session export "$SESSION_ID" > "$EXPORT_FILE"
)
```

只有导出命令成功、JSON 文件完整，才继续迁移；命令失败也可能留下空文件，不能仅凭文件已创建判断成功。保留原会话和备份，直到 Mac 上确认导入成功。

如果列表中找不到会话，先核对用户账户以及连接的 OpenCode 服务。原会话若在显式远程服务上，导出时也要连接同一服务。

### 可选：脱敏导出

如果需要提供记录给别人，可使用官方的 `--sanitize` 选项：

```bash
(
  umask 077
  opencode session export "$SESSION_ID" --sanitize \
    > "$HOME/opencode-backups/epub-editor-session-sanitized-$(date +%Y%m%d-%H%M%S).json"
)
```

脱敏导出会删减敏感对话和文件数据，可能缺少继续开发所需的上下文，不能视为与完整备份等价。分享前仍应检查内容，不要假设脱敏能覆盖所有秘密。

## 3. 安全传输 JSON

通过 SSH/SCP、可信的加密存储或其他安全方式，把完整导出文件传到 Mac。下面假设它已另存为：

```text
~/Downloads/epub-editor-session.json
```

JSON 可能包含提示词、代码、路径、工具输出和其他敏感内容。**不要上传到项目仓库，即使仓库是 Private，也不应将会话记录当作源码提交。** 不要发送密码、Token 或模型密钥。

## 4. 在 Mac 上克隆代码

安装上述工具后，在 Mac 的普通用户终端完成 GitHub 认证：

```bash
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
```

按提示在浏览器授权，然后克隆私有仓库：

```bash
mkdir -p "$HOME/code"
git clone https://github.com/TYC1211/epub-editor.git "$HOME/code/epub-editor"
cd "$HOME/code/epub-editor"

git config user.name "yingcheng tong"
git config user.email "tyc1211@qq.com"
npm ci
```

如果该目录已有项目，不要覆盖；先检查本地修改，再同步代码。现有克隆通常可在工作区干净时使用 `git pull --ff-only`。

## 5. 导入会话并继续开发

在 Mac 上完成所需模型服务登录，然后导入：

```bash
opencode session import "$HOME/Downloads/epub-editor-session.json" \
  --directory "$HOME/code/epub-editor"

opencode "$HOME/code/epub-editor"
```

**`--directory` 用于把导入的会话绑定到 Mac 的项目目录。** 如果你的文件或项目路径不同，请替换成实际路径。

在 OpenCode 中输入 `/sessions`，找到导入的会话并打开，检查历史消息是否存在。然后发送：

```text
我已迁移到 Mac，请以当前会话的项目目录为准。历史消息中的 /home/tyc/epub-editor 是旧电脑路径。先检查 Git 状态和 README，再继续开发；不要照搬旧机器的 Linux 工具路径。
```

导入后核对代码版本，并检查构建：

```bash
cd "$HOME/code/epub-editor"
git status --short --branch
git log -1 --oneline
npm run build
```

启动编辑器：

```bash
npm run dev
```

按终端提示打开开发地址，默认是 <http://127.0.0.1:5173>。

## 6. 迁移边界与排查

- 会话导入不是项目文件备份，也不是两台电脑间的自动同步。代码仍通过 Git 同步，会话需要再次导出和导入。
- 历史聊天中的旧路径不会自动成为 Mac 上的有效路径。Node、Java、EPUBCheck 和浏览器缓存等本机工具需重新安装或配置。
- 运行浏览器测试前，可按 README 执行 `npx playwright install chromium`；其他引擎按需要安装。
- EPUB 编辑器网页内的 IndexedDB 草稿属于原浏览器和源站，不在 OpenCode 会话或 Git 仓库里。迁移前另行导出 EPUB/XHTML；尚未提交的阅读文字也要单独备份。
- 若命令不存在或参数不识别，检查 OpenCode 版本和本机帮助，不要套用 V1 的命令：

  ```bash
  opencode session --help
  opencode session export --help
  opencode session import --help
  ```

- 如果导入失败，保留原会话和 JSON，核对版本、文件完整性及目标目录；不要为排查而删除数据库或直接覆盖 Mac 上的 OpenCode 数据目录。

## 官方参考

- [OpenCode V2 CLI](https://opencode.ai/v2/docs/cli/)
- [会话导入和导出命令](https://opencode.ai/v2/docs/cli/commands/#session)
- [TUI 会话选择](https://opencode.ai/v2/docs/cli/tui/#sessions)
- [安装与入门](https://opencode.ai/v2/docs/)
