plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The web player (index.html, css, js, assets, icons) lives at the repo root and is shared with the
// GitHub Pages site. Copy it into the APK at build time so both always run the same UI.
val webSrc = rootProject.projectDir.parentFile
val webOut = layout.buildDirectory.dir("generated/web")
val copyWeb by tasks.registering(Sync::class) {
    from(webSrc) {
        include("index.html", "css/**", "js/**", "assets/**", "icons/**")
    }
    into(webOut.map { it.dir("web") })
}

android {
    namespace = "com.osamu.roseplayer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.osamu.roseplayer"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "1.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }

    signingConfigs {
        // A fixed debug key kept in the repo, so each new build installs over the last one
        // (a fresh key per build would force an uninstall and lose notification access).
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    sourceSets["main"].assets.srcDir(webOut)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.media:media:1.7.0")
}
