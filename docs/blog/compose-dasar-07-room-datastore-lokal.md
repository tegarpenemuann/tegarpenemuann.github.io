---
title: "Penyimpanan Lokal Android: Room Database dan Preferences DataStore"
---

# Penyimpanan Lokal Android: Room Database dan Preferences DataStore

Sebelum terhubung ke server backend, developer Android wajib menguasai penyimpanan data lokal modern: **Room Database** untuk data terstruktur/offline cache (seperti daftar Todo lokal) dan **Preferences DataStore** sebagai pengganti asinkron `SharedPreferences` berbasis Kotlin Coroutines dan Flow.

## Setup Dependency Room (KSP) dan DataStore

Di `app/build.gradle.kts`, aktifkan plugin KSP (Kotlin Symbol Processing) dan tambahkan dependency berikut:

```kotlin
plugins {
    id("com.google.devtools.ksp") version "2.0.21-1.0.27"
}

dependencies {
    val roomVersion = "2.6.1"
    implementation("androidx.room:room-runtime:$roomVersion")
    implementation("androidx.room:room-ktx:$roomVersion")
    ksp("androidx.room:room-compiler:$roomVersion")

    implementation("androidx.datastore:datastore-preferences:1.1.1")
}
```

## Entity, DAO, dan Database dengan Room

Room memeriksa query SQL kamu saat **compile time** sehingga typo nama tabel atau kolom langsung ketahuan sebelum aplikasi dijalankan.

`data/local/TodoEntity.kt`:

```kotlin
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "todos")
data class TodoEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0L,
    val title: String,
    val description: String = "",
    val completed: Boolean = false
)
```

`data/local/TodoDao.kt`:

```kotlin
import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface TodoDao {
    @Query("SELECT * FROM todos ORDER BY id DESC")
    fun observeAll(): Flow<List<TodoEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(todo: TodoEntity)

    @Update
    suspend fun update(todo: TodoEntity)

    @Delete
    suspend fun delete(todo: TodoEntity)
}
```

`data/local/AppDatabase.kt`:

```kotlin
import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(entities = [TodoEntity::class], version = 1, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {
    abstract fun todoDao(): TodoDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "todo_compose.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
```

Karena `observeAll()` mengembalikan `Flow<List<TodoEntity>>`, UI Jetpack Compose otomatis ter-update setiap kali ada `insert`, `update`, atau `delete` di tabel `todos`!

## Menyimpan Pengaturan dengan Preferences DataStore

Untuk data ringan key-value (seperti preferensi tema gelap atau filter terakhir), gunakan `Preferences DataStore`:

```kotlin
import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.settingsStore by preferencesDataStore(name = "app_settings")

class SettingsRepository(private val context: Context) {
    private val darkModeKey = booleanPreferencesKey("dark_mode")

    val isDarkMode: Flow<Boolean> = context.settingsStore.data.map { prefs ->
        prefs[darkModeKey] ?: false
    }

    suspend fun setDarkMode(enabled: Boolean) {
        context.settingsStore.edit { prefs ->
            prefs[darkModeKey] = enabled
        }
    }
}
```

## Referensi Dokumentasi Resmi

- [Save Data in a Local Database Using Room](https://developer.android.com/training/data-storage/room)
- [Preferences DataStore Documentation](https://developer.android.com/topic/libraries/architecture/datastore)
- [Migrate from kapt to KSP](https://developer.android.com/build/migrate-to-ksp)

## Challenge

### Challenge 1: Tambah Query Pencarian di `TodoDao`

Tambahkan method `search(query: String): Flow<List<TodoEntity>>` di `TodoDao` yang mencari kecocokan di kolom `title` atau `description`.

<details>
<summary>Lihat solusi</summary>

```kotlin
@Query(
    """
    SELECT * FROM todos
    WHERE title LIKE '%' || :query || '%'
       OR description LIKE '%' || :query || '%'
    ORDER BY id DESC
    """
)
fun search(query: String): Flow<List<TodoEntity>>
```

</details>

### Challenge 2: Kenapa Room Cocok Digabung dengan Kotlin `Flow`?

Jelaskan keuntungan mengembalikan `Flow<List<TodoEntity>>` dari DAO dibanding `suspend fun getAll(): List<TodoEntity>`.

<details>
<summary>Lihat solusi</summary>

Dengan `Flow`, Room secara otomatis mengirim ulang daftar terbaru setiap kali tabel berubah, sehingga ViewModel dan Compose UI tetap sinkron tanpa harus memanggil ulang `loadTodos()` secara manual di setiap operasi CRUD.

</details>

## Ringkasan

- Room menyediakan lapisan abstraksi SQLite yang type-safe, terverifikasi saat compile time, dan reaktif dengan `Flow`.
- Preferences DataStore menyimpan data key-value secara asinkron tanpa memblokir main thread.
- Kedua mekanisme ini juga sangat berguna sebagai pondasi caching offline di samping API backend.

Lanjut ke [Debugging, Compose UI Testing, dan Build Release Android (APK & AAB)](/blog/compose-dasar-08-testing-debugging-release).
