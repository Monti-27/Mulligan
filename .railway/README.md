# Mulligan devnet on Railway

Run the Railway CLI from the Mulligan workspace. The deployment uses the production environment of the mulligan-devnet project and the Solana devnet program.

```sh
npm ci --prefix .railway
railway status
railway config plan
railway config apply
railway domain --service web --port 3000
railway domain --service api --port 4000
```

The API uses Railway Postgres and a private Redis database. The redis-http service exposes Redis inside the project using the REST protocol expected by the existing SDK. Only web and api need public domains. The frontend reads its API URL and Privy app ID at build time, so provision the domains before uploading either app.

Store signing credentials and provider secrets in the api service variables. The API needs the configured devnet gas and executor wallets, Helius HTTPS and WebSocket URLs, the webhook secret, Privy app ID, app secret and verification key, and the Hermes URL and access token. The dedicated Redis REST token belongs to the api service and is referenced by redis-http. The API pre-deploy command runs the checked-in Drizzle migrations against the Railway database. If moving an active installation, check the source database for records and transfer them before switching traffic.

```sh
railway up .railway/redis-http --path-as-root --service redis-http --environment production --detach
railway up --service api --environment production --detach
railway deployment list --service api
railway up --service web --environment production --detach
railway deployment list --service web
```

Check the API's public /health response for status ok and all five checks. Add the web origin to the Mulligan Privy app's allowed origins. Register a raw devnet Helius webhook for the Mulligan program at the API's /webhooks/helius endpoint with the Authorization header set to HELIUS_WEBHOOK_SECRET. Confirm sign-in, the devnet faucet, order execution and indexed history in the live UI before publishing the demo link.
