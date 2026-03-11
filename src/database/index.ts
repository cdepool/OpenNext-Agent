import Database from "better-sqlite3";
import { config } from "../config.js";

const db = new Database(config.DB_PATH);

// Habilitar modo WAL para mejor rendimiento concurrente
db.pragma("journal_mode = WAL");

// Inicializar tablas
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL, -- 'user', 'assistant', 'system', 'tool'
    content TEXT NOT NULL,
    tool_call_id TEXT,
    tool_calls TEXT, -- JSON array of tool calls
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_state (
    user_id TEXT PRIMARY KEY,
    context TEXT, -- JSON con estado adicional si es necesario
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,      -- El hecho o dato a recordar
    tags TEXT DEFAULT '',       -- Palabras clave separadas por comas
    category TEXT DEFAULT 'general', -- personal, proyecto, preferencia, hecho, etc.
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

export interface Message {
    id?: number;
    user_id: string;
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    tool_call_id?: string;
    tool_calls?: any[];
    timestamp?: string;
}

export const database = {
    saveMessage(msg: Message) {
        const stmt = db.prepare(
            "INSERT INTO messages (user_id, role, content, tool_call_id, tool_calls) VALUES (?, ?, ?, ?, ?)"
        );
        const toolCalls = msg.tool_calls ? JSON.stringify(msg.tool_calls) : null;
        return stmt.run(msg.user_id, msg.role, msg.content, msg.tool_call_id || null, toolCalls);
    },

    getHistory(userId: string, limit = 20): Message[] {
        const stmt = db.prepare(
            "SELECT role, content, tool_call_id, tool_calls FROM messages WHERE user_id = ? ORDER BY timestamp DESC LIMIT ?"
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
    }
};
