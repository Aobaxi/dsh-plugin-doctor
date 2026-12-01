# dsh-plugin-doctor

![Language](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)
![CI](https://github.com/Aobaxi/dsh-plugin-doctor/actions/workflows/ci.yml/badge.svg)

DeepSeek Harness 装完插件之后的自检脚本，专门查有没有跟别的插件撞车。

装上插件、功能却莫名其妙不见了，十有八九是撞了。后注册的那一个会被宿主静默拒掉，日志里只留一行：

```
[tool] "bili_search" is already registered
```

六类冲突一次查完：

| 检查项 | 撞了会怎样 |
| --- | --- |
| 工具名重复 | 后注册的工具有的被跳过，AI 那边根本看不到 |
| `/api` 路由重复 | 请求打到别人家里，数据对不上 |
| `/api` 路由前缀嵌套 | 长前缀把短前缀吃掉 |
| 侧栏面板 id 重复 | 侧栏少一个入口 |
| `cordis.patch.yml` 条目 id 重复 | 后一个 patch 不生效 |
| bundle 登记了没目录，或有目录没登记 | 装了个寂寞 |

查完还会读最近 4000 行宿主日志，把 `already registered`、`patch: entry not found`、`did not activate` 的实际现场列出来。

## 用法

把 `plugin-doctor.mjs` 放到 DSH 主目录（默认 `~/.dsh`），然后：

```bash
node ~/.dsh/plugin-doctor.mjs           # 全部 profile
node ~/.dsh/plugin-doctor.mjs desktop   # 只看某一个
```

机器上没装 Node 的话，用 DSH 自带的运行时：

```powershell
& "$env:USERPROFILE\.dsh\dsh-runtimes\<runtime>\dependencies\node\bin\node.exe" "$env:USERPROFILE\.dsh\plugin-doctor.mjs"
```

退出码 `0` 表示干净，`1` 表示有冲突，可以挂到 CI 或者启动脚本里。

## 输出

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

## 判断方式

没去调 DSH 的内部 API（版本一换就废），而是直接读插件产物：

- 工具名：扫 `index.js` 里 `name: 'xxx_yyy'` 这种 snake_case 字符串，带下划线才可能是工具名，够用了
- 路由：扫 `path: '/api/...'`
- 面板：扫 `slots.register({ name: 'sidebar.panellist', id: '...' })`
- patch id：扫 `cordis.patch.yml` 里每行的 `- id: xxx`

宁可漏报也不乱报。读源码本来就比读运行时注册表脆，所以只收一眼能认出来的写法。

## 限制

只在 Windows 上验证过（路径分隔符、日志位置这些都按 Windows 写的）。Linux/macOS 上 `DSH_HOME` 那段逻辑是通的，但宿主日志的文件名可能不一样。

只扫 `node_modules/dsh-*` 开头的目录，不是 `dsh-` 前缀的插件不在范围里。

工具名正则要求 snake_case 并且带下划线，驼峰命名的工具查不出来。

## License

MIT
