import { readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** O Claude Code só grava a conversa depois da primeira fala; antes disso não há o que continuar. */
export async function conversaExiste(id: string, base = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')): Promise<boolean> {
  const projetos = join(base, 'projects')
  const pastas = await readdir(projetos).catch(() => [])
  const achados = await Promise.all(pastas.map((pasta) => stat(join(projetos, pasta, `${id}.jsonl`)).then((s) => s.size > 0, () => false)))
  return achados.includes(true)
}
