# Facebook Messenger / Instagram AI туслах

Facebook хуудас болон Instagram-ын DM-ээр ирсэн мессежид Claude AI автоматаар хариулна.

- Webhook: `POST /api/meta/webhook` (`src/app/api/meta/webhook/route.ts`)
- Мэдлэгийн сан, Claude дуудлага: `src/lib/metaChatbot.ts`. Үнэ, токен, багцын мэдээллийг `planCatalog.ts`-оос, холбоо барих мэдээллийг `siteInfo.ts`-оос авдаг тул тэдгээрийг өөрчлөхөд хариулт автоматаар шинэчлэгдэнэ.
- Ярианы түүх: `meta_chat_messages` хүснэгт (хэрэглэгч бүрийн сүүлийн 12 мессеж)

## Тохируулах алхам

1. **Migration ажиллуулах**: `supabase/migrations/20261216000000_meta_chat_messages.sql`
2. **Claude API түлхүүр**: console.anthropic.com → API Keys → түлхүүр үүсгээд Vercel-д `ANTHROPIC_API_KEY` болгон хадгална.
3. **Meta App үүсгэх**: developers.facebook.com → My Apps → Create App → "Business" төрөл.
   - **Messenger** бүтээгдэхүүн нэмнэ. Facebook хуудсаа холбож **Page Access Token** авна → `META_PAGE_ACCESS_TOKEN`.
   - Settings → Basic → **App Secret** → `META_APP_SECRET`.
   - Дурын нууц үг сонгоно → `META_VERIFY_TOKEN`.
4. **Vercel-д орчны хувьсагчуудыг** нэмээд дахин deploy хийнэ.
5. **Webhook бүртгэх**: Messenger → Settings → Webhooks
   - Callback URL: `https://mstaffing.mn/api/meta/webhook`
   - Verify token: `META_VERIFY_TOKEN`-ий утга
   - Хуудсаа сонгоод **messages** талбарт subscribe хийнэ.
6. **Instagram**: Instagram Business/Creator хаягаа Facebook хуудсанд холбож, App-д **Instagram** (Messenger API for Instagram) нэмээд мөн **messages** талбарт subscribe хийнэ. Instagram-ын тохиргоонд "Allow access to messages" асаалттай байх ёстой.
7. **App Review**: Бусад хүмүүст хариулахын тулд `pages_messaging` (Instagram-д `instagram_manage_messages`) эрхийг App Review-ээр батлуулж, App-ыг **Live** горимд шилжүүлнэ. Түүнээс өмнө зөвхөн App-ын админ, тестерүүдэд хариулна.

## Анхаарах зүйл

- Business Suite-ийн "Instant reply"-г асаалттай үлдээвэл хэрэглэгч хоёр хариулт авна — AI туслах асаасны дараа Instant reply-г унтраах эсвэл зөвхөн FAQ товчнуудыг (Ice breakers) үлдээгээрэй. FAQ товч дарахад тэр асуулт мессеж болж ирэх тул AI мөн хариулна.
- Текстгүй мессеж (зураг, стикер)-д "зөвхөн текстэд хариулна" гэж хариулна.
- Хариулт үүсгэж чадаагүй үед утас, имэйлийг санал болгосон бэлэн хариулт илгээнэ.
- Зардал: мессеж бүр Claude Opus 5.5 (effort `low`) дуудлага хийнэ; системийн зааврыг prompt cache-д хадгалдаг.
