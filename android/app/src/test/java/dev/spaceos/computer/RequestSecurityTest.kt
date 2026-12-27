package dev.spaceos.computer.daemon

import org.junit.Assert.assertEquals
import org.junit.Test

class RequestSecurityTest {

    private val token = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    private val port = 41234
    private val security = RequestSecurity(
        token = token,
        port = port,
        allowedOrigins = setOf(
            "https://appassets.androidplatform.net",
            "http://127.0.0.1:$port"
        )
    )

    @Test
    fun acceptsValidLoopbackHostTrustedOriginAndBearerToken() {
        val res = security.check(
            hostHeader = "127.0.0.1:$port",
            originHeader = "https://appassets.androidplatform.net",
            authHeader = "Bearer $token",
            queryToken = null
        )
        assertEquals(AuthResult.OK, res)
    }

    @Test
    fun acceptsValidQueryTokenForWebSocketUpgradeWithNullOrigin() {
        val res = security.check(
            hostHeader = "127.0.0.1:$port",
            originHeader = null,
            authHeader = null,
            queryToken = token
        )
        assertEquals(AuthResult.OK, res)
    }

    @Test
    fun rejectsDnsRebindingHostHeader() {
        val res = security.check(
            hostHeader = "evil.attacker.com",
            originHeader = "https://appassets.androidplatform.net",
            authHeader = "Bearer $token",
            queryToken = null
        )
        assertEquals(AuthResult.BAD_HOST, res)
    }

    @Test
    fun rejectsUntrustedCrossOriginRequest() {
        val res = security.check(
            hostHeader = "127.0.0.1:$port",
            originHeader = "https://evil.example",
            authHeader = "Bearer $token",
            queryToken = null
        )
        assertEquals(AuthResult.BAD_ORIGIN, res)
    }

    @Test
    fun rejectsMissingOrWrongToken() {
        assertEquals(
            AuthResult.UNAUTHORIZED,
            security.check("127.0.0.1:$port", "https://appassets.androidplatform.net", null, null)
        )
        assertEquals(
            AuthResult.UNAUTHORIZED,
            security.check("127.0.0.1:$port", "https://appassets.androidplatform.net", "Bearer wrong", null)
        )
    }

    @Test
    fun acceptsValidSessionCookieForSameOriginDesktopRequests() {
        val res = security.check(
            hostHeader = "127.0.0.1:$port",
            originHeader = "http://127.0.0.1:$port",
            authHeader = null,
            queryToken = null,
            cookieToken = token
        )
        assertEquals(AuthResult.OK, res)
    }
}
