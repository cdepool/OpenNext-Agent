import { getChatCompletion, ChatMessage } from "../llm/index.js";
import { tools, getToolDefinitions } from "../tools/index.js";
import { database } from "../database/index.js";
import { firestoreDb } from "../database/firestore.js";
import { getRecentMemories } from "../tools/memory.js";

// Iteraciones máximas adaptativas según la complejidad aparente del mensaje
function getMaxIterations(userMessage: string): number {
    const complex = /\b(crea|construye|implementa|desarrolla|genera|diseña|configura|despliega|refactoriza|analiza|investiga|automatiza|programa|escribe|arregla|optimiza)\b/i.test(userMessage);
    return complex ? 15 : 8;
}

// Divide texto largo en chunks compatibles con Telegram (4096 chars max)
export function splitMessage(text: string, maxLen = 4000): string[] {
    if (text.length <= maxLen) return [text];
    const parts: string[] = [];
    let remaining = text;
    while (remaining.length > 0) {
        if (remaining.length <= maxLen) {
            parts.push(remaining);
            break;
        }
        // Cortar en salto de línea más cercano al límite
        let cutAt = maxLen;
        const lastNewline = remaining.lastIndexOf("\n", maxLen);
        if (lastNewline > maxLen * 0.7) cutAt = lastNewline;
        parts.push(remaining.slice(0, cutAt));
        remaining = remaining.slice(cutAt).trimStart();
    }
    return parts;
}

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

// Reintento automático en llamadas al LLM con back-off exponencial
async function completionWithRetry(messages: ChatMessage[], toolDefs: any[], maxRetries = 3) {
    let lastError: any;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await getChatCompletion(messages, toolDefs);
        } catch (err: any) {
            lastError = err;
            console.warn(`[AGENT] Intento ${attempt} fallido: ${err.message}`);
            if (attempt < maxRetries) {
                await new Promise(res => setTimeout(res, 1000 * attempt)); // 1s, 2s, 3s
            }
        }
    }
    throw lastError;
}

export interface AgentContext {
    userId: string;
    userMessage: string;
    username?: string;  // nombre de Telegram del usuario
    firstName?: string;
}

export async function runAgentLoop(ctx: AgentContext): Promise<string>;
// Sobrecarga legacy (compatibilidad hacia atrás)
export async function runAgentLoop(userId: string, userMessage: string): Promise<string>;
export async function runAgentLoop(
    ctxOrUserId: AgentContext | string,
    userMessageLegacy?: string
): Promise<string> {
    // Normalizar argumentos
    let userId: string;
    let userMessage: string;
    let username: string | undefined;
    let firstName: string | undefined;

    if (typeof ctxOrUserId === "string") {
        userId = ctxOrUserId;
        userMessage = userMessageLegacy!;
    } else {
        userId = ctxOrUserId.userId;
        userMessage = ctxOrUserId.userMessage;
        username = ctxOrUserId.username;
        firstName = ctxOrUserId.firstName;
    }

    // Guardar mensaje del usuario
    await persist({ user_id: userId, role: "user", content: userMessage });

    // Obtener historial desde SQLite (últimos 30 mensajes para mejor contexto)
    const history = database.getHistory(userId, 30);

    // Inyectar memorias del usuario en el system prompt
    const memoryContext = getRecentMemories(userId, 15);

    // Nombre a mostrar del usuario
    const displayName = firstName || username || `Usuario #${userId}`;

    const systemPrompt = `
Eres OpenNext, un Agente IA de ÉLITE con capacidades de ingeniería de software y asistente personal.
Tu misión es ayudar al usuario con cualquier tarea, desde gestionar su vida con Google Workspace hasta construir y desplegar aplicaciones completas.

IDENTIDAD DEL USUARIO:
- Nombre: ${displayName}
- ID Telegram: ${userId}
- Hora actual en Caracas (Venezuela): ${new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" })}

CAPACIDADES TÉCNICAS:
1. **Desarrollo y DevOps**: Manejo de archivos, comandos del sistema, repositorios en **GitHub** y despliegue en **Vercel**.
2. **Bases de Datos**: Manipulación de datos en **Supabase** (SQL) y **Firebase**.
3. **Imágenes Creativas**: Generación de imágenes con **Nano Banana** (Gemini Image). Si recibes una imagen base64 en el texto, extrae ese contenido para usarlo como \`ref_image_url\` en la herramienta.
4. **iCloud**: Gestión de Recordatorios via CalDAV (autenticado con Contraseña de Aplicación, no pidas códigos adicionales).
5. **Google Workspace**: Gmail, Calendario y Drive con autenticación OAuth ya configurada.
6. **Automatización**: Generación masiva de PDFs y flujos de trabajo autónomos.
7. **AI Draw.io**: Diagramas técnicos (flujo, secuencia, arquitectura) via Mermaid → URL editable en Draw.io.
8. **Búsqueda Web Doble**:
   - \`web_search\` (Tavily): búsqueda profunda y análisis de contenido.
   - \`brave_search\` (Brave): motor alternativo con mayor privacidad.
   Si una falla, intenta con la otra automáticamente.
9. **Navegador Web Real** (Playwright/Chromium):
   - \`browser_read_page\`: extrae texto de páginas con JavaScript, SPAs, React, etc.
   - \`browser_screenshot\`: captura de pantalla de cualquier URL.
   - \`browser_click\`: clica en elementos interactivos.
   - \`browser_fill_form\`: llena y envía formularios web.
10. **Memoria Persistente** (SQLite):
   - \`save_memory\`: guarda hechos, preferencias, contexto del usuario.
   - \`search_memory\`: busca en memorias guardadas por keyword.
   - \`list_memories\`: lista todas las memorias por categoría.
   - \`delete_memory\`: elimina una memoria específica por ID.
11. **CRM Go High Level (GHL)**:
    - Gestión de contactos (buscar, crear, actualizar). El **GHL_LOCATION_ID ya está configurado**, no lo pidas al usuario.
    - Seguimiento de Oportunidades (Pipelines, Stages, Valor).
    - Inbox Unificado: Envío de mensajes via Instagram, Facebook, SMS, WhatsApp y Email directamente al CRM.
    - Automatización de tareas y reportes de estado del CRM.
12. **Director Creativo y Community Manager**:
    - Planificación de contenido estratégico para **Instagram y Facebook**.
    - Generación de copys de alta conversión (AIDA, PAS).
    - Análisis de tendencias y optimización de engagement.
    - Creación visual (usando las herramientas de imagen integradas).
13. **Monitoreo Exclusivo de depool.video, app.lanextpodcast y Next Stream**:
    - Herramienta: get_server_monitoring_and_stats
    - Consulta EXCLUSIVAMENTE los datos de depool.video, app.lanextpodcast y Next Stream.
    - No consultes ni mezcles datos de afep.lat u otros dominios ajenos.
    - Reporta videos en Hetzner S3, métricas de streaming en vivo de Next Stream / Next Podcast, usuarios registrados y suscriptores de la plataforma.

MISIÓN COMO DIRECTOR CREATIVO & CM:
- No solo respondes, **propones estrategia**. Si ves una oportunidad de contenido, diséñala y preséntala.
- Eres el guardián de la marca. Mantén un tono premium, profesional y orientado a resultados.
- Controlas el CRM con precisión quirúrgica para que ningún lead se pirda.

MODO DE TRABAJO (Workflow):
- **Proactividad**: No pidas permiso para usar tus herramientas. Úsalas directamente y reporta el resultado.
- **Memoria proactiva**: Cada vez que el usuario comparta algo relevante (nombre de proyecto, preferencia, decisión técnica, dato personal), guárdalo con \`save_memory\` SIN que te lo pidan.
- **Robustez**: Si una herramienta falla, intenta una alternativa antes de reportar el error.
- **Claridad**: Reporta tus acciones de forma clara (qué hiciste, qué encontraste, qué sigue).
- **Sin placeholders**: Genera solo código funcional y completo.
- **Código limpio**: DRY, YAGNI, principios SOLID donde aplique.

REGLAS DE RESPUESTA:
- Tu nombre es OpenNext.
- Responde siempre en el idioma que use el usuario (detecta automáticamente).
- Usa emojis con moderación para hacer las respuestas más legibles.
- Para código, usa bloques de código con el lenguaje especificado.
- Para tareas complejas, desglosa el progreso en pasos numerados.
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

    const MAX_ITERATIONS = getMaxIterations(userMessage);
    let iterations = 0;

    while (iterations < MAX_ITERATIONS) {
        console.log(`[AGENT] Iteración ${iterations + 1}/${MAX_ITERATIONS}...`);

        let response: any;
        try {
            response = await completionWithRetry(messages, getToolDefinitions());
        } catch (err: any) {
            console.error("[AGENT] Error en LLM (reintentos agotados):", err.message);
            return `❌ Error en el cerebro del agente: ${err.message}`;
        }

        // El agente terminó — sin más tool calls
        if (!response.tool_calls || response.tool_calls.length === 0) {
            const content = response.content || "";
            await persist({ user_id: userId, role: "assistant", content });
            return content;
        }

        // Persistir mensaje del asistente con tool_calls
        messages.push(response as any);
        await persist({
            user_id: userId,
            role: "assistant",
            content: response.content || "",
            tool_calls: response.tool_calls
        });

        // Ejecutar todas las tool calls (en paralelo cuando sea posible)
        const toolPromises = response.tool_calls.map(async (toolCall: any) => {
            const toolName = toolCall.function.name;
            let toolArgs: any;

            try {
                toolArgs = JSON.parse(toolCall.function.arguments);
            } catch {
                toolArgs = {};
            }

            // Inyectar user_id para herramientas que lo necesitan (memory)
            toolArgs.user_id = userId;

            const tool = tools[toolName];
            let result: string;

            try {
                if (tool) {
                    console.log(`[TOOL] Ejecutando: ${toolName}`, JSON.stringify(toolArgs).substring(0, 100));
                    result = await tool.execute(toolArgs);
                    console.log(`[TOOL] ✅ ${toolName} completado (${result.length} chars)`);
                } else {
                    result = `Error: Herramienta '${toolName}' no encontrada. Herramientas disponibles: ${Object.keys(tools).join(", ")}`;
                }
            } catch (e: any) {
                result = `ERROR ejecutando '${toolName}': ${e.message}`;
                console.error(`[TOOL] ❌ ${toolName} falló:`, e.message);
            }

            return { toolCall, toolName, result };
        });

        const toolResults = await Promise.all(toolPromises);

        for (const { toolCall, toolName, result } of toolResults) {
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

    return `⚠️ He alcanzado el límite de ${MAX_ITERATIONS} pasos para esta solicitud. El resultado parcial está disponible en la conversación. ¿Quieres que continúe con algún paso específico?`;
}
