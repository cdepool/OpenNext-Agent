import { promisify } from "node:util";
import { exec } from "node:child_process";
import { Tool } from "./index.js";

const execAsync = promisify(exec);

export const anydeskTools: Record<string, Tool> = {
    connect_anydesk: {
        definition: {
            type: "function",
            function: {
                name: "connect_anydesk",
                description: "Inicia una conexión remota de AnyDesk con un ID y opcionalmente una contraseña.",
                parameters: {
                    type: "object",
                    properties: {
                        id: { type: "string", description: "ID o Alias de AnyDesk (ej: enamorfm@ad)." },
                        password: { type: "string", description: "Contraseña de acceso desatendido (opcional)." },
                    },
                    required: ["id"],
                },
            },
        },
        execute: async (args: { id: string; password?: string }) => {
            try {
                console.log(`[ANYDESK] Intentando conectar a: ${args.id}`);
                
                let command: string;
                if (args.password) {
                    // En Mac, usamos printf para pasar la clave al stdin de AnyDesk
                    command = `printf "${args.password}" | /Applications/AnyDesk.app/Contents/MacOS/AnyDesk --connect ${args.id} --with-password`;
                } else {
                    command = `/Applications/AnyDesk.app/Contents/MacOS/AnyDesk --connect ${args.id}`;
                }

                // Ejecutamos en segundo plano para no bloquear el agente
                exec(command, (error) => {
                    if (error) console.error(`[ANYDESK] Error en conexión: ${error.message}`);
                });

                return `🚀 Iniciando AnyDesk para conectar a ${args.id}... La ventana de AnyDesk debería abrirse en tu escritorio.`;
            } catch (e: any) {
                return `❌ Error al intentar conectar: ${e.message}`;
            }
        },
    },
};
