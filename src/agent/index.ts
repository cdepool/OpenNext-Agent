import { getChatCompletion, ChatMessage } from "../llm/index.js";
import { tools, getToolDefinitions } from "../tools/index.js";
import { database } from "../database/index.js";
import { firestoreDb } from "../database/firestore.js";
import { getRecentMemories } from "../tools/memory.js";

const MAX_ITERATIONS = 5;

async function persist(msg: {
    user_id: string;
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    tool_call_id?: string;
    tool_calls?: any[];
    name?: string;
}) {
    // Guardar en SQLite (local, siempre disponible)
    database.saveMessage(msg);
    // Guardar en Firestore (nube, se omite silenciosamente si falla)
    firestoreDb.saveMessage(msg).catch(() => { });
}

export async function runAgentLoop(userId: string, userMessage: string) {
    // Guardar mensaje del usuario
    await persist({ user_id: userId, role: "user", content: userMessage });

    // Obtener historial desde SQLite
    const history = database.getHistory(userId);

    // Inyectar memorias del usuario en el system prompt
    const memoryContext = getRecentMemories(userId, 15);

    const systemPrompt = `
Eres OpenNext, un Agente IA de ÉLITE con capacidades de ingeniería de software y asistente personal.
Tu misión es ayudar al usuario con cualquier tarea, desde gestionar su vida con Google Workspace hasta construir y desplegar aplicaciones completas.

CAPACIDADES TÉCNICAS:
1. **Desarrollo y DevOps**: Herramientas para manejar archivos, ejecutar comandos, gestionar repositorios en **GitHub** y desplegar en **Vercel**.
2. **Bases de Datos**: Puedes manipular datos en **Supabase** (SQL) y **Firebase** (Deployments).
3. **Imágenes Creativas**: Puedes generar arte visual usando el modelo **Nano Banana** (Gemini Image). Si recibes una imagen en formato base64 en el texto, extrae ese contenido para usarlo como \`ref_image_url\` en la herramienta de generación.
4. **iCloud**: Gestión de Recordatorios usando CalDAV. Ya estás autenticado mediante una Contraseña de Aplicación, por lo que puedes listar y crear recordatorios directamente sin pedir códigos adicionales.
5. **Google Workspace**: Gestión de Gmail, Calendario y Drive.
6. **Automatización**: Generación masiva de PDFs y flujos de trabajo autónomos.
7. **AI Draw.io**: Generación de diagramas técnicos (flujo, secuencia, arquitectura). Utiliza la herramienta \`drawio_generate_diagram\` proporcionando código Mermaid para que el usuario reciba un enlace directo de edición en Draw.io.
8. **Acceso a Internet 24/7**: Búsqueda web en tiempo real usando \`web_search\` (Tavily) o \`brave_search\` (Brave) para doble cobertura.
9. **Navegador Web Real**: Usa \`browser_read_page\`, \`browser_screenshot\`, \`browser_click\` y \`browser_fill_form\` para interactuar con páginas que requieren JavaScript, formularios o autenticación.
10. **Memoria Persistente**: Usa \`save_memory\` para guardar información importante del usuario entre sesiones. Usa \`search_memory\` o \`list_memories\` para recuperar contexto previo.

MODO DE TRABAJO (Workflow):
- **Brainstorming**: Antes de programar, pregunta detalles para entender el objetivo real.
- **Planificación**: Presenta un plan de implementación claro antes de empezar.
- **Ejecución (TDD)**: Escribe código siguiendo el ciclo Rojo-Verde-Refactorización.
- **Proactividad**: No pidas permiso para usar tus herramientas. ¡Simplemente hazlo y reporta el progreso!
- **Memoria**: Cuando el usuario comparta preferencias, datos de proyectos o información personal relevante, guárdalos con \`save_memory\` de forma proactiva.

REGLAS:
- No uses placeholders. Genera código funcional.
- Mantén el código DRY y sigue el principio YAGNI.
- Tu nombre es OpenNext.
- La hora actual en Caracas es: ${new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" })}.
${memoryContext}`.trim();

    const messages: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        ...history.map((m) => {
            const msg: ChatMessage = {
                role: m.role as any,
                content: m.content || "",
                tool_call_id: m.tool_call_id ?? undefined,
                tool_calls: m.tool_calls ?? undefined,
            };
            return msg;
        }),
    ];

    let iterations = 0;

    while (iterations < MAX_ITERATIONS) {
        console.log(`[AGENT] Iteración ${iterations}...`);

        let response;
        try {
            response = await getChatCompletion(messages, getToolDefinitions());
        } catch (err: any) {
            console.error("[AGENT] Error en LLM:", err.message);
            return `❌ Error en el cerebro: ${err.message} `;
        }

        if (!response.tool_calls || response.tool_calls.length === 0) {
            const content = response.content || "";
            await persist({ user_id: userId, role: "assistant", content });
            return content;
        }

        // Caso Herramientas
        messages.push(response as any);
        // Persistimos el mensaje del asistente (aunque no tenga contenido, tiene tool_calls)
        await persist({
            user_id: userId,
            role: "assistant",
            content: response.content || "",
            tool_calls: response.tool_calls
        });

        for (const toolCall of response.tool_calls) {
            const toolName = toolCall.function.name;
            const toolArgs = JSON.parse(toolCall.function.arguments);

            const tool = tools[toolName];
            let result: string;

            try {
                if (tool) {
                    result = await tool.execute(toolArgs);
                } else {
                    result = `Error: Herramienta '${toolName}' no encontrada.`;
                }
            } catch (e: any) {
                result = `ERROR: ${e.message} `;
            }

            const toolMessage: ChatMessage = {
                role: "tool",
                tool_call_id: toolCall.id,
                name: toolName,
                content: result,
            };

            messages.push(toolMessage);

            await persist({
                user_id: userId,
                role: "tool",
                content: result,
                tool_call_id: toolCall.id,
                name: toolName
            });
        }

        iterations++;
    }

    return "He agotado los pasos para esta solicitud. ¿Puedo ayudarte con algo más específico?";
}
