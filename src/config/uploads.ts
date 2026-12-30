import fs from 'fs'
import path from 'path'

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads')

export const UPLOAD_FOLDERS = {
  files: 'files',
  orders: 'orders',
  laser: 'laser',
  evidences: 'files/evidences',
} as const

export type UploadFolder = keyof typeof UPLOAD_FOLDERS

export const UPLOAD_DIRS = {
  root: UPLOADS_ROOT,
  files: path.join(UPLOADS_ROOT, UPLOAD_FOLDERS.files),
  orders: path.join(UPLOADS_ROOT, UPLOAD_FOLDERS.orders),
  laser: path.join(UPLOADS_ROOT, UPLOAD_FOLDERS.laser),
  evidences: path.join(UPLOADS_ROOT, UPLOAD_FOLDERS.files, 'evidences'),
} as const

const REQUIRED_UPLOAD_DIRS: ReadonlyArray<{ label: string; dirPath: string }> = [
  { label: 'uploads', dirPath: UPLOAD_DIRS.root },
  { label: 'uploads/files', dirPath: UPLOAD_DIRS.files },
  { label: 'uploads/files/evidences', dirPath: UPLOAD_DIRS.evidences },
  { label: 'uploads/orders', dirPath: UPLOAD_DIRS.orders },
  { label: 'uploads/laser', dirPath: UPLOAD_DIRS.laser },
]

export const getUploadFilePath = (folder: UploadFolder, filename: string): string => {
  return path.join(UPLOAD_DIRS[folder], filename)
}

export const getUploadRelativePath = (folder: UploadFolder, filename: string): string => {
  return `${UPLOAD_FOLDERS[folder]}/${filename}`
}

const validateDirectory = (label: string, dirPath: string): void => {
  // 1. Ensure the directory exists
  if (!fs.existsSync(dirPath)) {
    try {
      fs.mkdirSync(dirPath, { recursive: true, mode: 0o755 })
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      throw new Error(
        `No se pudo crear la carpeta "${label}" (${dirPath}): ${err.code || ''} ${err.message}`.trim(),
      )
    }
  }

  // 2. Ensure the path is actually a directory
  let stats: fs.Stats
  try {
    stats = fs.statSync(dirPath)
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    throw new Error(
      `No se pudo inspeccionar la carpeta "${label}" (${dirPath}): ${err.code || ''} ${err.message}`.trim(),
    )
  }

  if (!stats.isDirectory()) {
    throw new Error(`La ruta "${label}" (${dirPath}) existe pero no es una carpeta válida.`)
  }

  // 3. Validate OS-level access permissions (read, write, and traverse on POSIX)
  const accessMode =
    process.platform === 'win32'
      ? fs.constants.R_OK | fs.constants.W_OK
      : fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK

  try {
    fs.accessSync(dirPath, accessMode)
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    throw new Error(
      `La carpeta "${label}" (${dirPath}) no tiene permisos de lectura/escritura: ${err.code || ''} ${err.message}`.trim(),
    )
  }

  // 4. Perform an actual read + write + delete probe to catch ACL/read-only mount restrictions
  try {
    fs.readdirSync(dirPath)
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    throw new Error(
      `La carpeta "${label}" (${dirPath}) no permite lectura de contenido: ${err.code || ''} ${err.message}`.trim(),
    )
  }

  const probeFile = path.join(dirPath, `.perm-check-${process.pid}-${Date.now()}`)
  try {
    fs.writeFileSync(probeFile, '')
  } catch (error) {
    const err = error as NodeJS.ErrnoException
    throw new Error(
      `La carpeta "${label}" (${dirPath}) no permite escritura de archivos: ${err.code || ''} ${err.message}`.trim(),
    )
  } finally {
    if (fs.existsSync(probeFile)) {
      try {
        fs.unlinkSync(probeFile)
      } catch (cleanupError) {
        const err = cleanupError as NodeJS.ErrnoException
        throw new Error(
          `La carpeta "${label}" (${dirPath}) no permite eliminar archivos temporales: ${err.code || ''} ${err.message}`.trim(),
        )
      }
    }
  }
}

/**
 * Validates that the upload root and its subfolders (`files`, `orders`, `laser`) exist
 * and have read/write permissions. Throws an Error if any check fails.
 */
export const ensureUploadDirectories = (): void => {
  for (const { label, dirPath } of REQUIRED_UPLOAD_DIRS) {
    validateDirectory(label, dirPath)
  }
  console.log(
    `Carpetas de carga verificadas con permisos de lectura/escritura: ${REQUIRED_UPLOAD_DIRS.map((d) => d.label).join(', ')}`,
  )
}
