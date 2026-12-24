# SON TOP • 5’e 5

Tarayıcıda çalışan, 3B, 5’e 5 bir basketbol oyunudur. Kurulum, üyelik ya da sunucu gerektirmez. Masaüstünde
klavyeyle, telefonda ve tablette dokunmatik kontrollerle oynanır.

| | |
| --- | --- |
| **Hazırlayan** | YUSUF HIZ |
| **Üniversite** | Işık Üniversitesi, Yönetim Bilişim Sistemleri |
| **Ders** | Web Tasarım Laboratuvarı — dönem sonu projesi |
| **Dönem** | 2026-2027 Güz |
| **Teslim** | 24 Aralık 2026 |
| **Sürüm** | 1.1 |

> SON TOP bağımsız bir eğitim çalışmasıdır. NBA’in, herhangi bir takımın ya da oyuncunun resmî ürünü değildir ve
> onlarla bir bağı yoktur. Ayrıntı: [KAYNAKLAR.md](KAYNAKLAR.md).

## Projenin amacı

Ders kapsamında HTML, CSS ve JavaScript ile, derleme adımı ve arka uç sunucusu olmadan, statik bir web sitesi olarak
yayımlanabilen kapsamlı bir etkileşimli uygulama geliştirmek. Proje; 3B çizim (WebGL), gerçek zamanlı oyun döngüsü,
basit fizik, yapay zekâ, ses, duyarlı (responsive) arayüz, erişilebilirlik ve test konularını tek bir üründe bir araya
getirir.

## Oyun hakkında

Maçlar Şile kıyısındaki hayalî **Kıyı Arena**’da oynanır: Karadeniz’e bakan, denizden birkaç metre yüksek bir
güvertede, boyalı beton bir açık hava sokak basketbolu sahası. Saat yaz akşamı gün batımıdır; bir yanda açık deniz ve
ufuk, öbür yanda küçük tribünler, sahil yolu, çam ağaçları, evler ve uzakta Şile Deniz Feneri’nden esinlenen özgün
bir fener görünür. Kamera sahaya hep aynı yandan bakar.
Kullanıcı kendi takımının o anki oyuncusunu yönetir; diğer dört takım arkadaşı ve rakip beş oyuncu yapay zekâyla
oynar. Şut, zamanlamaya dayalıdır: düğme basılı tutulur, oyuncunun yanındaki yay dolar, iki çentik arasında
bırakılırsa isabet şansı en yüksektir.

## Oyun modları

| Mod | Açıklama |
| --- | --- |
| **Hızlı Maç** | 30 NBA takımından kendi takımını ve rakibini seç; formaları, ilk beşi, süreyi (90 sn, 2, 3, 5 ya da 10 dk), zorluğu (Kolay, Normal, Zor, Profesyonel) ve başlangıç taktiğini belirle. Maç içinde oyuncu değişikliği, mola, taktik ve istatistik vardır. |
| **Beşini Seç** | Beş pozisyonun her birinde iki aday vardır. Seçtiğin aday senin takımına, öbürü aynı anda rakibe geçer. Kadro dolunca 90 saniyelik maç ya da bu beşle Son 8 Saniye oynanır. Maçtan sonra **Tarafları değiştir** ile rakibe bıraktığın beşle rövanş yapılır. |
| **Son 8 Saniye** | Skor 48–50, sen gerideysin, 8 saniye kaldı. Üçlük maçı kazandırır; ikilik, ilk sayının kazandığı uzatmaya götürür. |
| **Takımlar** | 30 takımın kadrosu, oyuncu ayrıntıları, karşılaştırma ve son 10 maçın geçmişi. |

## Öne çıkan özellikler

- Tek WebGL bağlamında çizilen 3B açık hava sahası, iskeletli ve animasyonlu on özgün sporcu tasarımı, kodla
  üretilen dokular.
- Şile kıyısı: gün batımı göğü ve bulutlar, dalgalı ve güneşi yansıtan Karadeniz, kayalık kıyı ve köpük, dönen
  ışıklı fener, martılar ve tekneler. Gök ve deniz tek geçişli hafif gölgelendiricilerdir; çevre nesneleri
  örneklemeli (instanced) çizilir ve kaliteye göre azalır. Hareketi azaltma tercihinde bu canlandırmalar durur.
- 1/120 saniyelik sabit adımlı simülasyon: oyun hızı ekranın kare hızından bağımsızdır.
- Akıllı pas (sürüm 1.1): E, sahadaki bütün takım arkadaşlarını mesafe, yön, pas yolu güvenliği, boşluk ve hücum
  avantajına göre puanlar; yakında güvenli bir arkadaş varken gereksiz uzun pas seçilmez. Ok ile gösterilen hedef ve
  E'nin gerçek hedefi aynıdır.
- Hücum ve savunma kuran yapay zekâ: yer seçimi, perde (pick-and-roll), kesme, yardım savunması, pas yolu kapama,
  ribaund için kutu çıkma.
- Hızlı Maç’ta kadro yönetimi: kondisyon, oyuncu değişikliği, mola, hücum ve savunma taktikleri, rakip koçu.
- Maç sonu: maçın oyuncusu (MVP), takım ve oyuncu istatistikleri, cihazda saklanan maç geçmişi.
- Türkçe spiker (önceden üretilmiş sentetik kayıtlar), olaylara göre tepki veren tribün, gerçek saha sesleri.
- Grafik kalitesi: Otomatik (varsayılan), Düşük, Orta, Yüksek, Ultra; otomatik mod gerçek kare sürelerine göre iner.
- Klavye ve dokunmatik kontroller, telefon için yatay ve dikey yerleşim, hareketi azaltma tercihi, altyazı.
- İlk maçta kısa bir kontrol kartı; aynı bilgi her zaman **Nasıl Oynanır** ekranındadır.

## Kontroller

| Eylem | Klavye | Dokunmatik |
| --- | --- | --- |
| Hareket | WASD veya yön tuşları | Sol sanal kol |
| Hızlı koşu (depar) | Shift | Kolu sonuna kadar it |
| Şut, turnike, smaç | Boşluk basılı tut, işarette bırak | Şut düğmesi basılı tut, bırak |
| Pas / (savunmada) oyuncu değiştir | E | Pas / Değiştir |
| Doğrudan pas | Q basılıyken 1–4 | Seç, sonra numara |
| Blok (savunmada) | Boşluk | Blok |
| Top çalma (savunmada) | F | Çal |
| Çapraz top sürme (hücumda) | C | Çapraz |
| Duraklat, maç menüsü | Escape | Üstteki duraklat düğmesi |

Tuş bırakılınca oyuncu durur. Sekme arka plana geçince maç kendiliğinden duraklar ve basılı tuşlar sıfırlanır.

## Takım yönetimi, değişiklik, taktik ve kondisyon (Hızlı Maç)

- **Kondisyon (0–100):** Koşu, depar, sıçrama, top sürme ve sahada geçen süre yorar; kenardaki oyuncu toparlanır.
  Yorgunluk hızı, ivmeyi, şut isabetini, sıçramayı ve top kontrolünü kademeli olarak düşürür
  (`js/oyun/kondisyon.js`).
- **Oyuncu değişikliği:** Maç menüsünde sahadaki oyuncu, sonra yedek seçilir. Molada, maç başlamadan ve ölü topta
  hemen; akan oyunda ilk ölü topta uygulanır. Bekleyen değişiklik iptal edilebilir.
- **Mola:** 90 sn ve 2 dk maçta 1, 3 ve 5 dk maçta 2, 10 dk maçta 3 hak. Yalnız topa sahipken ya da ölü topta alınır.
- **Taktikler:** Hücumda Dengeli, Hızlı hücum, Dış şut, Pota altı, Pick and roll. Savunmada Adam adama, Alan 2-3,
  Alan 3-2, Tam saha baskı, Boyalı alanı koru. Her taktiğin artısı ve eksisi vardır.
- **Rakip koçu** (`js/oyun/koc.js`) aynı kurallarla değişiklik yapar, mola alır ve taktik değiştirir.
- Bu yönetim yalnız Hızlı Maç’ta açıktır; Beşini Seç ve Son 8 Saniye kuralları değişmez.

## Kullanılan teknolojiler

| Teknoloji | Kullanım |
| --- | --- |
| HTML5 | Ekranlar, pencereler (`dialog`), erişilebilir düğmeler ve etiketler (`index.html`) |
| CSS3 | Yerleşim, duyarlı tasarım, değişkenler, medya sorguları, güvenli alanlar (`css/`) |
| JavaScript (ES modülleri) | Bütün mantık; derleme adımı ve çatı (framework) yoktur (`js/`) |
| Three.js r187 (WebGL) | 3B sahne, iskeletli sporcular, ışık ve gölge (`vendor/three/`, `js/grafik/`) |
| Web Audio API | Ses motoru, kanallar, spiker sırasında tribünü kısma (`js/ses/`) |
| LocalStorage | Ayarlar, son seçimler, ilk beş, maç geçmişi ve kontrol kartının görüldüğü bilgisi |
| Node.js (yalnız geliştirmede) | Yerel sunucu, yerleşik test koşucusu, veri derleme araçları |

Paket bağımlılığı (npm kütüphanesi), arka uç sunucusu, veritabanı ya da çevrim içi servis yoktur.

## Mimari

```
index.html          Tek sayfa: bütün ekranlar ve pencereler
css/                Stil dosyaları (stil.css, hizliMac.css, macMenusu.css, sonuc.css, hudSon.css, menuSon.css)
js/main.js          Ekran akışı ve tek oyun döngüsü (requestAnimationFrame)
js/oyun/            Saf oyun mantığı: maç, saatler, fizik, şut, yapay zekâ, koç, kondisyon, istatistik, anlatım
js/veri/            Kadro, takımlar, oyuncular, renkler, spiker metinleri
js/grafik/          Three.js sahnesi: motor, arena, sporcu modeli, animasyon, kamera, kalite profilleri
js/grafik/kiyi/     Şile kıyısı: gök ve deniz, beton saha dokusu, kıyı çevresi ve fener
js/arayuz/          Menüler, Hızlı Maç adımları, HUD, maç menüsü, sonuç ekranı
js/kontrol/         Klavye ve dokunmatik girdi
js/ses/             Ses motoru, ses listesi, spiker ve spiker paketleri
vendor/             Three.js ve yazı tipleri (yerel kopya)
sesler/, gorseller/ Ses dosyaları, simgeler ve paylaşım kartı
```

- **Tek oyun döngüsü:** `js/main.js` içindeki `requestAnimationFrame` döngüsü, `js/oyun/dongu.js` ile simülasyonu
  1/120 saniyelik sabit adımlarla ilerletir; çizim iki adım arasında ara değer alır.
- **Mantık ve çizim ayrıdır:** `js/oyun/` ve `js/veri/` Three.js ya da DOM kullanmaz. Bu sayede oyun kuralları
  tarayıcısız, Node.js’de test edilir.
- **Tek basket olayı:** Top çember düzlemini yukarıdan aşağı geçtiğinde tek bir `basket` olayı üretilir. Skor,
  istatistik, spiker ve tribün bu olayı dinler. İki mi üç mü olduğu, şutörün sıçramadan önce bastığı son noktadan
  `js/oyun/saha.js` (`sayiDegeri`) ile bulunur.
- Three.js modül olarak gerektiğinde yüklenir; WebGL açılamazsa açıklama ve “Yeniden dene” düğmesi çıkar.

## Yapay zekâ

`js/oyun/yapayZeka.js` hücumda 13 hücum noktası arasından ortak yer ataması yapar (iki oyuncu aynı yere gitmez),
perde, kesme ve pas seçimi (göğüs, sektirme, uzun pas) uygular. Savunmada adam paylaşımı, yardım, değişme, pas yolu
kapama ve kutu çıkma vardır. Savunmanın algısı gecikmelidir ve **kullanıcının tuş girdilerini okumaz**. Zorluk yalnız
rakibin karar parametrelerini (tepki süresi, yardım, risk, yer ataması, pas yolu kapama) değiştirir; fizik, isabet ve
hız iki takımda aynıdır.

## Fizik

`js/oyun/fizik.js` topun uçuşunu, çember, panya ve file ile temasını, sekmeyi ve ribaundu hesaplar. Saha ölçüleri
FIBA’ya göredir (`js/oyun/saha.js`). Şut modeli (`js/oyun/sut.js`) zamanlama, mesafe, oyuncu becerisi, savunmacının
uzaklığı ve açısı ile yorgunluğu birlikte değerlendirir; sonuç gerçek top uçuşuyla belirlenir, basket önceden
seçilmez.

## Ses

Tek bir `AudioContext` vardır ve ilk kullanıcı hareketinde açılır (`js/ses/sesMotoru.js`). Kanallar: spiker, tribün,
efekt, müzik, arayüz → ana → sınırlayıcı. Spiker konuşurken tribün 6 dB, efektler 3 dB kısılır. Spiker kayıtları
önceden üretilmiş sentetik Türkçe kayıtlardır (etkin paket 134, yedek paket 107 kayıt). Hangi cümlenin ne zaman
söyleneceğine `js/oyun/anlatim.js` karar verir; tribünün durumu `js/oyun/tribun.js` ile hesaplanır. Menü müziği maçta
susar. Ses düzeyleri Ayarlar → Ses’ten değiştirilir ve cihazda saklanır.

## Performans

- Kalite seviyeleri tek tablodadır (`js/grafik/kaliteProfili.js`). Otomatik mod cihaza göre başlar, kare süreleri
  uzun kalırsa maç içinde bir seviye iner; yükseltmeyi maç dışına bırakır.
- Sahne bir ara görüntüye çizilip ton eşleme ve FXAA ile ekrana aktarılır (`js/grafik/cikti.js`). Uzaktaki
  sporcular daha az ayrıntıyla çizilir; menü ve portre sporcuları tam ayrıntılıdır.
- Kare içinde yeni nesne üretilmez; geçici değerler önceden ayrılmış yardımcılarda tutulur.
- Açık hava sahnesinde gök ve deniz ek çizim geçişi kullanmaz; saha önce, deniz ve gök en son çizilir, böylece görünmeyen
  pikseller hesaplanmaz. Kıyı çevresi 9–12 çizim çağrısıdır ve kaliteye göre azalır.
- Ölçüm sonuçları kaynak kod paketindeki `TEST.md` dosyasındadır.

## Yerelde çalıştırma

Tarayıcılar ES modüllerini `file://` adresinden yüklemez; oyun bir yerel web sunucusundan açılmalıdır.

**Kaynak kod paketiyle (Node.js gerekir, paket kurulumu gerekmez):**

```
npm start
```

Ardından `http://localhost:8080/` adresi açılır. Aynı sunucu oyunu `http://localhost:8080/proje/` altından da sunar;
böylece GitHub Pages’in alt klasör adresi yerelde denenebilir.

**Yalnız yayın klasörüyle:** Klasörün içinde herhangi bir statik web sunucusu çalıştırmak yeterlidir (örneğin VS Code
“Live Server” eklentisi). Oyun çalışırken internet bağlantısı gerekmez.

## Testler

```
npm test
```

Bu komut `node --test tests` çalıştırır (Node.js 20 ya da üstü; 234 test). Testler kadro seçimi, saha geometrisi, top fiziği,
Son 8 Saniye kuralları, tam maç, takım sistemi, oyuncu değişikliği, kondisyon, mola, taktikler, rakip koçu, zorluk,
MVP ve maç geçmişi, spiker seçimi, tribün, ses paketleri, sporcu geometrisi, oynanış hızı ve performansla ilgilidir.
Tarayıcı testlerinin sonuçları `TEST.md` dosyasındadır.

## GitHub Pages ile yayımlama

1. GitHub’da yeni ve herkese açık (Public) bir depo oluşturun.
2. Yayın klasörünün **içindekileri** (klasörün kendisini değil) deponun köküne yükleyin: `index.html` deponun en
   üstünde olmalı, `.nojekyll` dosyası da yüklenmelidir.
3. Depoda **Settings → Pages → Build and deployment** bölümünde kaynak olarak **Deploy from a branch**, dal olarak
   `main`, klasör olarak `/ (root)` seçip kaydedin.
4. Birkaç dakika sonra adres aynı sayfada görünür: `https://<kullanıcı-adı>.github.io/<depo-adı>/`.

Oyun bütün dosyalara göreli yolla ulaşır; alan adının kökünde de bir alt klasörde de çalışır. GitHub Pages sunucusu
büyük ve küçük harfi ayırır; dosya adları değiştirilmemelidir. Adım adım anlatım teslim belgelerinde
(`GITHUB-YAYINLAMA.md`) yer alır.

## Kaynaklar ve lisanslar

Özet: Three.js (MIT), Barlow yazı tipleri (SIL OFL 1.1), ses efektleri, tribün ve menü müziği (Freesound, CC0 1.0),
spiker kayıtları (Piper ile üretilmiş sentetik kayıtlar; iki ses modeli de araştırma amaçlı lisanslı İngilizce lessac
sesinden ince ayarlıdır, bu yüzden kayıtlar yalnız ticari olmayan eğitim amaçlı kullanılır). Takım ve oyuncu adları yalnız metin olarak kullanılır; gerçek logo, resmî forma,
fotoğraf ya da gerçek kişi yüzü yoktur. Tam liste: [KAYNAKLAR.md](KAYNAKLAR.md) ve
[sesler/KAYNAKLAR.md](sesler/KAYNAKLAR.md).

Gerçek takım adlarının görünmemesi istenirse adresin sonuna `?marka=kurgusal` eklenir.

## Geliştirme sürecinde yapay zekâ kullanımı

Bu proje, Visual Studio Code içinde Anthropic’in **Claude Code** yapay zekâ kodlama asistanı kullanılarak
geliştirilmiştir. Proje sahibi, istenen özellikleri, aşamaları ve kabul ölçütlerini numaralı yazılı istemlerle
(aşama aşama) belirlemiş; kodun büyük bölümü asistan tarafından yazılmış; sonuçlar otomatik testler, tarayıcıda
yapılan denemeler ve ölçümlerle denetlenmiştir.

## Bilinen sınırlamalar

- Faul, serbest atış, çevrim içi çok oyunculu mod ve üyelik yoktur.
- Spiker sesi metinden sese (TTS) üretilmiştir; gerçek bir spikerin coşkusunu taşımaz ve kayıtlar kulakla
  denetlenmemiştir.
- Etkin spiker sesi `tr_TR-fahrettin-medium`, 30.12.2025’te katkıcıların isteğiyle Piper ses deposundan kaldırılmıştır.
  Kayıtlar daha önce yayımlanmış model dosyasıyla üretilmiştir ve yalnız ticari olmayan eğitim amaçlı kullanılır.
  Ayrıntı: [KAYNAKLAR.md](KAYNAKLAR.md).
- Kadrolar 23.12.2026 tarihli bir anlık görüntüdür; sezon içindeki takaslar ve sakatlıklar yansımaz.
- Zorluk seviyeleri arasındaki fark, yapay zekâ–yapay zekâ ölçümlerinde ılımlıdır (ayrıntı: `TEST.md`).
- Ekran denemeleri masaüstü Chrome ve Edge ile ve Chrome’un cihaz öykünmesiyle yapılmıştır; gerçek bir telefonda ve
  Safari’de denenmemiştir.
- Tümleşik grafik işlemcili bilgisayarlarda Yüksek ve Ultra kalite 60 kare/sn’nin altına inebilir; Otomatik mod bu
  durumda kaliteyi düşürür.
