# الباك إند على Render (بدون Blaze)

Firebase طلب خطة Blaze لنشر Cloud Functions. البديل: نفس كود `functions/`
بيشتغل كسيرفر Express على Render (`functions/server.js`)، والواجهة بتناديه
بنفس طريقة `httpsCallable` لما `VITE_API_BASE_URL` يشاور عليه.
تسجيل الدخول وقاعدة البيانات بيضلوا Firebase زي ما هم.

## خطوات سحر (مرة وحدة)

1. **مفتاح حساب الخدمة** (مجاني، بدون بطاقة):
   Firebase Console ← ⚙️ Project settings ← Service accounts ←
   Generate new private key. بينزّل ملف JSON. ما تبعتيه لحدا ولا تحطيه بالريبو.
2. **خدمة Render جديدة**: New ← Web Service ← نفس الريبو.
   - Root Directory: `functions`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - (أو Blueprint من `render.yaml` الجاهز)
3. **متغيرات البيئة بالخدمة** (Environment):
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = محتوى ملف الـJSON كامل
   - `FIREBASE_DATABASE_URL` = نفس قيمة `VITE_FIREBASE_DATABASE_URL`
   - وباقي مفاتيح السيرفر اللي كانت رايحة لـCloud Functions:
     `GEMINI_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
     `TWILIO_TOKEN_WRAP_KEY`, `META_APP_ID`, `META_CONFIG_ID`,
     `META_SOLUTION_ID`, `META_GRAPH_VERSION`
   - `WHATSAPP_WEBHOOK_URL` = `https://<اسم-الخدمة>.onrender.com/twilioWhatsAppWebhook`
   - `WHATSAPP_OTP_WEBHOOK_URL` = `https://<اسم-الخدمة>.onrender.com/twilioSmsOtpWebhook`
4. **الواجهة**: بخدمة الواجهة على Render زيدي
   `VITE_API_BASE_URL=https://<اسم-الخدمة>.onrender.com` وأعيدي النشر.
5. **تجربة**: افتحي `https://<اسم-الخدمة>.onrender.com/health` (لازم `{"ok":true}`)،
   بعدين تجربة تسجيل حقيقية من صفحة التسجيل.

## ملاحظات

- تذكيرات واتساب بتشتغل من مؤقّت داخل السيرفر كل 15 دقيقة.
  لو صار في نسختين سيرفر، وقّفي المؤقّت بوحدة منهم بـ`DISABLE_REMINDER_TIMER=1`.
- على خطة Render المجانية السيرفر بينام بعد خمول وأول طلب بياخد وقت.
  الخطة المدفوعة اللي عندك بتحلها إذا الخدمة عليها.
- لو رجعنا لـCloud Functions يوماً ما: شيلي `VITE_API_BASE_URL` بس،
  والواجهة بترجع تنادي Firebase لحالها.
