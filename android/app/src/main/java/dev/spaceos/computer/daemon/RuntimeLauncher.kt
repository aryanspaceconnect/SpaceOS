package dev.spaceos.computer.daemon

import java.io.File

data class LaunchSpec(
    val executable: String,
    val args: List<String>,
    val env: List<String>,
    val cwd: String
)

class RuntimeLauncher(
    private val sandbox: SandboxPaths,
    private val nativeLibDir: File
) {
    private val prootFile: File get() = File(nativeLibDir, "libproot.so")
    private val loaderFile: File get() = File(nativeLibDir, "libproot_loader.so")
    private val busyboxFile: File get() = File(nativeLibDir, "libbusybox.so")

    fun isRootfsReady(): Boolean {
        val bash = File(sandbox.rootfsDir, "bin/bash")
        val sh = File(sandbox.rootfsDir, "bin/sh")
        return prootFile.exists() && loaderFile.exists() && (bash.exists() || sh.exists())
    }

    fun ensureMinimalEtcFiles() {
        val etc = File(sandbox.rootfsDir, "etc").apply { mkdirs() }
        val resolv = File(etc, "resolv.conf")
        if (!resolv.exists() || resolv.length() == 0L) {
            resolv.writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
        }
        val hosts = File(etc, "hosts")
        if (!hosts.exists() || hosts.length() == 0L) {
            hosts.writeText("127.0.0.1 localhost spaceos\n::1 localhost\n")
        }
    }

    fun buildCommand(
        command: List<String>,
        cwd: String = "/home/space",
        extraEnv: Map<String, String> = emptyMap()
    ): LaunchSpec {
        sandbox.ensureLayout()
        ensureMinimalEtcFiles()

        if (isRootfsReady()) {
            // Strictly minimal safe binds ONLY — zero /sdcard, /storage, /mnt, or /data/media binds!
            val args = mutableListOf(
                "proot",
                "--link2symlink",
                "-0",
                "-r", sandbox.rootfsDir.absolutePath,
                "-b", "/dev/null",
                "-b", "/dev/zero",
                "-b", "/dev/urandom",
                "-b", "/dev/pts",
                "-b", "/dev/tty",
                "-b", "/proc",
                "-b", "/sys",
                "-w", cwd,
                "/usr/bin/env", "-i",
                "HOME=/home/space",
                "USER=space",
                "TERM=xterm-256color",
                "LANG=C.UTF-8",
                "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
            )
            extraEnv.forEach { (k, v) -> args += "$k=$v" }
            args.addAll(command)

            val env = mutableListOf(
                "LD_LIBRARY_PATH=${nativeLibDir.absolutePath}",
                "PROOT_TMP_DIR=${sandbox.tmpDir.absolutePath}",
                "PROOT_LOADER=${loaderFile.absolutePath}",
                "HOME=${sandbox.homeDir.absolutePath}",
                "TERM=xterm-256color"
            )
            return LaunchSpec(
                executable = prootFile.absolutePath,
                args = args,
                env = env,
                cwd = sandbox.rootfsDir.absolutePath
            )
        }

        // Offline/bootstrap fallback before Ubuntu rootfs finishes downloading
        val fallbackExec = if (busyboxFile.exists()) busyboxFile.absolutePath else "/system/bin/sh"
        val fallbackArgs = if (busyboxFile.exists()) listOf("busybox", "sh") else listOf("sh")
        val env = listOf(
            "LD_LIBRARY_PATH=${nativeLibDir.absolutePath}",
            "HOME=${sandbox.homeDir.absolutePath}",
            "TERM=xterm-256color",
            "PATH=/system/bin",
            "PS1=spaceos-bootstrap:\\w\$ "
        ) + extraEnv.map { (k, v) -> "$k=$v" }

        return LaunchSpec(
            executable = fallbackExec,
            args = fallbackArgs,
            env = env,
            cwd = sandbox.homeDir.absolutePath
        )
    }
}
