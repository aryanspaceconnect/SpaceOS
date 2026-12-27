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
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest

class OtaUpdaterTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun makeTarGz(files: Map<String, String>): Pair<ByteArray, String> {
        val out = ByteArrayOutputStream()
        GzipCompressorOutputStream(out).use { gz ->
            TarArchiveOutputStream(gz).use { tos ->
                files.forEach { (name, content) ->
                    val bytes = content.toByteArray()
                    val entry = TarArchiveEntry(name)
                    entry.size = bytes.size.toLong()
                    tos.putArchiveEntry(entry)
                    tos.write(bytes)
                    tos.closeArchiveEntry()
                }
            }
        }
        val data = out.toByteArray()
        val sha = MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }
        return data to sha
    }

    @Test
    fun appliesVerifiedBundleAtomicallyAndSupportsRollback() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        val updater = OtaUpdater(paths)

        val (v1Bytes, v1Sha) = makeTarGz(mapOf("desktop/index.html" to "<h1>v1</h1>"))
        val v1File = tempFolder.newFile("v1.tar.gz").apply { writeBytes(v1Bytes) }
        updater.installBundleFromFile(
            v1File,
            OtaManifestDto("1.1.1", "aaa1111", v1Sha, "desktop-bundle.tar.gz", "First", "2026-12-27T00:00:00Z")
        )
        assertEquals("<h1>v1</h1>", updater.resolveDesktopFile("index.html")!!.readText())

        val (v2Bytes, v2Sha) = makeTarGz(mapOf("desktop/index.html" to "<h1>v2</h1>"))
        val v2File = tempFolder.newFile("v2.tar.gz").apply { writeBytes(v2Bytes) }
        updater.installBundleFromFile(
            v2File,
            OtaManifestDto("1.1.2", "bbb2222", v2Sha, "desktop-bundle.tar.gz", "Second", "2026-12-27T01:00:00Z")
        )
        assertEquals("<h1>v2</h1>", updater.resolveDesktopFile("index.html")!!.readText())
        assertTrue(updater.rollback())
        assertEquals("<h1>v1</h1>", updater.resolveDesktopFile("index.html")!!.readText())
    }

    @Test
    fun rejectsTamperedBundleWithoutOverwritingCurrentVersion() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        val updater = OtaUpdater(paths)

        val (v1Bytes, v1Sha) = makeTarGz(mapOf("desktop/index.html" to "<h1>safe</h1>"))
        val v1File = tempFolder.newFile("v1.tar.gz").apply { writeBytes(v1Bytes) }
        updater.installBundleFromFile(
            v1File,
            OtaManifestDto("1.1.1", "aaa1111", v1Sha, "desktop-bundle.tar.gz", "Safe", "2026-12-27T00:00:00Z")
        )

        val (badBytes, _) = makeTarGz(mapOf("desktop/index.html" to "<h1>tampered</h1>"))
        val badFile = tempFolder.newFile("bad.tar.gz").apply { writeBytes(badBytes) }
        var threw = false
        try {
            updater.installBundleFromFile(
                badFile,
                OtaManifestDto("1.1.9", "bad0000", "0".repeat(64), "desktop-bundle.tar.gz", "Bad", "2026-12-27T02:00:00Z")
            )
        } catch (_: SecurityException) {
            threw = true
        }
        assertTrue(threw)
        assertEquals("<h1>safe</h1>", updater.resolveDesktopFile("index.html")!!.readText())
    }

    @Test
    fun neverLeaksSavedGitHubTokenInStatusDto() {
        val paths = SandboxPaths(tempFolder.newFolder("spaceos_root")).also { it.ensureLayout() }
        val updater = OtaUpdater(paths)
        updater.saveConfig(repo = "aryanspaceconnect/SpaceOS", token = "github_pat_SUPERSECRET123", autoCheck = true)
        val status = updater.status()
        assertTrue(status.tokenConfigured)
        assertTrue(status.autoCheck)
        assertEquals("aryanspaceconnect/SpaceOS", status.repo)
        assertFalse(status.toString().contains("SUPERSECRET123"))
    }
}
