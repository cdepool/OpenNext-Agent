---
name: handoff-resumen
description: Genera un resumen estructurado de continuidad (HANDOFF_CONTINUAR.md) y un bloque listo para copiar y pegar en un nuevo chat cuando la sesión se acerca al límite promedio o el usuario solicita continuar en otro chat.
---

# Skill: Resumen de Continuidad (`handoff-resumen`)

Usa este skill cuando el medidor de `antigravity-quota-guard` alcance o supere el **85%** (`HANDOFF_THRESHOLD`), o cuando el usuario escriba **"genera resumen para nuevo chat"**.

## Pasos obligatorios

1. **Reúne el estado real (sin inventar):**
   - Revisa los archivos modificados, comandos exitosos, tareas en segundo plano o URLs/IDs generados en esta sesión.
   - Verifica que **no** se incluyan contraseñas, tokens, claves de API ni contenido de archivos `.env`.
2. **Genera `HANDOFF_CONTINUAR.md`:**
   - Guárdalo en `<Artifact Directory Path>/HANDOFF_CONTINUAR.md` (si existe) o en `./HANDOFF_CONTINUAR.md`.
3. **Entrega en el chat un bloque listo para copiar y pegar en el nuevo chat** con esta estructura exacta:

```markdown
# Continuar tarea desde chat anterior

## 1. Objetivo actual
- ...

## 2. Completado y verificado
- ...

## 3. Archivos, IDs y URLs clave
- ...

## 4. Pendientes exactos
- ...

## 5. Próximo paso inmediato
- ...
```
