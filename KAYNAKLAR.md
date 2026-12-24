# Kaynaklar ve lisanslar — SON TOP • 5’e 5

SON TOP, Web Tasarım Laboratuvarı dersi için hazırlanmış **bağımsız bir eğitim çalışmasıdır**. NBA’in, herhangi bir
takımın, oyuncunun ya da ligin resmî ürünü değildir; bunlarla bir bağı, onayı ya da sponsorluğu yoktur. Ticari bir
amaç taşımaz, satılmaz, reklam ya da satın alma içermez.

Bu belgede “doğrulandı” yazan bilgiler ilgili lisans dosyası ya da kaynak sayfası okunarak denetlenmiştir. Kesin
olmayan konular ayrıca belirtilmiştir.

## 1. Kod kütüphaneleri

| Bileşen | Sürüm | Lisans | Nerede | Not |
| --- | --- | --- | --- | --- |
| [Three.js](https://threejs.org) | r187 (npm `three` 0.187.0) | MIT | `vendor/three/` | Lisans metni `vendor/three/LICENSE` içinde. Projeye kopyalanmıştır, dış sunucudan (CDN) yüklenmez. |

Başka bir JavaScript kütüphanesi, çatı (framework) ya da npm bağımlılığı yoktur. Testler Node.js’in yerleşik test
koşucusuyla çalışır.

## 2. Yazı tipleri

| Yazı tipi | Lisans | Nerede |
| --- | --- | --- |
| Barlow (400, 600) ve Barlow Condensed (600, 800), Latin ve Latin Genişletilmiş alt kümeleri | SIL Open Font License 1.1 | `vendor/fonts/` (lisans: `vendor/fonts/OFL.txt`) |

Dosyalar npm’deki `@fontsource/barlow` ve `@fontsource/barlow-condensed` paketlerinden alınmıştır. Telif: The Barlow
Project Authors (https://github.com/jpt/barlow). Harici yazı tipi servisi kullanılmaz.

## 3. Sesler

Ayrıntılı, dosya dosya liste: [`sesler/KAYNAKLAR.md`](sesler/KAYNAKLAR.md).

- **Saha efektleri, tribün kayıtları ve iki menü müziği:** [Freesound](https://freesound.org) üzerinde
  **CC0 1.0** (kamu malı) lisansıyla yayımlanmış kayıtlardır. Her kaydın yapımcısı, Freesound numarası ve yapılan kesme
  ya da düzey işlemi `sesler/KAYNAKLAR.md` içinde yazılıdır. Lisanslar 22.12.2026’da her kaydın kendi sayfasından
  denetlenmiştir.
- **Hücum saati bip sesi:** Web Audio osilatörüyle kodda üretilir (`js/ses/sesMotoru.js`).
- **Spiker kayıtları:** Gerçek bir kişinin sesi değildir; Piper adlı metinden sese (TTS) aracıyla, bilgisayarda bir kez
  üretilmiş sentetik kayıtlardır. Ses klonlama yapılmamış, gerçek bir spiker taklit edilmemiştir. Oyun çalışırken
  sentez yapılmaz, çevrim içi servis kullanılmaz. Üç ayrı lisans konusu birbirinden ayrı tutulmalıdır:

  | Konu | Etkin paket `piper-fahrettin` (134 kayıt) | Yedek paket `piper-dfki` (107 kayıt) |
  | --- | --- | --- |
  | Üretim aracı (Piper, OHF-Voice/piper1-gpl) | GPL-3.0-or-later. Yalnız kayıt üretmek için yerelde çalıştırıldı; oyuna dahil değildir ve lisansı kayıtları kendiliğinden kapsamaz. | Aynı |
  | Ses modeli ve eğitim verisi | `tr_TR-fahrettin-medium`; model kartına göre veri NabuCasa voice-datasets (CC0), ancak model İngilizce **lessac** sesinden ince ayarlıdır. Lessac’ın Blizzard 2013 verisi yalnız araştırma amaçlıdır, sentezin ticari kullanımı hariçtir. | `tr_TR-dfki-medium`; veri DFKI `dfki-ot-data`, CC BY-NC-SA 4.0. Kullanılan sürüm de lessac sesinden ince ayarlıdır. |
  | Üretilen MP3 kayıtlar | Yalnız ticari olmayan eğitim kullanımı | Ticari olmayan kullanım, atıf, aynı lisansla paylaşım (CC BY-NC-SA 4.0) |

  **Önemli not (24.12.2026’da doğrulandı):** `fahrettin` sesi 30.12.2025’te katkıcıların isteğiyle rhasspy/piper-voices
  deposundan kaldırılmıştır (“Remove fahrettin and fettah voices at request of contributors”). Kayıtlar bu tarihten önce
  yayımlanmış model dosyasıyla üretilmiştir. Proje herkese açık yayımlanmadan önce bu sesin kullanılmaya devam edilip
  edilmeyeceğine proje sahibi karar vermelidir; oyunda Ayarlar → Ses → Spiker sesi’nden `piper-dfki` seçilebilir ya da
  spiker kapatılıp yalnız altyazı kullanılabilir.

  Yedek paket için gerekli atıf: “Spiker sesi Piper TTS ve tr_TR-dfki-medium sesiyle üretildi; ses modeli DFKI’nin
  dfki-ot-data Türkçe konuşma verisinden (CC BY-NC-SA 4.0) eğitilmiştir.”

  Not: Bir modelden üretilen sesin lisansının modelin ya da verinin lisansını izleyip izlemediği hukuken her ülkede aynı
  biçimde yanıtlanmış bir soru değildir. Bu projede temkinli yol seçilmiştir: iki paket de yalnız ticari olmayan eğitim
  amaçlı kayıt sayılır. Proje ticari olarak dağıtılmaz.

## 4. Takım ve oyuncu bilgileri

- **30 NBA takımının adı, şehri, konferansı ve grubu** yalnız metin olarak kullanılır (`js/veri/takimlar.js`).
- **Kadrolar** (2026-27 sezonu, 527 oyuncu, 23.12.2026 durumu) `js/veri/oyuncular.js` içindedir. Bu dosya
  `araclar/kadro/ham/*.json` ham kayıtlarından `node araclar/kadro-derle.mjs` ile üretilir. Kaynak önceliği: NBA.com takım
  kadro sayfaları, ESPN takım kadroları, Basketball-Reference 2027 takım sayfaları. Her oyuncu en az iki kaynakta
  aranmıştır. Doğrulanamayan değer hafızadan doldurulmamış, `null` bırakılmıştır. Takım takım bağlantılar ve erişim
  tarihleri kaynak kod paketindeki `belgeler/KADRO-KAYNAKLARI.md` dosyasındadır.
- Sayfalar bir web okuma aracıyla okunduğu için tek tük küçük okuma hataları olabilir; kaynaklar arası çelişkiler ham
  dosyalarda kararıyla birlikte yazılıdır.
- **Oyun becerileri (0–99)** gerçek istatistiklerden bu projede formülle türetilir (`js/oyun/oyuncuPuanlama.js`,
  açıklama: `belgeler/OYUNCU-PUANLAMA.md`). Ticari oyunlardan alınmamıştır ve oyuncuların gerçek değerini iddia etmez.
- **Beşini Seç ve Son 8 Saniye** modlarındaki on oyuncunun kart değerleri yalnız oyun dengesi için seçilmiş kurgusal
  değerlerdir; gerçek istatistik değildir (`js/veri/kadro.js`).

## 5. Görseller, modeller, formalar ve amblemler

- Saha, beton zemin, top, gökyüzü, deniz, tribün, seyirciler, sporcu modelleri, favicon ve paylaşım kartı bu projede **kodla
  üretilmiştir** (`js/grafik/`, `js/grafik/dokular.js`). Paylaşım kartı (`gorseller/paylasim-karti.png`) oyunun kendi 3B
  sahnesinden alınmış bir görüntüdür.
- **Sporcular** on özgün, stilize tasarımdan gelir. Gerçek kişi yüzü, fotoğrafı ya da birebir fiziksel görünümü
  kullanılmamıştır; görünüm oyuncu adına göre seçilmez.
- **Takım amblemleri** (`js/arayuz/amblem.js`) ve **formalar** (`js/veri/takimRenkleri.js`) kodla çizilen özgün,
  basit biçimlerdir. Gerçek takım logoları, resmî forma tasarımları ve lisanslı görseller kopyalanmamıştır.
- **Kıyı Arena (Şile)**: gök, deniz, beton saha, kayalık kıyı, ağaçlar, evler, tekneler, martılar ve fener kodla
  üretilmiş basit geometri ve gölgelendiricilerdir (`js/grafik/kiyi/`). Sahanın kendisi hayalîdir. Fener, Şile Deniz
  Feneri’nin genel özelliklerinden (sekizgen yığma beyaz kule, ince siyah yatay bantlar, galeri, fener odası, bitişik
  tek katlı bekçi evi, kayalık burun) **esinlenen özgün** bir modeldir; birebir kopya değildir ve hiçbir görsel
  indirilmemiştir. Genel bilgi kaynağı: <https://en.wikipedia.org/wiki/%C5%9Eile_Lighthouse>.
- Hazır fotoğraf, indirilmiş görsel ya da yapay zekâ ile üretilmiş resim dosyası kullanılmamıştır.

## 6. Kurgusal mod

Gerçek takım adlarının hiç görünmesi istenmezse adres sonuna `?marka=kurgusal` eklenir (ör. `index.html?marka=kurgusal`).
Bu modda takımlar markasız, kurgusal şehir ve lakap adlarıyla görünür. Varsayılan kip tek bir ayardadır:
`js/veri/marka.js` → `MARKA_KIPI`.

## 7. Geliştirme araçları

- Proje Visual Studio Code ve Anthropic’in **Claude Code** yapay zekâ kodlama asistanı kullanılarak geliştirilmiştir.
  Gereksinimler, aşamalar ve kabul ölçütleri proje sahibi tarafından yazılı istemlerle verilmiş; kodun büyük bölümü
  bu asistanla yazılmış, sonuçlar otomatik testler ve tarayıcı denemeleriyle denetlenmiştir.
- Ses işleme için ffmpeg, spiker kayıtları için Piper yalnız geliştirme sırasında yerelde kullanılmıştır; oyunun
  parçası değildir.

## 8. Projenin kendi lisansı

Proje sahibi bu kod için henüz bir açık kaynak lisansı seçmemiştir. Bir lisans dosyası eklenene kadar kodun telif
hakları proje sahibine aittir; yukarıdaki üçüncü taraf bileşenler kendi lisanslarına tabidir.
