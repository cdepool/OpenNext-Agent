import Database from "better-sqlite3";
import { config } from "../config.js";
import { Tool } from "./index.js";

// Conexión a la misma DB que usa el módulo de mensajes
const db = new Database(config.DB_PATH);

// ──────────────────────────────────────────────
//  Helpers internos
// ──────────────────────────────────────────────
function escapeQuery(q: string) {
    return q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ──────────────────────────────────────────────
//  Herramientas de Memoria Persistente
// ──────────────────────────────────────────────
export const memoryTools: Record<string, Tool> = {

    // ── GUARDAR MEMORIA ──────────────────────
    save_memory: {
        definition: {
            type: "function",
            function: {
                name: "save_memory",
                description: "Guarda un hecho, preferencia o contexto importante en la memoria persistente del usuario. Úsala cuando el usuario comparta algo relevante que deba recordarse en futuras conversaciones (nombre de proyectos, preferencias, datos personales, decisiones técnicas, etc.).",
                parameters: {
                    type: "object",
                    properties: {
                        content: {
                            type: "string",
                            description: "El dato o hecho a recordar. Escríbelo como una oración clara y completa."
                        },
                        tags: {
                            type: "string",
                            description: "Palabras clave separadas por comas para facilitar la búsqueda (ej: 'proyecto, vercel, frontend')."
                        },
                        category: {
                            type: "string",
                            enum: ["personal", "proyecto", "preferencia", "tecnico", "tarea", "general"],
                            description: "Categoría de la memoria."
                        }
                    },
                    required: ["content"]
                }
            }
        },
        execute: async (args: { content: string; tags?: string; category?: string; user_id?: string }) => {
            try {
                const userId = args.user_id || "default";
                const stmt = db.prepare(
                    "INSERT INTO memories (user_id, content, tags, category) VALUES (?, ?, ?, ?)"
                );
                const result = stmt.run(
                    userId,
                    args.content,
                    args.tags || "",
                    args.category || "general"
                );
                return `✅ Memoria guardada con ID #${result.lastInsertRowid}:\n"${args.content}"`;
            } catch (e: any) {
                return `Error al guardar memoria: ${e.message}`;
            }
        }
    },

    // ── BUSCAR EN MEMORIAS ────────────────────
    search_memory: {
        definition: {
            type: "function",
            function: {
                name: "search_memory",
                description: "Busca en la memoria persistente del usuario por palabras clave o categoría. Úsala cuando necesites recordar algo que el usuario mencionó antes.",
                parameters: {
                    type: "object",
                    properties: {
                        query: {
                            type: "string",
                            description: "Término a buscar en el contenido y tags de las memorias."
                        },
                        category: {
                            type: "string",
                            enum: ["personal", "proyecto", "preferencia", "tecnico", "tarea", "general"],
                            description: "Filtrar por categoría (opcional)."
                        }
                    },
                    required: ["query"]
                }
            }
        },
        execute: async (args: { query: string; category?: string; user_id?: string }) => {
            try {
                const userId = args.user_id || "default";
                const searchTerm = `%${args.query}%`;

                let stmt;
                let rows: any[];

                if (args.category) {
                    stmt = db.prepare(
                        `SELECT id, content, tags, category, created_at FROM memories
                         WHERE user_id = ? AND category = ?
                           AND (content LIKE ? OR tags LIKE ?)
                         ORDER BY created_at DESC LIMIT 10`
                    );
                    rows = stmt.all(userId, args.category, searchTerm, searchTerm) as any[];
                } else {
                    stmt = db.prepare(
                        `SELECT id, content, tags, category, created_at FROM memories
                         WHERE user_id = ? AND (content LIKE ? OR tags LIKE ?)
                         ORDER BY created_at DESC LIMIT 10`
                    );
                    rows = stmt.all(userId, searchTerm, searchTerm) as any[];
                }

                if (!rows || rows.length === 0) {
                    return `No se encontraron memorias para: "${args.query}"`;
                }

                let output = `🧠 **Memorias encontradas (${rows.length}) para "${args.query}":**\n\n`;
                output += rows.map((r: any) =>
                    `📌 #${r.id} [${r.category}] ${r.content}\n   🏷️ Tags: ${r.tags || "ninguno"} · 📅 ${r.created_at}`
                ).join("\n\n");

                return output;
            } catch (e: any) {
                return `Error al buscar memorias: ${e.message}`;
            }
        }
    },

    // ── LISTAR MEMORIAS ───────────────────────
    list_memories: {
        definition: {
            type: "function",
            function: {
                name: "list_memories",
                description: "Lista todas las memorias guardadas del usuario, opcionalmente filtradas por categoría.",
                parameters: {
                    type: "object",
                    properties: {
                        category: {
                            type: "string",
                            enum: ["personal", "proyecto", "preferencia", "tecnico", "tarea", "general"],
                            description: "Filtrar por categoría (opcional). Si no se especifica, lista todas."
                        },
                        limit: {
                            type: "number",
                            description: "Máximo de memorias a mostrar (default: 20)."
                        }
                    }
                }
            }
        },
        execute: async (args: { category?: string; limit?: number; user_id?: string }) => {
            try {
                const userId = args.user_id || "default";
                const limit = args.limit || 20;

                let rows: any[];
                if (args.category) {
                    const stmt = db.prepare(
                        `SELECT id, content, tags, category, created_at FROM memories
                         WHERE user_id = ? AND category = ?
                         ORDER BY created_at DESC LIMIT ?`
                    );
                    rows = stmt.all(userId, args.category, limit) as any[];
                } else {
                    const stmt = db.prepare(
                        `SELECT id, content, tags, category, created_at FROM memories
                         WHERE user_id = ?
                         ORDER BY created_at DESC LIMIT ?`
                    );
                    rows = stmt.all(userId, limit) as any[];
                }

                if (!rows || rows.length === 0) {
                    return "No hay memorias guardadas aún.";
                }

                let output = `🧠 **Memorias guardadas (${rows.length}):**\n\n`;
                const byCategory: Record<string, any[]> = {};
                rows.forEach((r: any) => {
                    if (!byCategory[r.category]) byCategory[r.category] = [];
                    byCategory[r.category].push(r);
                });

                for (const [cat, mems] of Object.entries(byCategory)) {
                    output += `**[${cat.toUpperCase()}]**\n`;
                    output += mems.map((r: any) =>
                        `  #${r.id} — ${r.content}`
                    ).join("\n");
                    output += "\n\n";
                }

                return output;
            } catch (e: any) {
                return `Error al listar memorias: ${e.message}`;
            }
        }
    },

    // ── ELIMINAR MEMORIA ──────────────────────
    delete_memory: {
        definition: {
            type: "function",
            function: {
                name: "delete_memory",
                description: "Elimina una memoria específica por su ID.",
                parameters: {
                    type: "object",
                    properties: {
                        id: {
                            type: "number",
                            description: "ID de la memoria a eliminar (se obtiene con list_memories o search_memory)."
                        }
                    },
                    required: ["id"]
                }
            }
        },
        execute: async (args: { id: number; user_id?: string }) => {
            try {
                const userId = args.user_id || "default";
                const stmt = db.prepare("DELETE FROM memories WHERE id = ? AND user_id = ?");
                const result = stmt.run(args.id, userId);
                if (result.changes === 0) {
                    return `No se encontró la memoria #${args.id}.`;
                }
                return `🗑️ Memoria #${args.id} eliminada correctamente.`;
            } catch (e: any) {
                return `Error al eliminar memoria: ${e.message}`;
            }
        }
    }
};

// ──────────────────────────────────────────────
//  Helper para leer memorias desde el agent loop
//  (inyecta contexto relevante en el system prompt)
// ──────────────────────────────────────────────
export function getRecentMemories(userId: string, limit = 10): string {
    try {
        const stmt = db.prepare(
            `SELECT content, category FROM memories
             WHERE user_id = ?
             ORDER BY created_at DESC LIMIT ?`
        );
        const rows = stmt.all(userId, limit) as any[];
        if (!rows || rows.length === 0) return "";

        const items = rows.map((r: any) => `- [${r.category}] ${r.content}`).join("\n");
        return `\nCONTEXTO DE MEMORIA LARGO PLAZO DEL USUARIO:\n${items}\n`;
    } catch {
        return "";
    }
}
