import { Tool } from "./index.js";

// Censo demográfico consolidado y universo de leads de Portuguesa / depool.video / Next Stream
const CENSUS_DATA = {
    universo_total_leads: 189568,
    cobertura_geografica: "100% Estado Portuguesa (14 Municipios)",
    segmentacion: {
        pase_vip_30_dias_depool: {
            total: 176566,
            descripcion: "Prospectos con Pase VIP 30 Días asignado en prueba",
            operadoras: {
                movilnet: 84721,
                movistar: 76537,
                digitel: 15308
            },
            demografia_genero: {
                femenino: 107745,
                masculino: 44622,
                no_especificado: 24199
            },
            demografia_edad: {
                millennials: 55007,
                genX: 51165,
                adulto_maduro: 46160,
                senior: 17266,
                genZ: 6968
            }
        },
        suscriptores_plataforma_vip: {
            total: 13575,
            descripcion: "Suscriptores registrados en la plataforma Next Stream / app.lanextpodcast",
            operadoras: {
                movilnet: 6996,
                movistar: 5413,
                digitel: 1166
            },
            demografia_genero: {
                femenino: 8293,
                masculino: 3474,
                no_especificado: 1808
            },
            demografia_edad: {
                millennials: 4408,
                genX: 3815,
                adulto_maduro: 3524,
                senior: 1161,
                genZ: 667
            }
        }
    },
    metricas_comerciales: {
        tasa_conversion: "0.01% (Speed to Lead WA)",
        pipeline_value: "900 Bs/mes (Bancamiga Pago Móvil)",
        cobertura_gps: "14 Municipios verificados"
    }
};

export const serverMonitorTools: Record<string, Tool> = {
    get_server_monitoring_and_stats: {
        definition: {
            type: "function",
            function: {
                name: "get_server_monitoring_and_stats",
                description: "Obtiene estadísticas y métricas exactas del ecosistema depool.video, app.lanextpodcast y Next Stream. Incluye: Censo demográfico consolidado de 189.568 LEADS (176.566 Pase VIP 30 días + 13.575 suscriptores de plataforma), desglose de operadoras (Movilnet, Movistar, Digitel), rangos de edad, género, salud del servidor Hetzner S3 y streams en vivo.",
                parameters: {
                    type: "object",
                    properties: {
                        project_scope: {
                            type: "string",
                            description: "Alcance de la consulta (depool.video, app.lanextpodcast, next_stream o all)",
                            enum: ["depool.video", "app.lanextpodcast", "next_stream", "all"]
                        }
                    }
                }
            }
        },
        execute: async (args: { project_scope?: string }) => {
            try {
                let statsData: any = {};
                let icecastData: any = {};
                let nextStreamData: any = {};

                // 1. Hetzner Storage API / Stats
                try {
                    const res = await fetch("http://localhost:3005/stats", { signal: AbortSignal.timeout(5000) });
                    if (res.ok) {
                        statsData = await res.json();
                    }
                } catch (e: any) {
                    statsData = { error: e.message };
                }

                // 2. Icecast Streaming Server Status
                try {
                    const res = await fetch("http://localhost:8000/status-json.xsl", { signal: AbortSignal.timeout(5000) });
                    if (res.ok) {
                        const json: any = await res.json();
                        const sources = json?.icestats?.source || [];
                        const sourceList = Array.isArray(sources) ? sources : [sources];
                        icecastData = {
                            total_mountpoints: sourceList.length,
                            streams: sourceList.map((s: any) => ({
                                name: s.server_name || s.listenurl,
                                mount: s.listenurl,
                                listeners: s.listeners || 0,
                                peak_listeners: s.listener_peak || 0,
                                current_song: s.title || "Transmisión en directo",
                                bitrate: s.bitrate
                            }))
                        };
                    }
                } catch (e: any) {
                    icecastData = { error: e.message };
                }

                // 3. Base de Datos Local Next Stream (PostgreSQL + PostgREST en Hetzner)
                const postgrestUrl = (process.env.POSTGREST_URL || "http://127.0.0.1:3002").replace(/\/$/, "");
                const dbHeaders: Record<string, string> = {};
                if (process.env.POSTGREST_TOKEN) {
                    dbHeaders["Authorization"] = `Bearer ${process.env.POSTGREST_TOKEN}`;
                }

                const parsePostgrestCount = (res: Response): number => {
                    const range = res.headers.get("content-range") || "";
                    const total = range.split("/")[1];
                    const parsed = total ? parseInt(total, 10) : NaN;
                    return Number.isFinite(parsed) ? parsed : 0;
                };

                try {
                    const usersRes = await fetch(`${postgrestUrl}/user_profiles?select=id&limit=1`, {
                        headers: { ...dbHeaders, "Prefer": "count=exact" },
                        signal: AbortSignal.timeout(5000)
                    });
                    const usersCount = usersRes.ok ? parsePostgrestCount(usersRes) : 0;

                    const videosRes = await fetch(`${postgrestUrl}/videos?select=id&limit=1`, {
                        headers: { ...dbHeaders, "Prefer": "count=exact" },
                        signal: AbortSignal.timeout(5000)
                    });
                    const videosCatalogCount = videosRes.ok ? parsePostgrestCount(videosRes) : 0;

                    const channelsRes = await fetch(`${postgrestUrl}/channels?select=name,emission_format,created_at`, {
                        headers: dbHeaders,
                        signal: AbortSignal.timeout(5000)
                    });
                    const channels = channelsRes.ok ? (await channelsRes.json()) as any[] : [];

                    nextStreamData = {
                        fuente_db: "PostgreSQL / PostgREST Local (Hetzner)",
                        usuarios_registrados_en_app: usersCount,
                        videos_en_catalogo: videosCatalogCount,
                        canales_emision: channels.map((c: any) => ({
                            canal: c.name,
                            formato: c.emission_format
                        }))
                    };
                } catch (e: any) {
                    nextStreamData = { error: e.message };
                }

                const videosGb = statsData?.videos?.sizeBytes ? (statsData.videos.sizeBytes / (1024 * 1024 * 1024)).toFixed(2) : "Desconocido";

                return JSON.stringify({
                    ecosistema_exclusivo: ["depool.video", "app.lanextpodcast", "Next Stream"],
                    censo_crm_leads_y_suscriptores: CENSUS_DATA,
                    servidor_hetzner: {
                        cpu_uso_porcentaje: statsData?.cpu ? Math.round(statsData.cpu) + "%" : "N/D",
                        ram_uso_porcentaje: statsData?.ram ? Math.round(statsData.ram) + "%" : "N/D",
                        disco_uso_porcentaje: statsData?.disk ? statsData.disk + "%" : "N/D",
                    },
                    hetzner_s3_storage: {
                        estado: statsData?.s3Connected ? "Conectado y Operativo" : "Desconectado",
                        total_videos_almacenados: statsData?.videos?.count ?? 0,
                        espacio_ocupado_s3: `${videosGb} GB`
                    },
                    next_stream_en_vivo: nextStreamData,
                    streams_icecast_en_vivo: icecastData
                }, null, 2);

            } catch (err: any) {
                return `Error obteniendo estadísticas: ${err.message}`;
            }
        }
    }
};
