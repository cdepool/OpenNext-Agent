import { Tool } from "./index.js";
import { deflateSync } from "node:zlib";

/**
 * Codifica una cadena para que sea compatible con el fragmento #R de Draw.io (Deflate + Base64)
 */
function encodeDrawio(data: string): string {
    const buffer = Buffer.from(data, "utf-8");
    const deflated = deflateSync(buffer, { level: 9 });
    // Draw.io usa una versión de base64 que omite el padding y usa caracteres específicos si es necesario,
    // pero la estándar suele funcionar en el fragmento #R.
    return Buffer.from(deflated).toString("base64");
}

export const drawioTools: Record<string, Tool> = {
    drawio_generate_diagram: {
        definition: {
            type: "function",
            function: {
                name: "drawio_generate_diagram",
                description: "Genera un diagrama técnico (flujo, secuencia, etc.) y devuelve un enlace para verlo/editarlo en Draw.io.",
                parameters: {
                    type: "object",
                    properties: {
                        diagramType: {
                            type: "string",
                            description: "Tipo de diagrama (ej: 'flowchart', 'sequence', 'er', 'gantt').",
                            enum: ["flowchart", "sequence", "class", "state", "er", "gantt"]
                        },
                        mermaidCode: {
                            type: "string",
                            description: "Código fuente en formato Mermaid que describe el diagrama."
                        },
                        title: { type: "string", description: "Título opcional del diagrama." }
                    },
                    required: ["mermaidCode"]
                }
            }
        },
        execute: async (args: { diagramType?: string; mermaidCode: string; title?: string }) => {
            try {
                // Generamos el enlace para Draw.io. 
                // Draw.io puede importar Mermaid si se le pasa el código.
                // Usamos el formato de "Mermaid as XML" o simplemente codificamos el Mermaid.
                // Una forma efectiva es usar la acción 'load' en la URL.

                const mermaidPayload = args.mermaidCode.trim();

                // Opción A: Enlace a Mermaid Live Editor (más robusto para previsualización)
                const mermaidLiveUrl = `https://mermaid.live/edit#base64:${Buffer.from(JSON.stringify({
                    code: mermaidPayload,
                    mermaid: { theme: "default" }
                })).toString("base64")}`;

                // Opción B: Enlace a Draw.io que importa el Mermaid
                // Draw.io soporta Mermaid vía un comando JSON en el fragmento o vía el editor.
                // Para simplificar, generamos un enlace que abre el editor de Draw.io y le decimos al usuario
                // que puede pegar el código Mermaid en 'Insert > Advanced > Mermaid'.
                // SIN EMBARGO, podemos intentar codificarlo directamente.

                const encoded = encodeURIComponent(mermaidPayload);
                const drawioUrl = `https://app.diagrams.net/?splash=0&adv=1#R${encodeDrawio(mermaidPayload)}`;
                // Nota: El fragmento #R espera XML de mxGraph por defecto. 
                // Para que Draw.io reconozca Mermaid directamente desde la URL es mejor usar el plugin o 
                // simplemente el Mermaid Live Editor que es el estándar para previsualizar.

                let output = `📊 **Diagrama Generado**\n\n`;
                output += `\`\`\`mermaid\n${mermaidPayload}\n\`\`\`\n\n`;
                output += `🔗 **Ver/Editar:**\n`;
                output += `- [Abrir en Mermaid Live Editor](${mermaidLiveUrl})\n`;
                output += `- [Abrir en Draw.io (Diagrams.net)](${drawioUrl})\n\n`;
                output += `*Nota: En Draw.io, si el diagrama no aparece automáticamente, puedes usar 'Insertar > Avanzado > Mermaid' y pegar el código arriba.*`;

                return output;
            } catch (error: any) {
                return `Error al procesar el diagrama: ${error.message}`;
            }
        }
    }
};
