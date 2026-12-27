package dev.spaceos.computer.native

data class PtySession(val pid: Int, val fd: Int)

interface PtyDriver {
    fun openSession(
        execPath: String,
        args: Array<String>,
        env: Array<String>,
        cwd: String,
        rows: Int,
        cols: Int
    ): PtySession

    fun read(fd: Int, buffer: ByteArray): Int
    fun write(fd: Int, data: ByteArray, length: Int = data.size): Int
    fun resize(fd: Int, rows: Int, cols: Int): Int
    fun close(fd: Int, pid: Int, signal: Int = 1): Int
}

object SpacePty : PtyDriver {
    private var loaded = false

    private fun ensureLoaded() {
        if (!loaded) {
            System.loadLibrary("spacepty")
            loaded = true
        }
    }

    override fun openSession(
        execPath: String,
        args: Array<String>,
        env: Array<String>,
        cwd: String,
        rows: Int,
        cols: Int
    ): PtySession {
        ensureLoaded()
        val pair = nativeSpawn(execPath, args, env, cwd, rows, cols)
            ?: throw IllegalStateException("Failed to spawn PTY for $execPath")
        return PtySession(pid = pair[0], fd = pair[1])
    }

    override fun read(fd: Int, buffer: ByteArray): Int {
        ensureLoaded()
        return nativeRead(fd, buffer)
    }

    override fun write(fd: Int, data: ByteArray, length: Int): Int {
        ensureLoaded()
        return nativeWrite(fd, data, length)
    }

    override fun resize(fd: Int, rows: Int, cols: Int): Int {
        ensureLoaded()
        return nativeResize(fd, rows, cols)
    }

    override fun close(fd: Int, pid: Int, signal: Int): Int {
        ensureLoaded()
        return nativeClose(fd, pid, signal)
    }

    private external fun nativeSpawn(
        execPath: String,
        args: Array<String>,
        env: Array<String>,
        cwd: String,
        rows: Int,
        cols: Int
    ): IntArray?

    private external fun nativeRead(fd: Int, buffer: ByteArray): Int
    private external fun nativeWrite(fd: Int, data: ByteArray, length: Int): Int
    private external fun nativeResize(fd: Int, rows: Int, cols: Int): Int
    private external fun nativeClose(fd: Int, pid: Int, signal: Int): Int
}
