package dev.spaceos.computer.browser

import java.net.InetAddress
import java.net.URI

class LoopbackFirewall(
    private val blockedPorts: Set<Int>,
    private val allowedPreviewPorts: Set<Int>
) {
    fun isAllowed(urlString: String): Boolean {
        val uri = try {
            URI(urlString.trim())
        } catch (_: Exception) {
            return false
        }
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "about" && urlString.equals("about:blank", ignoreCase = true)) {
            return true
        }
        if (scheme != "http" && scheme != "https") {
            return false
        }
        val rawHost = uri.host ?: return false
        val port = if (uri.port > 0) uri.port else if (scheme == "https") 443 else 80

        if (isLoopbackOrUnspecifiedHost(rawHost)) {
            if (port in blockedPorts) return false
            return port in allowedPreviewPorts
        }
        return true
    }

    private fun isLoopbackOrUnspecifiedHost(rawHost: String): Boolean {
        val host = rawHost.trim().removePrefix("[").removeSuffix("]").lowercase()
        if (host == "localhost" || host.endsWith(".localhost")) return true
        // Catch pure decimal IPv4 encodings such as 2130706433 (127.0.0.1)
        val asLong = host.toLongOrNull()
        if (asLong != null && asLong in 0L..0xFFFFFFFFL) {
            val firstOctet = (asLong shr 24) and 0xFF
            return firstOctet == 127L || asLong == 0L
        }
        if (host.startsWith("::ffff:")) {
            return isLoopbackOrUnspecifiedHost(host.removePrefix("::ffff:"))
        }
        return try {
            val addr = InetAddress.getByName(host)
            addr.isLoopbackAddress || addr.isAnyLocalAddress
        } catch (_: Exception) {
            false
        }
    }
}
