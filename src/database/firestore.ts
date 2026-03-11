import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { config } from "../config.js";

// Inicializar Firebase solo una vez
let db: FirebaseFirestore.Firestore | null = null;

function getDb(): FirebaseFirestore.Firestore {
    if (db) return db;

    if (getApps().length === 0) {
        const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;

        if (serviceAccountVar) {
            const serviceAccount = JSON.parse(serviceAccountVar);
            const projectId = serviceAccount.project_id || process.env.GCP_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
            initializeApp({
                credential: cert(serviceAccount),
                projectId: projectId,
            });
        } else if (config.GOOGLE_APPLICATION_CREDENTIALS && process.env.NODE_ENV !== "production") {
            initializeApp({
                credential: cert(config.GOOGLE_APPLICATION_CREDENTIALS),
            });
        } else {
            const projectId = process.env.GCP_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
            initializeApp({ projectId });
        }
    }

    db = getFirestore();
    return db;
}

export interface FirestoreMessage {
    user_id: string;
    role: "user" | "assistant" | "system" | "tool";
    content: string;
    tool_call_id?: string | null;
    timestamp: FirebaseFirestore.Timestamp;
}

export const firestoreDb = {
    /**
     * Guarda un mensaje en Firestore bajo:
     * conversations/{userId}/messages/{autoId}
     */
    async saveMessage(msg: Omit<FirestoreMessage, "timestamp">) {
        try {
            const db = getDb();
            await db
                .collection("conversations")
                .doc(msg.user_id)
                .collection("messages")
                .add({
                    ...msg,
                    timestamp: Timestamp.now(),
                });
        } catch (err) {
            console.error("⚠️  Firestore saveMessage error:", err);
        }
    },

    /**
     * Recupera los últimos N mensajes de un usuario.
     */
    async getHistory(userId: string, limit = 20): Promise<Omit<FirestoreMessage, "timestamp">[]> {
        try {
            const db = getDb();
            const snapshot = await db
                .collection("conversations")
                .doc(userId)
                .collection("messages")
                .orderBy("timestamp", "desc")
                .limit(limit)
                .get();

            return snapshot.docs
                .reverse()
                .map((doc) => {
                    const data = doc.data() as FirestoreMessage;
                    return {
                        user_id: data.user_id,
                        role: data.role,
                        content: data.content,
                        tool_call_id: data.tool_call_id ?? null,
                    };
                });
        } catch (err) {
            console.error("⚠️  Firestore getHistory error:", err);
            return [];
        }
    },

    /**
     * Elimina el historial de un usuario.
     */
    async clearHistory(userId: string) {
        try {
            const db = getDb();
            const snapshot = await db
                .collection("conversations")
                .doc(userId)
                .collection("messages")
                .get();

            const batch = db.batch();
            snapshot.docs.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
        } catch (err) {
            console.error("⚠️  Firestore clearHistory error:", err);
        }
    },
};
