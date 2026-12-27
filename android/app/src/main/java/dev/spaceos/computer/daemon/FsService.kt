package dev.spaceos.computer.daemon

import kotlinx.serialization.Serializable
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.zip.ZipInputStream

class PayloadTooLargeException(message: String) : RuntimeException(message)

@Serializable
data class FsEntryDto(
    val name: String,
    val path: String,
    val isDirectory: Boolean,
    val size: Long,
    val modifiedAt: Long
)

@Serializable
data class FileContentDto(
    val path: String,
    val content: String,
    val size: Long
)

class FsService(private val sandbox: SandboxPaths) {

    fun list(guestPath: String): List<FsEntryDto> {
        val dir = sandbox.resolveJailed(guestPath)
        if (!dir.exists() || !dir.isDirectory) {
            throw NoSuchElementException("Directory not found: $guestPath")
        }
        val children = dir.listFiles() ?: emptyArray()
        return children
            .map { f ->
                FsEntryDto(
                    name = f.name,
                    path = sandbox.toGuestPath(f),
                    isDirectory = f.isDirectory,
                    size = if (f.isFile) f.length() else 0L,
                    modifiedAt = f.lastModified()
                )
            }
            .sortedWith(compareByDescending<FsEntryDto> { it.isDirectory }.thenBy { it.name.lowercase() })
    }

    fun readText(guestPath: String, maxBytes: Long = 2_000_000L): FileContentDto {
        val file = sandbox.resolveJailed(guestPath)
        if (!file.exists() || !file.isFile) {
            throw NoSuchElementException("File not found: $guestPath")
        }
        val len = file.length()
        if (len > maxBytes) {
            throw PayloadTooLargeException("File exceeds limit ($len > $maxBytes bytes)")
        }
        return FileContentDto(
            path = sandbox.toGuestPath(file),
            content = file.readText(Charsets.UTF_8),
            size = len
        )
    }

    fun writeText(guestPath: String, content: String, mode600: Boolean = false) {
        val file = sandbox.resolveJailed(guestPath, allowCreate = true)
        file.parentFile?.mkdirs()
        file.writeText(content, Charsets.UTF_8)
        if (mode600) {
            file.setReadable(false, false)
            file.setWritable(false, false)
            file.setReadable(true, true)
            file.setWritable(true, true)
        }
    }

    fun mkdir(guestPath: String) {
        val dir = sandbox.resolveJailed(guestPath, allowCreate = true)
        if (!dir.exists() && !dir.mkdirs()) {
            throw IllegalStateException("Failed to create directory: $guestPath")
        }
    }

    fun rename(fromPath: String, toPath: String) {
        val src = sandbox.resolveJailed(fromPath)
        val dst = sandbox.resolveJailed(toPath, allowCreate = true)
        dst.parentFile?.mkdirs()
        Files.move(src.toPath(), dst.toPath(), StandardCopyOption.REPLACE_EXISTING)
    }

    fun trash(guestPath: String): String {
        val src = sandbox.resolveJailed(guestPath)
        if (!src.exists()) throw NoSuchElementException("Not found: $guestPath")
        sandbox.trashDir.mkdirs()
        var target = File(sandbox.trashDir, src.name)
        if (target.exists()) {
            target = File(sandbox.trashDir, "${System.currentTimeMillis()}-${src.name}")
        }
        Files.move(src.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
        return sandbox.toGuestPath(target)
    }

    fun extractZip(zipGuestPath: String, destGuestDir: String) {
        val zipFile = sandbox.resolveJailed(zipGuestPath)
        val destDir = sandbox.resolveJailed(destGuestDir, allowCreate = true)
        destDir.mkdirs()
        ZipInputStream(zipFile.inputStream().buffered()).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val outFile = sandbox.resolveArchiveEntry(destDir, entry.name)
                if (entry.isDirectory) {
                    outFile.mkdirs()
                } else {
                    outFile.parentFile?.mkdirs()
                    FileOutputStream(outFile).use { fos ->
                        zis.copyTo(fos)
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }
    }

    fun search(rootGuestPath: String, query: String, limit: Int = 100): List<FsEntryDto> {
        val root = sandbox.resolveJailed(rootGuestPath)
        if (!root.exists() || query.isBlank()) return emptyList()
        val q = query.lowercase()
        val results = mutableListOf<FsEntryDto>()
        root.walkTopDown().maxDepth(6).forEach { f ->
            if (results.size >= limit) return@forEach
            if (f != root && f.name.lowercase().contains(q)) {
                results += FsEntryDto(
                    name = f.name,
                    path = sandbox.toGuestPath(f),
                    isDirectory = f.isDirectory,
                    size = if (f.isFile) f.length() else 0L,
                    modifiedAt = f.lastModified()
                )
            }
        }
        return results
    }

    fun importStream(rawFileName: String, input: InputStream): String {
        val baseName = rawFileName.replace('\\', '/').substringAfterLast('/').ifBlank { "imported-file" }
        val sanitized = baseName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        sandbox.downloadsDir.mkdirs()
        val dest = sandbox.resolveArchiveEntry(sandbox.downloadsDir, sanitized)
        FileOutputStream(dest).use { out ->
            input.copyTo(out)
        }
        return sandbox.toGuestPath(dest)
    }
}
