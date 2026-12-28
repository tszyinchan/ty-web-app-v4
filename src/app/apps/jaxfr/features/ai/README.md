# AI Assistant Setup (`ai-chat`)

The `/ai` page calls the Supabase Edge Function `supabase/functions/ai-chat`.
Every database query runs with the signed-in user's own JWT, so Postgres RLS still applies.
All tools are read-only (`search_articles`, `search_blog`, `attendance_stats`, `yyhome_activity`, `yyhome_fridge`, `yyhome_prices`, `query_daily_log`, `query_workouts`, `query_ledger`).

## 1. Deploy the Edge Function

```powershell
supabase functions deploy ai-chat
```

## 2. Set Provider Secrets (pick one)

`ai-chat` speaks the OpenAI `/chat/completions` format, so you can swap providers using secrets only.

### Option A: Cloudflare Workers AI (free 10,000 Neurons/day, no training on customer content)

```powershell
supabase secrets set AI_BASE_URL="https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1"
supabase secrets set AI_API_KEY="<CLOUDFLARE_API_TOKEN>"
supabase secrets set AI_MODEL="@cf/meta/llama-3.3-70b-instruct-fp8-fast"
```

(Or any smaller Qwen/Llama model enabled in your Cloudflare Workers AI catalog that supports tool calling.)

### Option B: Google AI Studio / Gemini API (uses your monthly USD 10 Google AI Pro credit after claiming in AI Studio Billing)

```powershell
supabase secrets set AI_BASE_URL="https://generativelanguage.googleapis.com/v1beta/openai"
supabase secrets set AI_API_KEY="<GEMINI_API_KEY>"
supabase secrets set AI_MODEL="gemini-3.1-flash-lite"
```

### Option C: Groq (fast free tier)

```powershell
supabase secrets set AI_BASE_URL="https://api.groq.com/openai/v1"
supabase secrets set AI_API_KEY="<GROQ_API_KEY>"
supabase secrets set AI_MODEL="llama-3.3-70b-versatile"
```

### Optional: Temperature

Some reasoning models reject a custom `temperature`. Disable it with:

```powershell
supabase secrets set AI_TEMPERATURE="off"
```

## 3. Optional: Show the tile on Welcome

Super Admin can open `/ai` immediately. To add the tile on `/welcome` and in user access grants, run `ai.schema.sql` in the Supabase SQL Editor.
