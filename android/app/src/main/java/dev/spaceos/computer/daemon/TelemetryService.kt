package dev.spaceos.computer.daemon

import kotlinx.serialization.Serializable
import java.io.File

@Serializable
data class SystemStatsDto(
    val memTotalMb: Long,
    val memUsedMb: Long,
    val diskUsedMb: Long,
    val diskFreeMb: Long,
    val uptimeSeconds: Long,
    val activePtySessions: Int,
    val registeredPorts: List<Int>,
    val processCount: Int,
    val phantomProcessWarning: Boolean
)

class TelemetryService(
    private val sandbox: SandboxPaths,
    private val startedAtMs: Long = System.currentTimeMillis()
) {
    fun stats(
        activePtySessions: Int,
        trackedProcessCount: Int,
        registeredPorts: List<Int>
    ): SystemStatsDto {
        val (totalMb, usedMb) = readMemInfoMb()
        val freeMb = (sandbox.baseDir.usableSpace / (1024L * 1024L)).coerceAtLeast(0L)
        val usedDiskMb = computeDirBytes(sandbox.baseDir, maxFiles = 20_000) / (1024L * 1024L)
        val uptimeSec = ((System.currentTimeMillis() - startedAtMs) / 1000L).coerceAtLeast(0L)
        val procCount = activePtySessions + trackedProcessCount
        return SystemStatsDto(
            memTotalMb = totalMb,
            memUsedMb = usedMb,
            diskUsedMb = usedDiskMb,
            diskFreeMb = freeMb,
            uptimeSeconds = uptimeSec,
            activePtySessions = activePtySessions,
            registeredPorts = registeredPorts,
            processCount = procCount,
            phantomProcessWarning = procCount >= 22
        )
    }

    private fun readMemInfoMb(): Pair<Long, Long> {
        return try {
            val lines = File("/proc/meminfo").readLines()
            val totalKb = lines.firstOrNull { it.startsWith("MemTotal:") }
                ?.split(Regex("\\s+"))?.getOrNull(1)?.toLongOrNull() ?: 8_000_000L
            val availKb = lines.firstOrNull { it.startsWith("MemAvailable:") }
                ?.split(Regex("\\s+"))?.getOrNull(1)?.toLongOrNull() ?: (totalKb / 2)
            (totalKb / 1024L) to ((totalKb - availKb).coerceAtLeast(0L) / 1024L)
        } catch (_: Exception) {
            8192L to 2048L
        }
    }

    private fun computeDirBytes(dir: File, maxFiles: Int): Long {
        if (!dir.exists()) return 0L
        var sum = 0L
        var seen = 0
        dir.walkTopDown().forEach { f ->
            if (seen++ > maxFiles) return sum
            if (f.isFile) sum += f.length()
        }
        return sum
    }
}
