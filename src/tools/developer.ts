import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { Tool } from "./index.js";

const execAsync = promisify(exec);

export const developerTools: Record<string, Tool> = {
    read_file: {
        definition: {
            type: "function",
            function: {
                name: "read_file",
                description: "Lee el contenido de un archivo en el sistema.",
                parameters: {
                    type: "object",
                    properties: {
                        path: { type: "string", description: "Ruta absoluta o relativa al proyecto." },
                    },
                    required: ["path"],
                },
            },
        },
        execute: async (args: { path: string }) => {
            try {
                const fullPath = join(process.cwd(), args.path);
                if (!existsSync(fullPath)) return `Error: El archivo ${args.path} no existe.`;
                return readFileSync(fullPath, "utf8");
            } catch (e: any) {
                return `Error al leer archivo: ${e.message}`;
            }
        },
    },
    write_file: {
        definition: {
            type: "function",
            function: {
                name: "write_file",
                description: "Crea o sobreescribe un archivo con el contenido proporcionado.",
                parameters: {
                    type: "object",
                    properties: {
                        path: { type: "string", description: "Ruta del archivo a crear." },
                        content: { type: "string", description: "Contenido del archivo." },
                    },
                    required: ["path", "content"],
                },
            },
        },
        execute: async (args: { path: string; content: string }) => {
            try {
                const fullPath = join(process.cwd(), args.path);
                const dir = dirname(fullPath);
                if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
                writeFileSync(fullPath, args.content);
                return `Archivo ${args.path} escrito correctamente.`;
            } catch (e: any) {
                return `Error al escribir archivo: ${e.message}`;
            }
        },
    },
    list_files: {
        definition: {
            type: "function",
            function: {
                name: "list_files",
                description: "Lista los archivos y carpetas de un directorio.",
                parameters: {
                    type: "object",
                    properties: {
                        path: { type: "string", description: "Directorio a listar (por defecto '.')." },
                    },
                },
            },
        },
        execute: async (args: { path?: string }) => {
            try {
                const targetDir = join(process.cwd(), args.path || ".");
                if (!existsSync(targetDir)) return `Error: El directorio ${args.path} no existe.`;
                const items = readdirSync(targetDir);
                const info = items.map(item => {
                    const isDir = statSync(join(targetDir, item)).isDirectory();
                    return `${isDir ? "[DIR]" : "[FILE]"} ${item}`;
                });
                return info.join("\n") || "Directorio vacío.";
            } catch (e: any) {
                return `Error al listar directorio: ${e.message}`;
            }
        },
    },
    execute_command: {
        definition: {
            type: "function",
            function: {
                name: "execute_command",
                description: "Ejecuta un comando en la terminal (ej: npm install, npm run dev).",
                parameters: {
                    type: "object",
                    properties: {
                        command: { type: "string", description: "Comando a ejecutar." },
                    },
                    required: ["command"],
                },
            },
        },
        execute: async (args: { command: string }) => {
            try {
                console.log(`[DEV] Ejecutando comando: ${args.command}`);
                const { stdout, stderr } = await execAsync(args.command, { cwd: process.cwd() });
                return stdout + (stderr ? `\nSTDERR: ${stderr}` : "");
            } catch (e: any) {
                return `Error al ejecutar comando: ${e.message}`;
            }
        },
    },
};
