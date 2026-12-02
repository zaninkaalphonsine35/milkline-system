import { spawn } from 'node:child_process'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const workspaceRoot = resolve(scriptDirectory, '..')
const backendRoot = resolve(workspaceRoot, 'Backend', 'Nodejs')
const children = []
let shuttingDown = false

function stop(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  process.exitCode = exitCode
  for (const child of children) {
    if (child.exitCode === null) child.kill()
  }
}

function start(name, entryPoint, cwd, args = []) {
  const child = spawn(process.execPath, [entryPoint, ...args], { cwd, stdio: 'inherit' })
  children.push(child)
  child.on('error', (error) => {
    console.error(`${name} failed to start: ${error.message}`)
    stop(1)
  })
  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      console.error(`${name} stopped${signal ? ` (${signal})` : ` with exit code ${code}`}`)
      stop(code || 1)
    }
  })
}

process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())

start('Milkline API', resolve(backendRoot, 'node_modules', 'nodemon', 'bin', 'nodemon.js'), backendRoot, ['src/server.js'])
start(
  'Vite frontend',
  resolve(workspaceRoot, 'node_modules', 'vite', 'bin', 'vite.js'),
  workspaceRoot,
  process.argv.slice(2),
)