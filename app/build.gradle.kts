plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

dependencies { implementation("androidx.biometric:biometric:1.1.0") }
val uploadStoreFile = providers.environmentVariable("MISUELDO_UPLOAD_STORE_FILE").orNull
val uploadStorePassword = providers.environmentVariable("MISUELDO_UPLOAD_STORE_PASSWORD").orNull
val uploadKeyAlias = providers.environmentVariable("MISUELDO_UPLOAD_KEY_ALIAS").orNull
val uploadKeyPassword = providers.environmentVariable("MISUELDO_UPLOAD_KEY_PASSWORD").orNull
val hasUploadSigning = listOf(uploadStoreFile, uploadStorePassword, uploadKeyAlias, uploadKeyPassword)
    .all { !it.isNullOrBlank() }

if (providers.gradleProperty("requireUploadSigning").orNull == "true" && !hasUploadSigning) {
    throw GradleException("Signed release requested, but upload-key environment variables are incomplete.")
}

android {
    namespace = "com.isaias.misueldo"
    compileSdk = 36
    defaultConfig { applicationId = "com.isaias.misueldo"; minSdk = 26; targetSdk = 36; versionCode = 1; versionName = "1.0"; manifestPlaceholders["appLabel"] = "PrimordiasFinanc" }
    signingConfigs {
        create("release") {
            if (hasUploadSigning) {
                storeFile = file(uploadStoreFile!!)
                storeType = "PKCS12"
                storePassword = uploadStorePassword
                keyAlias = uploadKeyAlias
                keyPassword = uploadKeyPassword
            }
        }
    }
    buildTypes {
        getByName("debug") {
            // La versión de prueba se instala en paralelo y nunca exige borrar los datos del paquete estable.
            applicationIdSuffix = ".qa"
            versionNameSuffix = "-qa"
            manifestPlaceholders["appLabel"] = "PrimordiasFinanc QA"
        }
        getByName("release") {
            isMinifyEnabled = false
            if (hasUploadSigning) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
