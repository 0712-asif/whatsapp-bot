require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const Anthropic = require('@anthropic-ai/sdk');

// ─── CONFIG ───────────────────────────────────────────
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const BUSY_MODE = false; // true = reply only when you haven't replied in 10 mins
const KEYWORDS = ["help", "price", "available", "hello", "hi"]; // auto-reply triggers
// ──────────────────────────────────────────────────────

const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY });

// Track last time YOU replied (for busy mode)
const lastReplied = {};

// Your personal AI personality/context
const SYSTEM_PROMPT = `You are a helpful personal assistant replying on behalf of the user on WhatsApp.
- Keep replies short, friendly and natural (like a real person texting)
- If someone asks if you're a bot, say you're a smart assistant
- Reply in the same language the person used
- If someone asks about availability, say "I'll get back to you shortly"
- Never be rude or ignore anyone`;

const client = new Client({
    authStrategy: new LocalAuth(), // saves session so no QR scan every time
    puppeteer: { args: ['--no-sandbox'] }
});

// Show QR code to scan once
client.on('qr', qr => {
    console.log('📱 Scan this QR code with your WhatsApp:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ WhatsApp Bot is LIVE and running 24/7!');
});

// ─── MAIN LOGIC: Handle every incoming message ────────
client.on('message', async (message) => {
    try {
        // Skip group messages (optional — remove this to reply in groups too)
        if (message.from.includes('@g.us')) return;

        // Skip your own messages
        if (message.fromMe) return;

        const sender = message.from;
        const text = message.body?.toLowerCase() || '';
        const now = Date.now();

        // ── Condition 1: KEYWORD mode ──
        const hasKeyword = KEYWORDS.some(k => text.includes(k));

        // ── Condition 2: BUSY mode (no reply from you in 10 mins) ──
        const isBusy = !lastReplied[sender] || (now - lastReplied[sender]) > 600000;

        // ── Condition 3: ALL messages ──
        const shouldReply = true; // Change to: hasKeyword || isBusy for selective mode

        if (!shouldReply) return;

        console.log(`📩 Message from ${sender}: ${message.body}`);

        // Send to Claude API
        const response = await anthropic.messages.create({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 300,
            system: SYSTEM_PROMPT,
            messages: [
                { role: 'user', content: message.body }
            ]
        });

        const reply = response.content[0].text;

        // Small delay so it feels human (2-4 seconds)
        await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 2000));

        // Send reply
        await message.reply(reply);
        console.log(`✅ Replied: ${reply}`);

    } catch (error) {
        console.error('❌ Error:', error.message);
    }
});

// Track when YOU send a message (for busy mode)
client.on('message_create', (message) => {
    if (message.fromMe) {
        lastReplied[message.to] = Date.now();
    }
});

client.initialize();