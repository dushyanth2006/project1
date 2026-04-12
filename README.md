# NetPulse

NetPulse is a full-stack real-time network performance monitoring dashboard. It measures latency, download, and upload speeds, tracks the history locally, and provides a sleek dark-themed UI using Tailwind CSS and Chart.js.

## Running Locally

1. Run `npm install`
2. Run `npm start` (or `node server.js`)
3. Open `http://localhost:8080` in your browser.

## Cloud Run Deployment

To deploy this application to Google Cloud Run, run the following command:

```bash
gcloud run deploy netpulse \
  --source . \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --memory 512Mi
```
