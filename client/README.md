# Milk Sales Tracker – Client

Frontend for tracking daily milk sales, customers & credit balances, payments, and daily milk stock.

Built with TanStack Start, React, Tailwind CSS, and shadcn/ui.

## Local Development

```sh
npm install
npm run dev      # http://localhost:8080 (expects Flask API at VITE_API_URL or http://127.0.0.1:5000)
```

## Production Build (Railway / Node)

```sh
VITE_API_URL=https://<your-backend>.up.railway.app npm run build
npm run start    # runs node .output/server/index.mjs on HOST=0.0.0.0 and PORT
```
