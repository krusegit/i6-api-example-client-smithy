plugins {
    `java-library`
    alias(libs.plugins.smithy.base)
}

dependencies {
    smithyCli(libs.smithy.cli)
    smithyBuild(libs.smithy.aws.traits)
    smithyBuild(libs.smithy.typescript.codegen)
    smithyBuild(libs.smithy.aws.typescript.codegen)
}

smithy {
    // The model is a JSON AST snapshot; never reformat anything.
    format = false
}

dependencyLocking {
    lockAllConfigurations()
}

// smithy-build.json lists the snapshot under "sources", which the Smithy Gradle plugin does not
// track as a task input: without this, smithyBuild stays UP-TO-DATE after fetch-model replaces
// the model and the stale generated clients are copied.
tasks.named("smithyBuild") {
    inputs.file(rootProject.file("i6-api.smithy.json"))
        .withPropertyName("modelSnapshot")
        .withPathSensitivity(PathSensitivity.NONE)
}
