---
title: "Android Local Persistence: Room Database and Preferences DataStore"
---

# Android Local Persistence: Room Database and Preferences DataStore

Before talking to a remote backend, Android developers should master modern local persistence: **Room Database** for structured data and offline caching (such as local todos) and **Preferences DataStore** as the asynchronous Coroutines/Flow replacement for `SharedPreferences`.

## Setting Up Room (KSP) and DataStore

In `app/build.gradle.kts`, enable the KSP (Kotlin Symbol Processing) plugin and add dependencies:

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

## Entity, DAO, and Database with Room

Room validates your SQL queries at **compile time**, catching table or column typos before you ever run the app.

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

Because `observeAll()` returns `Flow<List<TodoEntity>>`, your Compose UI automatically updates whenever rows are inserted, modified, or deleted.

## Saving Key-Value Settings with Preferences DataStore

For lightweight key-value preferences (such as dark mode or last active filter), use `Preferences DataStore`:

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

## Official Documentation

- [Save Data in a Local Database Using Room](https://developer.android.com/training/data-storage/room)
- [Preferences DataStore Documentation](https://developer.android.com/topic/libraries/architecture/datastore)
- [Migrate from kapt to KSP](https://developer.android.com/build/migrate-to-ksp)

## Challenges

### Challenge 1: Add a Search Query to `TodoDao`

Add `search(query: String): Flow<List<TodoEntity>>` to `TodoDao` matching either `title` or `description`.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Why Pair Room with Kotlin `Flow`?

Explain the advantage of returning `Flow<List<TodoEntity>>` from a DAO instead of `suspend fun getAll(): List<TodoEntity>`.

<details>
<summary>Show solution</summary>

With `Flow`, Room emits fresh lists automatically whenever the underlying table changes, keeping ViewModels and Compose screens in sync without manually re-calling `loadTodos()` after every CRUD operation.

</details>

## Summary

- Room offers compile-time verified SQLite queries and reactive `Flow` streams.
- Preferences DataStore stores key-value settings asynchronously off the main thread.
- Both form a solid foundation for offline caching alongside remote APIs.

Next: [Debugging, Compose UI Testing, and Android Release Builds (APK & AAB)](/en/blog/compose-dasar-08-testing-debugging-release).
