// smithy-python's build requires exactly a Java 17 toolchain. This init script
// lets Gradle download one (foojay) for every build in the composite, including
// the included smithy-python build that this repository does not own.
initscript {
    repositories { gradlePluginPortal() }
    dependencies { classpath("org.gradle.toolchains:foojay-resolver:1.0.0") }
}

beforeSettings {
    apply<org.gradle.toolchains.foojay.FoojayToolchainsConventionPlugin>()
}
