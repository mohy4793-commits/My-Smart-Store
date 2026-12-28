# سكربتات متجري الذكي (`scripts/`)

| السكربت | الوظيفة | طريقة التشغيل |
|---|---|---|
| `sync-to-github.ps1` | فحص TypeScript + بناء الواجهة + عمل Commit و Push إلى GitHub (ويندوز) | `powershell -ExecutionPolicy Bypass -File scripts/sync-to-github.ps1 -Message "وصف التعديل"` |
| `sync-to-github.sh` | نفس المزامنة والرفع السريع لأنظمة macOS / Linux / GitHub Codespaces | `bash scripts/sync-to-github.sh "وصف التعديل"` |
| `import-whatsapp-chat.mjs` | تحليل محلي لملفات محادثات واتساب المصدّرة (`.txt`) لفهم أسلوب الزبائن وعروض التجار المحليين واستخراج مسودات أسعار (يُحفظ الناتج محلياً في `data/chat-analysis.json` فقط) | `node scripts/import-whatsapp-chat.mjs chat-samples/supplier.txt` |
| `wpd-whatsapp-backup.ps1` | نسخ احتياطي آمن بوضع **القراءة فقط** (`GENERIC_READ`) لمجلد واتساب من هاتف أندرويد متصل بـ USB على ويندوز مع دعم الاستكمال وبصمة `SHA-256` | `powershell -ExecutionPolicy Bypass -File scripts/wpd-whatsapp-backup.ps1 -DeviceFilter "TECNO"` |
