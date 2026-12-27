package dev.spaceos.computer.daemon

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File

class BackupServiceTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun backupDumpsDatabasesAndExcludesLivePostgresClusterDir() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        File(paths.homeDir, "hello.txt").writeText("keep-me")
        val pgClusterDir = File(paths.rootfsDir, "var/lib/postgresql/16/main").apply { mkdirs() }
        File(pgClusterDir, "PG_VERSION").writeText("16")

        var dumpCalled = false
        val out = ByteArrayOutputStream()
        val backup = BackupService(paths)
        backup.createBackup(
            outStream = out,
            isPostgresRunning = { true },
            dumpPostgres = { destFile ->
                dumpCalled = true
                destFile.writeText("-- SQL DUMP")
            }
        )

        assertTrue("Expected pg_dumpall hook to run before archive", dumpCalled)

        val restoredPaths = SandboxPaths(tempFolder.newFolder("restored_root")).also { it.ensureLayout() }
        BackupService(restoredPaths).restoreBackup(ByteArrayInputStream(out.toByteArray()))

        assertEquals("keep-me", File(restoredPaths.homeDir, "hello.txt").readText())
        assertTrue(File(restoredPaths.homeDir, ".zeroos-backup/postgres-dump.sql").exists())
        assertFalse(
            "Live PG cluster files must not be archived",
            File(restoredPaths.rootfsDir, "var/lib/postgresql/16/main/PG_VERSION").exists()
        )
    }

    @Test(expected = SecurityException::class)
    fun restoreRejectsTarEntryEscapingSandbox() {
        val maliciousTar = ByteArrayOutputStream()
        GzipCompressorOutputStream(maliciousTar).use { gz ->
            TarArchiveOutputStream(gz).use { tos ->
                val entry = TarArchiveEntry("../../escape.txt")
                val data = "bad".toByteArray()
                entry.size = data.size.toLong()
                tos.putArchiveEntry(entry)
                tos.write(data)
                tos.closeArchiveEntry()
            }
        }
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        BackupService(paths).restoreBackup(ByteArrayInputStream(maliciousTar.toByteArray()))
    }
}
