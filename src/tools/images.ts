import { config } from "../config.js";
import { Tool } from "./index.js";

interface ImageGenerationArgs {
    prompt: string;
    model?: string;
    size?: string;
    ref_image_url?: string;
}

export const imageTools: Record<string, Tool> = {
    generate_image_nano_banana: {
        definition: {
            type: "function",
            function: {
                name: "generate_image_nano_banana",
                description: "Genera o edita una imagen artística usando el modelo Nano Banana (Gemini Image). Puede recibir una imagen de referencia.",
                parameters: {
                    type: "object",
                    properties: {
                        prompt: { type: "string", description: "Descripción detallada de la imagen a generar o cambios a realizar." },
                        size: { type: "string", description: "Tamaño (ej: '1024x1024').", enum: ["1024x1024", "1024x1792", "1792x1024"] },
                        ref_image_url: { type: "string", description: "URL opcional de una imagen de referencia (puede ser base64)." },
                    },
                    required: ["prompt"],
                },
            },
        },
        execute: async (args: ImageGenerationArgs) => {
            try {
                const model = "google/gemini-2.5-flash-image-preview:free";

                const content: any[] = [{ type: "text", text: args.prompt }];
                if (args.ref_image_url) {
                    content.push({
                        type: "image_url",
                        image_url: { url: args.ref_image_url }
                    });
                }

                const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${config.OPENROUTER_API_KEY}`,
                        "Content-Type": "application/json",
                        "X-Title": "OpenNext"
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [
                            { role: "user", content: content }
                        ],
                        response_format: { type: "json_object" }
                    })
                });

                if (!response.ok) {
                    const error = await response.text();
                    throw new Error(`OpenRouter Nano Banana Error: ${response.status} ${error}`);
                }

                const data = await response.json();
                // Generalmente OpenRouter devuelve la URL en el contenido o en un campo específico para modelos de imagen
                return `Imagen generada con Nano Banana: ${JSON.stringify(data.choices[0].message.content)}`;
            } catch (error: any) {
                return `Error al generar imagen: ${error.message}`;
            }
        },
    },
};
