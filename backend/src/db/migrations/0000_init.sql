CREATE TYPE "public"."feed_event_kind" AS ENUM('opened', 'closed', 'mulliganed', 'liquidated');--> statement-breakpoint
CREATE TYPE "public"."position_status" AS ENUM('pending_open', 'open', 'pending_close', 'pending_mulligan', 'closed', 'mulliganed', 'liquidated', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."side" AS ENUM('long', 'short');--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "feed_event_kind" NOT NULL,
	"position" text NOT NULL,
	"owner" text NOT NULL,
	"symbol" text NOT NULL,
	"side" "side" NOT NULL,
	"amount" numeric(20, 0) NOT NULL,
	"tx_sig" text,
	"slot" bigint,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pool_snapshots" (
	"ts" bigint PRIMARY KEY NOT NULL,
	"assets" numeric(20, 0) NOT NULL,
	"reserved" numeric(20, 0) NOT NULL,
	"premiums" numeric(20, 0) NOT NULL,
	"refunds" numeric(20, 0) NOT NULL,
	"utilization_bps" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"pubkey" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"market" text NOT NULL,
	"symbol" text NOT NULL,
	"side" "side" NOT NULL,
	"status" "position_status" NOT NULL,
	"collateral" numeric(20, 0) NOT NULL,
	"size_usd" numeric(20, 0) NOT NULL,
	"leverage_x10" integer NOT NULL,
	"entry_price" numeric(20, 0),
	"exit_price" numeric(20, 0),
	"pnl" numeric(20, 0) NOT NULL,
	"refund" numeric(20, 0) NOT NULL,
	"mulligan_window_s" integer,
	"mulligan_until" bigint,
	"mulligan_premium" numeric(20, 0) NOT NULL,
	"opened_at" bigint,
	"closed_at" bigint,
	"slot" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_candles" (
	"symbol" text NOT NULL,
	"minute" bigint NOT NULL,
	"open" double precision NOT NULL,
	"high" double precision NOT NULL,
	"low" double precision NOT NULL,
	"close" double precision NOT NULL,
	CONSTRAINT "price_candles_symbol_minute_pk" PRIMARY KEY("symbol","minute")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"privy_user_id" text PRIMARY KEY NOT NULL,
	"wallet" text NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"faucet_claims" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "users_wallet_unique" UNIQUE("wallet")
);
--> statement-breakpoint
CREATE INDEX "events_created_at_idx" ON "events" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "events_owner_idx" ON "events" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "positions_owner_idx" ON "positions" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "positions_status_idx" ON "positions" USING btree ("status");