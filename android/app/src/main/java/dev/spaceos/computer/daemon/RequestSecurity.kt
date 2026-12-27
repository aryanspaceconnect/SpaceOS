package dev.spaceos.computer.daemon

import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom

enum class AuthResult {
    OK,
    BAD_HOST,
    BAD_ORIGIN,
    UNAUTHORIZED
}

class RequestSecurity(
    val token: String,
    val port: Int,
    private val allowedOrigins: Set<String>
) {
    private val tokenBytes = token.toByteArray(StandardCharsets.UTF_8)
    private val allowedHosts = setOf("127.0.0.1:$port", "localhost:$port")

    fun check(
        hostHeader: String?,
        originHeader: String?,
        authHeader: String?,
        queryToken: String?,
        cookieToken: String? = null
    ): AuthResult {
        val host = hostHeader?.trim()?.lowercase()
        if (host == null || host !in allowedHosts) {
            return AuthResult.BAD_HOST
        }
        if (originHeader != null && originHeader.isNotBlank()) {
            val origin = originHeader.trim().removeSuffix("/")
            if (origin != "null" && origin !in allowedOrigins) {
                return AuthResult.BAD_ORIGIN
            }
        }
        val candidate = when {
            authHeader?.startsWith("Bearer ", ignoreCase = true) == true ->
                authHeader.substring(7).trim()
            !queryToken.isNullOrEmpty() -> queryToken
            !cookieToken.isNullOrEmpty() -> cookieToken
            else -> return AuthResult.UNAUTHORIZED
        }
        val candidateBytes = candidate.toByteArray(StandardCharsets.UTF_8)
        return if (MessageDigest.isEqual(tokenBytes, candidateBytes)) {
            AuthResult.OK
        } else {
            AuthResult.UNAUTHORIZED
        }
    }

    companion object {
        fun generateSessionToken(): String {
            val bytes = ByteArray(32)
            SecureRandom().nextBytes(bytes)
            return bytes.joinToString("") { "%02x".format(it) }
        }
    }
}
