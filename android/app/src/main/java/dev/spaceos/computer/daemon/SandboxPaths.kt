package dev.spaceos.computer.daemon

import java.io.File
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path

class SandboxPaths(val baseDir: File) {
    val rootfsDir: File = File(baseDir, "rootfs")
    val homeDir: File = File(rootfsDir, "home/space")
    val desktopDir: File = File(homeDir, "Desktop")
    val documentsDir: File = File(homeDir, "Documents")
    val projectsDir: File = File(homeDir, "Projects")
    val vmsDir: File = File(homeDir, "VMs")
    val downloadsDir: File = File(homeDir, "Downloads")
    val trashDir: File = File(homeDir, ".Trash")
    val configDir: File = File(homeDir, ".spaceos")
    val tmpDir: File = File(rootfsDir, "tmp")

    fun ensureLayout() {
        listOf(
            baseDir, rootfsDir, homeDir, desktopDir, documentsDir,
            projectsDir, vmsDir, downloadsDir, trashDir, configDir, tmpDir,
            File(rootfsDir, "etc"),
            File(rootfsDir, "var/run")
        ).forEach { it.mkdirs() }
    }

    /**
     * Resolves a guest path strictly inside [rootfsDir].
     * Rejects null bytes, encoded traversal, .. escaping, and symlinks pointing outside [rootfsDir].
     */
    fun resolveJailed(guestPath: String, allowCreate: Boolean = false): File {
        if (guestPath.contains('\u0000')) {
            throw SecurityException("Null byte rejected in path")
        }
        val decoded = try {
            URLDecoder.decode(guestPath, StandardCharsets.UTF_8.name())
        } catch (_: IllegalArgumentException) {
            throw SecurityException("Malformed URL encoding in path")
        }
        if (decoded.contains('\u0000')) {
            throw SecurityException("Encoded null byte rejected in path")
        }
        if (decoded.contains("..")) {
            // Normalize strictly, then reject if any segment is ".."
            val rawSegments = decoded.replace('\\', '/').split('/')
            if (rawSegments.any { it == ".." }) {
                throw SecurityException("Path traversal rejected: $guestPath")
            }
        }

        val cleaned = decoded.replace('\\', '/').trimStart('/')
        val rootReal: Path = rootfsDir.canonicalFile.toPath()
        val candidate: Path = rootReal.resolve(cleaned).normalize()

        if (!candidate.startsWith(rootReal)) {
            throw SecurityException("Path escaped sandbox root: $guestPath")
        }

        // Verify symlinks on the deepest existing path do not escape rootfsDir
        var probe: Path? = candidate
        while (probe != null && !Files.exists(probe, LinkOption.NOFOLLOW_LINKS)) {
            probe = probe.parent
        }
        if (probe != null) {
            val realProbe = probe.toRealPath()
            if (!realProbe.startsWith(rootReal)) {
                throw SecurityException("Symlink escaped sandbox root: $guestPath")
            }
        } else if (!allowCreate) {
            throw SecurityException("Path outside existing sandbox root: $guestPath")
        }

        // Also check full real path when it already exists
        if (Files.exists(candidate)) {
            val realFull = candidate.toRealPath()
            if (!realFull.startsWith(rootReal)) {
                throw SecurityException("Resolved symlink escaped sandbox root: $guestPath")
            }
        }

        return candidate.toFile()
    }

    fun resolveArchiveEntry(targetDir: File, entryName: String): File {
        if (entryName.contains('\u0000')) {
            throw SecurityException("Null byte in archive entry")
        }
        val normalizedName = entryName.replace('\\', '/')
        if (normalizedName.startsWith('/')) {
            throw SecurityException("Absolute archive entry rejected: $entryName")
        }
        val targetReal = targetDir.canonicalFile.toPath()
        val resolved = targetReal.resolve(normalizedName).normalize()
        if (!resolved.startsWith(targetReal)) {
            throw SecurityException("Archive entry escapes target dir: $entryName")
        }
        return resolved.toFile()
    }

    fun validateArchiveSymlink(targetDir: File, entryName: String, linkTarget: String) {
        if (linkTarget.contains('\u0000')) {
            throw SecurityException("Null byte in symlink target")
        }
        val targetReal = targetDir.canonicalFile.toPath()
        val linkFile = resolveArchiveEntry(targetDir, entryName).toPath()
        if (linkTarget.startsWith('/')) {
            // Allow absolute intra-rootfs symlinks only if their normalized path stays inside targetDir
            val absResolved = targetReal.resolve(linkTarget.trimStart('/')).normalize()
            if (!absResolved.startsWith(targetReal)) {
                throw SecurityException("Absolute symlink escapes rootfs: $linkTarget")
            }
            return
        }
        val parent = linkFile.parent ?: targetReal
        val resolved = parent.resolve(linkTarget).normalize()
        if (!resolved.startsWith(targetReal)) {
            throw SecurityException("Relative symlink escapes rootfs: $entryName -> $linkTarget")
        }
    }

    fun toGuestPath(file: File): String {
        val rootPath = rootfsDir.canonicalFile.toPath()
        val filePath = file.canonicalFile.toPath()
        if (!filePath.startsWith(rootPath)) {
            throw SecurityException("File is outside sandbox root")
        }
        val rel = rootPath.relativize(filePath).toString().replace('\\', '/')
        return if (rel.isEmpty()) "/" else "/$rel"
    }
}
