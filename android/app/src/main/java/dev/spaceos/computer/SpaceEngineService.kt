package dev.spaceos.computer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import dev.spaceos.computer.daemon.BackupService
import dev.spaceos.computer.daemon.BootstrapManager
import dev.spaceos.computer.daemon.FsService
import dev.spaceos.computer.daemon.OtaUpdater
import dev.spaceos.computer.daemon.PtyManager
import dev.spaceos.computer.daemon.RuntimeLauncher
import dev.spaceos.computer.daemon.SandboxPaths
import dev.spaceos.computer.daemon.ServiceSupervisor
import dev.spaceos.computer.daemon.SpaceBridgeDaemon
import dev.spaceos.computer.daemon.TelemetryService
import java.io.File

class SpaceEngineService : Service() {

    inner class LocalBinder : Binder() {
        fun service(): SpaceEngineService = this@SpaceEngineService
    }

    private val binder = LocalBinder()
    lateinit var daemon: SpaceBridgeDaemon
        private set
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onCreate() {
        super.onCreate()
        val baseDir = File(filesDir, "spaceos_root")
        val sandbox = SandboxPaths(baseDir).also { it.ensureLayout() }
        val nativeLibDir = File(applicationInfo.nativeLibraryDir)
        val launcher = RuntimeLauncher(sandbox, nativeLibDir)
        val fs = FsService(sandbox)
        val telemetry = TelemetryService(sandbox)
        val backup = BackupService(sandbox)
        val pty = PtyManager(launcher)
        val supervisor = ServiceSupervisor(sandbox, launcher)
        val otaUpdater = OtaUpdater(sandbox, bundledVersion = "1.1.0")

        val manifestJson = runCatching {
            assets.open("zero-app.json").bufferedReader().use { it.readText() }
        }.getOrDefault("""{"services":[]}""")
        supervisor.loadManifest(manifestJson)

        val bootstrap = BootstrapManager(
            sandbox = sandbox,
            launcher = launcher,
            scriptLoader = { assetPath ->
                val name = assetPath.substringAfterLast('/')
                otaUpdater.resolveScriptOverride(name)
                    ?: runCatching { assets.open(assetPath).bufferedReader().use { it.readText() } }
                        .getOrDefault("")
            }
        )

        daemon = SpaceBridgeDaemon(
            sandboxPaths = sandbox,
            fsService = fs,
            telemetryService = telemetry,
            backupService = backup,
            ptyManager = pty,
            serviceSupervisor = supervisor,
            bootstrapManager = bootstrap,
            otaUpdater = otaUpdater,
            bundledAssetReader = { assetPath ->
                runCatching { assets.open(assetPath).use { it.readBytes() } }.getOrNull()
            }
        )
        daemon.start()
        startForegroundWithNotification()
    }

    fun setWakeLockEnabled(enabled: Boolean) {
        if (enabled) {
            if (wakeLock?.isHeld != true) {
                val pm = getSystemService(POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SpaceOS::Engine").apply {
                    acquire(4 * 60 * 60 * 1000L)
                }
            }
        } else {
            runCatching {
                if (wakeLock?.isHeld == true) wakeLock?.release()
            }
            wakeLock = null
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onDestroy() {
        setWakeLockEnabled(false)
        if (::daemon.isInitialized) {
            daemon.stop()
        }
        super.onDestroy()
    }

    private fun startForegroundWithNotification() {
        val mgr = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.engine_channel_name),
            NotificationManager.IMPORTANCE_LOW
        )
        mgr.createNotificationChannel(channel)

        val openIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this, 1,
            Intent(this, SpaceEngineService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE
        )

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(R.string.engine_notification_title))
            .setContentText("Isolated ARM64 PC • 127.0.0.1:${daemon.port}")
            .setContentIntent(openIntent)
            .addAction(0, "Stop", stopIntent)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notification)
        }
    }

    companion object {
        const val CHANNEL_ID = "spaceos_engine"
        const val NOTIF_ID = 1001
        const val ACTION_STOP = "dev.spaceos.computer.ACTION_STOP"
    }
}
