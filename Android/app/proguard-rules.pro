# Keep Kotlinx Serialization models for theCineMontage API
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.thecinemontage.android.models.**$$serializer { *; }
-keepclassmembers class com.thecinemontage.android.models.** {
    *** Companion;
}
-keepclasseswithmembers class com.thecinemontage.android.models.** {
    kotlinx.serialization.KSerializer serializer(...);
}
