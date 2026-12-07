import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const srcRoot = path.resolve(process.cwd(), 'src')

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/headers') {
      return nextResolve('next/headers.js', context)
    }
    if (specifier.startsWith('@/')) {
      const target = path.join(srcRoot, specifier.slice(2))
      for (const candidate of [
        target,
        `${target}.ts`,
        `${target}.tsx`,
        path.join(target, 'index.ts'),
      ]) {
        try {
          return nextResolve(pathToFileURL(candidate).href, context)
        } catch {
          // try next candidate
        }
      }
    }
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL
    ) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
      const target = path.resolve(parentDir, specifier)
      for (const candidate of [`${target}.ts`, `${target}.tsx`, path.join(target, 'index.ts')]) {
        try {
          return nextResolve(pathToFileURL(candidate).href, context)
        } catch {
          // try next candidate
        }
      }
    }
    return nextResolve(specifier, context)
  },
})
