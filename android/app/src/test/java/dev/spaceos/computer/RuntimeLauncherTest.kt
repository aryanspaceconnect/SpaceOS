package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class RuntimeLauncherTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun buildsIsolatedProotCommandWithNoAndroidHostBinds() {
        val base = tempFolder.newFolder("spaceos_root")
        val libDir = tempFolder.newFolder("native_libs")
        File(libDir, "libproot.so").writeText("")
        File(libDir, "libproot_loader.so").writeText("")
        File(libDir, "libbusybox.so").writeText("")

        val paths = SandboxPaths(base).also { it.ensureLayout() }
        // Simulate extracted Ubuntu rootfs
        File(paths.rootfsDir, "bin/bash").apply { parentFile?.mkdirs(); writeText("") }

        val launcher = RuntimeLauncher(paths, libDir)
        assertTrue(launcher.isRootfsReady())
        val spec = launcher.buildCommand(listOf("/bin/bash", "-l"))

        assertEquals(File(libDir, "libproot.so").absolutePath, spec.executable)
        assertTrue(spec.env.any { it.startsWith("PROOT_LOADER=") && it.endsWith("libproot_loader.so") })

        val joinedArgs = spec.args.joinToString(" ")
        assertFalse("Must never bind /sdcard", joinedArgs.contains("/sdcard"))
        assertFalse("Must never bind /storage", joinedArgs.contains("/storage"))
        assertFalse("Must never bind /mnt", joinedArgs.contains("/mnt"))
        assertFalse("Must never bind /data/media", joinedArgs.contains("/data/media"))
        assertTrue(joinedArgs.contains("-r ${paths.rootfsDir.absolutePath}"))
        assertTrue(File(paths.rootfsDir, "etc/resolv.conf").exists())
        assertTrue(File(paths.rootfsDir, "etc/hosts").exists())
    }

    @Test
    fun fallsBackToBusyboxWhenRootfsNotYetInstalled() {
        val base = tempFolder.newFolder("spaceos_root")
        val libDir = tempFolder.newFolder("native_libs")
        File(libDir, "libbusybox.so").writeText("")

        val paths = SandboxPaths(base).also { it.ensureLayout() }
        val launcher = RuntimeLauncher(paths, libDir)
        assertFalse(launcher.isRootfsReady())

        val spec = launcher.buildCommand(listOf("/bin/bash", "-l"))
        assertEquals(File(libDir, "libbusybox.so").absolutePath, spec.executable)
        assertTrue(spec.args.contains("sh"))
    }
}
