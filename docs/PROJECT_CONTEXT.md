# سياق المشروع الكامل وسجل الهندسة — متجري الذكي (My Smart Store)

> هذا الملف مكمل لملف [`AGENTS.md`](../AGENTS.md) ويحفظ الحالة المعمارية الكاملة، الأخطاء التي اكتُشفت وأُصلحت، نتائج الاختبارات الحية، وخارطة التطوير القادمة بحيث يستطيع أي مطور أو أداة ذكاء اصطناعي استكمال العمل فوراً من حيث توقفنا.

---

## 1. الهيكل الكامل للمشروع

```text
My-Smart-Store/
├── AGENTS.md                        # القواعد الرسمية الموحدة لجميع أدوات الذكاء الاصطناعي
├── CLAUDE.md / GEMINI.md / .cursorrules / .github/copilot-instructions.md
├── docs/PROJECT_CONTEXT.md          # هذا الملف (السياق المعماري + سجل الإصلاحات + الخارطة)
├── server/                          # الخادم الخلفي (Node.js 24 ESM + node:sqlite)
│   ├── index.mjs                    # REST API + خدمة الواجهة + /api/whatsapp/pairing-code
│   ├── db.mjs                       # SQLite مدمج (customers, order_items, payments, catalog_items, batches, messages, settings)
│   ├── pricing.mjs                  # حاسبة السعر الأحمر بالريال السعودي واليمني + الفواتير والردود
│   ├── shein.mjs                    # استخراج روابط وأكواد SKU من شي إن (بدون تجاوز CAPTCHA)
│   ├── ai.mjs                       # تحليل الرسائل والصور (@google/genai + gemini-helium + محرك عربي محلي)
│   └── whatsapp.mjs                 # بوابة Baileys (كود 8 رموز + QR + تدخل بشري + backoff + مسح جلسة تالفة)
├── android-engine/                  # محرك واتساب المدمج داخل تطبيق الأندرويد (Go + tulir/whatsmeow)
│   ├── go.mod                       # Go 1.26 + whatsmeow + mattn/go-sqlite3
│   ├── waengine.go                  # خادم HTTP محلي داخل الهاتف على 127.0.0.1:18456 + PairPhone + QR + Media
│   ├── waengine_test.go             # اختبار Go حي للاتصال بخوادم واتساب
│   └── cmd/devserver/main.go        # أداة تشغيل محلية لتجربة المحرك على الكمبيوتر
├── android-native/                  # طبقة أندرويد الأصلية (Capacitor 7 + Java)
│   ├── MainActivity.java            # تسجيل NativeWhatsAppPlugin + BridgeWebChromeClient (الكاميرا والملفات) + تشغيل الخدمة
│   ├── NativeWhatsAppPlugin.java    # جسر Capacitor لتشغيل المحرك وفتح واتساب الأعمال بضغطة زر
│   └── WhatsAppForegroundService.java # خدمة خلفية (dataSync) تحفظ اتصال واتساب حياً أثناء التبديل بين التطبيقات
├── src/                             # الواجهة العربية RTL (React 19 + Vite 6 + Tailwind v4)
│   ├── App.tsx                      # القائمة الجانبية + شريط التنقل السفلي للجوال + جسر الرسائل الواردة
│   ├── api.ts                       # طبقة API + openWhatsAppDirect + copyTextSafe + رابط خادم اختياري
│   ├── nativeWhatsApp.ts            # جسر React للتواصل مع محرك whatsmeow المدمج في الأندرويد
│   ├── demoStore.ts                 # قاعدة بيانات محلية على الهاتف/المتصفح + ضغط الصور + بوت محلي متكامل
│   ├── types.ts                     # أنواع TypeScript
│   └── components/                  # DashboardView, ChatsView, CustomersView (+CSV), SheinPricerView, CatalogView, BatchesView, SorterView, SettingsView, DownloadModal
├── electron/                        # تغليف نسخة ويندوز المحمولة المستقلة (Electron 39)
├── shein-chrome-extension/          # إضافة Chrome لالتقاط السعر الأحمر من شي إن
├── scripts/                         # test-e2e.mjs, sync-to-github.ps1/.sh, import-whatsapp-chat.mjs, prepare-electron-pkg.mjs, wpd-whatsapp-backup.ps1
└── .github/workflows/
    ├── ci.yml                       # فحص TypeScript + بناء + فحص صياغة
    ├── deploy-pages.yml             # نشر تلقائي للواجهة على GitHub Pages
    └── build-releases.yml           # بناء APK (gomobile + whatsmeow + apksigner + اختبار حي على محاكي أندرويد 14) + بناء Windows EXE + نشر Latest Release
```

---

## 2. دروس وأخطاء حرجة تم اكتشافها وحلها (لا تعِد إدخالها!)

| المشكلة المكتشفة | السبب الجذري | الحل المعتمد والمثبت |
|---|---|---|
| تعذر مسح QR على نفس الهاتف | لا يمكن توجيه كاميرا الهاتف لشاشته | اعتماد **كود الربط (8 رموز) برقم الهاتف** كطريقة افتراضية (`PairPhone` في `whatsmeow` و`requestPairingCode` في `Baileys`) مع زر «نسخ الكود وفتح واتساب الآن». |
| تطبيق الأندرويد السابق كان «جامداً» لا يصدر كوداً (`3.3 MB`) | كان مجرد WebView بدون محرك واتساب مدمج | دمج محرك **`tulir/whatsmeow`** أصلياً داخل الـ APK عبر `gomobile bind` (`waengine.aar`) على `127.0.0.1:18456` داخل `WhatsAppForegroundService`. |
| انهيار `SIGSYS` على أندرويد 14 عند فتح قاعدة البيانات | `modernc.org/sqlite` + `modernc.org/libc` يستدعي syscalls محظورة بـ seccomp على أندرويد 14 | استبداله بمكتبة **`github.com/mattn/go-sqlite3`** المبنية عبر Android NDK (`CGO_ENABLED=1`) + `TMPDIR=dataDir` + `_temp_store=MEMORY`. **نجح الاختبار الحي على محاكي أندرويد 14!** |
| رفض التثبيت على هواتف سامسونج / أندرويد 13–15 | وجود صلاحية `BIND_NOTIFICATION_LISTENER_SERVICE` التي يحظرها Google Play Protect + ثبات `versionCode=1` + ملف 66 MB غير مضغوط | إزالة `BIND_NOTIFICATION_LISTENER_SERVICE`، زيادة `versionCode` تلقائياً، تفعيل `useLegacyPackaging = true` و`-ldflags="-s -w"` (انخفض الحجم إلى `~20.9 MB` شاملاً 3 معماريات `arm64 + arm + amd64`). |
| عدم ظهور QR بعد انتهاء جلسة سابقة في `Baileys` | ملفات `data/wa-auth/creds.json` التالفة لم تكن تُمسح عند `loggedOut`/`403` | مسح `WA_AUTH_DIR` تلقائياً عند `loggedOut`/`403` وانتظار تجهيز `qrDataUrl` مباشرة في `POST /api/whatsapp/connect`. |
| ضياع الصور المرفوعة في وضع الأندرويد/المتصفح | `demoStore.ts` كان يقرأ القيم النصية فقط من `FormData` | إضافة `fileToCompressedDataUrl()` لتحويل وضغط الصور المرفقة وحفظها وعرضها في المحادثات والسلال والفواتير والفرز. |
| فشل التقاط المقاسات العربية (`لارج / ميديم / سمول`) | `\b` في JavaScript Regex لا يعمل مع الحروف العربية | فصل `SIZE_ASCII_REGEX` عن `SIZE_AR_REGEX`. |
| احتمال تأكيد قطعة بسعر `0 ر.س` | استعلام `lastQuoted` لم يكن يشترط `unit_sell_sar > 0` | إضافة شرط `unit_sell_sar > 0` في `server/ai.mjs` و`src/demoStore.ts`. |
| تعطل `<input type="file">` على أندرويد | استبدال `BridgeWebChromeClient` بـ `new WebChromeClient()` خام | الوراثة من `new BridgeWebChromeClient(this.bridge)` في `MainActivity.java`. |
| فشل تحديث Release على GitHub (`HTTP 422`) | GitHub Releases أصبحت Immutable لا تسمح بحذف/استبدال أصول وسم قديم | إنشاء وسم جديد تلقائياً `v1.0.${GITHUB_RUN_NUMBER}` مع `--latest` واستخدام رابط `/releases/latest/download/...`. |

---

## 3. ما تم التحقق منه واختباره بنجاح
- **محاكي أندرويد 14 الحقيقي (`verify-apk-on-android-emulator` في GitHub Actions):**
  - `adb install -r My-Smart-Store.apk` ← `Success`
  - `GET http://127.0.0.1:18456/wa/health` ← `{"engine":"whatsmeow-native","ok":true}`
  - `POST http://127.0.0.1:18456/wa/connect` ← استجاب خلال ثانية واحدة بـ `status: "qr_ready"` من خوادم واتساب الحقيقية، صفر انهيارات.
- **اختبار الواجهة الحي بمقاس الجوال (`390×844`):** 0 أخطاء Console، 0 أخطاء شبكة، فحص كامل لكل الشاشات والحسابات والفواتير والفرز و`CSV Export`.
- **اختبار API الآلي (`scripts/test-e2e.mjs`):** `ALL E2E API TESTS PASSED ✓`.

---

## 4. خارطة التطوير القادمة (اختيارية عند الحاجة)
- [ ] **تخصيص البوت على عينات محادثات حقيقية:** تحليل ملفات تصدير محادثات التجار والزبائن محلياً عبر `npm run analyze:chat` لتغذية الكتالوج وتحسين الردود.
- [ ] **دعم النسخ الاحتياطي والاستعادة لبيانات الهاتف (Export/Import JSON):** زر لحفظ واستعادة سلال الزبونات والكتالوج من ملف على الهاتف عند تغيير الجهاز أو تحديث التطبيق.
- [ ] **مفتاح توقيع أندرويد ثابت (GitHub Actions Secret Keystore):** تخزين `ANDROID_KEYSTORE_BASE64` في أسرار المستودع حتى يقبل أندرويد التحديث المباشر فوق النسخة المثبتة دون الحاجة لحذف النسخة القديمة أولاً.
- [ ] **استيراد عروض التجار المحليين تلقائياً من واتساب:** قراءة رسائل أرقام تجار محددين وإضافة عروضهم للكتالوج كمسودات.
- [ ] **نشر خادم سحابي اختياري 24/7 (`render.yaml` / `Dockerfile`):** لمن يرغب في ربط الهاتف والكمبيوتر معاً على قاعدة بيانات سحابية واحدة.
