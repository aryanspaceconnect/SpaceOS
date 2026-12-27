# SpaceOS ProGuard rules (keep Ktor, kotlinx.serialization, and JNI bridges)
-keep class dev.spaceos.computer.native.** { *; }
-keep class dev.spaceos.computer.daemon.** { *; }
-keepattributes *Annotation*, InnerClasses, Signature
