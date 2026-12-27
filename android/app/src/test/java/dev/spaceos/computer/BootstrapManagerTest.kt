package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class BootstrapManagerTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun verifiesSha256AndRejectsCorruptArchiveLeavingRootfsUntouched() {
        val base = tempFolder.newFolder("spaceos_root")
        val paths = SandboxPaths(base).also { it.ensureLayout() }
        val sentinel = File(paths.rootfsDir, "keep.txt").apply { writeText("intact") }

        val tempArchive = File(base, "bad.tar.gz").apply { writeText("not-a-valid-tarball") }
        val manager = BootstrapManager(paths)

        var threw = false
        try {
            manager.verifySha256OrDelete(tempArchive, "0".repeat(64))
        } catch (_: SecurityException) {
            threw = true
        }
        assertTrue("Expected SecurityException on SHA-256 mismatch", threw)
        assertFalse("Corrupt archive must be deleted", tempArchive.exists())
        assertEquals("intact", sentinel.readText())
    }

    @Test
    fun generatedPostgresConfigUsesScramSha256AndNeverTrust() {
        val password = PostgresConfigGenerator.generatePassword()
        assertTrue(password.length >= 32)
        val hba = PostgresConfigGenerator.renderPgHba()
        assertTrue(hba.contains("scram-sha-256"))
        assertFalse("pg_hba.conf must NEVER contain trust auth", hba.lowercase().contains("trust"))
    }
}
