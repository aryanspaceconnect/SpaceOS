package dev.spaceos.computer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

class ManifestPolicyTest {

    private val allowedPermissions = setOf(
        "android.permission.INTERNET",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.WAKE_LOCK"
    )

    private fun parseManifest(): Element {
        val candidates = listOf(
            File("src/main/AndroidManifest.xml"),
            File("app/src/main/AndroidManifest.xml")
        )
        val file = candidates.firstOrNull { it.exists() }
            ?: error("AndroidManifest.xml not found in ${candidates.map { it.absolutePath }}")
        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = true
        }
        return factory.newDocumentBuilder().parse(file).documentElement
    }

    private fun Element.androidAttr(name: String): String {
        val ns = "http://schemas.android.com/apk/res/android"
        return getAttributeNS(ns, name)
    }

    @Test
    fun declaresOnlyAllowedMinimalPermissions() {
        val root = parseManifest()
        val nodes = root.getElementsByTagName("uses-permission")
        val declared = mutableSetOf<String>()
        for (i in 0 until nodes.length) {
            val el = nodes.item(i) as Element
            declared += el.androidAttr("name")
        }
        assertTrue("Expected at least INTERNET permission", "android.permission.INTERNET" in declared)
        val forbidden = declared - allowedPermissions
        assertTrue("Forbidden permissions declared: $forbidden", forbidden.isEmpty())
    }

    @Test
    fun enforcesExtractNativeLibsAndDisablesAndroidBackup() {
        val root = parseManifest()
        val app = root.getElementsByTagName("application").item(0) as Element
        assertEquals("true", app.androidAttr("extractNativeLibs"))
        assertEquals("false", app.androidAttr("allowBackup"))
    }

    @Test
    fun isolatesBrowserActivityInSeparateProcessAndExportsNothingSensitive() {
        val root = parseManifest()
        val activities = root.getElementsByTagName("activity")
        var browserEl: Element? = null
        for (i in 0 until activities.length) {
            val el = activities.item(i) as Element
            if (el.androidAttr("name").endsWith("BrowserActivity")) {
                browserEl = el
            }
        }
        assertNotNull("BrowserActivity must be declared", browserEl)
        assertEquals(":browser", browserEl!!.androidAttr("process"))
        assertEquals("false", browserEl.androidAttr("exported"))
    }

    @Test
    fun declaresForegroundServiceSpecialUseNotExported() {
        val root = parseManifest()
        val services = root.getElementsByTagName("service")
        var engineEl: Element? = null
        for (i in 0 until services.length) {
            val el = services.item(i) as Element
            if (el.androidAttr("name").endsWith("SpaceEngineService")) {
                engineEl = el
            }
        }
        assertNotNull("SpaceEngineService must be declared", engineEl)
        assertEquals("specialUse", engineEl!!.androidAttr("foregroundServiceType"))
        assertEquals("false", engineEl.androidAttr("exported"))
        assertFalse(engineEl.androidAttr("exported").toBoolean())
    }
}
