# TrastPay DevDocs — frontend (`trastpay-project-docs-prototype`)

Loyihalar va mikroservislar uchun dasturchilar hujjatlari portali (React + TypeScript + Vite).
Ma'lumotlar `trastpay-project-docs-backend` serveridan olinadi.

## Ishga tushirish

```bash
# 1) backend
cd ../trastpay-project-docs-backend && npm install && npm run dev   # http://127.0.0.1:4000

# 2) frontend
npm install
npm run dev                                                         # http://localhost:5173
```

## Sahifalar (URL)

Hash-routing ishlatiladi — sahifani yangilash, orqaga/oldinga tugmalari va havola ulashish ishlaydi.

| URL | Sahifa |
| --- | --- |
| `#/` | Birinchi loyiha |
| `#/:project/:service` | Overview |
| `#/:project/:service/docs/:docId` | Markdown hujjat |
| `#/:project/:service/api/:specId/:endpointId` | API Reference |
| `#/:project/:service/yaml/:specId` | YAML Studio |
| `#/:project/:service/changelog` | Changelog |

Noto‘g‘ri yoki eskirgan URL avtomatik ravishda mavjud sahifaga yo‘naltiriladi.

## Imkoniyatlar

- Navbar'da loyiha va mikroservis tanlash; bo‘limlar orasida tablar.
- **YAML Studio**: `.yaml/.yml/.json` faylni yuklash, copy-paste, jonli validatsiya, bir servisda bir nechta spetsifikatsiya.
- **API Reference**: tag bo‘yicha guruhlangan endpointlar, 5 tilda kod namunalari, Try It Out.
- **Docs**: Markdown sahifalar, mundarija (TOC), tahrirlash (`Ctrl+S` — saqlash, `Esc` — bekor qilish).
- **Qidiruv** (`Ctrl+K` / `⌘K`): barcha hujjatlar va barcha spetsifikatsiyalardagi endpointlar, `↑ ↓ Enter` bilan.
- Light / Dark tema (tizim sozlamasi bo‘yicha boshlanadi), mobil qurilmalar uchun yon menyu.
- Backend o‘chiq bo‘lsa — oxirgi saqlangan nusxa ko‘rsatiladi va ogohlantirish chiqadi.

## Muhit o‘zgaruvchilari

| O‘zgaruvchi | Qayerda | Vazifasi |
| --- | --- | --- |
| `DOCS_BACKEND_URL` | dev server | Proxy manzili (standart `http://localhost:4000`) |
| `DOCS_API_KEY` | dev server | Backend `API_KEY` bilan bir xil. Proxy uni `X-API-Key` sarlavhasi sifatida qo‘shadi — brauzer kodiga tushmaydi |
| `VITE_API_URL` | build | API manzili (standart `/api`) |

> Productionda `X-API-Key` ni reverse proxy (nginx va h.k.) qo‘shishi kerak — kalitni hech qachon `VITE_` o‘zgaruvchisiga qo‘ymang, u bundle'ga tushib qoladi.
