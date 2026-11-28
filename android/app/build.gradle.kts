plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.coffe.worker"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.coffe.worker"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "API_BASE_URL", "\"https://coffe-operations-core.hassounn-gh.workers.dev\"")
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin {
        compilerOptions {
            jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
        }
    }
}

dependencies {
    implementation("net.zetetic:sqlcipher-android:4.20.0")
    // SQLCipher's SQLiteDatabase implements this type; the POM only exposes it at runtime.
    implementation("androidx.sqlite:sqlite:2.7.0")
}
