import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing comes from keystore.properties (not in git) or from CI environment variables.
val ks = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun secret(k: String, env: String): String? = ks.getProperty(k) ?: System.getenv(env)

android {
    namespace = "dev.sirovael.sovrn"
    compileSdk = 34
    defaultConfig {
        applicationId = "dev.sirovael.sovrn"
        minSdk = 26
        targetSdk = 34
        versionCode = 10
        versionName = "1.6.0"
    }
    signingConfigs {
        create("release") {
            val path = secret("storeFile", "SOVRN_KEYSTORE")
            if (path != null) {
                storeFile = file(path)
                storePassword = secret("storePassword", "SOVRN_KEYSTORE_PASSWORD")
                keyAlias = secret("keyAlias", "SOVRN_KEY_ALIAS")
                keyPassword = secret("keyPassword", "SOVRN_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" } // test builds install next to the real app
        release {
            isMinifyEnabled = false
            signingConfig = if (secret("storeFile", "SOVRN_KEYSTORE") != null) signingConfigs.getByName("release")
                            else signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    packaging { resources { excludes += setOf("META-INF/*.md", "META-INF/LICENSE*", "META-INF/NOTICE*", "META-INF/versions/9/OSGI-INF/MANIFEST.MF") } }
}

dependencies {
    // YouTube stream extraction (handles YouTube's signature and n-parameter challenges)
    implementation("com.github.TeamNewPipe:NewPipeExtractor:v0.27.2")
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs_nio:2.1.5")
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
android { testOptions { unitTests.isReturnDefaultValues = true } }
