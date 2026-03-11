#!/bin/bash
# deploy.sh — Despliega OpenNext en Google Cloud Run (sin Secret Manager)

set -e

PROJECT_ID="modo-ia-dashboasrd"
REGION="us-central1"
SERVICE_NAME="opennext"
IMAGE="gcr.io/$PROJECT_ID/$SERVICE_NAME"

# Leer variables del .env local
BOT_TOKEN=$(grep ^TELEGRAM_BOT_TOKEN .env | cut -d '"' -f2)
USER_IDS=$(grep ^TELEGRAM_ALLOWED_USER_IDS .env | cut -d '"' -f2)
GROQ_KEY=$(grep ^GROQ_API_KEY .env | cut -d '"' -f2)
OPENROUTER_KEY=$(grep ^OPENROUTER_API_KEY .env | cut -d '"' -f2)

echo "📦 Construyendo imagen Docker con Cloud Build..."
gcloud builds submit --tag "$IMAGE" --project "$PROJECT_ID"

echo "🚀 Desplegando en Cloud Run..."
gcloud run deploy "$SERVICE_NAME" \
  --image "$IMAGE" \
  --platform managed \
  --region "$REGION" \
  --project "$PROJECT_ID" \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,TELEGRAM_BOT_TOKEN=$BOT_TOKEN,TELEGRAM_ALLOWED_USER_IDS=$USER_IDS,GROQ_API_KEY=$GROQ_KEY,OPENROUTER_API_KEY=$OPENROUTER_KEY" \
  --service-account "firebase-adminsdk-fbsvc@$PROJECT_ID.iam.gserviceaccount.com" \
  --memory 256Mi \
  --min-instances 0 \
  --max-instances 1

# Obtener URL del servicio
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" \
  --platform managed \
  --region "$REGION" \
  --project "$PROJECT_ID" \
  --format "value(status.url)")

echo ""
echo "✅ Desplegado en: $SERVICE_URL"
echo ""
echo "📡 Registrando webhook en Telegram..."

WEBHOOK_URL="$SERVICE_URL/webhook"
curl -s "https://api.telegram.org/bot$BOT_TOKEN/setWebhook?url=$WEBHOOK_URL" | python3 -m json.tool

echo ""
echo "🎉 OpenNext ahora está disponible 24/7 en: $SERVICE_URL"
