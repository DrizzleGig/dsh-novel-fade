import { mkdir, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Writers in another Host have a different JS queue. Publish a nonempty lock
// directory in one rename. Reap only a dead owner's unique marker, never a
// successor's lock. A live owner is not evicted on a slow disk.
export async function acquireFileLock(root, name, busyError) {
  const lock = join(root, name)
  const owner = process.pid + '-' + randomUUID()
  const staging = lock + '-' + owner
  const removeEmptyLock = async () => {
    try {
      await rmdir(lock)
    } catch (error) {
      // A concurrent writer may already have removed or replaced the empty directory.
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
    }
  }
  const release = async (name) => {
    await rm(join(lock, name))
    await removeEmptyLock()
  }
  await mkdir(staging)
  try {
    await writeFile(join(staging, owner), '')
    const deadline = Date.now() + 10000
    for (;;) {
      try {
        await rename(staging, lock)
        return () => release(owner)
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error.code)) throw error
        if (Date.now() >= deadline) throw busyError()
      }
      try {
        const names = await readdir(lock)
        if (!names.length) await removeEmptyLock()
        const pid = names.length === 1 && /^(\d+)-[a-f0-9-]{36}$/.exec(names[0])?.[1]
        if (pid) {
          try { process.kill(Number(pid), 0) } catch (error) {
            if (error.code === 'ESRCH') await release(names[0])
          }
        }
      } catch (error) {
        if (!['ENOENT', 'ENOTEMPTY'].includes(error.code)) throw error
      }
      await delay(15 + Math.random() * 25)
    }
  } catch (error) {
    await rm(join(staging, owner), { force: true }).catch(() => {})
    await rmdir(staging).catch(() => {})
    throw error
  }
}
