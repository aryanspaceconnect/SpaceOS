package dev.spaceos.computer.daemon

import kotlinx.serialization.Serializable
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.file.Files
import java.security.MessageDigest
import java.security.SecureRandom
import kotlin.concurrent.thread

@Serializable
data class BootstrapStatusDto(
    val rootfsReady: Boolean,
    val busy: Boolean,
    val stage: String,
    val progress: Int,
    val error: String? = null,
    val installedPacks: List<String>,
    val bwrapAvailable: Boolean
)

object PostgresConfigGenerator {
    fun generatePassword(): String {
        val bytes = ByteArray(24)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun renderPgHba(): String = """
        # SpaceOS hardened PostgreSQL authentication (SCRAM-SHA-256 required)
        local   all   postgres                scram-sha-256
        local   all   all                     scram-sha-256
        host    all   all   127.0.0.1/32      scram-sha-256
        host    all   all   ::1/128           scram-sha-256
    """.trimIndent() + "\n"
}

class BootstrapManager(
    private val sandbox: SandboxPaths,
    private val launcher: RuntimeLauncher? = null,
    private val scriptLoader: (String) -> String = { "" }
) {
    @Volatile private var busy = false
    @Volatile private var stage = "Idle"
    @Volatile private var progress = 0
    @Volatile private var lastError: String? = null

    private val packsFile: File get() = File(sandbox.configDir, "installed-packs.txt")

    fun status(): BootstrapStatusDto {
        val ready = launcher?.isRootfsReady() ?: File(sandbox.rootfsDir, "bin/bash").exists()
        val packs = if (packsFile.exists()) {
            packsFile.readLines().map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        } else {
            emptyList()
        }
        return BootstrapStatusDto(
            rootfsReady = ready,
            busy = busy,
            stage = if (ready && stage == "Idle") "Ubuntu 24.04 ARM64 Ready" else stage,
            progress = if (ready && !busy) 100 else progress,
            error = lastError,
            installedPacks = packs,
            bwrapAvailable = false // Android unrooted kernels block CLONE_NEWUSER for bwrap
        )
    }

    fun verifySha256OrDelete(file: File, expectedHex: String) {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { ins ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = ins.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        val actual = md.digest().joinToString("") { "%02x".format(it) }
        if (!actual.equals(expectedHex.trim(), ignoreCase = true)) {
            file.delete()
            throw SecurityException("SHA-256 verification failed: expected $expectedHex got $actual")
        }
    }

    fun extractTarGzSafely(archive: File, targetDir: File) {
        targetDir.mkdirs()
        GzipCompressorInputStream(archive.inputStream().buffered()).use { gz ->
            TarArchiveInputStream(gz).use { tis ->
                var entry = tis.nextEntry
                while (entry != null) {
                    val cleanName = entry.name.removePrefix("./").replace('\\', '/')
                    if (cleanName.isEmpty()) {
                        entry = tis.nextEntry
                        continue
                    }
                    val dest = sandbox.resolveArchiveEntry(targetDir, cleanName)
                    when {
                        entry.isSymbolicLink -> {
                            sandbox.validateArchiveSymlink(targetDir, cleanName, entry.linkName)
                            dest.parentFile?.mkdirs()
                            dest.delete()
                            runCatching {
                                Files.createSymbolicLink(dest.toPath(), File(entry.linkName).toPath())
                            }
                        }
                        entry.isDirectory -> dest.mkdirs()
                        entry.isFile -> {
                            dest.parentFile?.mkdirs()
                            FileOutputStream(dest).use { tis.copyTo(it) }
                            val execBit = (entry.mode and 0b001_000_000) != 0
                            if (execBit) dest.setExecutable(true, false)
                        }
                    }
                    entry = tis.nextEntry
                }
            }
        }
    }

    fun startUbuntuBootstrap() {
        if (busy) return
        busy = true
        lastError = null
        progress = 5
        stage = "Downloading Ubuntu 24.04 Base ARM64…"

        thread(isDaemon = true, name = "spaceos-bootstrap") {
            val archive = File(sandbox.baseDir, "ubuntu-base-24.04.5-base-arm64.tar.gz")
            try {
                sandbox.ensureLayout()
                // Official Ubuntu 24.04.5 LTS Base ARM64 (verified from releases SHA256SUMS)
                val url = URL("https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/ubuntu-base-24.04.5-base-arm64.tar.gz")
                val expectedSha256 = "a91d5a93010193712d346d761372b7c9db6dfcf093893161c64ca107f05914f2"
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000
                    readTimeout = 30_000
                }
                val total = conn.contentLengthLong
                var downloaded = 0L
                conn.inputStream.use { ins ->
                    FileOutputStream(archive).use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = ins.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            downloaded += n
                            if (total > 0) {
                                progress = 5 + ((downloaded * 55) / total).toInt().coerceIn(0, 55)
                            }
                        }
                    }
                }
                stage = "Verifying SHA-256 checksum…"
                progress = 62
                verifySha256OrDelete(archive, expectedSha256)
                stage = "Extracting rootfs safely inside sandbox…"
                progress = 68
                extractTarGzSafely(archive, sandbox.rootfsDir)
                archive.delete()
                launcher?.ensureMinimalEtcFiles()
                progress = 100
                stage = "Ubuntu 24.04.5 ARM64 Ready"
            } catch (e: Exception) {
                archive.delete()
                lastError = e.message ?: "Bootstrap failed"
                stage = "Failed"
            } finally {
                busy = false
            }
        }
    }

    fun installPack(packId: String) {
        val allowed = setOf("dev", "node22", "postgres16", "codeserver", "qemu")
        if (packId !in allowed) throw IllegalArgumentException("Unknown pack: $packId")
        val launch = launcher ?: throw IllegalStateException("RuntimeLauncher not attached")
        if (!launch.isRootfsReady()) throw IllegalStateException("Install Base Ubuntu OS first")
        if (busy) throw IllegalStateException("Another installation is running")

        busy = true
        lastError = null
        progress = 15
        stage = "Installing pack: $packId…"

        thread(isDaemon = true, name = "spaceos-pack-$packId") {
            try {
                val scriptContent = scriptLoader("scripts/install-$packId.sh")
                if (scriptContent.isBlank()) throw IllegalStateException("Pack script missing: $packId")
                val scriptFile = File(sandbox.tmpDir, "install-$packId.sh").apply {
                    writeText(scriptContent)
                    setExecutable(true, true)
                }
                val spec = launch.buildCommand(listOf("/bin/bash", "/tmp/install-$packId.sh"), cwd = "/root")
                val pb = ProcessBuilder(listOf(spec.executable) + spec.args.drop(1))
                    .directory(File(spec.cwd))
                    .redirectErrorStream(true)
                spec.env.forEach { e ->
                    val i = e.indexOf('=')
                    if (i > 0) pb.environment()[e.substring(0, i)] = e.substring(i + 1)
                }
                val proc = pb.start()
                proc.inputStream.bufferedReader().useLines { lines ->
                    lines.forEach { _ -> progress = (progress + 1).coerceAtMost(92) }
                }
                val exit = proc.waitFor()
                scriptFile.delete()
                if (exit != 0) throw IllegalStateException("Installer exited with code $exit")
                markPackInstalled(packId)
                progress = 100
                stage = "Installed pack: $packId"
            } catch (e: Exception) {
                lastError = e.message ?: "Pack install failed"
                stage = "Failed ($packId)"
            } finally {
                busy = false
            }
        }
    }

    private fun markPackInstalled(packId: String) {
        sandbox.configDir.mkdirs()
        val current = if (packsFile.exists()) packsFile.readLines().toMutableSet() else mutableSetOf()
        current += packId
        packsFile.writeText(current.joinToString("\n") + "\n")
    }

    fun factoryReset() {
        sandbox.rootfsDir.deleteRecursively()
        sandbox.ensureLayout()
        launcher?.ensureMinimalEtcFiles()
        stage = "Idle"
        progress = 0
        lastError = null
    }
}
