# Vitrin

Web siteleri için anonim, bölüm-bazlı bir **eleştiri katmanı.**

**🌐 [English](README.md) · [Türkçe](README.tr.md)**

---

## Hikâye

Bir mağazanın önünden geçerken önce **vitrine** bakarsın. İçeri girmeden, elini
sürmeden — camın ardındaki şey seni ya durdurur ya durdurmaz.

Beğendiğin ya da seni rahatsız eden bir şey olursa parmağınla gösterirsin:
*"şu güzelmiş", "bu neden burada?", "fiyatı fazla."* İyi bir esnaf o parmakların
nereyi gösterdiğini izler — ve vitrini ona göre **yeniden düzenler.**

Sokağın tepkisiyle görünür biçimde şekillenmiş o vitrin, esnafın gerçekten
**dinlediğinin kanıtıdır.**

Vitrin, tam da bunu web siteniz için yapar:

| Mağazada | Vitrin'de |
|---|---|
| Camın ardındaki sergi | Sitenizin bir bölümü |
| Önünden geçen kişi | Anonim ziyaretçi |
| Parmakla gösterme | Bölüme iğnelenmiş yapısal geri bildirim ("pin") |
| Esnafın izlemesi | Sahibin özel panelde triyajı |
| Yeniden düzenlenen vitrin | Yayınlanan değişiklik + kanıtı (changelog) |

Ürün, geri bildirim widget'ı **değildir** — o bir emtia (BugHerd, Marker.io,
Usersnap ve niceleri tek script etiketiyle kurulur). Ürün, **döngünün kendisidir:**

```
anonim pin  →  özel triyaj  →  sahip harekete geçer  →  yayınlanan değişiklik + kanıt
```

Bu yüzden Vitrin bir *satış vitrini* değil, bir **eleştiri-ve-yanıt vitrinidir.**
Camdaki şey satılacak özellikler değil; işinizi sokağın tepkisiyle nasıl
düzelttiğinizin görünür kaydıdır. Ve o kayıt, sahte övgüyle değil, **gerçekten
canını acıtan eleştirileri de yayınlamakla** değer kazanır — ürünün tek gerçek
farkı budur: güvenilirlik.

### Misyon

Vitrindeki bir ürün çoğu zaman **bitmiştir** — ve yenilenmesi uzun, maliyetli bir
iştir. Vitrin'in amacı bütün dükkânı yeniden açmak değil; esnafın, hâlihazırda
bitmiş bir işteki *doğru* eksikleri, yapıcı biçimde ve doğru şekilde gidermesine
yardım etmektir. Döngünün dayattığı disiplin tam da budur: sahip **triyaj eder**,
ve yapılan her yorumu körü körüne uygulamak bir hedef değil, bir hata modudur.
Ürün, muhakemedir; pin yalnızca onun ham maddesidir. Vitrin bu muhakemeyi
kolaylaştırmak için vardır — yapıcı sinyali görünür kılıp sahibin bilinçle
harekete geçmesini sağlamak için — kalabalığa itaati otomatikleştirmek için asla.

---

## Ne işe yarar

Ziyaretçiler bir sayfanın belirli bölümlerine yapısal geri bildirim iğneler.
Sahip bunu **özel olarak** triyaj eder; sonra üzerine hareket ettiği eleştirileri
— yaptığı değişikliğin kanıtıyla birlikte — herkese açık bir changelog olarak
yayınlar.

Varsayılan olarak **hiçbir şey herkese açık değildir.** Ziyaretçi yalnızca
sayıları görür; pin içerikleri asla başka ziyaretçilere gösterilmez. Bu, trolün
seyircisini (tek ödülünü) ortadan kaldırır ve eleştirmenlerin birbirini
etkilemesini engeller — sinyal ancak bağımsız kaldığında anlamlıdır.

**İlk ve tek müşteri:** [civanorak.vercel.app](https://civanorak.vercel.app) —
sahibin kendi portföyü.

---

## Durum

Aşama 0 → widget ve API çekirdeği **tamamlandı**, Neon veritabanı canlı ve şema
uygulandı. Sırada admin paneli (M4) ve Vercel dağıtımı (M5) var.

| Milestone | Kapsam | Durum |
|---|---|---|
| **M0** | Dokümanlar, şema, kararlar, skill'ler, kurulum | ✅ |
| **M1** | Widget çekirdeği — tema uyumu, bölüm bulma, iki katmanlı sayfa, outbox | ✅ |
| **M2** | Herkese açık API — config, pin, comment, changelog + sızıntı testi | ✅ |
| **M3** | Admin API — scrypt kimlik doğrulama, hız sınırlı giriş, triyaj uçları | ✅ |
| **M3.5** | Canlı Neon veritabanı (eu-central-1), şema uygulandı, uçtan uca smoke testi | ✅ |
| **M4** | Admin paneli (Inbox / Worklist / Published) | ⏳ |
| **M5** | Vercel dağıtımı + ortam değişkenleri | ⏳ |
| **M6** | Cihaz testi + changelog'u tohumlama → yayın | ⏳ |

Widget bütçesi: **7.12 KB gzip** (15 KB sınırının %47'si). Testler: 43/43 yeşil.

---

## Kurulum (tamamlandığında)

Ana sitede tek bir satır — ve sonsuza dek tek satır kalmalı:

```html
<script defer src="https://vitrin-<id>.vercel.app/v1.js"
        data-vitrin-site="civanorak"></script>
```

Bir gün bu ana sitede bundan fazlasını gerektirirse, tasarım yanlış gitmiş
demektir. Widget kurulduğu sayfaya zarar veremez: tek `#vitrin-root` altında
yaşar, hiçbir host elementine dokunmaz, hata durumunda sessizce yok olur.

---

## Gizlilik

Ham IP adresleri **asla saklanmaz** — yalnızca `sha256(ip + salt)`, o da sadece
hız sınırlaması için. E-posta yok, giriş yok, tarayıcı parmak izi yok.
Anonimlik iddiası pazarlama değil, gerçeğin kendisidir (KVKK/GDPR: IP kişisel
veridir). Salt sunucu tarafında kalır; sızarsa hash'ler geri çevrilebilir hâle
gelir, bu yüzden derhal döndürülür.

---

## Teknoloji

- **Widget** — sade TypeScript, framework yok, tek IIFE paketi < 15 KB gzip
- **API** — Vercel Functions (Node çalışma zamanı)
- **Veritabanı** — Neon (serverless Postgres), `@neondatabase/serverless` HTTP sürücüsü
- **Panel** — sade TypeScript + elle yazılmış CSS
- **Testler** — vitest + Playwright

React yok, bileşen kütüphanesi yok. Bu, sahibin portföy stack'iyle bilinçli
olarak eşleşir.

---

## Dokümanlar

| Dosya | İçerik |
|---|---|
| `CLAUDE.md` | Harita: çalışma kuralları, kilitli kararlar, mevcut durum, açık maddeler |
| `docs/PROJECT-ANALYSIS.md` | Problem, rakipler, konumlandırma, aktörler, senaryolar, riskler, eşikler |
| `docs/TECHNICAL-SPEC.md` | Mimari, dizin düzeni, şema, widget sözleşmesi, API'ler, güvenlik, testler |
| `docs/DECISIONS.md` | Karar günlüğü — ne karar verildi, neden, ne reddedildi |
| `docs/COUNCIL-REVIEW.md` | Bağımsız gözden geçirme bulguları ve kararları |
| `docs/mockups/visitor-flow.html` | Portföyün gerçek paletinde beş adımlı ziyaretçi akışı |
| `db/schema.sql` | Yetkili şema |
| `db/seed.sql` | İlk kiracı + sebep seti |

---

## Burada çalışan bir ajan (Claude Code vb.) için

Önce **`CLAUDE.md`'yi oku.** Sahiple çalışma anlaşmasını, kilitli kararları,
mevcut durumu ve tahminle cevaplanmaması gereken açık soruları içerir. `api/`
kodu yazmadan önce `docs/TECHNICAL-SPEC.md` §5 (doğrulama hattı sırası)
okunmadan başlanmaz.
