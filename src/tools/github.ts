import { exec } from "node:child_process";
import { promisify } from "node:util";
import { config } from "../config.js";
import { Tool } from "./index.js";

const execAsync = promisify(exec);

async function execGh(command: string) {
    try {
        if (!config.GITHUB_TOKEN) {
            return "Error: GITHUB_TOKEN no está configurado en las variables de entorno de Railway.";
        }
        // Usamos GH_TOKEN que es la variable estándar que gh lee automáticamente
        const env = { ...process.env, GH_TOKEN: config.GITHUB_TOKEN };
        const { stdout, stderr } = await execAsync(`gh ${command}`, { env });
        return stdout || stderr;
    } catch (e: any) {
        return `Error en GitHub CLI: ${e.message}`;
    }
}

export const githubTools: Record<string, Tool> = {
    github_create_repo: {
        definition: {
            type: "function",
            function: {
                name: "github_create_repo",
                description: "Crea un nuevo repositorio en GitHub.",
                parameters: {
                    type: "object",
                    properties: {
                        name: { type: "string", description: "Nombre del repositorio." },
                        public: { type: "boolean", description: "Si el repo debe ser público (defecto: false)." },
                    },
                    required: ["name"],
                },
            },
        },
        execute: async (args: { name: string; public?: boolean }) => {
            const visibility = args.public ? "--public" : "--private";
            return execGh(`repo create ${args.name} ${visibility} --source=. --push`);
        },
    },
    github_list_repos: {
        definition: {
            type: "function",
            function: {
                name: "github_list_repos",
                description: "Lista los repositorios del usuario.",
                parameters: {
                    type: "object",
                    properties: {
                        limit: { type: "number", description: "Máximo de repositorios a listar." },
                    },
                },
            },
        },
        execute: async (args: { limit?: number }) => {
            const limit = args.limit || 10;
            return execGh(`repo list --limit ${limit}`);
        },
    },
    github_status: {
        definition: {
            type: "function",
            function: {
                name: "github_status",
                description: "Muestra el estado de autenticación de GitHub.",
                parameters: { type: "object", properties: {} },
            },
        },
        execute: async () => {
            return execGh("auth status");
        },
    },
};
