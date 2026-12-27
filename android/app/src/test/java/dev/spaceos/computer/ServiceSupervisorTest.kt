package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class ServiceSupervisorTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun loadsProjectZeroManifestAndRegistersPreviewPorts() {
        val base = tempFolder.newFolder("spaceos_root")
        val libDir = tempFolder.newFolder("native_libs")
        val paths = SandboxPaths(base).also { it.ensureLayout() }
        val supervisor = ServiceSupervisor(paths, RuntimeLauncher(paths, libDir))

        val manifestJson = """
            {
              "services": [
                {
                  "id": "project-zero",
                  "name": "Project Zero (Hux)",
                  "description": "Autonomous Agent Runtime",
                  "command": ["node", "dist/server.cjs"],
                  "cwd": "/home/space/Projects/Project-Zero",
                  "envFile": "/home/space/Projects/Project-Zero/.env",
                  "port": 3000,
                  "healthPath": "/api/health"
                }
              ]
            }
        """.trimIndent()
        supervisor.loadManifest(manifestJson)

        val statuses = supervisor.statusAll()
        assertEquals(1, statuses.size)
        assertEquals("project-zero", statuses[0].id)
        assertEquals(listOf(3000), supervisor.registeredPreviewPorts())
    }

    @Test
    fun ringBufferCapsLogRetentionAtTwoThousandLines() {
        val buffer = LogRingBuffer(capacity = 2000)
        repeat(2500) { i -> buffer.append("line-$i") }

        val all = buffer.since(0)
        assertEquals(2000, all.size)
        assertEquals("line-500", all.first().text)
        assertEquals("line-2499", all.last().text)
    }

    @Test
    fun writesAndReadsEnvFileStrictlyInsideSandbox() {
        val base = tempFolder.newFolder("spaceos_root")
        val libDir = tempFolder.newFolder("native_libs")
        val paths = SandboxPaths(base).also { it.ensureLayout() }
        val supervisor = ServiceSupervisor(paths, RuntimeLauncher(paths, libDir))
        supervisor.loadManifest("""
            {"services":[{"id":"app","name":"App","description":"","command":["echo"],"cwd":"/home/space","envFile":"/home/space/Projects/app/.env","port":3000}]}
        """.trimIndent())

        supervisor.writeEnv("app", "HUX_DB_ENGINE=sqlite\nPORT=3000\n")
        assertTrue(supervisor.readEnv("app").contains("HUX_DB_ENGINE=sqlite"))
        assertTrue(File(paths.homeDir, "Projects/app/.env").exists())
    }
}
