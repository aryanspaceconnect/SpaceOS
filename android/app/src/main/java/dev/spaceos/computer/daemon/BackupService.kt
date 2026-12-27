package dev.spaceos.computer.daemon

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

class BackupService(private val sandbox: SandboxPaths) {

    private val excludedPrefixes = listOf(
        "var/lib/postgresql",
        "tmp/",
        "proc/",
        "sys/",
        "dev/"
    )

    fun createBackup(
        outStream: OutputStream,
        isPostgresRunning: () -> Boolean = { false },
        dumpPostgres: (File) -> Unit = {}
    ) {
        sandbox.ensureLayout()
        val backupMetaDir = File(sandbox.homeDir, ".zeroos-backup").apply { mkdirs() }
        if (isPostgresRunning()) {
            val dumpFile = File(backupMetaDir, "postgres-dump.sql")
            dumpPostgres(dumpFile)
        }

        val rootPath = sandbox.rootfsDir.canonicalFile.toPath()
        GzipCompressorOutputStream(outStream).use { gz ->
            TarArchiveOutputStream(gz).use { tos ->
                tos.setLongFileMode(TarArchiveOutputStream.LONGFILE_POSIX)
                sandbox.homeDir.walkTopDown().forEach { file ->
                    val rel = rootPath.relativize(file.canonicalFile.toPath()).toString().replace('\\', '/')
                    if (excludedPrefixes.any { rel.startsWith(it) }) return@forEach
                    val entry = TarArchiveEntry(file, rel)
                    if (file.isDirectory) {
                        tos.putArchiveEntry(entry)
                        tos.closeArchiveEntry()
                    } else if (file.isFile) {
                        entry.size = file.length()
                        tos.putArchiveEntry(entry)
                        file.inputStream().use { it.copyTo(tos) }
                        tos.closeArchiveEntry()
                    }
                }
            }
        }
    }

    fun restoreBackup(inStream: InputStream) {
        sandbox.ensureLayout()
        GzipCompressorInputStream(inStream).use { gz ->
            TarArchiveInputStream(gz).use { tis ->
                var entry = tis.nextEntry
                while (entry != null) {
                    val name = entry.name.replace('\\', '/')
                    // Never allow live PG cluster files or escaping paths during restore
                    val outFile = sandbox.resolveArchiveEntry(sandbox.rootfsDir, name)
                    if (excludedPrefixes.any { name.trimStart('/').startsWith(it) }) {
                        entry = tis.nextEntry
                        continue
                    }
                    when {
                        entry.isSymbolicLink -> {
                            sandbox.validateArchiveSymlink(sandbox.rootfsDir, name, entry.linkName)
                        }
                        entry.isDirectory -> outFile.mkdirs()
                        entry.isFile -> {
                            outFile.parentFile?.mkdirs()
                            FileOutputStream(outFile).use { fos ->
                                tis.copyTo(fos)
                            }
                        }
                    }
                    entry = tis.nextEntry
                }
            }
        }
    }
}
