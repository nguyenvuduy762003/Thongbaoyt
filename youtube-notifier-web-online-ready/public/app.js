const $ = (id) => document.getElementById(id);

const channelsEl = $("channels");
const statusEl = $("status");
const logsEl = $("logs");

window.addEventListener("load", () => {
  setTimeout(() => {
    $("loadingScreen")?.classList.add("hide");
  }, 700);
});

$("scrollStatus").onclick = () => {
  $("statusBox").scrollIntoView({ behavior: "smooth", block: "start" });
};

function getAdminKey() {
  return $("adminKey").value.trim();
}

function headers() {
  return {
    "Content-Type": "application/json",
    "x-admin-key": getAdminKey()
  };
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function addChannelRow(name = "", channelId = "") {
  const row = document.createElement("div");
  row.className = "channel-row";
  row.innerHTML = `
    <label>
      Tên kênh
      <input class="channel-name" placeholder="Ví dụ: Kênh A" value="${escapeHtml(name)}" />
    </label>
    <label>
      Link kênh / @handle / Channel ID
      <input class="channel-id" placeholder="https://youtube.com/@kenh hoặc UC..." value="${escapeHtml(channelId)}" />
    </label>
    <button class="remove" type="button">Xóa</button>
  `;
  row.querySelector(".remove").onclick = () => row.remove();
  channelsEl.appendChild(row);
}

function getChannelsFromForm() {
  return [...document.querySelectorAll(".channel-row")]
    .map(row => ({
      name: row.querySelector(".channel-name").value.trim(),
      input: row.querySelector(".channel-id").value.trim()
    }))
    .filter(item => item.input);
}

function renderLogs(logs = []) {
  logsEl.innerHTML = "";
  if (!logs.length) {
    logsEl.innerHTML = `<div class="log">Chưa có log.</div>`;
    return;
  }

  for (const log of logs) {
    const item = document.createElement("div");
    item.className = `log ${log.level || ""}`;
    item.textContent = log.message || JSON.stringify(log);
    logsEl.appendChild(item);
  }
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      ...headers(),
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || data.message || "Có lỗi xảy ra.");
  }
  return data;
}

async function loadStatus() {
  try {
    const key = getAdminKey();
    if (!key) {
      statusEl.textContent = "Nhập ADMIN_KEY để tải trạng thái.";
      return;
    }

    const data = await api(`/api/status?key=${encodeURIComponent(key)}`);

    $("chatId").value = data.config.telegramChatId || "";
    channelsEl.innerHTML = "";

    for (const ch of data.config.channels || []) {
      addChannelRow(ch.name, ch.channelId);
    }

    if (!data.config.channels?.length) addChannelRow();

    statusEl.innerHTML = `
      <b>Telegram token:</b> ${escapeHtml(data.config.telegramBotToken || "chưa có")}<br>
      <b>Chat ID:</b> ${escapeHtml(data.config.telegramChatId || "chưa có")}<br>
      <b>Số kênh:</b> ${(data.config.channels || []).length}<br>
      <b>Kiểm tra lần cuối:</b> ${data.state.lastCheckedAt || "chưa có"}
    `;

    renderLogs(data.state.logs || []);
  } catch (err) {
    statusEl.textContent = err.message;
  }
}

$("addChannel").onclick = () => addChannelRow();
$("reloadStatus").onclick = loadStatus;

$("saveConfig").onclick = async () => {
  try {
    statusEl.textContent = "Đang lưu cấu hình...";
    const data = await api("/api/config", {
      method: "POST",
      body: JSON.stringify({
        adminKey: getAdminKey(),
        telegramBotToken: $("botToken").value.trim(),
        telegramChatId: $("chatId").value.trim(),
        channels: getChannelsFromForm()
      })
    });
    statusEl.textContent = data.message;
    await loadStatus();
  } catch (err) {
    statusEl.textContent = err.message;
  }
};

$("testTelegram").onclick = async () => {
  try {
    statusEl.textContent = "Đang gửi tin test...";
    const data = await api("/api/test-telegram", {
      method: "POST",
      body: JSON.stringify({ adminKey: getAdminKey() })
    });
    statusEl.textContent = data.message;
  } catch (err) {
    statusEl.textContent = err.message;
  }
};

$("checkNow").onclick = async () => {
  try {
    statusEl.textContent = "Đang kiểm tra video mới...";
    const data = await api("/api/check-now", {
      method: "POST",
      body: JSON.stringify({ adminKey: getAdminKey(), forceSend: false })
    });
    renderLogs(data.logs || []);
    statusEl.textContent = "Đã kiểm tra xong.";
  } catch (err) {
    statusEl.textContent = err.message;
  }
};

$("forceSend").onclick = async () => {
  try {
    statusEl.textContent = "Đang gửi thử video mới nhất...";
    const data = await api("/api/check-now", {
      method: "POST",
      body: JSON.stringify({ adminKey: getAdminKey(), forceSend: true })
    });
    renderLogs(data.logs || []);
    statusEl.textContent = "Đã gửi thử video mới nhất nếu có dữ liệu.";
  } catch (err) {
    statusEl.textContent = err.message;
  }
};

addChannelRow();
