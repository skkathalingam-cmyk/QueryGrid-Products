const fs = require('fs/promises');
const path = require('path');

const SQL_IDENTIFIER_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

async function safeLog(log, level, message) {
  try {
    await log(level, message);
  } catch (error) {
    // Logging must never interrupt a rollback.
  }
}

// Collects compensating actions while an operation runs and undoes them in reverse order on failure.
// A failing undo step is logged and skipped so it never masks the original error.
function createRollback(log = async () => {}) {
  const steps = [];
  return {
    add(description, undo) {
      steps.push({ description, undo });
    },
    get size() {
      return steps.length;
    },
    clear() {
      steps.length = 0;
    },
    async run() {
      const failures = [];
      if (steps.length > 0) {
        await safeLog(log, 'WARN', `Rolling back ${steps.length} change(s) made by the failed operation.`);
      }
      while (steps.length > 0) {
        const { description, undo } = steps.pop();
        try {
          await undo();
          await safeLog(log, 'INFO', `Rollback: ${description}.`);
        } catch (error) {
          failures.push({ description, error });
          await safeLog(log, 'ERROR', `Rollback step failed (${description}): ${error.message}`);
        }
      }
      return failures;
    },
  };
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function isInside(parentPath, childPath) {
  const relative = path.relative(path.resolve(parentPath), path.resolve(childPath));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function snapshotFile(filePath) {
  try {
    return { filePath, existed: true, content: await fs.readFile(filePath) };
  } catch (error) {
    if (error.code === 'ENOENT') return { filePath, existed: false, content: null };
    throw error;
  }
}

// Puts a file back exactly as snapshotFile found it (removing it when it did not exist).
async function restoreFile(snapshot) {
  if (snapshot.existed) {
    await fs.mkdir(path.dirname(snapshot.filePath), { recursive: true });
    await fs.writeFile(snapshot.filePath, snapshot.content);
  } else {
    await fs.rm(snapshot.filePath, { force: true });
  }
}

// Returns the highest directory between baseDirectory (inclusive) and targetDirectory that does not exist yet,
// i.e. the root of everything a recursive mkdir of targetDirectory would create under baseDirectory.
async function findTopmostMissingDirectory(baseDirectory, targetDirectory) {
  const base = path.resolve(baseDirectory);
  const target = path.resolve(targetDirectory);
  if (!isInside(base, target)) {
    throw new Error(`${target} is not inside ${base}.`);
  }
  const segments = path.relative(base, target).split(path.sep).filter(Boolean);
  let current = base;
  if (!(await pathExists(current))) return current;
  for (const segment of segments) {
    current = path.join(current, segment);
    if (!(await pathExists(current))) return current;
  }
  return null;
}

// Removes root recursively but keeps keepPath (and the directories leading to it) when it lies inside root.
async function removeTreeExcept(root, keepPath) {
  if (!keepPath || !isInside(root, keepPath)) {
    await fs.rm(root, { recursive: true, force: true });
    return;
  }
  if (path.resolve(root) === path.resolve(keepPath)) return;
  let entries;
  try {
    entries = await fs.readdir(root);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    const entryPath = path.join(root, entry);
    if (isInside(entryPath, keepPath)) {
      await removeTreeExcept(entryPath, keepPath);
    } else {
      await fs.rm(entryPath, { recursive: true, force: true });
    }
  }
}

// Lists the destination paths that copying sourceDirectory over destinationDirectory would newly create
// (top-most only), so a rollback can remove them without touching files that were already there.
async function listNewEntries(sourceDirectory, destinationDirectory) {
  if (!(await pathExists(destinationDirectory))) return [path.resolve(destinationDirectory)];
  const created = [];
  const entries = await fs.readdir(sourceDirectory, { withFileTypes: true });
  for (const entry of entries) {
    const destinationPath = path.join(destinationDirectory, entry.name);
    if (!(await pathExists(destinationPath))) {
      created.push(destinationPath);
    } else if (entry.isDirectory() && (await fs.stat(destinationPath)).isDirectory()) {
      created.push(...await listNewEntries(path.join(sourceDirectory, entry.name), destinationPath));
    }
  }
  return created;
}

async function dropDatabase(connection, databaseName) {
  if (typeof databaseName !== 'string' || !SQL_IDENTIFIER_PATTERN.test(databaseName)) {
    throw new Error(`Refusing to drop database with invalid name ${JSON.stringify(databaseName)}.`);
  }
  await connection.query(`DROP DATABASE IF EXISTS ${connection.escapeId(databaseName)}`);
}

// Moves a directory aside so it can be restored if a later step fails; returns null when it doesn't exist.
async function stageDirectoryForRemoval(directory) {
  if (!(await pathExists(directory))) return null;
  const stagedPath = `${path.resolve(directory)}.removing`;
  await fs.rm(stagedPath, { recursive: true, force: true });
  await fs.rename(directory, stagedPath);
  return { originalPath: path.resolve(directory), stagedPath };
}

async function restoreStagedDirectory(staged) {
  if (!staged) return;
  await fs.rename(staged.stagedPath, staged.originalPath);
}

// Runs the writes in order; if one fails, the files written before it are restored to their previous content.
async function writeFilesWithRestore(writes, log) {
  const rollback = createRollback(log);
  try {
    for (const { filePath, write } of writes) {
      const snapshot = await snapshotFile(filePath);
      rollback.add(`restored ${filePath}`, () => restoreFile(snapshot));
      await write();
    }
  } catch (error) {
    await rollback.run();
    throw error;
  }
}

module.exports = {
  createRollback,
  pathExists,
  isInside,
  snapshotFile,
  restoreFile,
  findTopmostMissingDirectory,
  removeTreeExcept,
  listNewEntries,
  dropDatabase,
  stageDirectoryForRemoval,
  restoreStagedDirectory,
  writeFilesWithRestore,
};
