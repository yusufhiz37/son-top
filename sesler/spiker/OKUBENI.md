# Spiker ses paketleri

Her spiker sesi bu klasörde ayrı bir paket klasörüdür. Kod değiştirmeden yeni paket eklenebilir.

```
sesler/spiker/
  paketler.json          paket listesi; "etkin" oyunda varsayılan, "yedek" eksik cümleler için
  piper-fahrettin/       etkin paket, 134 kayıt (Piper TTS, sentetik; yalnız ticari olmayan eğitim kullanımı)
  piper-dfki/            yedek paket, 107 kayıt (Piper TTS, sentetik; CC BY-NC-SA 4.0, ticari olmayan kullanım)
    paket.json           paket adı, lisans, düzey düzeltmesi, anahtar → dosya eşlemesi
    curry-ozel.mp3 …     kayıtlar
```

Lisansların ayrıntısı (motor, ses modeli ve üretilen kayıtlar ayrı ayrı): `sesler/KAYNAKLAR.md`.

## Yeni paket eklemek

1. Seslendirme metnini üretin: `node araclar/spiker-paketi.mjs metin <hedef-klasör>`.
   Her cümlenin dosya adı, metni, telaffuzu, oyun olayı, duygu seviyesi (1–5) ve önerilen tarzı yazılır.
2. Kayıtları bu adlarla `sesler/spiker/<yeni-paket>/` klasörüne koyun. Klasör adında küçük harf, rakam ve tire kullanın.
   MP3 önerilir (tek kanal, 44,1/48 kHz, 64–96 kb/s, tepe −1 dBFS, baş ve sondaki sessizlik en çok 0,1 sn).
3. Paketi tanıtın:
   `node araclar/spiker-paketi.mjs ekle <yeni-paket> --ad "Ses adı" --lisans "kim, hangi izinle" --etkin`
4. Denetleyin: `node araclar/spiker-paketi.mjs denetle`. Sonra `npm test`.

Bütün cümleleri kaydetmek gerekmez. Eksik cümleler yedek paketten (`paketler.json` içindeki `yedek`) çalar, o da yoksa altyazıyla gösterilir.
Oyuncu Ayarlar → Ses → Spiker sesi'nden paket seçebilir.

**Birden çok çekim:** `curry-ozel__2.mp3` aynı cümlenin ikinci çekimidir; aynı çekim arka arkaya çalınmaz.
**Duygu seviyesi:** `curry-ozel__d5.mp3` ya da `curry-ozel__2__d4.mp3`. Oyun, o anın önceliğine en yakın seviyedeki çekimi seçer
(ör. son saniye basketinde 5, kritik anda 4). **Düzey:** paket genel olarak yüksek ya da kısıksa `--kazanc -3` (dB).

## Kurallar

- Yalnızca kendi sesinizi ya da kullanım izni olan bir kaydı ekleyin. Lisansı `--lisans` ile yazın.
- Gerçek bir spikerin ya da tanınan bir kişinin sesi taklit edilmez, ses klonlanmaz.
- Dosya adları küçük harf ve boşluksuzdur; araç tanımadığı dosyaları listeler ve eşlemez.
