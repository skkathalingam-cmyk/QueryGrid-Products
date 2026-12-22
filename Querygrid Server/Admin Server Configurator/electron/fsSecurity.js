const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')

const execFileAsync = promisify(execFile)

const BROAD_PRINCIPALS = /^(BUILTIN\\Users|NT AUTHORITY\\Authenticated Users|Everyone|NT AUTHORITY\\INTERACTIVE)$/i
const WRITE_RIGHTS = /\((?:[^)]*,)?(F|M|W|WD|AD|WDAC|WO|GA|GW|DC)(?:,[^)]*)?\)/

// Parses `icacls <path>` output and returns the broad groups (Users, Authenticated Users, Everyone...) that may write.
function parseUnsafeWriters(icaclsOutput, target) {
  const writers = new Set()
  const normalizedTarget = path.resolve(target).toLowerCase()
  for (const rawLine of icaclsOutput.split(/\r?\n/)) {
    let line = rawLine.trim()
    if (!line || /^Successfully processed/i.test(line)) continue
    if (line.toLowerCase().startsWith(normalizedTarget)) line = line.slice(normalizedTarget.length).trim()
    const separator = line.indexOf(':(')
    if (separator < 0) continue
    const principal = line.slice(0, separator).trim()
    const rights = line.slice(separator + 1)
    if (/\(IO\)/.test(rights)) continue
    if (BROAD_PRINCIPALS.test(principal) && WRITE_RIGHTS.test(rights)) writers.add(principal)
  }
  return [...writers]
}

// Scripts, jars and java.exe run with the administrator's rights, so any file (or its folder) that ordinary users
// can modify would let them run code as the administrator.
async function assertNotUserWritable(targets, { inspect = (target) => execFileAsync('icacls.exe', [target], { windowsHide: true }) } = {}) {
  if (process.platform !== 'win32') return
  const checked = new Set()
  for (const target of targets) {
    for (const candidate of [target, path.dirname(target)]) {
      const key = path.resolve(candidate).toLowerCase()
      if (checked.has(key)) continue
      checked.add(key)
      const { stdout } = await inspect(candidate)
      const writers = parseUnsafeWriters(stdout, candidate)
      if (writers.length > 0) {
        throw new Error(`${candidate} can be modified by ${writers.join(', ')}. Restrict it to Administrators before running QueryGrid scripts, `
          + `for example: icacls "${candidate}" /inheritance:r /grant:r *S-1-5-32-544:(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-32-545:(OI)(CI)RX`)
      }
    }
  }
}

module.exports = { parseUnsafeWriters, assertNotUserWritable }
