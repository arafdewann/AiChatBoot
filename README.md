<img src="docs/logo.png" width="110" alt="Groupmate logo: a robot face inside a chat bubble" />

# Groupmate

An AI chat that talks like your friendliest university buddy, emojis included. It's blue, simple and easy to read.

### [Open the app](https://aichatbot-three-omega.vercel.app)

![Groupmate on a computer in the light theme and on a phone in the dark theme](docs/preview.png)

## How to use it

1. **Open the app.** You don't need an account.
2. **Type your question** at the bottom, or tap one of the ready-made ones.
3. **Send it.** Tap the arrow. On a computer you can press Enter, and Shift + Enter makes a new line.
4. **Keep talking.** Groupmate remembers what you said in that chat, so you can just say "explain it again, but simpler".

If you see **Add key**, the app needs a free Google Gemini key before it can reply. [Here's how to add one](#add-your-own-free-key).

### Things to ask

| You want to | Try saying |
| :-- | :-- |
| Understand something | "Explain recursion like I missed the lecture" |
| Get ready for an exam | "Quiz me on databases, one question at a time" |
| Fix your code | "Why does this loop never stop?" and paste the code |
| Improve your writing | "Make my email to the professor sound better" |
| Plan group work | "Split this project between 4 people" |

### What the buttons do

| Button | What it does |
| :-- | :-- |
| **New chat** or **+** | Starts a fresh chat |
| **Three lines** (on a phone) | Opens your saved chats, the theme and the API key |
| **Square** | Stops a reply while it's being written |
| **Copy** or **Copy code** | Copies the reply, or just the code |
| **Try again** | Writes the last reply again |
| **Bin** | Deletes a chat. Tap **Undo** within a few seconds to get it back |
| **Dark theme** or **Light theme** | Changes the colours |

### Add your own free key

1. Sign in to [Google AI Studio](https://aistudio.google.com/api-keys) with a Google account and create an API key.
2. In the app, tap **Add key**, or open the menu and tap **API key**.
3. Paste your key and tap **Save key**.

The key is saved only in your browser and sent only to Google. Don't save it on a shared computer. To remove it, open **API key** again and tap **Remove key**.

### Good to know

- **Check important answers.** Groupmate is an AI and can be wrong.
- **Leave out private details.** On Google's free plan, chats may be used to improve Google's products.
- **Chats stay in your browser.** They don't move to your other devices, and clearing your browser data deletes them.

## If something goes wrong

| Message | What to do |
| :-- | :-- |
| There's no API key yet | Add a key using the steps above |
| Google didn't accept that API key | Copy the whole key again and save it |
| That's a lot of messages at once | Wait a minute, then try again |
| The free limit is used up for now | Wait a minute. If it still happens, try again tomorrow |
| You're offline or the connection dropped | Check your internet, then tap **Try again** |

## Put your own copy online

1. Fork this repo, then import it in [Vercel](https://vercel.com/new) with the default settings.
2. Under **Environment Variables**, add `GEMINI_API_KEY` with your key as the value.
3. Deploy. If you add or change the key later, redeploy so the app picks it up.

Everyone who visits then shares your key's free limit, and nobody has to add their own. To keep it free, don't turn on billing for that Google project.

Without a key, the app tries the free monthly AI credit on your Vercel account, which Vercel only unlocks after you add a credit card.

## Run it on your computer

You need [Node 22](https://nodejs.org). There is nothing else to install.

```bash
git clone https://github.com/arafdewann/AiChatBoot.git
cd AiChatBoot
cp .env.example .env
npm start
```

Paste your key into `.env` before `npm start`, then open http://localhost:3000.

## Keep keys safe

Never put a key in the code. Git ignores `.env`, and a check runs on every push to look for keys. If one ever gets into GitHub, delete that key in Google AI Studio and make a new one.

## Change it

| To change | Edit |
| :-- | :-- |
| How Groupmate talks | `PERSONA` in `public/groupmate.js` |
| Colours | The top of `public/style.css` |
| The ready-made questions | `STARTERS` in `public/app.js` |
| Limits and the server code | `api/chat.js` |

Run `npm test` after a change. The first version of this project is in `old-version/`.

Made by [MD Arafat](https://github.com/arafdewann).
