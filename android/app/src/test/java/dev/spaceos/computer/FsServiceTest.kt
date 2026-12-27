package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class FsServiceTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun newFixture(): Pair<SandboxPaths, FsService> {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        return paths to FsService(paths)
    }

    @Test
    fun performsCrudAndTrashOperationsInsideSandbox() {
        val (_, fs) = newFixture()
        fs.mkdir("/home/space/Projects/demo")
        fs.writeText("/home/space/Projects/demo/hello.txt", "Hello SpaceOS")

        assertEquals("Hello SpaceOS", fs.readText("/home/space/Projects/demo/hello.txt").content)
        val entries = fs.list("/home/space/Projects/demo")
        assertEquals(1, entries.size)
        assertEquals("hello.txt", entries[0].name)

        fs.rename("/home/space/Projects/demo/hello.txt", "/home/space/Projects/demo/hi.txt")
        assertEquals("hi.txt", fs.list("/home/space/Projects/demo")[0].name)

        val trashedPath = fs.trash("/home/space/Projects/demo/hi.txt")
        assertTrue(trashedPath.startsWith("/home/space/.Trash/"))
        assertTrue(fs.list("/home/space/Projects/demo").isEmpty())
    }

    @Test(expected = PayloadTooLargeException::class)
    fun rejectsReadingFileExceedingMaxBytes() {
        val (paths, fs) = newFixture()
        File(paths.homeDir, "huge.bin").writeBytes(ByteArray(2048))
        fs.readText("/home/space/huge.bin", maxBytes = 1024)
    }

    @Test(expected = SecurityException::class)
    fun rejectsZipSlipArchiveWithoutWritingOutsideDest() {
        val (paths, fs) = newFixture()
        val evilZip = File(paths.downloadsDir, "evil.zip")
        ZipOutputStream(FileOutputStream(evilZip)).use { zos ->
            zos.putNextEntry(ZipEntry("../../outside.sh"))
            zos.write("echo pwned".toByteArray())
            zos.closeEntry()
        }
        try {
            fs.extractZip("/home/space/Downloads/evil.zip", "/home/space/Projects")
        } finally {
            assertFalse(File(paths.baseDir, "outside.sh").exists())
        }
    }

    @Test
    fun importsManualStreamStrictlyIntoDownloads() {
        val (_, fs) = newFixture()
        val saved = fs.importStream("../sneaky/notes.txt", ByteArrayInputStream("abc".toByteArray()))
        assertEquals("/home/space/Downloads/notes.txt", saved)
        assertEquals("abc", fs.readText(saved).content)
    }
}
