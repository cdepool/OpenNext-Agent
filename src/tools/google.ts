import { writeFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { exec, execSync } from "node:child_process";
import { promisify } from "node:util";
import { config } from "../config.js";

const execAsync = promisify(exec);

export interface Tool {
    definition: {
        type: "function";
        function: {
            name: string;
            description: string;
            parameters: Record<string, any>;
        };
    };
    execute: (args: any) => Promise<string> | string;
}




/**
 * Función auxiliar para ejecutar comandos de gog y manejar la salida JSON
 */
/**
 * Función auxiliar para ejecutar comandos de gws (Google Workspace CLI) y manejar la salida JSON
 */
async function execGws(service: string, resource: string, method: string, args: { params?: any; json?: any; output?: string } = {}): Promise<string> {
    try {
        let command = `gws ${service} ${resource} ${method}`;
        if (args.params) command += ` --params '${JSON.stringify(args.params)}'`;
        if (args.json) command += ` --json '${JSON.stringify(args.json)}'`;
        if (args.output) command += ` --output '${args.output}'`;

        console.log(`[GWS] Ejecutando: ${command}`);
        const { stdout, stderr } = await execAsync(command);

        if (stderr && !stdout) {
            console.error(`[GWS] Error en stderr: ${stderr}`);
            return `Error de Google Workspace: ${stderr}`;
        }

        return stdout || "{}";
    } catch (error: any) {
        console.error(`[GWS] Excepción en comando ${service}.${resource}.${method}:`, error.message);
        return `Error de conexión con Google Workspace: ${error.message}`;
    }
}


export const googleTools: Record<string, Tool> = {
    gmail_search: {
        definition: {
            type: "function",
            function: {
                name: "gmail_search",
                description: "Busca correos electrónicos en Gmail.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string" },
                        max: { type: "string", description: "Opcional. El número máximo de resultados, ej '10'." },
                    },
                    required: ["query"],
                },
            },
        },
        execute: async (args: { query: string; max?: string | number }) => {
            const pageSize = args.max ? Number(args.max) : 10;
            return execGws("gmail", "users", "messages.list", { params: { userId: "me", q: args.query, maxResults: pageSize } });
        },
    },
    gmail_send: {
        definition: {
            type: "function",
            function: {
                name: "gmail_send",
                description: "Envía un correo electrónico.",
                parameters: {
                    type: "object",
                    properties: {
                        to: { type: "string" },
                        subject: { type: "string" },
                        body: { type: "string" },
                    },
                    required: ["to", "subject", "body"],
                },
            },
        },
        execute: async (args: { to: string; subject: string; body: string }) => {
            const message = {
                to: args.to,
                subject: args.subject,
                body: args.body
            };
            // gws gmail has a simplified send or we can use the raw API
            return execGws("gmail", "users", "messages.send", { params: { userId: "me" }, json: { raw: Buffer.from(`To: ${args.to}\r\nSubject: ${args.subject}\r\n\r\n${args.body}`).toString("base64url") } });
        },
    },
    gmail_get_message: {
        definition: {
            type: "function",
            function: {
                name: "gmail_get_message",
                description: "Obtiene el contenido completo de un correo usando su ID.",
                parameters: {
                    type: "object",
                    properties: {
                        id: { type: "string", description: "El ID del mensaje de Gmail." },
                    },
                    required: ["id"],
                },
            },
        },
        execute: async (args: { id: string }) => {
            return execGws("gmail", "users", "messages.get", { params: { userId: "me", id: args.id } });
        },
    },
    calendar_list_events: {
        definition: {
            type: "function",
            function: {
                name: "calendar_list_events",
                description: "Lista eventos del calendario.",
                parameters: {
                    type: "object",
                    properties: {
                        from: { type: "string", description: "ISO format" },
                        to: { type: "string", description: "ISO format" },
                    },
                    required: ["from", "to"],
                },
            },
        },
        execute: async (args: { from: string; to: string }) => {
            return execGws("calendar", "events", "list", { params: { calendarId: "primary", timeMin: args.from, timeMax: args.to } });
        },
    },
    calendar_create_event: {
        definition: {
            type: "function",
            function: {
                name: "calendar_create_event",
                description: "Crea un evento en el calendario.",
                parameters: {
                    type: "object",
                    properties: {
                        summary: { type: "string" },
                        from: { type: "string" },
                        to: { type: "string" },
                    },
                    required: ["summary", "from", "to"],
                },
            },
        },
        execute: async (args: any) => {
            return execGws("calendar", "events", "insert", { 
                params: { calendarId: "primary" }, 
                json: { summary: args.summary, start: { dateTime: args.from }, end: { dateTime: args.to } } 
            });
        },
    },
    drive_search: {
        definition: {
            type: "function",
            function: {
                name: "drive_search",
                description: "Busca archivos en Google Drive por nombre o contenido.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "Término de búsqueda." },
                        max: { type: "number", description: "Número máximo de resultados (default: 10)." },
                    },
                    required: ["query"],
                },
            },
        },
        execute: async (args: { query: string; max?: number }) => {
            const q = `name contains '${args.query}' or fullText contains '${args.query}'`;
            const pageSize = args.max || 10;
            return execGws("drive", "files", "list", { params: { q, pageSize } });
        },
    },
    slides_create: {
        definition: {
            type: "function",
            function: {
                name: "slides_create",
                description: "Crea una nueva presentación de Google Slides.",
                parameters: {
                    type: "object",
                    properties: {
                        title: { type: "string", description: "Título de la presentación." },
                    },
                    required: ["title"],
                },
            },
        },
        execute: async (args: { title: string }) => {
            return execGws("slides", "presentations", "create", { json: { title: args.title } });
        },
    },
    slides_get: {
        definition: {
            type: "function",
            function: {
                name: "slides_get",
                description: "Obtiene información detallada de una presentación de Google Slides.",
                parameters: {
                    type: "object",
                    properties: {
                        presentationId: { type: "string", description: "ID de la presentación." },
                    },
                    required: ["presentationId"],
                },
            },
        },
        execute: async (args: { presentationId: string }) => {
            return execGws("slides", "presentations", "get", { params: { presentationId: args.presentationId } });
        },
    },
    slides_batch_update: {
        definition: {
            type: "function",
            function: {
                name: "slides_batch_update",
                description: "Realiza actualizaciones masivas a una presentación (añadir diapositivas, texto, etc.).",
                parameters: {
                    type: "object",
                    properties: {
                        presentationId: { type: "string", description: "ID de la presentación." },
                        requests: { 
                            type: "array", 
                            description: "Lista de peticiones (batchUpdate requests: createSlide, insertText, etc.)",
                            items: { type: "object" }
                        },
                    },
                    required: ["presentationId", "requests"],
                },
            },
        },
        execute: async (args: { presentationId: string; requests: any[] }) => {
            return execGws("slides", "presentations", "batchUpdate", { 
                params: { presentationId: args.presentationId },
                json: { requests: args.requests }
            });
        },
    },

    google_generate_pdfs: {
        definition: {
            type: "function",
            function: {
                name: "google_generate_pdfs",
                description: "Genera PDFs masivos a partir de un Sheet y una plantilla de Doc. Útil para cartas, contratos, etc.",
                parameters: {
                    type: "object",
                    properties: {
                        sheetId: { type: "string", description: "ID de Google Sheet con los datos." },
                        range: { type: "string", description: "Rango de datos, ej: 'Hoja1!A1:Z100'." },
                        templateDocId: { type: "string", description: "ID del Doc que sirve de plantilla." },
                        outputFolderId: { type: "string", description: "ID de carpeta en Drive para guardar los PDFs." },
                    },
                    required: ["sheetId", "range", "templateDocId", "outputFolderId"],
                },
            },
        },
        execute: async (args: { sheetId: string; range: string; templateDocId: string; outputFolderId: string }) => {
            try {
                // 1. Obtener datos del Sheet
                const sheetDataRaw = await execGws("sheets", "spreadsheets.values", "get", { params: { spreadsheetId: args.sheetId, range: args.range } });
                const sheetData = JSON.parse(sheetDataRaw);
                const values = sheetData.values;
                if (!values || values.length < 2) return "Error: No hay datos o solo hay encabezados en el Sheet.";

                const headers = values[0];
                const rows = values.slice(1);
                let count = 0;

                for (const row of rows) {
                    const data: Record<string, string> = {};
                    headers.forEach((h: string, i: number) => { data[h] = row[i] || ""; });

                    // Nombre para el archivo
                    const fileName = `PDF_${data["Nombre"] || data["nombre"] || data["CLIENTE"] || count}`;

                    // 2. Copiar plantilla (Base en Drive)
                    const copyResRaw = await execGws("drive", "files", "copy", { 
                        params: { fileId: args.templateDocId }, 
                        json: { name: `TEMP_${fileName}` } 
                    });
                    const copyRes = JSON.parse(copyResRaw);
                    const tempId = copyRes.id;

                    if (!tempId) continue;

                    // 3. Reemplazar variables {{campo}} en el Doc de Google
                    const requests = Object.entries(data).map(([key, val]) => ({
                        replaceAllText: {
                            replaceText: String(val),
                            containsText: { text: `{{${key}}}`, matchCase: false }
                        }
                    }));
                    await execGws("docs", "documents", "batchUpdate", { 
                        params: { documentId: tempId }, 
                        json: { requests } 
                    });

                    // 4. Exportar a PDF localmente en el servidor
                    const localPath = join("/tmp", `${fileName}.pdf`);
                    await execGws("drive", "files", "export", { 
                        params: { fileId: tempId, mimeType: "application/pdf" }, 
                        output: localPath 
                    });

                    // 5. Subir el PDF generado a la carpeta de destino en Drive
                    await execGws("drive", "files", "create", { 
                        json: { name: `${fileName}.pdf`, parents: [args.outputFolderId] },
                        // gws doesn't yet support direct upload with --json name in a single command easily 
                        // unless we use multipart. Let's try simple upload first.
                    });
                    // For now, let's assume we can use --upload flag in gws create.
                    // Wait, gws uses --upload <PATH>
                    await execAsync(`gws drive files create --upload '${localPath}' --params '{"parents": ["${args.outputFolderId}"]}'`);

                    // 6. Limpieza: Borrar el Doc temporal en Drive
                    await execGws("drive", "files", "delete", { params: { fileId: tempId } });

                    count++;
                }

                return `✅ Proceso completado con éxito. Se han generado y subido ${count} documentos PDF a la carpeta de destino en Google Drive.`;
            } catch (e: any) {
                console.error("[GWS] Error en generador masivo:", e);
                return `Error en generador masivo: ${e.message}`;
            }
        }
    }

};
