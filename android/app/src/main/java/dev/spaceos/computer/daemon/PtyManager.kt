package dev.spaceos.computer.daemon

import dev.spaceos.computer.native.PtyDriver
import dev.spaceos.computer.native.PtySession
import dev.spaceos.computer.native.SpacePty
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

class PtyManager(
    private val launcher: RuntimeLauncher,
    private val driver: PtyDriver = SpacePty,
    private val maxSessions: Int = 8
) {
    private val sessions = ConcurrentHashMap<String, PtySession>()

    fun createSession(rows: Int, cols: Int, cwd: String = "/home/space"): Pair<String, PtySession> {
        if (sessions.size >= maxSessions) {
            throw IllegalStateException("Max terminal sessions ($maxSessions) reached to stay within Android process limits.")
        }
        val spec = launcher.buildCommand(listOf("/bin/bash", "-l"), cwd = cwd)
        val safeRows = rows.coerceIn(5, 200)
        val safeCols = cols.coerceIn(10, 400)
        val session = try {
            driver.openSession(
                execPath = spec.executable,
                args = spec.args.toTypedArray(),
                env = spec.env.toTypedArray(),
                cwd = spec.cwd,
                rows = safeRows,
                cols = safeCols
            )
        } catch (_: Throwable) {
            // Final guaranteed fallback to Android system shell inside sandbox dir
            driver.openSession(
                execPath = "/system/bin/sh",
                args = arrayOf("sh"),
                env = arrayOf("HOME=${spec.cwd}", "TERM=xterm-256color", "PATH=/system/bin"),
                cwd = spec.cwd,
                rows = safeRows,
                cols = safeCols
            )
        }
        val id = UUID.randomUUID().toString()
        sessions[id] = session
        return id to session
    }

    fun read(session: PtySession, buffer: ByteArray): Int = driver.read(session.fd, buffer)

    fun write(session: PtySession, bytes: ByteArray) {
        driver.write(session.fd, bytes, bytes.size)
    }

    fun resize(session: PtySession, rows: Int, cols: Int) {
        driver.resize(session.fd, rows.coerceIn(5, 200), cols.coerceIn(10, 400))
    }

    fun closeSession(id: String) {
        val session = sessions.remove(id) ?: return
        driver.close(session.fd, session.pid)
    }

    fun activeCount(): Int = sessions.size

    fun shutdownAll() {
        val keys = sessions.keys.toList()
        keys.forEach { closeSession(it) }
    }
}
