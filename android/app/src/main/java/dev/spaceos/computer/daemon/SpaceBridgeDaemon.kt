package dev.spaceos.computer.daemon

import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.engine.ApplicationEngine
import io.ktor.server.engine.embeddedServer
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.request.header
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readBytes
import io.ktor.websocket.readText
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.ByteArrayOutputStream
import java.net.ServerSocket
import kotlin.concurrent.thread

@Serializable data class ErrorDto(val error: String)
@Serializable data class OkDto(val ok: Boolean = true)
@Serializable data class ListResponseDto(val entries: List<FsEntryDto>)
@Serializable data class WriteFileReqDto(val path: String, val content: String)
@Serializable data class PathReqDto(val path: String)
@Serializable data class RenameReqDto(val from: String, val to: String)
@Serializable data class UnzipReqDto(val zipPath: String, val destDir: String)
@Serializable data class TrashRespDto(val trashedPath: String)
@Serializable data class ServicesRespDto(val services: List<ServiceStatusDto>)
@Serializable data class LogsRespDto(val lines: List<LogEntryDto>)
@Serializable data class EnvDto(val content: String)
@Serializable data class ResetReqDto(val confirm: String)
@Serializable data class OtaConfigReqDto(val repo: String, val token: String? = null, val autoCheck: Boolean = true)

class SpaceBridgeDaemon(
    val sandboxPaths: SandboxPaths,
    val fsService: FsService,
    val telemetryService: TelemetryService,
    val backupService: BackupService,
    val ptyManager: PtyManager,
    val serviceSupervisor: ServiceSupervisor,
    val bootstrapManager: BootstrapManager,
    val otaUpdater: OtaUpdater = OtaUpdater(sandboxPaths),
    val bundledAssetReader: (String) -> ByteArray? = { null },
    val sessionToken: String = RequestSecurity.generateSessionToken()
) {
    private var engine: ApplicationEngine? = null
    var port: Int = 0
        private set

    fun start(): Int {
        val chosenPort = ServerSocket(0).use { it.localPort }
        port = chosenPort
        val security = RequestSecurity(
            token = sessionToken,
            port = chosenPort,
            allowedOrigins = setOf(
                "http://127.0.0.1:$chosenPort",
                "http://localhost:$chosenPort"
            )
        )
        val server = embeddedServer(CIO, host = "127.0.0.1", port = chosenPort) {
            install(ContentNegotiation) {
                json(Json { ignoreUnknownKeys = true; encodeDefaults = true })
            }
            install(WebSockets)

            intercept(ApplicationCallPipeline.Plugins) {
                val reqPath = call.request.path()
                // Allow CORS preflight responses for tooling without leaking secrets
                if (call.request.httpMethod == HttpMethod.Options) {
                    call.respond(HttpStatusCode.NoContent)
                    finish()
                    return@intercept
                }
                // Static desktop shell assets and /auth/bootstrap do not require a pre-existing API cookie
                if (reqPath == "/auth/bootstrap" || reqPath == "/" || reqPath == "/index.html" || reqPath.startsWith("/assets/")) {
                    val hostCheck = call.request.header("Host")?.trim()?.lowercase()
                    if (hostCheck != "127.0.0.1:$chosenPort" && hostCheck != "localhost:$chosenPort") {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto("Invalid Host header"))
                        finish()
                    }
                    return@intercept
                }

                val cookieVal = call.request.cookies[COOKIE_NAME]
                val res = security.check(
                    hostHeader = call.request.header("Host"),
                    originHeader = call.request.header("Origin"),
                    authHeader = call.request.header("Authorization"),
                    queryToken = call.request.queryParameters["token"],
                    cookieToken = cookieVal
                )
                when (res) {
                    AuthResult.OK -> Unit
                    AuthResult.BAD_HOST -> {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto("Invalid Host header"))
                        finish()
                    }
                    AuthResult.BAD_ORIGIN -> {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto("Untrusted Origin"))
                        finish()
                    }
                    AuthResult.UNAUTHORIZED -> {
                        call.respond(HttpStatusCode.Unauthorized, ErrorDto("Unauthorized"))
                        finish()
                    }
                }
            }

            routing {
                // One-time bootstrap sets HttpOnly SameSite=Strict cookie and redirects to same-origin Desktop UI
                get("/auth/bootstrap") {
                    val candidate = call.request.queryParameters["token"]
                    val authRes = security.check(
                        hostHeader = call.request.header("Host"),
                        originHeader = call.request.header("Origin"),
                        authHeader = null,
                        queryToken = candidate
                    )
                    if (authRes != AuthResult.OK) {
                        call.respond(HttpStatusCode.Unauthorized, ErrorDto("Invalid bootstrap token"))
                        return@get
                    }
                    call.response.header(
                        HttpHeaders.SetCookie,
                        "$COOKIE_NAME=$sessionToken; Path=/; HttpOnly; SameSite=Strict"
                    )
                    call.respondRedirect("/", permanent = false)
                }

                // Serve desktop UI from OTA slot first, falling back to APK-bundled assets
                get("/") { serveDesktopAsset(call, "index.html") }
                get("/index.html") { serveDesktopAsset(call, "index.html") }
                get("/assets/{file...}") {
                    val rel = call.parameters.getAll("file")?.joinToString("/") ?: ""
                    serveDesktopAsset(call, "assets/$rel")
                }

                get("/api/health") { call.respond(OkDto(true)) }

                get("/api/fs/list") {
                    try {
                        val path = call.request.queryParameters["path"] ?: "/home/space"
                        call.respond(ListResponseDto(fsService.list(path)))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    } catch (e: NoSuchElementException) {
                        call.respond(HttpStatusCode.NotFound, ErrorDto(e.message ?: "Not found"))
                    }
                }

                get("/api/fs/read") {
                    try {
                        val path = call.request.queryParameters["path"] ?: ""
                        call.respond(fsService.readText(path))
                    } catch (e: PayloadTooLargeException) {
                        call.respond(HttpStatusCode.PayloadTooLarge, ErrorDto(e.message ?: "Too large"))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    } catch (e: NoSuchElementException) {
                        call.respond(HttpStatusCode.NotFound, ErrorDto(e.message ?: "Not found"))
                    }
                }

                post("/api/fs/write") {
                    try {
                        val req = call.receive<WriteFileReqDto>()
                        fsService.writeText(req.path, req.content)
                        call.respond(OkDto(true))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    }
                }

                post("/api/fs/mkdir") {
                    try {
                        val req = call.receive<PathReqDto>()
                        fsService.mkdir(req.path)
                        call.respond(OkDto(true))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    }
                }

                post("/api/fs/rename") {
                    try {
                        val req = call.receive<RenameReqDto>()
                        fsService.rename(req.from, req.to)
                        call.respond(OkDto(true))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    }
                }

                post("/api/fs/trash") {
                    try {
                        val req = call.receive<PathReqDto>()
                        call.respond(TrashRespDto(fsService.trash(req.path)))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    }
                }

                post("/api/fs/unzip") {
                    try {
                        val req = call.receive<UnzipReqDto>()
                        fsService.extractZip(req.zipPath, req.destDir)
                        call.respond(OkDto(true))
                    } catch (e: SecurityException) {
                        call.respond(HttpStatusCode.Forbidden, ErrorDto(e.message ?: "Forbidden"))
                    }
                }

                get("/api/fs/search") {
                    val root = call.request.queryParameters["root"] ?: "/home/space"
                    val q = call.request.queryParameters["q"] ?: ""
                    call.respond(ListResponseDto(fsService.search(root, q)))
                }

                get("/api/system/stats") {
                    call.respond(
                        telemetryService.stats(
                            activePtySessions = ptyManager.activeCount(),
                            trackedProcessCount = serviceSupervisor.runningCount(),
                            registeredPorts = serviceSupervisor.registeredPreviewPorts()
                        )
                    )
                }

                get("/api/services") {
                    call.respond(ServicesRespDto(serviceSupervisor.statusAll()))
                }

                post("/api/services/{id}/start") {
                    val id = call.parameters["id"] ?: ""
                    try {
                        serviceSupervisor.start(id)
                        call.respond(OkDto(true))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.BadRequest, ErrorDto(e.message ?: "Failed"))
                    }
                }

                post("/api/services/{id}/stop") {
                    val id = call.parameters["id"] ?: ""
                    serviceSupervisor.stop(id)
                    call.respond(OkDto(true))
                }

                get("/api/services/{id}/logs") {
                    val id = call.parameters["id"] ?: ""
                    val since = call.request.queryParameters["since"]?.toLongOrNull() ?: 0L
                    try {
                        call.respond(LogsRespDto(serviceSupervisor.logs(id, since)))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.NotFound, ErrorDto(e.message ?: "Not found"))
                    }
                }

                get("/api/env/{id}") {
                    val id = call.parameters["id"] ?: ""
                    try {
                        call.respond(EnvDto(serviceSupervisor.readEnv(id)))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.NotFound, ErrorDto(e.message ?: "Not found"))
                    }
                }

                post("/api/env/{id}") {
                    val id = call.parameters["id"] ?: ""
                    try {
                        val req = call.receive<EnvDto>()
                        serviceSupervisor.writeEnv(id, req.content)
                        call.respond(OkDto(true))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.BadRequest, ErrorDto(e.message ?: "Failed"))
                    }
                }

                get("/api/bootstrap/status") { call.respond(bootstrapManager.status()) }
                post("/api/bootstrap/rootfs") {
                    bootstrapManager.startUbuntuBootstrap()
                    call.respond(OkDto(true))
                }
                post("/api/bootstrap/packs/{packId}") {
                    val packId = call.parameters["packId"] ?: ""
                    try {
                        bootstrapManager.installPack(packId)
                        call.respond(OkDto(true))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.BadRequest, ErrorDto(e.message ?: "Failed"))
                    }
                }
                post("/api/bootstrap/reset") {
                    val req = call.receive<ResetReqDto>()
                    if (req.confirm != "RESET-SPACEOS") {
                        call.respond(HttpStatusCode.BadRequest, ErrorDto("Confirmation mismatch"))
                        return@post
                    }
                    ptyManager.shutdownAll()
                    serviceSupervisor.stopAll()
                    bootstrapManager.factoryReset()
                    call.respond(OkDto(true))
                }

                // Automatic OTA Software Update routes
                get("/api/ota/status") { call.respond(otaUpdater.status()) }
                post("/api/ota/config") {
                    val req = call.receive<OtaConfigReqDto>()
                    otaUpdater.saveConfig(req.repo, req.token, req.autoCheck)
                    call.respond(otaUpdater.status())
                }
                post("/api/ota/check") {
                    otaUpdater.checkForUpdates()
                    call.respond(OkDto(true))
                }
                post("/api/ota/apply") {
                    try {
                        otaUpdater.applyAvailableUpdate()
                        call.respond(OkDto(true))
                    } catch (e: Exception) {
                        call.respond(HttpStatusCode.BadRequest, ErrorDto(e.message ?: "Apply failed"))
                    }
                }
                post("/api/ota/rollback") {
                    val ok = otaUpdater.rollback()
                    if (ok) call.respond(OkDto(true))
                    else call.respond(HttpStatusCode.BadRequest, ErrorDto("No previous version to roll back to"))
                }

                webSocket("/ws/terminal") {
                    val cols = call.request.queryParameters["cols"]?.toIntOrNull() ?: 100
                    val rows = call.request.queryParameters["rows"]?.toIntOrNull() ?: 32
                    val (sessionId, session) = try {
                        ptyManager.createSession(rows, cols)
                    } catch (e: Throwable) {
                        send(Frame.Text("\r\n[SpaceOS PTY error: ${e.javaClass.simpleName}: ${e.message}]\r\n"))
                        close(CloseReason(CloseReason.Codes.INTERNAL_ERROR, e.message ?: "PTY failed"))
                        return@webSocket
                    }

                    val reader = thread(isDaemon = true, name = "pty-read-$sessionId") {
                        val buf = ByteArray(8192)
                        try {
                            while (true) {
                                val n = ptyManager.read(session, buf)
                                if (n <= 0) {
                                    if (n < 0) {
                                        kotlinx.coroutines.runBlocking {
                                            send(Frame.Text("\r\n[SpaceOS shell exited (errno ${-n})]\r\n"))
                                        }
                                    }
                                    break
                                }
                                val copy = buf.copyOf(n)
                                kotlinx.coroutines.runBlocking {
                                    send(Frame.Binary(true, copy))
                                }
                            }
                        } catch (_: Exception) {
                            // closed
                        } finally {
                            runCatching { kotlinx.coroutines.runBlocking { close() } }
                        }
                    }

                    try {
                        for (frame in incoming) {
                            when (frame) {
                                is Frame.Binary -> ptyManager.write(session, frame.readBytes())
                                is Frame.Text -> {
                                    val txt = frame.readText()
                                    if (txt.startsWith("{")) {
                                        runCatching {
                                            val obj = Json.parseToJsonElement(txt).jsonObject
                                            if (obj["type"]?.jsonPrimitive?.content == "resize") {
                                                val r = obj["rows"]?.jsonPrimitive?.intOrNull ?: rows
                                                val c = obj["cols"]?.jsonPrimitive?.intOrNull ?: cols
                                                ptyManager.resize(session, r, c)
                                            }
                                        }
                                    } else {
                                        ptyManager.write(session, txt.toByteArray(Charsets.UTF_8))
                                    }
                                }
                                else -> Unit
                            }
                        }
                    } finally {
                        ptyManager.closeSession(sessionId)
                        reader.interrupt()
                    }
                }
            }
        }
        server.start(wait = false)
        engine = server
        return chosenPort
    }

    private suspend fun serveDesktopAsset(call: io.ktor.server.application.ApplicationCall, relPath: String) {
        if (relPath.contains("..") || relPath.contains('\u0000')) {
            call.respond(HttpStatusCode.Forbidden, ErrorDto("Invalid asset path"))
            return
        }
        val otaFile = otaUpdater.resolveDesktopFile(relPath)
        val bytes = when {
            otaFile != null -> otaFile.readBytes()
            else -> bundledAssetReader("desktop/$relPath")
        }
        if (bytes == null) {
            call.respond(HttpStatusCode.NotFound, ErrorDto("Asset not found: $relPath"))
            return
        }
        val contentType = when {
            relPath.endsWith(".html") -> ContentType.Text.Html
            relPath.endsWith(".js") -> ContentType.Application.JavaScript
            relPath.endsWith(".css") -> ContentType.Text.CSS
            relPath.endsWith(".svg") -> ContentType.Image.SVG
            relPath.endsWith(".png") -> ContentType.Image.PNG
            relPath.endsWith(".json") -> ContentType.Application.Json
            relPath.endsWith(".woff2") -> ContentType("font", "woff2")
            else -> ContentType.Application.OctetStream
        }
        call.respondBytes(bytes, contentType)
    }

    fun exportBackupBytes(): ByteArray {
        val out = ByteArrayOutputStream()
        backupService.createBackup(
            outStream = out,
            isPostgresRunning = { serviceSupervisor.isRunning("postgresql") },
            dumpPostgres = { destFile ->
                destFile.writeText("-- PostgreSQL backup: stop cluster or run pg_dumpall inside Terminal.\n")
            }
        )
        return out.toByteArray()
    }

    fun stop() {
        ptyManager.shutdownAll()
        serviceSupervisor.stopAll()
        engine?.stop(500, 1500)
        engine = null
    }

    companion object {
        const val COOKIE_NAME = "spaceos_session"
    }
}
