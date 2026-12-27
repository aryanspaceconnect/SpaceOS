package dev.spaceos.computer.daemon

import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.cio.CIOApplicationEngine
import io.ktor.server.engine.ApplicationEngine
import io.ktor.server.engine.embeddedServer
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.response.respond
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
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

class SpaceBridgeDaemon(
    val sandboxPaths: SandboxPaths,
    val fsService: FsService,
    val telemetryService: TelemetryService,
    val backupService: BackupService,
    val ptyManager: PtyManager,
    val serviceSupervisor: ServiceSupervisor,
    val bootstrapManager: BootstrapManager,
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
                "https://appassets.androidplatform.net",
                "http://127.0.0.1:$chosenPort"
            )
        )
        val server = embeddedServer(CIO, host = "127.0.0.1", port = chosenPort) {
            install(ContentNegotiation) {
                json(Json { ignoreUnknownKeys = true; encodeDefaults = true })
            }
            install(WebSockets)

            intercept(ApplicationCallPipeline.Plugins) {
                val res = security.check(
                    hostHeader = call.request.header("Host"),
                    originHeader = call.request.header("Origin"),
                    authHeader = call.request.header("Authorization"),
                    queryToken = call.request.queryParameters["token"]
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
                get("/api/health") {
                    call.respond(OkDto(true))
                }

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

                get("/api/bootstrap/status") {
                    call.respond(bootstrapManager.status())
                }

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

                webSocket("/ws/terminal") {
                    val cols = call.request.queryParameters["cols"]?.toIntOrNull() ?: 100
                    val rows = call.request.queryParameters["rows"]?.toIntOrNull() ?: 32
                    val (sessionId, session) = try {
                        ptyManager.createSession(rows, cols)
                    } catch (e: Exception) {
                        close(CloseReason(CloseReason.Codes.INTERNAL_ERROR, e.message ?: "PTY failed"))
                        return@webSocket
                    }

                    val reader = thread(isDaemon = true, name = "pty-read-$sessionId") {
                        val buf = ByteArray(8192)
                        try {
                            while (true) {
                                val n = ptyManager.read(session, buf)
                                if (n <= 0) break
                                val copy = buf.copyOf(n)
                                kotlinx.coroutines.runBlocking {
                                    send(Frame.Binary(true, copy))
                                }
                            }
                        } catch (_: Exception) {
                            // closed
                        } finally {
                            runCatching {
                                kotlinx.coroutines.runBlocking { close() }
                            }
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

    fun exportBackupBytes(): ByteArray {
        val out = ByteArrayOutputStream()
        backupService.createBackup(
            outStream = out,
            isPostgresRunning = { serviceSupervisor.isRunning("postgresql") },
            dumpPostgres = { destFile ->
                destFile.writeText("-- PostgreSQL backup placeholder: stop cluster or run pg_dumpall inside Terminal.\n")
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
}
