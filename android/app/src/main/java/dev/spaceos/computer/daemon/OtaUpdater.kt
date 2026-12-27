package dev.spaceos.computer.daemon

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.concurrent.thread

@Serializable
data class OtaManifestDto(
    val version: String,
    val commit: String,
    val sha256: String,
    val assetName: String = "desktop-bundle.tar.gz",
    val changelog: String = "",
    val updatedAt: String = ""
)

@Serializable
data class OtaStatusDto(
    val source: String,
    val currentVersion: String,
    val currentCommit: String,
    val repo: String,
    val tokenConfigured: Boolean,
    val autoCheck: Boolean,
    val busy: Boolean,
    val stage: String,
    val available: OtaManifestDto? = null,
    val canRollback: Boolean,
    val error: String? = null
)

class OtaUpdater(
    private val sandbox: SandboxPaths,
    private val bundledVersion: String = "1.1.0"
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val otaRoot: File get() = File(sandbox.baseDir, "ota")
    private val currentDir: File get() = File(otaRoot, "current")
    private val prevDir: File get() = File(otaRoot, "prev")
    private val stagingDir: File get() = File(otaRoot, "staging")
    private val configFile: File get() = File(sandbox.configDir, "ota.env")

    @Volatile private var busy = false
    @Volatile private var stage = "Up to date"
    @Volatile private var available: OtaManifestDto? = null
    @Volatile private var lastError: String? = null

    fun resolveDesktopFile(relativePath: String): File? {
        val clean = relativePath.trimStart('/').ifEmpty { "index.html" }
        val desktopRoot = File(currentDir, "desktop")
        if (!desktopRoot.exists()) return null
        val target = try {
            sandbox.resolveArchiveEntry(desktopRoot, clean)
        } catch (_: SecurityException) {
            return null
        }
        return if (target.exists() && target.isFile) target else null
    }

    fun resolveScriptOverride(scriptName: String): String? {
        val scriptsRoot = File(currentDir, "scripts")
        if (!scriptsRoot.exists()) return null
        val file = runCatching { sandbox.resolveArchiveEntry(scriptsRoot, scriptName) }.getOrNull() ?: return null
        return if (file.exists() && file.isFile) file.readText(Charsets.UTF_8) else null
    }

    fun saveConfig(repo: String, token: String?, autoCheck: Boolean) {
        sandbox.configDir.mkdirs()
        val existing = readConfigMap()
        val nextRepo = repo.trim().ifEmpty { DEFAULT_REPO }
        val nextToken = when {
            token == null -> existing["GITHUB_TOKEN"] ?: ""
            token.isBlank() -> existing["GITHUB_TOKEN"] ?: ""
            else -> token.trim()
        }
        configFile.writeText(
            "REPO=$nextRepo\nAUTO_CHECK=$autoCheck\nGITHUB_TOKEN=$nextToken\n",
            Charsets.UTF_8
        )
        configFile.setReadable(false, false)
        configFile.setWritable(false, false)
        configFile.setReadable(true, true)
        configFile.setWritable(true, true)
    }

    fun status(): OtaStatusDto {
        val cfg = readConfigMap()
        val manifestFile = File(currentDir, "ota-manifest.json")
        val installed = if (manifestFile.exists()) {
            runCatching { json.decodeFromString<OtaManifestDto>(manifestFile.readText()) }.getOrNull()
        } else null
        return OtaStatusDto(
            source = if (installed != null) "ota" else "bundled",
            currentVersion = installed?.version ?: bundledVersion,
            currentCommit = installed?.commit ?: "bundled",
            repo = cfg["REPO"].orEmpty().ifEmpty { DEFAULT_REPO },
            tokenConfigured = !cfg["GITHUB_TOKEN"].isNullOrBlank(),
            autoCheck = cfg["AUTO_CHECK"]?.toBooleanStrictOrNull() ?: true,
            busy = busy,
            stage = stage,
            available = available,
            canRollback = File(prevDir, "desktop/index.html").exists(),
            error = lastError
        )
    }

    fun checkForUpdates() {
        if (busy) return
        busy = true
        lastError = null
        stage = "Checking GitHub for updates…"
        thread(isDaemon = true, name = "spaceos-ota-check") {
            try {
                val cfg = readConfigMap()
                val repo = cfg["REPO"].orEmpty().ifEmpty { DEFAULT_REPO }
                val token = cfg["GITHUB_TOKEN"].orEmpty()
                val releaseJson = httpGetString(
                    "https://api.github.com/repos/$repo/releases/tags/ota-latest",
                    token
                )
                val obj = json.parseToJsonElement(releaseJson).jsonObject
                val assets = obj["assets"]?.jsonArray ?: error("No OTA assets found in release ota-latest")
                val manifestAsset = assets.firstOrNull {
                    it.jsonObject["name"]?.jsonPrimitive?.content == "ota-manifest.json"
                }?.jsonObject ?: error("ota-manifest.json missing from ota-latest")
                val manifestUrl = manifestAsset["url"]?.jsonPrimitive?.content ?: error("Manifest URL missing")
                val manifestRaw = httpGetString(manifestUrl, token, accept = "application/octet-stream")
                val manifest = json.decodeFromString<OtaManifestDto>(manifestRaw)
                val current = status()
                if (manifest.commit != current.currentCommit || manifest.version != current.currentVersion) {
                    available = manifest
                    stage = "Update available: ${manifest.version} (${manifest.commit})"
                } else {
                    available = null
                    stage = "Up to date (${current.currentVersion})"
                }
            } catch (e: Exception) {
                lastError = e.message ?: "Failed to check updates"
                stage = "Check failed"
            } finally {
                busy = false
            }
        }
    }

    fun applyAvailableUpdate() {
        if (busy) return
        val manifest = available ?: throw IllegalStateException("Check for updates first")
        busy = true
        lastError = null
        stage = "Downloading ${manifest.version}…"
        thread(isDaemon = true, name = "spaceos-ota-apply") {
            val tmpFile = File(otaRoot, "download.tar.gz")
            try {
                otaRoot.mkdirs()
                val cfg = readConfigMap()
                val repo = cfg["REPO"].orEmpty().ifEmpty { DEFAULT_REPO }
                val token = cfg["GITHUB_TOKEN"].orEmpty()
                val releaseJson = httpGetString(
                    "https://api.github.com/repos/$repo/releases/tags/ota-latest",
                    token
                )
                val assets = json.parseToJsonElement(releaseJson).jsonObject["assets"]?.jsonArray
                    ?: error("Release assets missing")
                val bundleAsset = assets.firstOrNull {
                    it.jsonObject["name"]?.jsonPrimitive?.content == manifest.assetName
                }?.jsonObject ?: error("Bundle ${manifest.assetName} missing")
                val bundleUrl = bundleAsset["url"]?.jsonPrimitive?.content ?: error("Bundle URL missing")

                downloadBinary(bundleUrl, token, tmpFile)
                stage = "Verifying SHA-256 & applying…"
                installBundleFromFile(tmpFile, manifest)
                tmpFile.delete()
                available = null
                stage = "Updated to ${manifest.version} — reload desktop"
            } catch (e: Exception) {
                tmpFile.delete()
                lastError = e.message ?: "Update failed"
                stage = "Update failed"
            } finally {
                busy = false
            }
        }
    }

    fun installBundleFromFile(archive: File, manifest: OtaManifestDto) {
        val actualSha = sha256(archive)
        if (!actualSha.equals(manifest.sha256.trim(), ignoreCase = true)) {
            throw SecurityException("OTA SHA-256 mismatch: expected ${manifest.sha256} got $actualSha")
        }
        stagingDir.deleteRecursively()
        stagingDir.mkdirs()
        GzipCompressorInputStream(archive.inputStream().buffered()).use { gz ->
            TarArchiveInputStream(gz).use { tis ->
                var entry = tis.nextEntry
                while (entry != null) {
                    val cleanName = entry.name.removePrefix("./").replace('\\', '/')
                    if (cleanName.isNotEmpty()) {
                        val dest = sandbox.resolveArchiveEntry(stagingDir, cleanName)
                        if (entry.isSymbolicLink) {
                            throw SecurityException("Symlinks are not allowed in OTA bundles: $cleanName")
                        }
                        if (entry.isDirectory) {
                            dest.mkdirs()
                        } else if (entry.isFile) {
                            dest.parentFile?.mkdirs()
                            FileOutputStream(dest).use { tis.copyTo(it) }
                        }
                    }
                    entry = tis.nextEntry
                }
            }
        }
        if (!File(stagingDir, "desktop/index.html").exists()) {
            stagingDir.deleteRecursively()
            throw IllegalStateException("OTA bundle is missing desktop/index.html")
        }
        File(stagingDir, "ota-manifest.json").writeText(json.encodeToString(manifest))

        // Atomic swap: current -> prev, staging -> current
        prevDir.deleteRecursively()
        if (currentDir.exists()) {
            currentDir.renameTo(prevDir)
        }
        stagingDir.renameTo(currentDir)
    }

    fun rollback(): Boolean {
        if (!File(prevDir, "desktop/index.html").exists()) return false
        val swapOut = File(otaRoot, "rollback-old")
        swapOut.deleteRecursively()
        if (currentDir.exists()) {
            currentDir.renameTo(swapOut)
        }
        val ok = prevDir.renameTo(currentDir)
        if (ok) {
            swapOut.deleteRecursively()
            stage = "Rolled back to previous version"
            lastError = null
        }
        return ok
    }

    private fun readConfigMap(): Map<String, String> {
        if (!configFile.exists()) return emptyMap()
        val map = mutableMapOf<String, String>()
        configFile.readLines().forEach { line ->
            val i = line.indexOf('=')
            if (i > 0) map[line.substring(0, i).trim()] = line.substring(i + 1).trim()
        }
        return map
    }

    private fun sha256(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { ins ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = ins.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun httpGetString(url: String, token: String, accept: String = "application/vnd.github+json"): String {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 20_000
            setRequestProperty("Accept", accept)
            setRequestProperty("User-Agent", "SpaceOS-OTA/1.1")
            if (token.isNotBlank()) setRequestProperty("Authorization", "Bearer $token")
        }
        val code = conn.responseCode
        if (code !in 200..299) {
            val errBody = conn.errorStream?.bufferedReader()?.readText()?.take(180).orEmpty()
            error("GitHub HTTP $code ${errBody.ifBlank { conn.responseMessage }}")
        }
        return conn.inputStream.bufferedReader().use { it.readText() }
    }

    private fun downloadBinary(url: String, token: String, dest: File) {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 60_000
            instanceFollowRedirects = true
            setRequestProperty("Accept", "application/octet-stream")
            setRequestProperty("User-Agent", "SpaceOS-OTA/1.1")
            if (token.isNotBlank()) setRequestProperty("Authorization", "Bearer $token")
        }
        val code = conn.responseCode
        if (code !in 200..299) error("Bundle download HTTP $code")
        conn.inputStream.use { ins ->
            FileOutputStream(dest).use { out -> ins.copyTo(out) }
        }
    }

    companion object {
        const val DEFAULT_REPO = "aryanspaceconnect/SpaceOS"
    }
}
