const { Telegraf } = require('telegraf');
const { ethers } = require('ethers');
const axios = require('axios');

// --- CONFIGURATION ---
const CONFIG = {
    BOT_TOKEN: "8632012273:AAFJhlvSeRFoz5gqHLThm6lw7cPToZsZPSc", // Telegram Bot Token  ",
    RPC_URL: "https://bsc-dataseed.binance.org/",
    API_KEY: "9CK6NNKJIKD4VTMD9JNQYRN3CG26EPHNEE", // BscScan API Key
    USDT_CONTRACT: "0x55d398326f99059fF775485246999027B3197955" // BSC USDT Address
};

const bot = new Telegraf(CONFIG.BOT_TOKEN);
const provider = new ethers.JsonRpcProvider(CONFIG.RPC_URL);

// Minimal ABI for USDT Balance
const minABI = ["function balanceOf(address) view returns (uint256)"];

// --- HELPER FUNCTIONS ---
const formatAddr = (addr) => `${addr.slice(0, 6)}...${addr.slice(-4)}`;

bot.start((ctx) => {
    ctx.reply("👋 Namaste Bhai!\n\nMain BSC ka Smart Tracker hoon. Mujhe koi bhi **Wallet Address** ya **Transaction Hash** bhejo, main poori detail nikaal dunga.");
});

bot.on('text', async (ctx) => {
    const input = ctx.message.text.trim();

    if (!input.startsWith('0x')) {
        return ctx.reply("❌ Bhai, input hamesha '0x' se start hona chahiye.");
    }

    const loading = await ctx.reply("🔍 Blockchain scan kar raha hoon...");

    try {
        // CASE 1: WALLET ADDRESS (Balance + Latest 5 TX)
        if (input.length === 42) {
            // BNB Balance
            const bnbBal = await provider.getBalance(input);
            // USDT Balance
            const usdtContract = new ethers.Contract(CONFIG.USDT_CONTRACT, minABI, provider);
            const usdtBal = await usdtContract.balanceOf(input);
            // History from BscScan
            const historyUrl = `https://api.bscscan.com/api?module=account&action=txlist&address=${input}&page=1&offset=5&sort=desc&apikey=${CONFIG.API_KEY}`;
            const res = await axios.get(historyUrl);

            let msg = `💰 **WALLET PORTFOLIO**\n` +
                      `───────────────────\n` +
                      `📍 **Address:** \`${input}\`\n\n` +
                      `🪙 **BNB Balance:** \`${ethers.formatEther(bnbBal).slice(0, 8)}\`\n` +
                      `💵 **USDT Balance:** \`${ethers.formatUnits(usdtBal, 18).split('.')[0]} USDT\`\n\n` +
                      `🕒 **Latest Transactions:**\n`;

            if (res.data.status === "1") {
                res.data.result.forEach((tx, i) => {
                    const value = ethers.formatEther(tx.value).slice(0, 6);
                    const type = tx.from.toLowerCase() === input.toLowerCase() ? "📤 OUT" : "📥 IN";
                    msg += `• ${type} | ${value} BNB | [Hash](https://bscscan.com/tx/${tx.hash})\n`;
                });
            } else {
                msg += "_No recent transactions found._";
            }

            await ctx.telegram.editMessageText(ctx.chat.id, loading.message_id, null, msg, { 
                parse_mode: 'Markdown', 
                disable_web_page_preview: true 
            });
        }

        // CASE 2: TRANSACTION HASH ID
        else if (input.length > 60) {
            const [tx, receipt] = await Promise.all([
                provider.getTransaction(input),
                provider.getTransactionReceipt(input)
            ]);

            if (!tx) throw new Error("TX Not Found");

            const status = receipt.status === 1 ? "✅ Success" : "❌ Failed";
            const gasFee = ethers.formatEther(receipt.gasUsed * receipt.gasPrice);

            const msg = `📄 **TRANSACTION DETAILS**\n` +
                        `───────────────────\n` +
                        `📌 **Status:** ${status}\n` +
                        `🔢 **Block:** ${receipt.blockNumber}\n\n` +
                        `👤 **From:** \`${tx.from}\`\n` +
                        `🛡️ **To:** \`${tx.to || "Contract Deployment"}\`\n\n` +
                        `💰 **Value:** ${ethers.formatEther(tx.value)} BNB\n` +
                        `⛽ **Gas Fee:** ${gasFee} BNB\n\n` +
                        `🔗 [View on BscScan](https://bscscan.com/tx/${input})`;

            await ctx.telegram.editMessageText(ctx.chat.id, loading.message_id, null, msg, { 
                parse_mode: 'Markdown',
                disable_web_page_preview: false 
            });
        }

    } catch (e) {
        console.error(e);
        ctx.telegram.editMessageText(ctx.chat.id, loading.message_id, null, "❌ Error: Data dhoondne mein dikkat hui. Check karo ki details sahi hain.");
    }
});

// --- PERMANENT ONLINE LOGIC ---
bot.launch().then(() => {
    console.log("🚀 Bot is running 24/7. Use PM2 to keep it alive!");
}).catch((err) => {
    console.error("Critical Launch Error:", err);
});

// Handle graceful stops
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
// Render fix: Ek dummy server banana padega
const http = require('http');
http.createServer((req, res) => {
    res.write('Bot is running!');
    res.end();
}).listen(process.env.PORT || 3000);