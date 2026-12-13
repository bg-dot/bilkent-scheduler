# Bilkent Scheduler

Bilkent’in [STARS ders listelerinden](https://stars.bilkent.edu.tr/homepage/academic_units) ders, şube, öğretim elemanı, sınıf ve saat bilgilerini alan haftalık program planlayıcısı. Kayıt yapmaz. Kontenjan, ön koşul ve bölüme özel kayıt kurallarını STARS üzerinden kontrol et.

## Çalıştırma

Node.js 22 veya üzeriyle proje klasöründe çalıştır.

```sh
node server.mjs
```

[Yerel uygulamayı aç](http://127.0.0.1:4173). Ek paket, Python veya Selenium kurulumu gerekmez. Canlı dersler için Node süreci çalışmalı ve STARS’a erişebilmelidir. HTML dosyasını doğrudan açmak yeterli değildir.

Kendi sunucunda Node sürecini bir servis olarak çalıştır. Varsayılan adres 127.0.0.1 ve port 4173. HOST ve PORT ortam değişkenleriyle bu değerleri değiştirebilirsin. HTTPS alan adının tüm isteklerini bu sürece yönlendir. Paylaşılan programların başka cihazlardan açılması için uygulamayı erişilebilir bir alan adında çalıştır.

## Kullanım

- 26-27 Güz ve 26-27 Bahar dönemlerinde beş gerçek dersle oluşturulmuş bir örnek var. Temizle ile kendi listeni oluştur. Ders kodunda boşluk gerekmez. Aramaya odaklanmak için / tuşuna bas.
- Ders satırına veya çizelgedeki bir hücreye tıkla. Bir veya birden fazla hocayı, şubeyi ya da ikisini birlikte işaretle ve Uygula düğmesine bas. Boş bıraktığın grup için kısıt uygulanmaz. Tek şube seçimi o şubeyi sabitler. Seçimleri kaldırmak için Sıfırla ve ardından Uygula düğmesine bas.
- Hoca adının yanındaki ortalamaya tıklayınca hoca karşılaştırması açılır. Hocaya tıklayarak dönem dağılımını görebilirsin. [STARS geçmiş şubelerindeki](https://stars.bilkent.edu.tr/homepage/ajax/courses.oldOfferings.php?COURSE=EEE%20342) seçili dönem öncesindeki beş yıl dikkate alınır. Aynı ders ve aynı hoca adıyla eşleşen şubelerin 4 üzerinden not ortalamaları, şubelerdeki öğrenci sayılarıyla ağırlıklandırılır. Ekip halinde verilen derslerde aynı hoca grubu aranır. Eksik veri çizgiyle gösterilir. Bu değer bir anket puanı veya gelecek not garantisi değildir.
- Liste düğmesi haftayı günlere göre gösterir. Bilgisayarda genişlet düğmesi sol paneli gizler. Escape tuşuyla geri dönebilirsin.
- Bir saat hücresini, gün başlığını veya soldaki saati seçerek programı kapatabilirsin. Ardışık ders saatleri çizelgede, listede ve takvim dosyasında ayrı ayrı görünür. Dolu bir hücreye tıklayarak yalnızca o ders saatini kapatabilirsin.
- Boş gün ayarı, pazartesiden cumaya kadar en az bir ders olmayan gün gerektirir. Erken ders tercihi en az 08.30 dersi olan programları öne alır. Hiç erken ders istemiyorsan saat sütunundaki 08.30’a bas.
- Açık olan sıralama tercihleri önce 08.30 derslerinin sayısını, sonra 16.30 ve sonrasında ders olan günleri, son olarak aynı günün ilk ve son dersi arasındaki boş ders saatlerini azaltır. STARS’ta (S) işaretli spare hour varsayılan olarak dahildir. Lab saatleri koyu petrol rengiyle, dersin kendi rengi de kenar çizgisiyle gösterilir.
- Alternatifler arasında geçmek için ok tuşlarını kullan. Program sayısına tıklayarak seçenekleri karşılaştır. Yer imi bu tarayıcıya kaydeder. Paylaşım bağlantısı seçili şubeleri ve spare hour tercihini taşır.
- Dışa aktar menüsünden PDF yazdırabilir veya haftalık dersleri takvimine aktarabilirsin. Takvim dosyası ilgili yılın Bilkent akademik takviminden ders günlerini ve tatilleri okur. [2026–2027 takviminin](https://w3.bilkent.edu.tr/en/academic-calendar-2026-2027/) yerel bir kopyası da var. Diğer yıllarda takvim doğrulanamazsa .ics dışa aktarma kapalı kalır. Sınavlar ve telafi dersleri dahil değildir.

## Veri ve sınırlar

web/data dizinindeki dönem kopyaları ders listesini ve bazı derslerin şubelerini içerir. Diğer şubeler seçim sırasında istenir. Sunucu eşzamanlı STARS isteklerini üçle sınırlar ve sonucu bir saat saklar. Alt kısımdaki STARS düğmesi güncelleme zamanlarını gösterir ve tekrar kontrol eder. Güncelleme başarısız olursa eldeki kopya kullanılabilir. Açıklanmamış saatler çakışmasız ders sayılmaz.

Uygulama açılışta ve açık sekmede yaklaşık saatte bir [STARS dönemlerini](https://stars.bilkent.edu.tr/homepage/offerings.php?COURSE_CODE=EEE) kontrol eder. Yeni dönem yayımlanınca seçicide görünür. Varsayılan olarak aktif dönemden sonraki ilk yayımlanmış dönem açılır. Henüz yayımlanmamışsa aktif dönem gösterilir. Elle seçtiğin farklı dönem ve dönem başına çalışma listelerin tarayıcıda korunur. Not geçmişi günlük yenilenir. Sunucunun dışarıya HTTPS erişimi olmalı. Dönem geçişi için bir zamanlayıcı kurman veya dosya değiştirmen gerekmez. STARS ya da akademik takvimin HTML yapısı değişirse veri okuyucularının uyarlanması gerekebilir.

İsteğe bağlı olarak yerel dönem yedeğini yenilemek ve testleri çalıştırmak için aşağıdaki komutları kullanabilirsin.

```sh
node snapshot.mjs 20261 EEE342 MATH255
npm test
```

Hesaplama tarayıcıda çalışır. Her şube bir haftalık zaman maskesine dönüştürülür. Çakışan dallar baştan elenir. En fazla 12 ders seçilir ve en iyi 500 sonuç tutulur. Çok büyük aramalarda 1.800.000 düğüm sınırına gelinirse uyarı gösterilir ve bulunan sonuçların tüm seçenekleri kapsadığı varsayılmaz.

## Eski komut satırı sürümü

Önceki Python uygulaması scheduler.py ve ders_sections.py içinde korunmuştur. Bu sürüm Selenium, Chrome ve Beautiful Soup kullanır. Web uygulaması ayrı çalışır.
