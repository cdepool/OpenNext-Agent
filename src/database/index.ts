import Database from "better-sqlite3";
import { config } from "../config.js";

const db = new Database(config.DB_PATH);

// Habilitar modo WAL para mejor rendimiento concurrente
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL"); // Más rápido, suficientemente seguro con WAL
db.pragma("cache_size = -64000"); // 64MB de caché en memoria
db.pragma("temp_store = memory"); // Tablas temporales en RAM

// Inicializar esquema completo
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_call_id TEXT,
    tool_calls TEXT,
    tool_name TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_state (
    user_id TEXT PRIMARY KEY,
    context TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT DEFAULT '',
    category TEXT DEFAULT 'general',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Índices para rendimiento
  CREATE INDEX IF NOT EXISTS idx_messages_user_ts ON messages(user_id, timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_memories_user_cat ON memories(user_id, category);
`);

// Migraciones seguras (no rompen si ya existe la columna)
const migrations = [
    `ALTER TABLE memories ADD COLUMN importance INTEGER DEFAULT 5`,
    `ALTER TABLE messages ADD COLUMN tool_name TEXT`,
    `ALTER TABLE messages ADD COLUMN tool_calls TEXT`,
    `ALTER TABLE messages ADD COLUMN tool_call_id TEXT`,
    `CREATE INDEX IF NOT EXISTS idx_messages_user_ts ON messages(user_id, timestamp DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_memories_user_cat ON memories(user_id, category)`,
];

for (const migration of migrations) {
    try { db.exec(migration); } catch { /* columna o índice ya existe */ }
}

export interface Message {
    id?: number;
    user_id: string;
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    tool_call_id?: string;
    tool_calls?: any[];
    tool_name?: string;
    timestamp?: string;
}

export const database = {
    saveMessage(msg: Message) {
        const stmt = db.prepare(
            "INSERT INTO messages (user_id, role, content, tool_call_id, tool_calls, tool_name) VALUES (?, ?, ?, ?, ?, ?)"
        );
        const toolCalls = msg.tool_calls ? JSON.stringify(msg.tool_calls) : null;
        return stmt.run(msg.user_id, msg.role, msg.content, msg.tool_call_id || null, toolCalls, (msg as any).name || null);
    },

    getHistory(userId: string, limit = 30): Message[] {
        const stmt = db.prepare(
            `SELECT role, content, tool_call_id, tool_calls, tool_name as name
             FROM messages
             WHERE user_id = ?
             ORDER BY timestamp DESC
             LIMIT ?`
        );
        const rows = stmt.all(userId, limit) as any[];
        return rows.reverse().map(r => ({
            ...r,
            tool_calls: r.tool_calls ? JSON.parse(r.tool_calls) : undefined
        }));
    },

    clearHistory(userId: string) {
        const stmt = db.prepare("DELETE FROM messages WHERE user_id = ?");
        return stmt.run(userId);
    },

    // Obtener estadísticas del usuario
    getUserStats(userId: string) {
        const messages = db.prepare("SELECT COUNT(*) as count FROM messages WHERE user_id = ?").get(userId) as any;
        const memories = db.prepare("SELECT COUNT(*) as count FROM memories WHERE user_id = ?").get(userId) as any;
        const firstMsg = db.prepare("SELECT timestamp FROM messages WHERE user_id = ? ORDER BY timestamp ASC LIMIT 1").get(userId) as any;
        return {
            messageCount: messages?.count || 0,
            memoryCount: memories?.count || 0,
            memberSince: firstMsg?.timestamp || null,
        };
    }
};
