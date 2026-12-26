#!/usr/bin/env bash
# ==============================================================================
# AbsoluteCinema - Google Cloud Run Deployment Script
# Deploys AbsoluteCinema to Google Cloud Run (Free Tier Compatible: 2M requests/mo)
# ==============================================================================

set -e

SERVICE_NAME="absolute-cinema"
REGION="us-central1"

echo "======================================================"
echo "🎬 AbsoluteCinema: Google Cloud Run Deployment"
echo "======================================================"

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo "❌ Error: Google Cloud SDK (gcloud) is not installed."
    echo "👉 Please install it from: https://cloud.google.com/sdk/docs/install"
    exit 1
fi

# Check active project
CURRENT_PROJECT=$(gcloud config get-value project 2>/dev/null || true)
if [ -z "$CURRENT_PROJECT" ]; then
    echo "⚠️ No active Google Cloud project detected."
    echo "Please run: gcloud config set project YOUR_PROJECT_ID"
    exit 1
fi

echo "🔹 Active GCP Project: $CURRENT_PROJECT"
echo "🔹 Target Service: $SERVICE_NAME"
echo "🔹 Target Region: $REGION"
echo ""

echo "🚀 Deploying AbsoluteCinema container directly to Google Cloud Run..."
gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --region "$REGION" \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars="NODE_ENV=production"

echo ""
echo "======================================================"
echo "✅ Deployment complete!"
echo "🎬 Obtain your public Devpost submission URL above."
echo "======================================================"
