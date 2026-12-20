// Runs the official Smithy code generators against the model snapshot
// (`i6-api.smithy.json`). One subproject per generator; each language's
// `generate` step runs `smithyBuild` for its subproject and copies the output.
rootProject.name = "i6-smithy-codegen"

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories { mavenCentral() }
}

for (name in listOf("rust", "typescript", "python", "openapi")) {
    include(name)
    project(":$name").projectDir = file("codegen/$name")
}

// smithy-python's Java generator is not published to Maven Central. `tools/python/`'s
// generate step downloads its source at a pinned commit and passes the directory
// as `-PsmithyPythonCodegen=<dir>/codegen`; that included build then provides
// `software.amazon.smithy.python.codegen:core`. Other generators never load it.
providers.gradleProperty("smithyPythonCodegen").orNull?.let { includeBuild(it) }
