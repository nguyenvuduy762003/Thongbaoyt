require("dotenv").config();

const express = require("express");
const axios = require("axios");
const xml2js = require("xml2js");
const cron = require("node-cron");
const helmet = require("helmet");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || "change-me-now";
const CHECK_INTERVAL_CRON = process.env.CHECK_INTERVAL_CRON || "*/1 * * * *";

const DATA_DIR = path.join(__dirname, "data");
const CONFIG_FILE = path.join(DATA_DIR, "config.json");
const STATE_FILE = path.join(DATA_DIR, "state.json");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "public")));

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error("Không đọc được JSON:", file, err.message);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function maskToken(token = "") {
  if (!token) return "";
  if (token.length <= 12) return "********";
  return token.slice(0, 7) + "..." + token.slice(-6);
}

function requireAdmin(req, res, next) {
  const key =
    req.headers["x-admin-key"] ||
    req.body?.adminKey ||
    req.query?.key;

  if (!key || key !== ADMIN_KEY) {
    return res.status(401).json({
      ok: false,
      error: "Sai ADMIN_KEY. Hãy nhập đúng mã quản trị trong file .env"
    });
  }
  next();
}

async function resolveChannelId(input) {
  const raw = String(input || "").trim();
  if (!raw) throw new Error("Thiếu link kênh hoặc Channel ID.");

  const direct = raw.match(/^(UC[a-zA-Z0-9_-]{20,})$/);
  if (direct) return direct[1];

  const channelUrl = raw.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
  if (channelUrl) return channelUrl[1];

  const feedUrl = raw.match(/[?&]channel_id=(UC[a-zA-Z0-9_-]{20,})/);
  if (feedUrl) return feedUrl[1];

  // Với @handle hoặc URL dạng /@tenkenh, thử đọc HTML public của kênh để tìm channelId.
  // Cách này có thể thay đổi nếu YouTube thay đổi HTML.
  let url = raw;
  if (raw.startsWith("@")) url = `https://www.youtube.com/${raw}`;
  if (!/^https?:\/\//i.test(url) && raw.includes("@")) {
    url = `https://www.youtube.com/${raw.replace(/^\/+/, "")}`;
  }

  if (/^https?:\/\/(www\.)?youtube\.com\//i.test(url)) {
    const html = (await axios.get(url, {
      timeout: 15000,
      headers: {
        "User-Agent": "Mozilla/5.0 YouTube Telegram Notifier"
      }
    })).data;

    const patterns = [
      /"channelId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /"externalId":"(UC[a-zA-Z0-9_-]{20,})"/,
      /\/channel\/(UC[a-zA-Z0-9_-]{20,})/,
      /<meta itemprop="channelId" content="(UC[a-zA-Z0-9_-]{20,})"/
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match) return match[1];
    }
  }

  throw new Error("Không tìm được Channel ID. Hãy thử vào kênh YouTube > Share channel > Copy channel ID, rồi dán ID bắt đầu bằng UC...");
}

async function fetchLatestVideo(channelId) {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;

  const response = await axios.get(feedUrl, {
    timeout: 15000,
    headers: {
      "User-Agent": "YouTube Telegram Notifier"
    }
  });

  const parsed = await xml2js.parseStringPromise(response.data, {
    explicitArray: false,
    mergeAttrs: true
  });

  const entry = parsed?.feed?.entry;
  if (!entry) return null;

  const latest = Array.isArray(entry) ? entry[0] : entry;
  const videoId = latest["yt:videoId"] || latest.videoId || "";
  const title = latest.title || "Video mới";
  const link = latest.link?.href || `https://www.youtube.com/watch?v=${videoId}`;
  const published = latest.published || "";

  return {
    videoId,
    title,
    link,
    published,
    channelId
  };
}

async function sendTelegramMessage(botToken, chatId, text) {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  const response = await axios.post(url, {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: false
  }, {
    timeout: 15000
  });

  return response.data;
}

function buildMessage(video, channelName) {
  const safeTitle = String(video.title)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const safeChannel = String(channelName || video.channelId)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return `🔔 <b>Kênh ${safeChannel} vừa ra video mới!</b>\n\n🎬 ${safeTitle}\n\n▶️ ${video.link}`;
}

async function checkNow({ forceSend = false } = {}) {
  const config = readJson(CONFIG_FILE, {
    telegramBotToken: "",
    telegramChatId: "",
    channels: []
  });

  const state = readJson(STATE_FILE, {
    lastVideoIds: {},
    lastCheckedAt: null,
    logs: []
  });

  const logs = [];

  if (!config.telegramBotToken || !config.telegramChatId) {
    const msg = "Chưa cấu hình Telegram bot token hoặc chat ID.";
    logs.push({ level: "warning", message: msg });
    return { ok: false, logs };
  }

  if (!Array.isArray(config.channels) || config.channels.length === 0) {
    const msg = "Chưa thêm kênh YouTube nào.";
    logs.push({ level: "warning", message: msg });
    return { ok: false, logs };
  }

  for (const channel of config.channels) {
    try {
      const latest = await fetchLatestVideo(channel.channelId);

      if (!latest?.videoId) {
        logs.push({
          level: "warning",
          message: `Không thấy video mới nhất của kênh ${channel.name || channel.channelId}.`
        });
        continue;
      }

      const lastVideoId = state.lastVideoIds[channel.channelId];

      if (!lastVideoId) {
        state.lastVideoIds[channel.channelId] = latest.videoId;
        logs.push({
          level: "info",
          message: `Lần đầu theo dõi ${channel.name || channel.channelId}: đã lưu video mới nhất, chưa gửi để tránh spam.`
        });
        continue;
      }

      if (forceSend || latest.videoId !== lastVideoId) {
        const message = buildMessage(latest, channel.name);
        await sendTelegramMessage(config.telegramBotToken, config.telegramChatId, message);
        state.lastVideoIds[channel.channelId] = latest.videoId;

        logs.push({
          level: "success",
          message: `Đã gửi thông báo: ${latest.title}`,
          video: latest
        });
      } else {
        logs.push({
          level: "info",
          message: `Không có video mới: ${channel.name || channel.channelId}`
        });
      }
    } catch (err) {
      logs.push({
        level: "error",
        message: `${channel.name || channel.channelId}: ${err.message}`
      });
    }
  }

  state.lastCheckedAt = new Date().toISOString();
  state.logs = [...logs, ...(state.logs || [])].slice(0, 50);
  writeJson(STATE_FILE, state);

  return { ok: true, logs, state };
}

app.get("/api/status", requireAdmin, (req, res) => {
  const config = readJson(CONFIG_FILE, {
    telegramBotToken: "",
    telegramChatId: "",
    channels: []
  });
  const state = readJson(STATE_FILE, {
    lastVideoIds: {},
    lastCheckedAt: null,
    logs: []
  });

  res.json({
    ok: true,
    config: {
      telegramBotToken: maskToken(config.telegramBotToken),
      telegramChatId: config.telegramChatId ? String(config.telegramChatId) : "",
      channels: config.channels || []
    },
    state
  });
});

app.post("/api/resolve-channel", requireAdmin, async (req, res) => {
  try {
    const channelId = await resolveChannelId(req.body.input);
    res.json({ ok: true, channelId });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post("/api/config", requireAdmin, async (req, res) => {
  try {
    const oldConfig = readJson(CONFIG_FILE, {
      telegramBotToken: "",
      telegramChatId: "",
      channels: []
    });

    const telegramBotToken = String(req.body.telegramBotToken || oldConfig.telegramBotToken || "").trim();
    const telegramChatId = String(req.body.telegramChatId || oldConfig.telegramChatId || "").trim();

    const channelsInput = Array.isArray(req.body.channels) ? req.body.channels : [];
    const channels = [];

    for (const item of channelsInput) {
      const channelId = await resolveChannelId(item.channelId || item.url || item.input);
      channels.push({
        name: String(item.name || "").trim() || channelId,
        channelId
      });
    }

    const newConfig = {
      telegramBotToken,
      telegramChatId,
      channels
    };

    writeJson(CONFIG_FILE, newConfig);

    res.json({
      ok: true,
      message: "Đã lưu cấu hình.",
      config: {
        telegramBotToken: maskToken(telegramBotToken),
        telegramChatId,
        channels
      }
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post("/api/test-telegram", requireAdmin, async (req, res) => {
  try {
    const config = readJson(CONFIG_FILE, {
      telegramBotToken: "",
      telegramChatId: "",
      channels: []
    });

    if (!config.telegramBotToken || !config.telegramChatId) {
      return res.status(400).json({
        ok: false,
        error: "Chưa cấu hình Telegram bot token hoặc chat ID."
      });
    }

    await sendTelegramMessage(
      config.telegramBotToken,
      config.telegramChatId,
      "✅ Test thành công! Bot đã gửi được tin nhắn từ web theo dõi YouTube."
    );

    res.json({ ok: true, message: "Đã gửi tin test Telegram." });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post("/api/check-now", requireAdmin, async (req, res) => {
  const result = await checkNow({ forceSend: Boolean(req.body.forceSend) });
  res.json(result);
});

cron.schedule(CHECK_INTERVAL_CRON, async () => {
  console.log(`[${new Date().toISOString()}] Đang kiểm tra video mới...`);
  const result = await checkNow();
  for (const log of result.logs || []) {
    console.log(`[${log.level}] ${log.message}`);
  }
});

app.listen(PORT, () => {
  console.log(`YouTube Telegram Notifier chạy tại http://localhost:${PORT}`);
  console.log(`Cron: ${CHECK_INTERVAL_CRON}`);
});