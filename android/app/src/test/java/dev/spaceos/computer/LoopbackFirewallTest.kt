package dev.spaceos.computer.browser

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LoopbackFirewallTest {

    private val daemonPort = 43210
    private val firewall = LoopbackFirewall(
        blockedPorts = setOf(daemonPort, 5432),
        allowedPreviewPorts = setOf(3000, 5173)
    )

    @Test
    fun blocksSpaceOsDaemonAndDatabaseAcrossLoopbackRepresentations() {
        assertFalse(firewall.isAllowed("http://127.0.0.1:$daemonPort/api/fs/list"))
        assertFalse(firewall.isAllowed("http://localhost:$daemonPort/api/health"))
        assertFalse(firewall.isAllowed("http://[::1]:$daemonPort/ws/terminal"))
        assertFalse(firewall.isAllowed("http://[::ffff:127.0.0.1]:$daemonPort/api/fs/list"))
        assertFalse(firewall.isAllowed("http://0.0.0.0:5432/"))
        assertFalse(firewall.isAllowed("http://2130706433:$daemonPort/api/fs/list"))
        assertFalse(firewall.isAllowed("http://127.0.0.1:9999/unregistered"))
    }

    @Test
    fun blocksLocalFileAndContentSchemes() {
        assertFalse(firewall.isAllowed("file:///data/user/0/dev.spaceos.computer/files/spaceos_root"))
        assertFalse(firewall.isAllowed("content://com.android.providers.media.documents/document/1"))
    }

    @Test
    fun allowsHttpsWebAndRegisteredPreviewPorts() {
        assertTrue(firewall.isAllowed("https://github.com"))
        assertTrue(firewall.isAllowed("https://example.com/docs"))
        assertTrue(firewall.isAllowed("http://127.0.0.1:3000"))
        assertTrue(firewall.isAllowed("http://localhost:3000/api/health"))
        assertTrue(firewall.isAllowed("http://127.0.0.1:5173/src/main.tsx"))
    }
}
