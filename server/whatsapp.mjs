import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import { db, WA_AUTH_DIR, UPLOADS_DIR, getSettings, findOrCreateCustomer, normalizePhone } from './db.mjs';
import { processCustomerMessage } from './ai.mjs';

const logger = pino({ level: 'silent' });

class WhatsAppManager {
  constructor() {
    this.sock = null;
    this.status = 'disconnected'; // disconnected | connecting | qr_ready | pairing_code_ready | connected
    this.qrDataUrl = '';
    this.pairingCode = '';
    this.pairingPhone = '';
    this.phoneInfo = null;
    this.lastError = '';
    this.shouldReconnect = false;
    this.reconnectAttempts = 0;
    this.recentBotMsgIds = new Set();
  }

  getLanUrls() {
    const port = Number(process.env.PORT || 3456);
    const urls = [];
    try {
      const nets = os.networkInterfaces();
      for (const ifaces of Object.values(nets)) {
        for (const iface of ifaces || []) {
          if (iface.family === 'IPv4' && !iface.internal) {
            urls.push(`http://${iface.address}:${port}`);
          }
        }
      }
    } catch {
      // ignore
    }
    return urls;
  }

  getStatus() {
    const settings = getSettings();
    return {
      provider: settings.whatsapp_provider || 'baileys',
      status: this.status,
      qrDataUrl: this.qrDataUrl,
      pairingCode: this.pairingCode,
      phoneInfo: this.phoneInfo,
      lastError: this.lastError,
      botMode: settings.bot_mode || 'approve',
      lanUrls: this.getLanUrls(),
    };
  }

  async connect({ pairingPhone = '' } = {}) {
    const cleanPairingPhone = normalizePhone(pairingPhone);
    if (cleanPairingPhone && this.status !== 'connected') {
      await this.disconnect(true);
    } else if (this.status === 'connecting' || this.status === 'connected') {
      return this.getStatus();
    }

    this.shouldReconnect = true;
    this.status = 'connecting';
    this.lastError = '';
    this.qrDataUrl = '';
    this.pairingCode = '';
    this.pairingPhone = cleanPairingPhone;

    try {
      const { state, saveCreds } = await useMultiFileAuthState(WA_AUTH_DIR);
      let version;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        version = [2, 3000, 1015901307];
      }

      const sock = makeWASocket({
        version,
        auth: state,
        logger,
        printQRInTerminal: false,
        browser: cleanPairingPhone ? ['Ubuntu', 'Chrome', '20.0.0'] : ['My Smart Store', 'Chrome', '131.0.0'],
        syncFullHistory: false,
      });

      this.sock = sock;
      let pairingRequested = false;

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        // If linking via 8-character Phone Pairing Code (ideal for linking on the SAME phone!)
        if (cleanPairingPhone && !sock.authState.creds.registered && !pairingRequested && (qr || connection === 'connecting')) {
          pairingRequested = true;
          setTimeout(async () => {
            try {
              if (!this.sock || this.sock !== sock) return;
              const rawCode = await sock.requestPairingCode(cleanPairingPhone);
              const formatted = rawCode ? (rawCode.match(/.{1,4}/g)?.join('-') || rawCode) : '';
              this.pairingCode = formatted;
              this.qrDataUrl = '';
              this.status = 'pairing_code_ready';
              console.log('[WhatsApp] Pairing code generated for phone:', cleanPairingPhone);
            } catch (e) {
              this.lastError = `تعذر إصدار كود الربط: ${e.message}`;
              this.status = 'disconnected';
            }
          }, 3000);
          return;
        }

        if (qr && !cleanPairingPhone) {
          this.status = 'qr_ready';
          this.pairingCode = '';
          try {
            this.qrDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          } catch (e) {
            this.lastError = e.message;
          }
        }
        if (connection === 'open') {
          this.status = 'connected';
          this.reconnectAttempts = 0;
          this.qrDataUrl = '';
          this.pairingCode = '';
          this.lastError = '';
          this.phoneInfo = {
            id: sock.user?.id || '',
            name: sock.user?.name || 'واتساب الأعمال',
          };
          console.log('[WhatsApp] Connected as:', this.phoneInfo.id);
        } else if (connection === 'close') {
          const code = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = code === DisconnectReason.loggedOut || code === 403;
          this.sock = null;
          this.qrDataUrl = '';
          if (loggedOut) {
            this.status = 'disconnected';
            this.shouldReconnect = false;
            this.reconnectAttempts = 0;
            this.phoneInfo = null;
            this.pairingCode = '';
            // Auto-clear expired/logged-out auth files so the next QR or pairing-code attempt works immediately
            try {
              fs.rmSync(WA_AUTH_DIR, { recursive: true, force: true });
              fs.mkdirSync(WA_AUTH_DIR, { recursive: true });
            } catch {
              // ignore
            }
            this.lastError =
              code === 403
                ? 'تم رفض الجلسة من واتساب (403). يرجى تغيير الرقم أو إعادة الربط بعد قليل.'
                : 'تم تسجيل الخروج من واتساب. يرجى إعادة الربط مجدداً.';
          } else if (this.shouldReconnect) {
            this.status = 'connecting';
            const delayMs =
              code === 515 || code === DisconnectReason.restartRequired
                ? 500
                : Math.min(30000, 1000 * 2 ** Math.min(this.reconnectAttempts++, 5));
            setTimeout(() => this.connect({ pairingPhone: '' }), delayMs);
          } else {
            this.status = 'disconnected';
          }
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
          try {
            await this.handleIncomingBaileysMessage(msg);
          } catch (err) {
            console.error('[WhatsApp] Error handling message:', err.message);
          }
        }
      });

      // Wait briefly so the HTTP response immediately includes the 8-char pairing code or QR image
      if (cleanPairingPhone) {
        const deadline = Date.now() + 14000;
        while (Date.now() < deadline && !this.pairingCode && !this.lastError && this.status !== 'connected') {
          await new Promise((r) => setTimeout(r, 350));
        }
      } else {
        const deadline = Date.now() + 8000;
        while (Date.now() < deadline && !this.qrDataUrl && !this.lastError && this.status !== 'connected') {
          await new Promise((r) => setTimeout(r, 300));
        }
      }

      return this.getStatus();
    } catch (err) {
      this.status = 'disconnected';
      this.lastError = err.message;
      throw err;
    }
  }

  async disconnect(clearAuth = false) {
    this.shouldReconnect = false;
    try {
      if (this.sock) {
        if (clearAuth) await this.sock.logout().catch(() => {});
        this.sock.end(undefined);
      }
    } catch {
      // ignore
    }
    this.sock = null;
    this.status = 'disconnected';
    this.qrDataUrl = '';
    this.pairingCode = '';
    this.pairingPhone = '';
    this.phoneInfo = null;
    if (clearAuth) {
      try {
        fs.rmSync(WA_AUTH_DIR, { recursive: true, force: true });
        fs.mkdirSync(WA_AUTH_DIR, { recursive: true });
      } catch {
        // ignore
      }
    }
    return this.getStatus();
  }

  async handleIncomingBaileysMessage(msg) {
    if (!msg.message) return;
    const remoteJid = msg.key.remoteJid || '';
    // Ignore groups and status broadcasts
    if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') return;

    // Human handoff detection (WACrew pattern): if the store owner replies manually from phone,
    // record their reply and pause AI for this chat so the bot never interrupts them.
    if (msg.key.fromMe) {
      if (msg.key.id && this.recentBotMsgIds.has(msg.key.id)) {
        this.recentBotMsgIds.delete(msg.key.id);
        return;
      }
      const unwrappedOwn = msg.message.ephemeralMessage?.message || msg.message.viewOnceMessage?.message || msg.message;
      const ownText =
        unwrappedOwn.conversation ||
        unwrappedOwn.extendedTextMessage?.text ||
        unwrappedOwn.imageMessage?.caption ||
        '';
      if (ownText.trim()) {
        const cleanPhone = normalizePhone(remoteJid);
        const existing = db.prepare('SELECT * FROM customers WHERE phone = ?').get(cleanPhone);
        if (existing) {
          db.prepare(
            "INSERT INTO messages (customer_id, direction, body, media_type, status, is_ai) VALUES (?, 'out', ?, 'text', 'sent', 0)"
          ).run(existing.id, ownText.trim());
          db.prepare("UPDATE customers SET ai_enabled = 0, updated_at = datetime('now','localtime') WHERE id = ?").run(existing.id);
        }
      }
      return;
    }

    const unwrapped = msg.message.ephemeralMessage?.message || msg.message.viewOnceMessage?.message || msg.message;
    let body =
      unwrapped.conversation ||
      unwrapped.extendedTextMessage?.text ||
      unwrapped.imageMessage?.caption ||
      unwrapped.videoMessage?.caption ||
      '';
    let mediaUrl = '';
    let mediaType = 'text';

    if (unwrapped.imageMessage) {
      mediaType = 'image';
      try {
        const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger, reuploadRequest: this.sock.updateMediaMessage });
        const ext = (unwrapped.imageMessage.mimetype || 'image/jpeg').includes('png') ? '.png' : '.jpg';
        const fileName = `wa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);
        mediaUrl = `/uploads/${fileName}`;
      } catch (err) {
        console.error('[WhatsApp] Failed to download image:', err.message);
      }
    } else if (unwrapped.audioMessage) {
      mediaType = 'audio';
      body = body || '[رسالة صوتية]';
    }

    if (!body && !mediaUrl) return;

    const customer = findOrCreateCustomer({
      phone: normalizePhone(remoteJid),
      jid: remoteJid,
      name: msg.pushName || '',
    });

    await this.ingestCustomerMessage({ customer, body, mediaUrl, mediaType });
  }

  async ingestCustomerMessage({ customer, body, mediaUrl = '', mediaType = 'text' }) {
    // 1. Save incoming customer message
    db.prepare(`
      INSERT INTO messages (customer_id, direction, body, media_url, media_type, status, is_ai)
      VALUES (?, 'in', ?, ?, ?, 'received', 0)
    `).run(customer.id, body || '', mediaUrl || '', mediaType || 'text');

    db.prepare("UPDATE customers SET updated_at = datetime('now','localtime') WHERE id = ?").run(customer.id);

    const settings = getSettings();
    const botMode = settings.bot_mode || 'approve';

    // Respect global manual pause or per-customer AI handoff
    if (botMode === 'manual' || !customer.ai_enabled) {
      return { handled: false, reason: 'manual_mode' };
    }

    // 2. Run AI analysis & pricing engine
    const result = await processCustomerMessage({ customer, body, mediaUrl, mediaType });

    // 3. Decide: auto-send vs save as approval draft
    const shouldAutoSend = botMode === 'auto' && !result.analysis?.needs_red_price;

    if (shouldAutoSend) {
      const sendRes = await this.sendMessage(customer, result.replyText, {
        isAi: true,
        analysisJson: JSON.stringify(result.analysis || {}),
      });
      return { handled: true, mode: 'auto', result, message: sendRes.message };
    } else {
      const ins = db
        .prepare(`
          INSERT INTO messages (customer_id, direction, body, media_type, ai_analysis_json, status, is_ai)
          VALUES (?, 'out', ?, 'text', ?, 'draft', 1)
        `)
        .run(customer.id, result.replyText, JSON.stringify(result.analysis || {}));
      const draftMsg = db.prepare('SELECT * FROM messages WHERE id = ?').get(ins.lastInsertRowid);
      return { handled: true, mode: 'draft', result, message: draftMsg };
    }
  }

  async sendTextToWhatsApp(customer, text) {
    const settings = getSettings();

    // Option A: Official Meta Cloud API
    if (settings.whatsapp_provider === 'cloud_api' && settings.whatsapp_cloud_token && settings.whatsapp_cloud_phone_id) {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${settings.whatsapp_cloud_phone_id}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${settings.whatsapp_cloud_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: normalizePhone(customer.phone),
            type: 'text',
            text: { body: text },
          }),
        }
      );
      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Meta Cloud API error: ${errBody}`);
      }
      return { delivered: true, channel: 'cloud_api' };
    }

    // Option B: Direct Baileys socket
    if (this.sock && this.status === 'connected') {
      const jid = customer.jid || `${normalizePhone(customer.phone)}@s.whatsapp.net`;
      await this.sock.sendPresenceUpdate('composing', jid).catch(() => {});
      await new Promise((r) => setTimeout(r, 900));
      const sent = await this.sock.sendMessage(jid, { text });
      if (sent?.key?.id) {
        this.recentBotMsgIds.add(sent.key.id);
        if (this.recentBotMsgIds.size > 100) {
          const first = this.recentBotMsgIds.values().next().value;
          if (first) this.recentBotMsgIds.delete(first);
        }
      }
      await this.sock.sendPresenceUpdate('paused', jid).catch(() => {});
      return { delivered: true, channel: 'baileys' };
    }

    // Local / Offline mode (recorded in app chat even when WhatsApp is not paired yet)
    return { delivered: false, channel: 'local_only' };
  }

  async sendMessage(customer, text, { isAi = false, analysisJson = '' } = {}) {
    let delivery = { delivered: false, channel: 'local_only' };
    try {
      delivery = await this.sendTextToWhatsApp(customer, text);
    } catch (err) {
      console.error('[WhatsApp] Send failed:', err.message);
      delivery = { delivered: false, channel: 'error', error: err.message };
    }

    const ins = db
      .prepare(`
        INSERT INTO messages (customer_id, direction, body, media_type, ai_analysis_json, status, is_ai)
        VALUES (?, 'out', ?, 'text', ?, 'sent', ?)
      `)
      .run(customer.id, text, analysisJson, isAi ? 1 : 0);

    db.prepare("UPDATE customers SET updated_at = datetime('now','localtime') WHERE id = ?").run(customer.id);
    const saved = db.prepare('SELECT * FROM messages WHERE id = ?').get(ins.lastInsertRowid);
    return { message: saved, delivery };
  }

  async approveDraft(messageId, editedBody = null) {
    const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
    if (!msg) throw new Error('المسودة غير موجودة');
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(msg.customer_id);
    const finalText = editedBody !== null && editedBody !== undefined ? editedBody : msg.body;

    let delivery = { delivered: false, channel: 'local_only' };
    try {
      delivery = await this.sendTextToWhatsApp(customer, finalText);
    } catch (err) {
      delivery = { delivered: false, channel: 'error', error: err.message };
    }

    db.prepare("UPDATE messages SET body = ?, status = 'sent' WHERE id = ?").run(finalText, messageId);
    const updated = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
    return { message: updated, delivery };
  }
}

export const whatsappManager = new WhatsAppManager();
