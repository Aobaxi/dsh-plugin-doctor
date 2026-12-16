import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const script = fileURLToPath(new URL('./plugin-doctor.mjs', import.meta.url))

test('profile lookup, relative file dependency and conflicting declarations', t => {
  const home = mkdtempSync(join(tmpdir(), 'doctor-'))
  t.after(() => rmSync(home, {recursive:true, force:true}))
  const root = join(home, 'profiles', 'sample')
  const inspect = (name = 'sample') => spawnSync(process.execPath, [script, name], {
    env: {...process.env, DSH_HOME:home}, cwd:home, windowsHide:true, encoding:'utf8'
  })
  assert.equal(inspect('no-such-profile').status, 1)
  mkdirSync(join(root,'plugin'), {recursive:true})
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    dependencies: {'dsh-first':'file:./plugin'},
    dsh: {profile:{bundles:['dsh-first','dsh-second']}}
  }))
  for (const id of ['first','second']) {
    const folder = join(root,'node_modules','dsh-'+id)
    mkdirSync(folder,{recursive:true})
    writeFileSync(join(folder,'index.js'), "register({name:'read_"+id+"'})")
  }
  const clean = inspect()
  assert.equal(clean.status, 0, clean.stdout)
  writeFileSync(join(root,'node_modules','dsh-second','index.js'), "register({name:'read_first'})")
  const collision = inspect()
  assert.equal(collision.status, 1)
  assert.match(collision.stdout, /read_first/)
})
