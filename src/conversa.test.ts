import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { conversaExiste } from './conversa'

test('acha a conversa gravada em qualquer pasta de projeto', async () => {
  const base = mkdtempSync(join(tmpdir(), 'chamada-'))
  try {
    assert.equal(await conversaExiste('a', base), false)
    mkdirSync(join(base, 'projects', '-home-ana'), { recursive: true })
    writeFileSync(join(base, 'projects', '-home-ana', 'a.jsonl'), '{}')
    writeFileSync(join(base, 'projects', '-home-ana', 'vazia.jsonl'), '')
    assert.equal(await conversaExiste('a', base), true)
    assert.equal(await conversaExiste('vazia', base), false)
    assert.equal(await conversaExiste('b', base), false)
  } finally {
    rmSync(base, { recursive: true })
  }
})
