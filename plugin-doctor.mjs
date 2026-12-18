#!/usr/bin/env node
/**
 * plugin-doctor.mjs —— 装完插件自检：有没有跟别人撞车
 * ============================================================================
 * 查五样东西（撞了都会表现成"某个功能莫名其妙不见了"）：
 *   1. 工具名        同名的后注册者会被宿主拒掉（"tool X is already registered"）
 *   2. 路由前缀      /api/<x> 撞车 → 请求打到别人家里
 *   3. 侧栏面板 id   slots.register({ name:'sidebar.panellist', id }) 撞车 → 少一个入口
 *   4. patch 条目 id cordis.patch.yml 里的 id 重复 → 后一个不生效
 *   5. 装了个寂寞    在 profile bundles 里却没目录 / 有目录却没登记
 *
 * 用法： node plugin-doctor.mjs [profile名]
 * 退出码：0 干净；1 有冲突
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const PROFILES = join(HOME, 'profiles')

const arg = process.argv[2]
const profiles = arg ? [arg] : (existsSync(PROFILES) ? readdirSync(PROFILES) : [])

const read = (p) => { try { return readFileSync(p, 'utf8') } catch { return '' } }
const json = (p) => { try { return JSON.parse(read(p)) } catch { return null } }

let problems = 0
const warn = (msg) => { problems += 1; console.log('  ✗ ' + msg) }
const ok = (msg) => console.log('  ✓ ' + msg)

/** 从源码里抠出工具名（snake_case 且带下划线，够区分了） */
function toolNames(src) {
  const out = new Set()
  const re = /name:\s*['"]([a-z][a-z0-9]*(?:_[a-z0-9]+)+)['"]/g
  let m
  while ((m = re.exec(src))) out.add(m[1])
  return [...out]
}

function routes(src) {
  const out = new Set()
  const re = /path:\s*['"](\/api\/[A-Za-z0-9._\-\/]+)['"]/g
  let m
  while ((m = re.exec(src))) out.add(m[1].replace(/\/+$/, ''))
  return [...out]
}

function panels(src) {
  const out = []
  const re = /slots\.register\(\{[^}]*?name:\s*['"]([a-z.]+)['"][^}]*?id:\s*['"]([^'"]+)['"]/g
  let m
  while ((m = re.exec(src))) out.push({ slot: m[1], id: m[2] })
  return out
}

function patchIds(src) {
  const out = []
  for (const line of src.split(/\r?\n/)) {
    const m = /^\s*-\s*id:\s*(\S+)/.exec(line)
    if (m) out.push(m[1])
  }
  return out
}

let checked = 0
for (const profile of profiles) {
  const root = join(PROFILES, profile)
  const pkgFile = join(root, 'package.json')
  if (!existsSync(pkgFile)) continue
  const pkg = json(pkgFile)
  if (!pkg) { warn(`无法读取配置：${profile}`); continue }
  checked += 1
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }
  const bundles = pkg.dsh?.profile?.bundles || []

  console.log(`\n=== profile: ${profile} ===`)
  console.log(`bundles: ${bundles.length ? bundles.join(', ') : '(空)'}`)

  // ① 登记的 bundle 有没有实体（@deepseek-ai/* 是宿主自带的，不在 node_modules 里）
  const missingBundles = new Set()
  for (const b of bundles) {
    const dir = join(root, 'node_modules', b)
    if (existsSync(dir)) continue
    if (b.startsWith('@deepseek-ai/') || b === 'dshmarket') continue
    missingBundles.add(b)
    warn(`bundle「${b}」登记了，但 node_modules 里没有它`)
  }

  // ② 本地依赖指向的目录在不在
  for (const [name, spec] of Object.entries(deps)) {
    if (!String(spec).startsWith('file:')) continue
    const location = String(spec)
    let target
    try {
      target = location.startsWith('file://') ? fileURLToPath(location) : resolve(root, location.slice(5))
    } catch {
      warn('无法解析本地依赖：' + name)
      continue
    }
    if (!existsSync(target)) warn(`依赖「${name}」指向 ${target}，目录不存在`)
    if (!bundles.includes(name)) console.log(`  ! 「${name}」装在 dependencies 里，但不在 dsh.profile.bundles（只装不启用）`)
  }

  // ③ 收集所有插件的占用
  const nm = join(root, 'node_modules')
  const dirs = []
  for (const name of existsSync(nm) ? readdirSync(nm) : []) {
    if (!name.startsWith('dsh-') || missingBundles.has(name)) continue
    try {
      // Follow npm links and Windows junctions without walking nested directories.
      if (statSync(join(nm, name)).isDirectory()) dirs.push(name)
      else if (bundles.includes(name)) warn(`插件「${name}」没有指向目录`)
    } catch (err) {
      warn(`无法检查插件目录「${name}」(${err.code})`)
    }
  }
  const seen = { tools: new Map(), routes: new Map(), panels: new Map(), patch: new Map() }
  const add = (kind, key, who) => {
    if (!seen[kind].has(key)) seen[kind].set(key, [])
    seen[kind].get(key).push(who)
  }

  console.log(`\n插件目录 ${dirs.length} 个：`)
  for (const d of dirs) {
    const dir = join(nm, d)
    const p = json(join(dir, 'package.json')) || {}
    const host = read(join(dir, 'index.js'))
    const client = read(join(dir, 'client.js'))
    const patch = read(join(dir, 'cordis.patch.yml'))

    const t = toolNames(host)
    const r = routes(host)
    const pl = panels(client)
    const pi = patchIds(patch)

    for (const x of t) add('tools', x, d)
    for (const x of r) add('routes', x, d)
    for (const x of pl) add('panels', x.id, d)
    for (const x of pi) add('patch', x, d)

    const flags = [t.length ? `${t.length} 工具` : '', r.length ? `${r.length} 路由` : '', pl.length ? `${pl.length} 面板` : '']
      .filter(Boolean).join(' / ') || '无占用'
    console.log(`  · ${d.padEnd(26)} ${String(p.version || '').padEnd(8)} ${flags}`)
  }

  // ④ 撞车检查
  const dup = (kind, label) => {
    for (const [key, who] of seen[kind]) {
      if (who.length > 1) warn(`${label}「${key}」被 ${who.join(' 和 ')} 同时占用`)
    }
  }
  dup('tools', '工具名')
  dup('routes', '路由')
  dup('panels', '侧栏面板 id')
  dup('patch', 'patch 条目 id')

  // ⑤ 路由前缀互相包含（/api/a 和 /api/a/b 也算危险）
  const rs = [...seen.routes.keys()]
  for (let i = 0; i < rs.length; i += 1) {
    for (let j = i + 1; j < rs.length; j += 1) {
      const a = rs[i]; const b = rs[j]
      if (a !== b && (a.startsWith(b + '/') || b.startsWith(a + '/'))) {
        warn(`路由前缀嵌套：「${a}」与「${b}」（长的那个会吃掉短的）`)
      }
    }
  }

  const total = [...seen.tools.values()].filter((v) => v.length > 1).length
    + [...seen.routes.values()].filter((v) => v.length > 1).length
    + [...seen.panels.values()].filter((v) => v.length > 1).length
    + [...seen.patch.values()].filter((v) => v.length > 1).length
  if (!total) ok('工具名 / 路由 / 面板 id / patch id 都没有重复')
}

if (!checked) warn('未找到可检查的 profile，请检查 DSH_HOME 和配置名')

// ⑥ 宿主日志里的现场证据
const logFile = join(HOME, 'logs', 'desktop-next.log')
if (existsSync(logFile)) {
  const lines = read(logFile).split(/\r?\n/).slice(-4000)
  const noise = (l) => /patch: entry "web-ui-/.test(l)
  const hits = {
    '工具重名': lines.filter((l) => /already registered/.test(l)),
    'patch 找不到条目': lines.filter((l) => /patch: entry .* not found/.test(l) && !noise(l)),
    '插件没激活': lines.filter((l) => /did not activate|failed to import/i.test(l)),
  }
  const noiseCount = lines.filter((l) => /patch: entry .* not found/.test(l) && noise(l)).length
  console.log('\n=== 宿主日志（最近 4000 行）===')
  if (noiseCount) console.log(`  · 系统内置 patch 噪声 ${noiseCount} 条（web-ui-*，宿主自己的，忽略）`)
  for (const [k, v] of Object.entries(hits)) {
    if (!v.length) { ok(`${k}：0 条`); continue }
    const uniq = [...new Set(v.map((l) => l.replace(/^.*?\[(warn|error|info)\]\s*/, '').slice(0, 130)))]
    warn(`${k}：${v.length} 条（去重 ${uniq.length}）`)
    for (const u of uniq.slice(0, 6)) console.log('      ' + u)
  }
}

console.log(problems ? `\n发现 ${problems} 处问题` : '\n干净，没有冲突')
process.exit(problems ? 1 : 0)
