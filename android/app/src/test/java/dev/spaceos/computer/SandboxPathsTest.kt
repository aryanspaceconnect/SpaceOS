package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.file.Files

class SandboxPathsTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun resolvesValidGuestPathsInsideRootfs() {
        val base = tempFolder.newFolder("spaceos_root")
        val paths = SandboxPaths(base)
        paths.ensureLayout()

        val home = paths.resolveJailed("/home/space")
        assertEquals(paths.homeDir.canonicalFile, home.canonicalFile)
        assertEquals("/home/space", paths.toGuestPath(home))

        val nested = paths.resolveJailed("/home/space/Projects/app/index.ts", allowCreate = true)
        assertTrue(nested.canonicalPath.startsWith(paths.rootfsDir.canonicalPath))
    }

    @Test(expected = SecurityException::class)
    fun rejectsDotDotTraversalEscapingRootfs() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.resolveJailed("/home/space/../../../etc/passwd")
    }

    @Test(expected = SecurityException::class)
    fun rejectsEncodedDotDotTraversal() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.resolveJailed("/home/space/%2e%2e/%2e%2e/%2e%2e/sdcard/DCIM")
    }

    @Test(expected = SecurityException::class)
    fun rejectsNullByteInPath() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.resolveJailed("/home/space/file.txt\u0000.png")
    }

    @Test(expected = SecurityException::class)
    fun rejectsSymlinkEscapingSandbox() {
        val base = tempFolder.newFolder("spaceos_root")
        val outside = tempFolder.newFolder("android_sdcard")
        File(outside, "secret.txt").writeText("private")

        val paths = SandboxPaths(base).also { it.ensureLayout() }
        val escapeLink = File(paths.homeDir, "escape").toPath()
        Files.createSymbolicLink(escapeLink, outside.toPath())

        paths.resolveJailed("/home/space/escape/secret.txt")
    }

    @Test(expected = SecurityException::class)
    fun rejectsArchiveZipSlipEntry() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.resolveArchiveEntry(paths.downloadsDir, "../../evil.sh")
    }

    @Test(expected = SecurityException::class)
    fun rejectsAbsoluteArchiveEntryOutsideRoot() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.resolveArchiveEntry(paths.downloadsDir, "/etc/cron.d/backdoor")
    }

    @Test(expected = SecurityException::class)
    fun rejectsSymlinkTargetEscapingTargetDir() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        paths.validateArchiveSymlink(paths.rootfsDir, "home/space/link", "../../../../../sdcard")
    }
}
