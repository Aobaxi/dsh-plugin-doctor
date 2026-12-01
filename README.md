# dsh-plugin-doctor

![Language](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)
![CI](https://github.com/Aobaxi/dsh-plugin-doctor/actions/workflows/ci.yml/badge.svg)
![Status](https://img.shields.io/badge/status-active-brightgreen)

DeepSeek Harness（DSH）装插件之后的**自检工具**：查有没有跟别人撞车。

装了新插件，功能却「莫名其妙不见了」？八成是撞了——后注册的会被宿主静默拒掉：

```
[tool] "bili_search" is already registered
```

`plugin-doctor` 一次把这五类冲突全查出来：

| # | 检查项 | 撞了会怎样 |
| --- | --- | --- |
| 1 | 工具名重复 | 后注册的工具被跳过，AI 看不到那个工具 |
| 2 | `/api` 路由重复 | 请求打到别人家里，数据错乱 |
| 3 | `/api` 路由前缀嵌套 | 长前缀吃掉短前缀 |
| 4 | 侧栏面板 id 重复 | 侧栏少一个入口 |
| 5 | `cordis.patch.yml` 条目 id 重复 | 后一个 patch 不生效 |
| 6 | bundle 登记了但没有目录 / 有目录但没登记 | 「装了个寂寞」 |

最后还会读宿主日志最近 4000 行，把 `already registered` / `patch: entry not found` / `did not activate` 的实际现场摆出来。

## 用法

把 `plugin-doctor.mjs` 放到 DSH 主目录（默认 `~/.dsh`），然后：

```bash
node ~/.dsh/plugin-doctor.mjs              # 检查所有 profile
node ~/.dsh/plugin-doctor.mjs desktop      # 只检查 desktop
```

没装 Node？用 DSH 自带的运行时：

```bash
# Windows
& "$env:USERPROFILE\.dsh\dsh-runtimes\<runtime>\dependencies\node\bin\node.exe" "$env:USERPROFILE\.dsh\plugin-doctor.mjs"
```

退出码 `0` 干净，`1` 有冲突——可以直接挂进 CI 或启动脚本。

## 输出长这样

```
=== profile: desktop ===
bundles: dsh-web-ui, dsh-bili-pond, dsh-heart

插件目录 12 个：
  · dsh-bili-pond              1.3.14   18 工具 / 3 路由
  · dsh-screen-attention-perm  1.17.0   40 工具 / 1 面板
  · dsh-heart                  0.2.1    9 工具

  ✓ 工具名 / 路由 / 面板 id / patch id 都没有重复

=== 宿主日志（最近 4000 行）===
  ✓ 工具重名：0 条
  ✓ patch 找不到条目：0 条
  ✓ 插件没激活：0 条

干净，没有冲突
```

## 它怎么判断的

不去求 DSH 内部 API（版本一变就废），而是直接读插件产物：

- **工具名**：扫 `index.js` 里 `name: 'xxx_yyy'` 的 snake_case 字符串。带下划线才可能是工具名，够用。
- **路由**：扫 `path: '/api/...'`。
- **面板**：扫 `slots.register({ name: 'sidebar.panellist', id: '...' })`。
- **patch id**：扫 `cordis.patch.yml` 每行的 `- id: xxx`。

宁可漏报也不错报——读源码比读运行时注册表脆，所以只收「一眼能认」的形态。

## 已知限制

- 只在 Windows 上验证过（路径分隔符、日志位置）。Linux/macOS 上 `DSH_HOME` 逻辑是通的，但宿主日志文件名可能不同。
- 只扫 `node_modules/dsh-*` 开头的目录；非 `dsh-` 前缀的插件不在检查范围。
- 工具名正则要求 snake_case 且带下划线，驼峰命名的工具查不到。

## License

MIT
