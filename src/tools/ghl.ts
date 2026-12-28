import { Tool } from "./index.js";
import { config } from "../config.js";

// ──────────────────────────────────────────────────────────────────────────────
//  Go High Level (GHL) CRM Tools
//  API v2 — https://highlevel.stoplight.io/docs/integrations
//  Gestión completa: Contactos, Pipelines, Oportunidades, Conversaciones,
//  Tareas, Calendarios y Social Planner (Instagram + Facebook)
// ──────────────────────────────────────────────────────────────────────────────

const GHL_BASE = "https://services.leadconnectorhq.com";

async function ghlFetch(
    method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
    path: string,
    body?: Record<string, any>
): Promise<any> {
    const apiKey = config.GHL_API_KEY;
    const locationId = config.GHL_LOCATION_ID;

    if (!apiKey) throw new Error("GHL_API_KEY no configurada en .env");
    if (!locationId) throw new Error("GHL_LOCATION_ID no configurada en .env");

    const url = `${GHL_BASE}${path}`;

    const res = await fetch(url, {
        method,
        headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Version": "2021-07-28",
            "Accept": "application/json"
        },
        body: body ? JSON.stringify(body) : undefined
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`GHL API Error ${res.status}: ${JSON.stringify(data)}`);
    }
    return data;
}

// Formatear contacto para respuesta legible
function formatContact(c: any): string {
    return [
        `👤 **${(c.firstName || "") + " " + (c.lastName || "")}**`.trim() || "Sin nombre",
        c.email ? `📧 ${c.email}` : null,
        c.phone ? `📱 ${c.phone}` : null,
        c.tags?.length ? `🏷️ Tags: ${c.tags.join(", ")}` : null,
        c.source ? `📌 Fuente: ${c.source}` : null,
        c.dateAdded ? `📅 Creado: ${new Date(c.dateAdded).toLocaleDateString("es-VE")}` : null,
    ].filter(Boolean).join("\n");
}

export const ghlTools: Record<string, Tool> = {

    // ── BUSCAR CONTACTOS ──────────────────────────────────────────────────────
    ghl_search_contacts: {
        definition: {
            type: "function",
            function: {
                name: "ghl_search_contacts",
                description: "Busca contactos en el CRM Go High Level por nombre, email, teléfono o etiqueta. Úsalo para encontrar leads, clientes o prospectos.",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "Texto a buscar (nombre, email, teléfono)." },
                        limit: { type: "number", description: "Número máximo de resultados (default: 10)." }
                    },
                    required: ["query"]
                }
            }
        },
        execute: async (args: { query: string; limit?: number }) => {
            try {
                const locationId = config.GHL_LOCATION_ID;
                const data = await ghlFetch("GET",
                    `/contacts/?locationId=${locationId}&query=${encodeURIComponent(args.query)}&limit=${args.limit || 10}`
                );
                const contacts = data.contacts || [];
                if (contacts.length === 0) return "🔍 No se encontraron contactos con esa búsqueda.";

                const list = contacts.map((c: any, i: number) =>
                    `**${i + 1}.** ID: \`${c.id}\`\n${formatContact(c)}`
                ).join("\n\n---\n\n");

                return `🔍 **${contacts.length} contacto(s) encontrado(s):**\n\n${list}`;
            } catch (e: any) {
                return `❌ Error buscando contactos: ${e.message}`;
            }
        }
    },

    // ── OBTENER CONTACTO ──────────────────────────────────────────────────────
    ghl_get_contact: {
        definition: {
            type: "function",
            function: {
                name: "ghl_get_contact",
                description: "Obtiene todos los detalles de un contacto específico en GHL por su ID.",
                parameters: {
                    type: "object",
                    properties: {
                        contact_id: { type: "string", description: "ID único del contacto en GHL." }
                    },
                    required: ["contact_id"]
                }
            }
        },
        execute: async (args: { contact_id: string }) => {
            try {
                const data = await ghlFetch("GET", `/contacts/${args.contact_id}`);
                const c = data.contact;
                if (!c) return "❌ Contacto no encontrado.";

                return `📋 **Detalle del Contacto**\n\n` +
                    `ID: \`${c.id}\`\n` +
                    `Nombre: ${c.firstName || ""} ${c.lastName || ""}\n` +
                    `Email: ${c.email || "N/A"}\n` +
                    `Teléfono: ${c.phone || "N/A"}\n` +
                    `Empresa: ${c.companyName || "N/A"}\n` +
                    `Tags: ${c.tags?.join(", ") || "Ninguna"}\n` +
                    `Fuente: ${c.source || "N/A"}\n` +
                    `Etapa: ${c.stage || "N/A"}\n` +
                    `Notas: ${c.additionalEmails?.join(", ") || "N/A"}\n` +
                    `Creado: ${c.dateAdded ? new Date(c.dateAdded).toLocaleString("es-VE") : "N/A"}`;
            } catch (e: any) {
                return `❌ Error obteniendo contacto: ${e.message}`;
            }
        }
    },

    // ── CREAR CONTACTO ────────────────────────────────────────────────────────
    ghl_create_contact: {
        definition: {
            type: "function",
            function: {
                name: "ghl_create_contact",
                description: "Crea un nuevo contacto (lead/cliente) en el CRM Go High Level.",
                parameters: {
                    type: "object",
                    properties: {
                        first_name: { type: "string", description: "Nombre del contacto." },
                        last_name: { type: "string", description: "Apellido del contacto." },
                        email: { type: "string", description: "Email del contacto." },
                        phone: { type: "string", description: "Teléfono del contacto (con código internacional, ej: +584141234567)." },
                        company: { type: "string", description: "Empresa del contacto." },
                        tags: { type: "array", items: { type: "string" }, description: "Etiquetas para categorizar el contacto." },
                        source: { type: "string", description: "Fuente del lead (ej: Instagram, Facebook, Referido)." },
                        notes: { type: "string", description: "Notas adicionales sobre el contacto." }
                    },
                    required: []
                }
            }
        },
        execute: async (args: {
            first_name?: string; last_name?: string; email?: string;
            phone?: string; company?: string; tags?: string[];
            source?: string; notes?: string;
        }) => {
            try {
                const body: any = {
                    locationId: config.GHL_LOCATION_ID,
                    firstName: args.first_name,
                    lastName: args.last_name,
                    email: args.email,
                    phone: args.phone,
                    companyName: args.company,
                    tags: args.tags || [],
                    source: args.source,
                };

                const data = await ghlFetch("POST", "/contacts/", body);
                const c = data.contact;
                return `✅ **Contacto creado exitosamente!**\n\nID: \`${c.id}\`\nNombre: ${c.firstName || ""} ${c.lastName || ""}\nEmail: ${c.email || "N/A"}\nTeléfono: ${c.phone || "N/A"}`;
            } catch (e: any) {
                return `❌ Error creando contacto: ${e.message}`;
            }
        }
    },

    // ── ACTUALIZAR CONTACTO ───────────────────────────────────────────────────
    ghl_update_contact: {
        definition: {
            type: "function",
            function: {
                name: "ghl_update_contact",
                description: "Actualiza los datos de un contacto existente en GHL.",
                parameters: {
                    type: "object",
                    properties: {
                        contact_id: { type: "string", description: "ID del contacto a actualizar." },
                        first_name: { type: "string" },
                        last_name: { type: "string" },
                        email: { type: "string" },
                        phone: { type: "string" },
                        company: { type: "string" },
                        tags: { type: "array", items: { type: "string" } },
                        notes: { type: "string" }
                    },
                    required: ["contact_id"]
                }
            }
        },
        execute: async (args: any) => {
            try {
                const { contact_id, first_name, last_name, email, phone, company, tags } = args;
                const body: any = {};
                if (first_name) body.firstName = first_name;
                if (last_name) body.lastName = last_name;
                if (email) body.email = email;
                if (phone) body.phone = phone;
                if (company) body.companyName = company;
                if (tags) body.tags = tags;

                await ghlFetch("PUT", `/contacts/${contact_id}`, body);
                return `✅ Contacto \`${contact_id}\` actualizado correctamente.`;
            } catch (e: any) {
                return `❌ Error actualizando contacto: ${e.message}`;
            }
        }
    },

    // ── LISTAR PIPELINES ──────────────────────────────────────────────────────
    ghl_list_pipelines: {
        definition: {
            type: "function",
            function: {
                name: "ghl_list_pipelines",
                description: "Lista todos los pipelines (embudos de venta) disponibles en GHL con sus etapas.",
                parameters: { type: "object", properties: {} }
            }
        },
        execute: async () => {
            try {
                const data = await ghlFetch("GET", `/opportunities/pipelines?locationId=${config.GHL_LOCATION_ID}`);
                const pipelines = data.pipelines || [];
                if (pipelines.length === 0) return "No hay pipelines configurados.";

                const list = pipelines.map((p: any) => {
                    const stages = p.stages?.map((s: any) => `  • ${s.name} (ID: \`${s.id}\`)`).join("\n") || "";
                    return `📊 **${p.name}** (ID: \`${p.id}\`)\n${stages}`;
                }).join("\n\n");

                return `🚀 **Pipelines en GHL:**\n\n${list}`;
            } catch (e: any) {
                return `❌ Error listando pipelines: ${e.message}`;
            }
        }
    },

    // ── LISTAR OPORTUNIDADES ──────────────────────────────────────────────────
    ghl_list_opportunities: {
        definition: {
            type: "function",
            function: {
                name: "ghl_list_opportunities",
                description: "Lista las oportunidades (deals) en el pipeline del CRM. Muestra leads activos con su etapa y valor.",
                parameters: {
                    type: "object",
                    properties: {
                        pipeline_id: { type: "string", description: "ID del pipeline a consultar (opcional, muestra todos si se omite)." },
                        stage_id: { type: "string", description: "Filtrar por etapa específica." },
                        limit: { type: "number", description: "Número máximo de resultados (default: 20)." }
                    }
                }
            }
        },
        execute: async (args: { pipeline_id?: string; stage_id?: string; limit?: number }) => {
            try {
                let url = `/opportunities/search?location_id=${config.GHL_LOCATION_ID}&limit=${args.limit || 20}`;
                if (args.pipeline_id) url += `&pipelineId=${args.pipeline_id}`;
                if (args.stage_id) url += `&stageId=${args.stage_id}`;

                const data = await ghlFetch("GET", url);
                const opps = data.opportunities || [];
                if (opps.length === 0) return "📭 No hay oportunidades con esos filtros.";

                const list = opps.map((o: any, i: number) => {
                    const contact = o.contact || {};
                    const value = o.monetaryValue ? `💰 $${o.monetaryValue}` : "";
                    return `**${i + 1}. ${o.name || "Sin nombre"}** ${value}\n` +
                        `   👤 ${contact.name || "N/A"} | 📧 ${contact.email || "N/A"}\n` +
                        `   📊 Etapa: ${o.pipelineStageId}\n` +
                        `   🔖 Status: ${o.status || "N/A"} | ID: \`${o.id}\``;
                }).join("\n\n");

                return `🎯 **${opps.length} oportunidades encontradas:**\n\n${list}`;
            } catch (e: any) {
                return `❌ Error listando oportunidades: ${e.message}`;
            }
        }
    },

    // ── CREAR OPORTUNIDAD ─────────────────────────────────────────────────────
    ghl_create_opportunity: {
        definition: {
            type: "function",
            function: {
                name: "ghl_create_opportunity",
                description: "Crea una nueva oportunidad/deal en el pipeline del CRM GHL.",
                parameters: {
                    type: "object",
                    properties: {
                        name: { type: "string", description: "Nombre del deal/oportunidad." },
                        pipeline_id: { type: "string", description: "ID del pipeline." },
                        stage_id: { type: "string", description: "ID de la etapa inicial." },
                        contact_id: { type: "string", description: "ID del contacto asociado." },
                        value: { type: "number", description: "Valor monetario del deal." },
                        status: { type: "string", enum: ["open", "won", "lost", "abandoned"], description: "Estado del deal." }
                    },
                    required: ["name", "pipeline_id", "stage_id", "contact_id"]
                }
            }
        },
        execute: async (args: any) => {
            try {
                const body: any = {
                    name: args.name,
                    pipelineId: args.pipeline_id,
                    pipelineStageId: args.stage_id,
                    contactId: args.contact_id,
                    locationId: config.GHL_LOCATION_ID,
                    status: args.status || "open",
                };
                if (args.value) body.monetaryValue = args.value;

                const data = await ghlFetch("POST", "/opportunities/", body);
                return `✅ **Oportunidad creada:**\n\nID: \`${data.opportunity?.id}\`\nNombre: ${args.name}\nValor: ${args.value ? `$${args.value}` : "N/A"}`;
            } catch (e: any) {
                return `❌ Error creando oportunidad: ${e.message}`;
            }
        }
    },

    // ── ENVIAR MENSAJE A CONTACTO ─────────────────────────────────────────────
    ghl_send_message: {
        definition: {
            type: "function",
            function: {
                name: "ghl_send_message",
                description: "Envía un mensaje (SMS, email o WhatsApp) a un contacto desde GHL.",
                parameters: {
                    type: "object",
                    properties: {
                        contact_id: { type: "string", description: "ID del contacto destinatario." },
                        type: {
                            type: "string",
                            enum: ["SMS", "Email", "WhatsApp", "FB", "IG"],
                            description: "Canal de envío: SMS, Email, WhatsApp, Facebook (FB) o Instagram (IG)."
                        },
                        message: { type: "string", description: "Contenido del mensaje a enviar." },
                        email_subject: { type: "string", description: "Asunto del email (solo si type=Email)." }
                    },
                    required: ["contact_id", "type", "message"]
                }
            }
        },
        execute: async (args: { contact_id: string; type: string; message: string; email_subject?: string }) => {
            try {
                const body: any = {
                    type: args.type,
                    message: args.message,
                    contactId: args.contact_id,
                };
                if (args.type === "Email" && args.email_subject) {
                    body.subject = args.email_subject;
                }

                await ghlFetch("POST", "/conversations/messages", body);
                const icons: Record<string, string> = { SMS: "📱", Email: "📧", WhatsApp: "💬", FB: "👤", IG: "📸" };
                return `✅ ${icons[args.type] || "📨"} Mensaje ${args.type} enviado al contacto \`${args.contact_id}\`.`;
            } catch (e: any) {
                return `❌ Error enviando mensaje: ${e.message}`;
            }
        }
    },

    // ── LISTAR CONVERSACIONES ─────────────────────────────────────────────────
    ghl_list_conversations: {
        definition: {
            type: "function",
            function: {
                name: "ghl_list_conversations",
                description: "Lista las conversaciones activas en el CRM (inbox unificado de todos los canales).",
                parameters: {
                    type: "object",
                    properties: {
                        limit: { type: "number", description: "Cantidad de conversaciones (default: 20)." },
                        unread_only: { type: "boolean", description: "Si true, muestra solo las no leídas." }
                    }
                }
            }
        },
        execute: async (args: { limit?: number; unread_only?: boolean }) => {
            try {
                let url = `/conversations/search?locationId=${config.GHL_LOCATION_ID}&limit=${args.limit || 20}`;
                if (args.unread_only) url += `&status=unread`;

                const data = await ghlFetch("GET", url);
                const convs = data.conversations || [];
                if (convs.length === 0) return "📭 No hay conversaciones activas.";

                const list = convs.map((c: any, i: number) => {
                    return `**${i + 1}.** ${c.fullName || "Sin nombre"} | ${c.type || ""}\n` +
                        `   💬 "${(c.lastMessageBody || "").substring(0, 60)}..."\n` +
                        `   📅 ${c.dateUpdated ? new Date(c.dateUpdated).toLocaleString("es-VE") : ""} | ID: \`${c.id}\``;
                }).join("\n\n");

                return `💬 **${convs.length} conversaciones:**\n\n${list}`;
            } catch (e: any) {
                return `❌ Error listando conversaciones: ${e.message}`;
            }
        }
    },

    // ── CREAR TAREA ───────────────────────────────────────────────────────────
    ghl_create_task: {
        definition: {
            type: "function",
            function: {
                name: "ghl_create_task",
                description: "Crea una tarea de seguimiento para un contacto en el CRM GHL.",
                parameters: {
                    type: "object",
                    properties: {
                        contact_id: { type: "string", description: "ID del contacto al que asignar la tarea." },
                        title: { type: "string", description: "Título de la tarea." },
                        due_date: { type: "string", description: "Fecha/hora de vencimiento (ISO 8601, ej: 2024-12-31T10:00:00Z)." },
                        notes: { type: "string", description: "Notas adicionales sobre la tarea." }
                    },
                    required: ["contact_id", "title", "due_date"]
                }
            }
        },
        execute: async (args: { contact_id: string; title: string; due_date: string; notes?: string }) => {
            try {
                const body: any = {
                    title: args.title,
                    dueDate: args.due_date,
                    contactId: args.contact_id,
                };
                if (args.notes) body.description = args.notes;

                const data = await ghlFetch("POST", `/contacts/${args.contact_id}/tasks`, body);
                return `✅ Tarea creada: **"${args.title}"**\n📅 Vence: ${new Date(args.due_date).toLocaleString("es-VE")}\nID: \`${data.task?.id}\``;
            } catch (e: any) {
                return `❌ Error creando tarea: ${e.message}`;
            }
        }
    },

    // ── OBTENER REPORTE DE CRM ────────────────────────────────────────────────
    ghl_crm_summary: {
        definition: {
            type: "function",
            function: {
                name: "ghl_crm_summary",
                description: "Obtiene un resumen ejecutivo del CRM: total de contactos, oportunidades abiertas y conversaciones pendientes.",
                parameters: { type: "object", properties: {} }
            }
        },
        execute: async () => {
            try {
                const locationId = config.GHL_LOCATION_ID;
                const [contacts, opps, convs] = await Promise.allSettled([
                    ghlFetch("GET", `/contacts?locationId=${locationId}&limit=1`),
                    ghlFetch("GET", `/opportunities/search?location_id=${locationId}&status=open&limit=1`),
                    ghlFetch("GET", `/conversations/search?locationId=${locationId}&limit=1`)
                ]);

                const totalContacts = contacts.status === "fulfilled" ? (contacts.value.total ?? contacts.value.contacts?.length ?? "?") : "?";
                const totalOpps = opps.status === "fulfilled" ? (opps.value.total ?? opps.value.opportunities?.length ?? "?") : "?";
                const totalConvs = convs.status === "fulfilled" ? (convs.value.total ?? convs.value.conversations?.length ?? "?") : "?";

                return `📊 **Resumen del CRM Go High Level**\n\n` +
                    `👥 Contactos totales: **${totalContacts}**\n` +
                    `🎯 Oportunidades abiertas: **${totalOpps}**\n` +
                    `💬 Conversaciones activas: **${totalConvs}**\n` +
                    `🕐 Actualizado: ${new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" })}`;
            } catch (e: any) {
                return `❌ Error obteniendo resumen CRM: ${e.message}`;
            }
        }
    }
};
