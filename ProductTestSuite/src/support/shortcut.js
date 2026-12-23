'use strict';

const { execFileSync } = require('node:child_process');

// Reads a Windows .lnk through the WScript.Shell COM object. The path is passed via an
// environment variable so it is never interpolated into the PowerShell command.
function resolveShortcut(lnkPath) {
  const script =
    '$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:QG_LNK_PATH);' +
    '[pscustomobject]@{ target = $s.TargetPath; args = $s.Arguments; cwd = $s.WorkingDirectory } | ConvertTo-Json -Compress';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, QG_LNK_PATH: lnkPath },
    encoding: 'utf8',
    windowsHide: true,
  });
  const { target, args, cwd } = JSON.parse(out.trim());
  if (!target) throw new Error(`Shortcut has no target: ${lnkPath}`);
  return { target, args: args || '', cwd: cwd || '' };
}

// Splits a command-line string into arguments, honouring double quotes.
function splitArgs(value) {
  const args = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(value || '')) !== null) args.push(m[1] !== undefined ? m[1] : m[2]);
  return args;
}

module.exports = { resolveShortcut, splitArgs };
