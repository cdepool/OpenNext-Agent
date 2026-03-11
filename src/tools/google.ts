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

let isGogInitialized = false;

/**
 * Prepara el entorno para gog, restaurando la sesión si es necesario
 */
function setupGogEnv() {
    if (isGogInitialized) return;

    const configDir = join(homedir(), ".config", "gogcli");
    const credentialsPath = join(configDir, "credentials.json");

    if (!existsSync(configDir)) mkdirSync(configDir, { recursive: true });

    // 1. Cargar credenciales locales si existen en la carpeta gog_data del proyecto
    const localCredsPath = join(process.cwd(), "src", "gog_data", "credentials.json");
    if (existsSync(localCredsPath)) {
        console.log(`[GOG] Configurando credenciales desde gog_data...`);
        writeFileSync(credentialsPath, readFileSync(localCredsPath, "utf8"));
    } else if (config.GOG_CLIENT_SECRET_JSON) {
        writeFileSync(credentialsPath, config.GOG_CLIENT_SECRET_JSON);
    }

    if (config.GOG_ACCOUNT) {
        process.env.GOG_ACCOUNT = config.GOG_ACCOUNT;
    }

    // 2. Establecer keyring como archivo para Railway
    process.env.GOG_KEYRING_PASSWORD = "opennext_default_key";
    try {
        execSync(`gog auth keyring file --json`, { stdio: "ignore", env: process.env });
    } catch { }

    // 3. Importar el token desde gog_data si existe
    const localTokenPath = join(process.cwd(), "src", "gog_data", "token.json");
    if (existsSync(localTokenPath)) {
        try {
            console.log("[GOG] Importando token de sesión...");
            execSync(`gog auth tokens import "${localTokenPath}"`, { stdio: "ignore", env: process.env });
        } catch (e: any) {
            console.error("[GOG] Fallo al importar token:", e.message);
        }
    }

    isGogInitialized = true;
}


/**
 * Función auxiliar para ejecutar comandos de gog y manejar la salida JSON
 */
async function execGog(command: string): Promise<string> {
    setupGogEnv();
    try {
        // Aseguramos que la cuenta se use de forma obligatoria
        const account = config.GOG_ACCOUNT?.trim() || "ceocanalnext@gmail.com";
        const accountArg = `--account ${account}`;

        // Limpiamos el comando de espacios extra
        const fullCommand = `gog ${accountArg} ${command} --json`.replace(/\s+/g, ' ').trim();

        console.log(`[GOG] Ejecutando: ${fullCommand}`);
        const { stdout, stderr } = await execAsync(fullCommand);

        if (stderr && !stdout) {
            console.error(`[GOG] Error en stderr: ${stderr}`);
            // Si el error dice que falta la cuenta, es crítico
            if (stderr.includes("missing --account")) {
                return "Error técnico: La cuenta de Google no está configurada correctamente en el servidor.";
            }
            return `Error de Google: ${stderr}`;
        }

        return stdout || "{}";
    } catch (error: any) {
        console.error(`[GOG] Excepción en comando: ${command}`, error.message);
        return `Error de conexión con Google: ${error.message}`;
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
            const query = args.query.replace(/'/g, "\\'");
            const max = args.max ? String(args.max) : "10";
            return execGog(`gmail search '${query}' --max ${max}`);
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
            const subject = args.subject.replace(/'/g, "\\'");
            const body = args.body.replace(/'/g, "\\'");
            return execGog(`gmail send --to ${args.to} --subject '${subject}' --body '${body}'`);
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
            return execGog(`gmail get ${args.id}`);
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
            return execGog(`calendar events primary --from ${args.from} --to ${args.to}`);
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
            const summary = args.summary.replace(/'/g, "\\'");
            return execGog(`calendar create primary --summary '${summary}' --from ${args.from} --to ${args.to}`);
        },
    },
    drive_search: {
        definition: {
            type: "function",
            function: {
                name: "drive_search",
                description: "Busca archivos en Drive.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string" },
                        max: { type: "string" },
                    },
                    required: ["query"],
                },
            },
        },
        execute: async (args: { query: string; max?: string | number }) => {
            const query = args.query.replace(/'/g, "\\'");
            const max = args.max ? String(args.max) : "10";
            return execGog(`drive search '${query}' --max ${max}`);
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
                const sheetDataRaw = await execGog(`sheets get ${args.sheetId} '${args.range}'`);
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
                    const copyResRaw = await execGog(`docs copy ${args.templateDocId} 'TEMP_${fileName}'`);
                    const copyRes = JSON.parse(copyResRaw);
                    const tempId = copyRes.id || copyRes.fileId;

                    if (!tempId) continue;

                    // 3. Reemplazar variables {{campo}} en el Doc de Google
                    for (const [key, val] of Object.entries(data)) {
                        await execGog(`docs find-replace ${tempId} '{{${key}}}' '${val}'`);
                    }

                    // 4. Exportar a PDF localmente en el servidor
                    const localPath = `/tmp/${fileName}.pdf`;
                    await execGog(`docs export ${tempId} --format pdf --out '${localPath}'`);

                    // 5. Subir el PDF generado a la carpeta de destino en Drive
                    await execGog(`drive upload '${localPath}' --parent ${args.outputFolderId}`);

                    // 6. Limpieza: Borrar el Doc temporal en Drive
                    await execGog(`drive delete ${tempId} --force`);

                    count++;
                }

                return `✅ Proceso completado con éxito. Se han generado y subido ${count} documentos PDF a la carpeta de destino en Google Drive.`;
            } catch (e: any) {
                console.error("[GOG] Error en generador masivo:", e);
                return `Error en generador masivo: ${e.message}`;
            }
        }
    }
};
