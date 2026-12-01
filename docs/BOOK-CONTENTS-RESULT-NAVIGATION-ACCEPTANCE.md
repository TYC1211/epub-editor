# 书籍目录结果的键盘浏览

## 第一百三十五轮 页内浏览

2026-12-01。目录链接聚焦时，↑／↓ 移到本页相邻的可用链接，Home／End 到本页首尾。失效链接和折叠分组的子项会跳过，分组保留开合状态。移动焦点只滚动当前目录，Enter 仍沿原路径和锚点打开。

Chromium 基线在普通目录链接上按 ↓ 时没有移到相邻条目。桌面侧栏和模拟窄屏弹窗均验证了跳过缺失链接和折叠子项、展开后可浏览、修饰键、末项与 Enter 进入章节。生产构建和 20 项相关单元测试通过。Chromium、Firefox、WebKit 各通过 13 项目录专项，共 39 项，用时 18.0 秒。见 [浏览器用例](../tests/browser/bookContentsKeyboard.spec.ts)及[第一百三十四轮提交](https://github.com/TYC1211/epub-editor/commit/f19d5efe44e61fd7dab8c43ce4e1225c65590904)。

## 第一百三十六轮 返回筛选框

2026-12-01。在本页首个可用链接上按 ↑，焦点回到当前侧栏或弹窗的筛选框。目录会滚动到输入框，保留查询、页码和分组状态。

Chromium 基线在首项按 ↑ 后筛选框仍未获得焦点。桌面侧栏和模拟窄屏弹窗均验证了从项目列表滚回筛选框、保留原查询和第二页、保留打开分组与源码选区，以及按 ↓ 再次进入目录。生产构建和 20 项相关单元测试通过。Chromium、Firefox、WebKit 各通过 13 项目录专项，共 39 项，用时 17.6 秒。见 [浏览器用例](../tests/browser/bookContentsKeyboard.spec.ts)及[第一百三十五轮提交](https://github.com/TYC1211/epub-editor/commit/b65e8d794536d1e5da80f5ba4390789bd1d7d97c)。

## 第一百三十七轮 键盘翻页

2026-12-01。目录链接聚焦时，PageUp／PageDown 切到相邻的结果页并聚焦首个可用条目。若该页只有失效或非链接项，保留目标页并将焦点放回筛选框，可用翻页按钮继续。首尾页边界沿用按键默认行为。

Chromium 基线在目录链接上按 PageDown 后仍显示第一页。桌面侧栏和模拟窄屏弹窗均验证了上下翻页、焦点和可见性、修饰键与边界、保留查询和源码选区，以及 Enter 打开原锚点。侧栏另验证了整页链接失效时的焦点回退，以及组字刚开始时拒绝键盘翻页。生产构建和 20 项相关单元测试通过。对本轮提交内容单独构建后，Chromium、Firefox、WebKit 各通过 16 项目录专项，共 48 项，用时 20.8 秒。见 [浏览器用例](../tests/browser/bookContentsKeyboard.spec.ts)及[第一百三十六轮提交](https://github.com/TYC1211/epub-editor/commit/72b7d6717e29adfa8cd64d60201821086e59e4c8)。

## 第一百三十八轮 从无可用链接的页面继续翻页

2026-12-01。目录当前页没有可用链接时，筛选框聚焦后可按 PageUp／PageDown 到相邻页。目标页有可用链接就聚焦首个链接，否则焦点留在筛选框。当前页有可用链接时，筛选框保留 PageUp／PageDown 的默认行为，折叠分组内的可用链接也计算在内。

Chromium 基线在第二页全是失效链接时，筛选框按 PageDown 未进入第三页。桌面侧栏和模拟窄屏弹窗均用 1,001 项目录验证三页往返、焦点和可见性、查询与源码选区保留、修饰键与组字保护，并验证了仅有折叠链接时筛选框的行为。独立生产构建和 20 项相关单元测试通过。Chromium、Firefox、WebKit 各通过 17 项目录专项，共 51 项，用时 25.2 秒。见 [浏览器用例](../tests/browser/bookContentsKeyboard.spec.ts)及[第一百三十七轮提交](https://github.com/TYC1211/epub-editor/commit/3a472ed2e4d2925443ab4b2b805e9c69a94c2f89)。

## 第一百三十九轮 从目录分组标题翻页

2026-12-01。书籍目录的分组标题聚焦时，PageUp／PageDown 可翻到相邻页。焦点移到首个可用链接，目标页没有可用链接时回到筛选框。Enter 和空格保留分组的原生开合操作。

Chromium 基线在折叠的分组标题按 PageDown 后仍留在第一页。桌面侧栏和模拟窄屏弹窗均验证了分组开合、从分组标题向前和向后翻页、修饰键、目标页焦点，以及查询、章节和源码选区保留。独立生产构建和 20 项相关单元通过。Chromium、Firefox、WebKit 各通过 17 项目录专项，共 51 项，用时 21.4 秒。见 [浏览器用例](../tests/browser/bookContentsKeyboard.spec.ts)及[第一百三十八轮提交](https://github.com/TYC1211/epub-editor/commit/91e309856dba02b1d27be345ba2d4a186049a3d0)。

上述各轮均按改动范围验证。真实设备、中文输入法和屏幕阅读器待人工验收。
