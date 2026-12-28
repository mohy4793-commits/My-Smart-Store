#!/usr/bin/env node
/**
 * Local WhatsApp Exported Chat (.txt) Analyzer for My Smart Store (متجري الذكي)
 * -----------------------------------------------------------------------------
 * Parses official WhatsApp "Export Chat (Without Media)" .txt files locally to:
 *  - Understand customer inquiry phrases, confirmation phrases, & payment terms
 *  - Extract local wholesaler product offers & prices (SAR / YER)
 *  - Save a structured report locally into data/chat-analysis.json (gitignored!)
 *
 * Usage:
 *   node scripts/import-whatsapp-chat.mjs chat-samples/supplier.txt
 *   node scripts/import-whatsapp-chat.mjs chat-samples/
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// Matches Android & iOS WhatsApp exported timestamp formats:
// e.g. "28/12/2026, 22:15 - Sender: Message" or "[28/12/2026, 10:15:00 PM] Sender: Message"
const LINE_REGEX = /^(?:\u200e)?\[?(\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+([\d:]+(?:\s?[APMapmصم]+)?)\]?\s*(?:-|\s)\s*([^:]+?):\s*(.*)$/;
const SHEIN_URL_RE = /(https?:\/\/[^\s]*shein\.(?:com|top|co)[^\s]*)/gi;
const SHEIN_SKU_RE = /\b(s[a-z]\d{9,18})\b/gi;
const PRICE_RE = /(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(ر\.?س|ريال سعودي|سعودي|sar|ر\.?ي|ريال يمني|يمني|yer|دولار|\$|الف|ألف)/gi;

function parseChatFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const messages = [];
  let current = null;

  for (const line of lines) {
    const m = line.match(LINE_REGEX);
    if (m) {
      if (current) messages.push(current);
      current = {
        date: m[1],
        time: m[2],
        sender: m[3].trim(),
        text: m[4].trim(),
      };
    } else if (current && line.trim()) {
      current.text += '\n' + line.trim();
    }
  }
  if (current) messages.push(current);
  return messages;
}

function analyzeMessages(messages, fileName) {
  const senders = {};
  const sheinLinks = [];
  const skus = new Set();
  const priceMentions = [];
  const supplierOffers = [];
  const customerQuestions = [];
  const confirmExamples = [];
  const paymentMentions = [];

  for (const msg of messages) {
    senders[msg.sender] = (senders[msg.sender] || 0) + 1;
    const t = msg.text;
    if (!t || /<Media omitted>|تم استبعاد الوسائط|الرسائل والمكالمات مشفرة/.test(t)) continue;

    const links = t.match(SHEIN_URL_RE);
    if (links) sheinLinks.push(...links);

    const skuMatches = t.match(SHEIN_SKU_RE);
    if (skuMatches) skuMatches.forEach((s) => skus.add(s.toLowerCase()));

    const prices = [...t.matchAll(PRICE_RE)].map((pm) => ({
      amount: pm[1],
      currencyRaw: pm[2],
    }));

    if (prices.length > 0) {
      priceMentions.push({ sender: msg.sender, text: t.slice(0, 220), prices });
      if (t.length >= 15 && !/كم سعر|بكم|حسابي|المتبقي/.test(t)) {
        supplierOffers.push({ sender: msg.sender, date: msg.date, text: t.slice(0, 300), prices });
      }
    }

    if (/(بكم|كم سعر|كم هذا|كم يطلع|متوفر|موجود)/.test(t)) {
      customerQuestions.push({ sender: msg.sender, text: t.slice(0, 180) });
    }
    if (/(اعتمد|أعتمد|اضيفي|أضيفي|احجزي|سجلي|خذيه|اطلبي|تمام)/.test(t)) {
      confirmExamples.push({ sender: msg.sender, text: t.slice(0, 180) });
    }
    if (/(كريمي|حوالة|عربون|حساب|سعودي|يمني|جوالي|ون كاش|فلوسك)/.test(t)) {
      paymentMentions.push({ sender: msg.sender, text: t.slice(0, 180) });
    }
  }

  return {
    file: fileName,
    totalMessages: messages.length,
    senders,
    stats: {
      sheinLinksCount: sheinLinks.length,
      uniqueSkusCount: skus.size,
      priceMentionsCount: priceMentions.length,
      supplierOffersCount: supplierOffers.length,
      customerQuestionsCount: customerQuestions.length,
      confirmExamplesCount: confirmExamples.length,
      paymentMentionsCount: paymentMentions.length,
    },
    sampleSkus: [...skus].slice(0, 30),
    sampleSupplierOffers: supplierOffers.slice(0, 30),
    sampleCustomerQuestions: customerQuestions.slice(0, 20),
    sampleConfirmations: confirmExamples.slice(0, 20),
    samplePaymentMentions: paymentMentions.slice(0, 20),
  };
}

const targetArg = process.argv[2] || path.join(ROOT_DIR, 'chat-samples');
const targetPath = path.resolve(targetArg);

if (!fs.existsSync(targetPath)) {
  console.error(`المسار غير موجود: ${targetPath}`);
  process.exit(1);
}

const files = fs.statSync(targetPath).isDirectory()
  ? fs.readdirSync(targetPath).filter((f) => f.toLowerCase().endsWith('.txt')).map((f) => path.join(targetPath, f))
  : [targetPath];

if (files.length === 0) {
  console.log('لا توجد ملفات .txt في المجلد بعد. صدّري محادثة من واتساب الأعمال وضعيها في chat-samples/ ثم أعيدي التشغيل.');
  process.exit(0);
}

const reports = files.map((fp) => {
  const msgs = parseChatFile(fp);
  return analyzeMessages(msgs, path.basename(fp));
});

const outPath = path.join(DATA_DIR, 'chat-analysis.json');
fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), reports }, null, 2), 'utf8');

console.log(`\nتم تحليل ${reports.length} ملف محادثة بنجاح وحفظ التقرير محلياً (غير مرفوع لـ GitHub):`);
console.log(`  -> ${outPath}\n`);
for (const r of reports) {
  console.log(`📄 ${r.file}: ${r.totalMessages} رسالة | عروض أسعار محتملة: ${r.stats.supplierOffersCount} | روابط شي إن: ${r.stats.sheinLinksCount} | أسئلة زبائن: ${r.stats.customerQuestionsCount}`);
}
