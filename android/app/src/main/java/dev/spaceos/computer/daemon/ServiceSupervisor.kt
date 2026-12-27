package dev.spaceos.computer.daemon

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File
import java.util.ArrayDeque
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import kotlin.concurrent.thread

@Serializable
data class ServiceDefinition(
    val id: String,
    val name: String,
    val description: String = "",
    val command: List<String>,
    val cwd: String = "/home/space",
    val envFile: String,
    val port: Int? = null,
    val healthPath: String? = null,
    val defaultEnv: String = "",
    val sandboxNote: String? = null
)

@Serializable
data class ServiceManifest(
    val services: List<ServiceDefinition> = emptyList()
)

@Serializable
data class ServiceStatusDto(
    val id: String,
    val name: String,
    val description: String,
    val running: Boolean,
    val pid: Int? = null,
    val port: Int? = null,
    val healthPath: String? = null,
    val sandboxNote: String? = null
)

@Serializable
data class LogEntryDto(
    val seq: Long,
    val text: String
)

class LogRingBuffer(private val capacity: Int = 2000) {
    private val deque = ArrayDeque<LogEntryDto>(capacity)
    private val seqGen = AtomicLong(1)

    @Synchronized
    fun append(line: String) {
        if (deque.size >= capacity) {
            deque.removeFirst()
        }
        deque.addLast(LogEntryDto(seq = seqGen.getAndIncrement(), text = line))
    }

    @Synchronized
    fun since(seq: Long): List<LogEntryDto> {
        return deque.filter { it.seq > seq }
    }
}

class ServiceSupervisor(
    private val sandbox: SandboxPaths,
    private val launcher: RuntimeLauncher
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val defs = ConcurrentHashMap<String, ServiceDefinition>()
    private val procs = ConcurrentHashMap<String, Process>()
    private val logsMap = ConcurrentHashMap<String, LogRingBuffer>()

    fun loadManifest(rawJson: String) {
        val manifest = json.decodeFromString<ServiceManifest>(rawJson)
        defs.clear()
        manifest.services.forEach { def ->
            defs[def.id] = def
            logsMap.putIfAbsent(def.id, LogRingBuffer(2000))
        }
    }

    fun statusAll(): List<ServiceStatusDto> {
        return defs.values.map { def ->
            val p = procs[def.id]
            val alive = p?.isAlive == true
            if (!alive && p != null) procs.remove(def.id)
            ServiceStatusDto(
                id = def.id,
                name = def.name,
                description = def.description,
                running = alive,
                pid = null,
                port = def.port,
                healthPath = def.healthPath,
                sandboxNote = def.sandboxNote
            )
        }.sortedBy { it.name }
    }

    fun registeredPreviewPorts(): List<Int> {
        return defs.values.mapNotNull { it.port }.filter { it != 5432 }.distinct().sorted()
    }

    fun runningCount(): Int = procs.values.count { it.isAlive }

    fun isRunning(id: String): Boolean = procs[id]?.isAlive == true

    fun start(id: String) {
        val def = defs[id] ?: throw NoSuchElementException("Unknown service: $id")
        if (isRunning(id)) return
        val buf = logsMap.getOrPut(id) { LogRingBuffer(2000) }
        val envMap = parseEnv(readEnv(id))
        val spec = launcher.buildCommand(def.command, cwd = def.cwd, extraEnv = envMap)
        val pb = ProcessBuilder(listOf(spec.executable) + spec.args.drop(1))
        pb.directory(File(spec.cwd))
        pb.redirectErrorStream(true)
        val procEnv = pb.environment()
        spec.env.forEach { entry ->
            val idx = entry.indexOf('=')
            if (idx > 0) procEnv[entry.substring(0, idx)] = entry.substring(idx + 1)
        }
        buf.append("[SpaceOS] Starting ${def.name}: ${def.command.joinToString(" ")}")
        val process = pb.start()
        procs[id] = process
        thread(isDaemon = true, name = "svc-log-$id") {
            process.inputStream.bufferedReader().useLines { lines ->
                lines.forEach { buf.append(it) }
            }
            val code = runCatching { process.waitFor() }.getOrDefault(-1)
            buf.append("[SpaceOS] ${def.name} exited with code $code")
            procs.remove(id)
        }
    }

    fun stop(id: String) {
        val proc = procs.remove(id) ?: return
        logsMap[id]?.append("[SpaceOS] Stopping $id...")
        proc.destroy()
        runCatching {
            if (!proc.waitFor(3, java.util.concurrent.TimeUnit.SECONDS)) {
                proc.destroyForcibly()
            }
        }
    }

    fun stopAll() {
        procs.keys.toList().forEach { stop(it) }
    }

    fun logs(id: String, sinceSeq: Long): List<LogEntryDto> {
        if (!defs.containsKey(id)) throw NoSuchElementException("Unknown service: $id")
        return logsMap[id]?.since(sinceSeq) ?: emptyList()
    }

    fun readEnv(id: String): String {
        val def = defs[id] ?: throw NoSuchElementException("Unknown service: $id")
        val f = sandbox.resolveJailed(def.envFile, allowCreate = true)
        return if (f.exists()) f.readText(Charsets.UTF_8) else def.defaultEnv
    }

    fun writeEnv(id: String, content: String) {
        val def = defs[id] ?: throw NoSuchElementException("Unknown service: $id")
        val f = sandbox.resolveJailed(def.envFile, allowCreate = true)
        f.parentFile?.mkdirs()
        f.writeText(content, Charsets.UTF_8)
        f.setReadable(false, false)
        f.setWritable(false, false)
        f.setReadable(true, true)
        f.setWritable(true, true)
    }

    private fun parseEnv(content: String): Map<String, String> {
        val map = mutableMapOf<String, String>()
        content.lineSequence().forEach { raw ->
            val line = raw.trim()
            if (line.isEmpty() || line.startsWith('#')) return@forEach
            val idx = line.indexOf('=')
            if (idx > 0) {
                val key = line.substring(0, idx).trim()
                val value = line.substring(idx + 1).trim().trim('"')
                if (key.isNotEmpty()) map[key] = value
            }
        }
        return map
    }
}
