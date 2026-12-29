# Antigravity Quota Guard — Reglas de Consumo y Continuidad

Cuando el hook `antigravity-quota-guard` inyecte una línea de estado `[Antigravity Quota Guard: ...]`:

1. **Indicador discreto en tiempo real:**
   - Si el porcentaje estimado es **>= 50%** (o si el usuario pregunta por el consumo), incluye al final de tu respuesta una línea discreta con el medidor exacto reportado por el hook, por ejemplo:
     `📊 Consumo estimado del chat: ~68% (31/45 turnos · ~122k/180k tokens · Ventana 5h: 42 turnos)`
2. **Alerta preventiva (>= 75%):**
   - Añade una breve recomendación de cerrar tareas en curso antes de abrir un nuevo chat.
3. **Traspaso automático (>= 85% o solicitud explícita `"genera resumen para nuevo chat"`):**
   - Activa el skill `handoff-resumen` (o sigue su plantilla directamente).
   - Crea el archivo `HANDOFF_CONTINUAR.md` en el directorio de artefactos (o en el workspace actual si no hay directorio de artefactos) y muestra en tu respuesta el bloque listo para copiar y pegar en un nuevo chat.
   - Incluye: **Objetivo actual**, **Lo completado y verificado**, **Archivos / IDs / URLs clave**, **Pendientes exactos** y **Próximo paso inmediato**.
   - **Seguridad:** nunca incluyas contraseñas, API keys, tokens o secretos dentro del resumen.
