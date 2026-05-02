import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import path from 'path';

let db: Database | null = null;

/**
 * Initializes the SQLite database and creates the notifications table.
 * Implements the schema designed in Stage 2.
 */
export async function getDatabase() {
    if (db) return db;

    db = await open({
        filename: path.join(__dirname, 'notifications.db'),
        driver: sqlite3.Database
    });

    console.log('[DB] SQLite Database Initialized');

    // Create table based on Stage 2 Design
    await db.exec(`
        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            message TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            is_read INTEGER DEFAULT 0
        )
    `);

    // Stage 3: Adding the Composite Index for optimization
    // This makes queries like "Get unread notifications ordered by time" extremely fast.
    await db.exec(`
        CREATE INDEX IF NOT EXISTS idx_notifications_read_time 
        ON notifications (is_read, timestamp DESC)
    `);

    return db;
}

/**
 * Saves a list of notifications to the database.
 */
export async function saveNotifications(notifications: any[]) {
    const database = await getDatabase();
    const stmt = await database.prepare(
        'INSERT OR IGNORE INTO notifications (id, type, message, timestamp) VALUES (?, ?, ?, ?)'
    );

    for (const n of notifications) {
        await stmt.run(n.id || n.ID, n.type || n.Type, n.message || n.Message, n.timestamp || n.Timestamp);
    }

    await stmt.finalize();
    console.log(`[DB] Saved ${notifications.length} notifications to SQLite`);
}
