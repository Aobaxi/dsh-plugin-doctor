# dsh-plugin-doctor

扫描 DeepSeek Harness 的插件声明和宿主日志，定位重名工具、重复路由、缺失的本地依赖和面板冲突。

```bash
node plugin-doctor.mjs
```

装上插件、功能却莫名其妙不见了，十有八九是撞了——后注册的那个被宿主静默拒掉，日志里只留一行：

```
[tool] "bili_search" is already registered
```

一次查六样：

| 检查 | 撞了会怎样 |
| --- | --- |
| 工具名重复 | 后注册的工具被跳过，AI 那边根本看不到 |
| `/api` 路由重复 | 请求打到别人家里，数据对不上 |
| `/api` 路由前缀嵌套 | 长前缀把短前缀吃掉 |
| 侧栏面板 id 重复 | 侧栏少一个入口 |
| `cordis.patch.yml` 条目 id 重复 | 后一个 patch 不生效 |
| bundle 登记了没目录、有目录没登记 | 装了个寂寞 |

查完还会翻最近 4000 行宿主日志，把 `already registered`、`patch: entry not found`、`did not activate` 的实际现场列出来——等于把「到底谁撞了谁」直接摆在眼前。

## 跑

把 `plugin-doctor.mjs` 放到 DSH 主目录（默认 `~/.dsh`）：

```bash
node ~/.dsh/plugin-doctor.mjs           # 全部 profile
node ~/.dsh/plugin-doctor.mjs desktop   # 只看某一个
```

机器上没装 Node 也没关系，用 DSH 自带的运行时：

```powershell
& "$env:USERPROFILE\.dsh\dsh-runtimes\<runtime>\dependencies\node\bin\node.exe" "$env:USERPROFILE\.dsh\plugin-doctor.mjs"
```

退出码 `0` 表示已检查且未发现冲突，`1` 表示发现问题或没有可检查的配置。挂到启动脚本或者 CI 里都能用。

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

## 它其实在扫文件

没去调 DSH 的内部 API（版本一换就废），而是直接读插件产物：

- 工具名：`index.js` 里 `name: 'xxx_yyy'` 这种 snake_case 字符串
- 路由：`path: '/api/...'`
- 面板：`slots.register({ name: 'sidebar.panellist', id: '...' })`
- patch id：`cordis.patch.yml` 里每行的 `- id: xxx`

宁可漏报也不乱报。读源码本来就比读运行时注册表脆，所以只收一眼能认出来的写法。

## 已知的短板

只在 Windows 上验证过。Linux/macOS 上 `DSH_HOME` 那段逻辑是通的，但宿主日志文件名可能不一样。

只扫 `node_modules/dsh-*` 目录，包括指向目录的符号链接和 Windows 目录联接。链接失效时会报告问题。

工具名正则要求 snake_case 且带下划线，驼峰命名的查不出来。

## 回归测试

`node --test test.mjs` 在临时目录生成两份插件声明，检查找不到配置、相对路径、重名工具、链接目录和失效链接。不会读取个人日志。

## License

MIT
