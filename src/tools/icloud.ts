import { config } from "../config.js";
import { Tool } from "./index.js";
import { DAVClient } from "tsdav";

let client: DAVClient | null = null;

/**
 * Inicializa el cliente CalDAV para iCloud
 */
async function getICloudClient() {
    if (client) return client;

    const email = config.ICLOUD_EMAIL;
    const password = config.ICLOUD_PASSWORD; // Esta debe ser la Apple App Password

    if (!email || !password) {
        throw new Error("Credenciales de iCloud (Email o App Password) no configuradas.");
    }

    client = new DAVClient({
        serverUrl: "https://caldav.icloud.com",
        credentials: {
            username: email,
            password: password,
        },
        authMethod: "Basic",
        defaultAccountType: "caldav",
    });

    await client.login();
    return client;
}

export const icloudTools: Record<string, Tool> = {
    icloud_list_reminders: {
        definition: {
            type: "function",
            function: {
                name: "icloud_list_reminders",
                description: "Lista los recordatorios de iCloud usando CalDAV.",
                parameters: {
                    type: "object",
                    properties: {
                        listName: { type: "string", description: "Nombre opcional de la lista." },
                    },
                },
            },
        },
        execute: async (args: { listName?: string }) => {
            try {
                const dav = await getICloudClient();
                const calendars = await dav.fetchCalendars();

                // En iCloud, los recordatorios suelen estar en calendarios que soportan VTODO
                const reminderLists = calendars.filter(cal => cal.components?.includes("VTODO"));

                let output = "Listas de Recordatorios encontradas:\n";
                for (const list of reminderLists) {
                    const objects = await dav.fetchCalendarObjects({ calendar: list });
                    output += `\n--- ${list.displayName} (${objects.length} items) ---\n`;
                    output += objects.map(obj => `- ${obj.data.split("SUMMARY:")[1]?.split("\n")[0] || "Sin título"}`).join("\n");
                }

                return output || "No se encontraron recordatorios.";
            } catch (e: any) {
                return `Error en iCloud CalDAV: ${e.message}. Verifica que estás usando una Contraseña de Aplicación.`;
            }
        },
    },
    icloud_add_reminder: {
        definition: {
            type: "function",
            function: {
                name: "icloud_add_reminder",
                description: "Añade un nuevo recordatorio a iCloud via CalDAV.",
                parameters: {
                    type: "object",
                    properties: {
                        title: { type: "string", description: "Título del recordatorio." },
                        listName: { type: "string", description: "Nombre de la lista (por defecto 'Reminders')." },
                    },
                    required: ["title"],
                },
            },
        },
        execute: async (args: { title: string; listName?: string }) => {
            try {
                const dav = await getICloudClient();
                const calendars = await dav.fetchCalendars();

                console.log(`[ICLOUD] Calendarios encontrados: ${calendars.map(c => c.displayName).join(", ")}`);

                // Buscamos una lista que coincida con el nombre O cualquier lista que soporte VTODO
                const targetList = calendars.find(cal =>
                    cal.displayName?.toLowerCase() === (args.listName || "reminders").toLowerCase() &&
                    (cal.components?.includes("VTODO") || cal.url.includes("tasks") || cal.url.includes("reminders"))
                ) || calendars.find(cal =>
                    cal.components?.includes("VTODO") || cal.url.includes("tasks") || cal.url.includes("reminders")
                );

                if (!targetList) {
                    console.error("[ICLOUD] No se encontró una lista de tareas compatible. Calendarios:", JSON.stringify(calendars));
                    throw new Error("No se encontró una lista de recordatorios válida.");
                }

                const uuid = Math.random().toString(36).substring(2);
                const icsData = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//OpenNext//NONSGML v1.0//EN
BEGIN:VTODO
UID:${uuid}
DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z
SUMMARY:${args.title}
END:VTODO
END:VCALENDAR`;

                await dav.createCalendarObject({
                    calendar: targetList,
                    filename: `${uuid}.ics`,
                    iCalendarData: icsData,
                });

                return `✅ Recordatorio '${args.title}' añadido a la lista '${targetList.displayName}'.`;
            } catch (e: any) {
                console.error("[ICLOUD] Error adding reminder:", e);
                return `Error: ${e.message}`;
            }
        },
    },
};
