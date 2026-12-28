package com.example.myapplication.browser.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

internal class BrowserHistoryDatabase(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DATABASE_NAME, null, DATABASE_VERSION) {

    override fun onCreate(database: SQLiteDatabase) {
        database.execSQL(
            """
            CREATE TABLE $TABLE_NAME (
                _id INTEGER PRIMARY KEY AUTOINCREMENT,
                url TEXT NOT NULL,
                title TEXT NOT NULL,
                domain TEXT NOT NULL,
                favicon_url TEXT,
                favicon_fallback_url TEXT,
                visited_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
        database.execSQL(
            "CREATE INDEX history_visits_time_idx ON $TABLE_NAME (visited_at DESC, _id DESC)",
        )
        database.execSQL(
            "CREATE INDEX history_visits_domain_idx ON $TABLE_NAME (domain COLLATE NOCASE)",
        )
    }

    override fun onUpgrade(database: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    internal companion object {
        const val TABLE_NAME = "history_visits"

        private const val DATABASE_NAME = "jbrowser_history.db"
        private const val DATABASE_VERSION = 1
    }
}
