# Groupmate

An AI chat that talks like a friendly university group mate. Blue, simple and easy to read.

## What it does

- Replies appear word by word, and you can stop them or try again
- Keeps your chats in your own browser
- Shows code, lists and tables properly, with a copy button for code
- Light and dark blue themes, on phones and computers
- Runs on Google Gemini's free plan

## Put it online with Vercel

1. Get a free key from [Google AI Studio](https://aistudio.google.com/api-keys).
2. In [Vercel](https://vercel.com/new), import this repo and keep the default settings.
3. Under **Environment Variables**, add `GEMINI_API_KEY` with your key as the value, then deploy.

Never put the key in the code or in GitHub.

**Without a key:** the app tries the free monthly AI credit on your Vercel account. Vercel only unlocks it after you add a credit card.

Everyone who uses your site shares its limit. Visitors can also add their own key under **API key**.

## Run it on your computer

You need Node 22 or newer. There is nothing to install.

```bash
cp .env.example .env   # then paste your key into .env
npm start
```

Open http://localhost:3000. Run the tests with `npm test`.

## Keep your key safe

Never put a key in the code or commit `.env`. On Vercel the key stays on the server, and visitors can't see it.

## Change the personality

Edit `PERSONA` in `public/groupmate.js`.

## Files

| Path | What it is |
| :-- | :-- |
| `public/` | The page, the design and the personality |
| `api/chat.js` | Sends messages to Gemini and keeps the key private |
| `scripts/dev.js` | The local server |
| `tests/` | Automatic checks |
| `old-version/` | The first version of this project |
