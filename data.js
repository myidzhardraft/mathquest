// ═══════════════════════════════════════════════════════════════════
// Ekspedisi Kepulauan Angka — MathQuest
// Konten Kepulauan, Perlengkapan, Lencana & Generator Soal Dinamis
// ═══════════════════════════════════════════════════════════════════

window.GAME_DATA = {
  avatars: [
    { id: 'penjelajah', label: 'Penjelajah', icon: '🧭' },
    { id: 'kapten', label: 'Kapten Kapal', icon: '⚓' },
    { id: 'astronom', label: 'Astronom', icon: '🔭' },
    { id: 'arkeolog', label: 'Arkeolog', icon: '🎒' }
  ],

  islands: [
    {
      id: 'bilangan-bulat',
      region: 1,
      title: 'Bilangan Bulat',
      islandName: 'Lembah Angka Purba',
      guardianName: 'Penjaga Batu Negatif',
      portrait: 'assets/guardian-bulat.jpg',
      icon: '⛰️',
      color: '#16a34a',
      pos: { x: 22, y: 65 },
      labName: 'Garis Bilangan & Kedalaman',
      labDesc: 'Geser garis bilangan (-10 s.d. +10) untuk penjumlahan/pengurangan, lalu uji aturan tanda perkalian (×) dan pembagian (÷)!',
      formulaTip: 'Sama tanda pada ×/÷ menghasilkan (+), beda tanda menghasilkan (-). Pengurangan a - b sama dengan a + (-b).',
      description: 'Jelajahi suhu puncak gunung, kedalaman laut, dan operasi angka positif-negatif!',
      concepts: [
        { title: 'Apa itu Bilangan Bulat?', body: 'Bilangan bulat terdiri atas bilangan negatif (... -3, -2, -1), nol (0), dan bilangan positif (1, 2, 3 ...).' },
        { title: 'Penjumlahan & Pengurangan', body: 'Bergerak ke kanan berarti tambah (+), ke kiri berarti kurang (-). Trik cepat: a - (-b) = a + b.' },
        { title: 'Perkalian & Pembagian', body: 'Tanda SAMA → hasil POSITIF (+). Tanda BEDA → hasil NEGATIF (-). Contoh: (-4) × (-5) = 20.' }
      ]
    },
    {
      id: 'pecahan',
      region: 1,
      title: 'Pecahan',
      islandName: 'Kepulauan Kristal',
      guardianName: 'Kepiting Kristal',
      portrait: 'assets/guardian-pecahan.jpg',
      icon: '🏝️',
      color: '#ea580c',
      pos: { x: 43, y: 31 },
      labName: 'Pemotong Pizza & Perbandingan',
      labDesc: 'Ubah pembilang dan penyebut untuk melihat potongan pizza, nilai desimal, persen, dan bandingkan dua pecahan secara langsung.',
      formulaTip: 'Untuk + dan -, samakan penyebut pakai KPK. Untuk ÷, balik pecahan kedua lalu kalikan!',
      description: 'Bagi harta karun dengan adil, ubah desimal-persen, dan bandingkan pecahan!',
      concepts: [
        { title: 'Pembilang & Penyebut', body: 'Angka atas (pembilang) adalah bagian yang diambil; angka bawah (penyebut) adalah jumlah total bagian yang sama besar.' },
        { title: 'Pecahan Senilai, Desimal & Persen', body: '1/2 = 2/4 = 0,5 = 50%. Mengalikan atau membagi atas dan bawah dengan angka sama tidak mengubah nilainya.' },
        { title: 'Operasi Pecahan', body: 'Penjumlahan/pengurangan wajib menyamakan penyebut. Perkalian langsung kalikan atas × atas dan bawah × bawah.' }
      ]
    },
    {
      id: 'himpunan',
      region: 1,
      title: 'Himpunan',
      islandName: 'Candi Himpunan',
      guardianName: 'Sphinx Diagram Venn',
      portrait: 'assets/guardian-himpunan.jpg',
      icon: '🏛️',
      color: '#7c3aed',
      pos: { x: 69, y: 71 },
      labName: 'Laboratorium Diagram Venn',
      labDesc: 'Klik anggota ke dalam lingkaran A atau B dan uji operasi Irisan (∩), Gabungan (∪), Selisih, dan Komplemen secara visual.',
      formulaTip: 'Irisan (A ∩ B) = yang sama di A dan B. Gabungan (A ∪ B) = semua anggota A dan B tanpa duplikat.',
      description: 'Kelompokkan artefak pulau dan pecahkan teka-teki irisan Diagram Venn!',
      concepts: [
        { title: 'Definisi & Anggota (∈)', body: 'Himpunan adalah kumpulan objek yang terdefinisi jelas dan ditulis dalam kurung kurawal { }. Contoh: {2, 3, 5, 7}.' },
        { title: 'Irisan (∩) & Gabungan (∪)', body: 'A ∩ B berisi anggota yang dimiliki keduanya. A ∪ B menggabungkan seluruh anggota dari A dan B.' },
        { title: 'Komplemen (Aᶜ) & Himpunan Bagian', body: 'Aᶜ adalah anggota semesta S yang tidak berada di A. Banyak himpunan bagian dari n anggota adalah 2ⁿ.' }
      ]
    },
    {
      id: 'aljabar',
      region: 1,
      title: 'Bentuk Aljabar',
      islandName: 'Menara Sandi X',
      guardianName: 'Automaton Sandi',
      portrait: 'assets/guardian-aljabar.jpg',
      icon: '🗼',
      color: '#dc2626',
      pos: { x: 81, y: 29 },
      labName: 'Mesin Substitusi & Timbangan',
      labDesc: 'Ubah koefisien, konstanta, dan nilai x untuk melihat cara kerja suku aljabar serta seimbangkan timbangan persamaan!',
      formulaTip: 'Hanya suku SEJENIS (variabel dan pangkat sama) yang bisa dijumlahkan/dikurangkan. Gunakan distributif a(b+c) = ab + ac.',
      description: 'Pecahkan kode variabel tersembunyi x, y, dan sederhanakan persamaan!',
      concepts: [
        { title: 'Variabel, Koefisien & Konstanta', body: 'Pada 3x + 5: angka 3 adalah koefisien, huruf x adalah variabel, dan 5 adalah konstanta.' },
        { title: 'Suku Sejenis', body: 'Hanya suku dengan variabel dan pangkat persis sama yang boleh dijumlah/kurang. 4x + 2x = 6x, tetapi 4x + 2y tetap.' },
        { title: 'Sifat Distributif', body: 'Kalikan suku di luar kurung ke setiap suku di dalam kurung: 3(2x - 4) = 6x - 12.' }
      ]
    },
    {
      id: 'persamaan-linear',
      region: 2,
      title: 'PLSV & PtLSV',
      islandName: 'Pulau Neraca Keadilan',
      guardianName: 'Hakim Timbangan Emas',
      portrait: 'assets/guardian-plsv.jpg',
      icon: '⚖️',
      color: '#0284c7',
      pos: { x: 20, y: 36 },
      labName: 'Neraca Dua Sisi & Pertidaksamaan',
      labDesc: 'Seimbangkan persamaan dua sisi ax + b = cx + d dan uji arah pertidaksamaan x < k atau x ≥ k pada garis bilangan!',
      formulaTip: 'Kedua ruas wajib ditambah/dikurangi/dikali/dibagi bilangan sama agar seimbang. Pada pertidaksamaan, jika dikali atau dibagi bilangan NEGATIF, tanda (<, >) BERBALIK!',
      description: 'Selesaikan persamaan linear satu variabel (PLSV) dan pertidaksamaan (PtLSV)!',
      concepts: [
        { title: 'Persamaan Linear (PLSV)', body: 'Kalimat terbuka dengan tanda (=) dan satu variabel berpangkat 1, misalnya 2x + 3 = 11.' },
        { title: 'Persamaan Dua Sisi', body: 'Kumpulkan suku variabel ke satu ruas dan konstanta ke ruas lain: ax + b = cx + d → (a − c)x = d − b.' },
        { title: 'Pertidaksamaan (PtLSV)', body: 'Memakai tanda <, >, ≤, atau ≥. Mengalikan/membagi kedua ruas dengan bilangan negatif membalik arah tanda.' }
      ]
    },
    {
      id: 'pythagoras',
      region: 2,
      title: 'Pythagoras',
      islandName: 'Tanjung Segitiga Emas',
      guardianName: 'Navigator Siku-Siku',
      portrait: 'assets/guardian-pythagoras.jpg',
      icon: '📐',
      color: '#0d9488',
      pos: { x: 50, y: 22 },
      labName: 'Pembuktian Kuadrat & Lintasan Kapal',
      labDesc: 'Ubah panjang sisi alas (a) dan tinggi (b) untuk membuktikan luas persegi a² + b² = c² dan jarak terpendek pelayaran!',
      formulaTip: 'Pada segitiga siku-siku dengan sisi miring c: c² = a² + b², sehingga a = √(c² − b²). Tripel terkenal: (3,4,5), (5,12,13), (6,8,10), (8,15,17).',
      description: 'Hitung jarak terpendek antar pulau memakai Teorema Pythagoras & Tripel Siku-Siku!',
      concepts: [
        { title: 'Sisi Miring (Hipotenusa)', body: 'Sisi di depan sudut siku-siku (90°) adalah sisi terpanjang c, memenuhi c² = a² + b².' },
        { title: 'Tripel Pythagoras', body: 'Tiga bilangan bulat positif yang pas membentuk segitiga siku-siku, misalnya (3, 4, 5) dan (5, 12, 13).' },
        { title: 'Jenis Segitiga & Jarak', body: 'Jika a² + b² = c² maka siku-siku; jika a² + b² > c² lancip; jika a² + b² < c² tumpul.' }
      ]
    },
    {
      id: 'statistika',
      region: 2,
      title: 'Statistika',
      islandName: 'Teluk Grafik Harta',
      guardianName: 'Pencatat Data Pulau',
      portrait: 'assets/guardian-statistika.jpg',
      icon: '📊',
      color: '#d97706',
      pos: { x: 81, y: 36 },
      labName: 'Pengolahan Data & Diagram Batang Frekuensi',
      labDesc: 'Uji pengurutan data tunggal acak maupun diagram batang frekuensi nilai (6–10) untuk memahami Mean, Median, Modus, dan Jangkauan secara tepat!',
      formulaTip: 'Mean = Jumlah Data ÷ Banyak Data. Median = nilai tengah setelah data DIURUTKAN. Modus = nilai paling sering muncul. Jangkauan = Terbesar − Terkecil.',
      description: 'Analisis grafik data, hitung rata-rata (Mean), nilai tengah (Median), dan Modus!',
      concepts: [
        { title: 'Mean (Rata-Rata)', body: 'Jumlah seluruh nilai data dibagi banyaknya data: Mean = (x₁ + x₂ + ... + xₙ) / n.' },
        { title: 'Median & Modus', body: 'Urutkan data dari terkecil dulu untuk mencari Median (nilai tengah), sedangkan Modus adalah nilai terbanyak.' },
        { title: 'Jangkauan (Range)', body: 'Selisih antara data nilai maksimum dan data nilai minimum menunjukkan sebaran data.' }
      ]
    },
    {
      id: 'peluang',
      region: 2,
      title: 'Peluang',
      islandName: 'Pulau Dadu Samudra',
      guardianName: 'Kapten Dadu Sakti',
      portrait: 'assets/guardian-peluang.jpg',
      icon: '🎲',
      color: '#9333ea',
      pos: { x: 31, y: 74 },
      labName: 'Simulator Dadu, Koin & Frekuensi',
      labDesc: 'Lemparkan dadu virtual berkali-kali untuk membandingkan peluang empirik percobaan dengan peluang teoretis P(A) = n(A)/n(S)!',
      formulaTip: 'Peluang Teoretis P(A) = n(A) / n(S), dengan 0 ≤ P(A) ≤ 1. Peluang Komplemen P(Aᶜ) = 1 − P(A). Frekuensi Harapan Fh = P(A) × banyak percobaan.',
      description: 'Hitung kemungkinan dadu, koin, pengambilan kelereng, dan frekuensi harapan!',
      concepts: [
        { title: 'Ruang Sampel n(S)', body: 'Kumpulan seluruh hasil yang mungkin terjadi (misalnya 1 dadu memiliki 6 hasil, 2 dadu 36 hasil).' },
        { title: 'Peluang Teoretis P(A)', body: 'Perbandingan banyaknya titik sampel kejadian A dengan seluruh ruang sampel: P(A) = n(A)/n(S).' },
        { title: 'Komplemen & Frekuensi Harapan', body: 'Peluang kejadian tidak terjadi = 1 − P(A). Perkiraan kemunculan dalam N kali uji = P(A) × N.' }
      ]
    },
    {
      id: 'aritmetika',
      region: 2,
      title: 'Skala & Niaga',
      islandName: 'Pelabuhan Skala & Niaga',
      guardianName: 'Saudagar Peta Emas',
      portrait: 'assets/guardian-aritmetika.jpg',
      icon: '🧭',
      color: '#e11d48',
      pos: { x: 69, y: 71 },
      labName: 'Skala Peta & Neraca Untung-Rugi',
      labDesc: 'Geser skala peta pelayaran dan harga beli-jual barang untuk melihat jarak sebenarnya, persentase untung/rugi, dan perbandingan!',
      formulaTip: 'Skala = Jarak Peta : Jarak Sebenarnya (1 km = 100.000 cm). %Untung = (Untung ÷ Harga Beli) × 100%. Perbandingan senilai kali searah, berbalik nilai kali sejajar.',
      description: 'Kuasai perbandingan senilai-berbalik nilai, skala peta laut, dan untung-rugi dagang!',
      concepts: [
        { title: 'Perbandingan Senilai & Berbalik', body: 'Senilai: besaran A naik, B ikut naik. Berbalik nilai: pekerja bertambah, waktu kerja berkurang.' },
        { title: 'Skala Peta Pelayaran', body: 'Skala 1 : S artinya 1 cm di peta mewakili S cm jarak sebenarnya (100.000 cm = 1 km).' },
        { title: 'Untung, Rugi & Diskon', body: 'Persentase untung atau rugi selalu dihitung terhadap harga modal/pembelian awal.' }
      ]
    }
  ],

  // Curated story/conceptual questions combined with dynamic generator
  curatedQuestions: {
    'bilangan-bulat': [
      { text: 'Suhu di puncak Lembah Angka -4°C, lalu naik 9°C saat siang. Berapa suhunya sekarang?', options: ['5°C', '-13°C', '13°C', '-5°C'], correct: 0, explanation: '-4 + 9 = 5°C.' },
      { text: 'Kapal selam berada di kedalaman -18 meter, lalu naik 7 meter. Di posisi berapa sekarang?', options: ['-11 meter', '-25 meter', '11 meter', '25 meter'], correct: 0, explanation: '-18 + 7 = -11 meter.' },
      { text: 'Berapakah nilai mutlak |−16|?', options: ['16', '-16', '0', '8'], correct: 0, explanation: 'Nilai mutlak selalu bernilai tidak negatif, jadi |−16| = 16.' },
      { text: 'Ada berapa bilangan bulat di antara -3 dan 4?', options: ['6', '7', '5', '8'], correct: 0, explanation: 'Bilangannya: -2, -1, 0, 1, 2, 3 → ada 6 bilangan.' },
      { text: 'Pernyataan manakah yang BENAR?', options: ['-7 < -2', '-7 > -2', '-7 = -2', '-7 > 0'], correct: 0, explanation: 'Pada garis bilangan, -7 berada di sebelah kiri -2 sehingga -7 < -2.' }
    ],
    'pecahan': [
      { text: 'Berapa persen nilai dari pecahan 3/4?', options: ['75%', '34%', '25%', '60%'], correct: 0, explanation: '3/4 = 0,75 = 75%.' },
      { text: 'Urutkan pecahan dari yang TERKECIL: 1/3, 1/2, 1/4', options: ['1/4, 1/3, 1/2', '1/2, 1/3, 1/4', '1/3, 1/4, 1/2', '1/4, 1/2, 1/3'], correct: 0, explanation: '1/4 (0,25) < 1/3 (0,33) < 1/2 (0,5).' },
      { text: '2/3 dari 18 keping kristal adalah...', options: ['12 keping', '9 keping', '6 keping', '15 keping'], correct: 0, explanation: '(2/3) × 18 = 36/3 = 12 keping.' },
      { text: 'Desimal 0,125 jika diubah menjadi pecahan paling sederhana adalah...', options: ['1/8', '1/4', '1/5', '1/12'], correct: 0, explanation: '0,125 = 125/1000 = 1/8.' },
      { text: 'Pecahan yang senilai dengan 2/5 adalah...', options: ['6/15', '4/5', '2/10', '5/12'], correct: 0, explanation: '(2×3)/(5×3) = 6/15.' }
    ],
    'himpunan': [
      { text: 'Manakah yang merupakan himpunan yang terdefinisi jelas?', options: ['Bilangan prima kurang dari 10', 'Makanan yang lezat', 'Kota yang indah', 'Siswa yang tinggi'], correct: 0, explanation: '"Bilangan prima < 10" anggotanya pasti: {2, 3, 5, 7}.' },
      { text: 'Jika A = {1, 2, 3, 4} dan B = {3, 4, 5, 6}, berapakah A ∩ B?', options: ['{3, 4}', '{1, 2, 5, 6}', '{1, 2, 3, 4, 5, 6}', '{3}'], correct: 0, explanation: 'A ∩ B adalah anggota yang ada di A sekaligus B, yaitu {3, 4}.' },
      { text: 'Jika A = {a, b, c}, berapa banyak himpunan bagian dari A?', options: ['8', '6', '3', '9'], correct: 0, explanation: 'Rumus banyak himpunan bagian adalah 2ⁿ = 2³ = 8.' },
      { text: 'S = {1,2,3,4,5,6}, A = {1,3,5}. Berapakah komplemen Aᶜ?', options: ['{2, 4, 6}', '{1, 3, 5}', '{2, 4}', '{1, 2, 3, 4, 5, 6}'], correct: 0, explanation: 'Aᶜ = anggota S yang bukan anggota A = {2, 4, 6}.' },
      { text: 'Jika A ∩ B = { }, maka himpunan A dan B disebut...', options: ['Saling lepas', 'Sama', 'Ekuivalen', 'Semesta'], correct: 0, explanation: 'Tidak memiliki anggota persekutuan disebut saling lepas (disjoint).' }
    ],
    'aljabar': [
      { text: 'Pada bentuk aljabar 5x² - 3x + 7, koefisien dari x adalah...', options: ['-3', '5', '7', '3'], correct: 0, explanation: 'Angka di depan x beserta tandanya adalah -3.' },
      { text: 'Konstanta dari bentuk 4y² + 6y - 9 adalah...', options: ['-9', '4', '6', '9'], correct: 0, explanation: 'Konstanta adalah suku tanpa variabel, yaitu -9.' },
      { text: 'Pasangan suku manakah yang SEJENIS?', options: ['4x dan -7x', '4x dan 4y', '4x dan 4x²', 'x dan y'], correct: 0, explanation: 'Suku sejenis memiliki variabel dan pangkat yang persis sama.' },
      { text: 'Ada berapa suku pada bentuk 2a² + 5a - 3b + 8?', options: ['4 suku', '3 suku', '2 suku', '5 suku'], correct: 0, explanation: 'Suku-sukunya adalah 2a², 5a, -3b, dan 8 → 4 suku.' },
      { text: 'Hasil dari x² × x⁴ adalah...', options: ['x⁶', 'x⁸', '2x⁶', 'x²'], correct: 0, explanation: 'Perkalian bilangan berpangkat basis sama menjumlahkan pangkat: 2 + 4 = 6.' }
    ],
    'persamaan-linear': [
      { text: 'Jika 3x − 4 = 11, berapakah nilai x?', options: ['5', '3', '7', '15'], correct: 0, explanation: '3x = 11 + 4 = 15, jadi x = 15 ÷ 3 = 5.' },
      { text: 'Jika 4x + 2 = 2x + 10, nilai x adalah...', options: ['4', '6', '3', '8'], correct: 0, explanation: '4x − 2x = 10 − 2 → 2x = 8 → x = 4.' },
      { text: 'Himpunan penyelesaian bilangan asli dari x < 4 adalah...', options: ['{1, 2, 3}', '{1, 2, 3, 4}', '{0, 1, 2, 3}', '{4, 5, 6}'], correct: 0, explanation: 'Bilangan asli dimulai dari 1 dan kurang dari 4: {1, 2, 3}.' },
      { text: 'Jika −2x > 8, maka penyelesaian x adalah...', options: ['x < -4', 'x > -4', 'x > 4', 'x < 4'], correct: 0, explanation: 'Dibagi bilangan negatif (-2), tanda > berbalik menjadi <, jadi x < -4.' },
      { text: 'Keliling persegi sisi (x + 2) cm adalah 24 cm. Nilai x = ...', options: ['4', '6', '5', '3'], correct: 0, explanation: '4(x + 2) = 24 → x + 2 = 6 → x = 4.' }
    ],
    'pythagoras': [
      { text: 'Kapal berlayar 6 mil ke timur lalu 8 mil ke utara. Jarak terdekat ke pelabuhan asal adalah...', options: ['10 mil', '14 mil', '12 mil', '7 mil'], correct: 0, explanation: 'c = √(6² + 8²) = √(36 + 64) = √100 = 10 mil.' },
      { text: 'Pasangan manakah yang merupakan Tripel Pythagoras?', options: ['(5, 12, 13)', '(4, 5, 6)', '(6, 7, 10)', '(3, 5, 7)'], correct: 0, explanation: '5² + 12² = 25 + 144 = 169 = 13².' },
      { text: 'Sisi miring segitiga siku-siku 15 cm dan salah satu sisi tegaknya 9 cm. Panjang sisi lainnya adalah...', options: ['12 cm', '6 cm', '24 cm', '10 cm'], correct: 0, explanation: 'a = √(15² − 9²) = √(225 − 81) = √144 = 12 cm.' },
      { text: 'Segitiga dengan sisi 5 cm, 6 cm, dan 9 cm termasuk segitiga...', options: ['Tumpul', 'Siku-siku', 'Lancip', 'Sama sisi'], correct: 0, explanation: '5² + 6² = 25 + 36 = 61 < 9² (81), maka segitiga tumpul.' },
      { text: 'Tangga 13 m bersandar di menara tinggi 12 m. Jarak kaki tangga ke dinding adalah...', options: ['5 meter', '1 meter', '7 meter', '8 meter'], correct: 0, explanation: '√(13² − 12²) = √(169 − 144) = √25 = 5 meter.' }
    ],
    'statistika': [
      { text: 'Data tangkapan ikan: 4, 6, 8, 6, 6 kg. Berapakah Mean (rata-rata)?', options: ['6 kg', '5 kg', '7 kg', '8 kg'], correct: 0, explanation: '(4 + 6 + 8 + 6 + 6) ÷ 5 = 30 ÷ 5 = 6 kg.' },
      { text: 'Median dari data 9, 3, 7, 5, 8 adalah...', options: ['7', '5', '8', '6'], correct: 0, explanation: 'Urutkan dulu: 3, 5, 7, 8, 9 → nilai tengah adalah 7.' },
      { text: 'Modus dari data koin: 10, 20, 10, 50, 20, 10, 5 adalah...', options: ['10', '20', '50', '5'], correct: 0, explanation: 'Angka 10 muncul paling sering (3 kali).' },
      { text: 'Jangkauan dari data nilai 65, 70, 95, 80, 75 adalah...', options: ['30', '25', '20', '35'], correct: 0, explanation: 'Jangkauan = Maksimum − Minimum = 95 − 65 = 30.' },
      { text: 'Rata-rata 4 ujian adalah 80. Jika nilai ujian ke-5 adalah 90, rata-rata baru menjadi...', options: ['82', '85', '84', '81'], correct: 0, explanation: 'Total baru = (4 × 80) + 90 = 410. Rata-rata = 410 ÷ 5 = 82.' }
    ],
    'peluang': [
      { text: 'Sebuah dadu bersisi 6 dilempar sekali. Peluang muncul mata dadu genap adalah...', options: ['1/2', '1/3', '1/6', '2/3'], correct: 0, explanation: 'Mata genap = {2, 4, 6} → 3/6 = 1/2.' },
      { text: 'Dalam kantong ada 3 kelereng merah dan 5 biru. Peluang terambil kelereng merah adalah...', options: ['3/8', '3/5', '5/8', '1/3'], correct: 0, explanation: 'Total kelereng 3 + 5 = 8, jadi P(merah) = 3/8.' },
      { text: 'Peluang hujan hari ini 0,35. Peluang TIDAK hujan hari ini adalah...', options: ['0,65', '0,35', '0,75', '0,55'], correct: 0, explanation: 'Peluang komplemen = 1 − 0,35 = 0,65.' },
      { text: 'Sebuah koin dilempar 60 kali. Frekuensi harapan muncul sisi Gambar adalah...', options: ['30 kali', '15 kali', '20 kali', '60 kali'], correct: 0, explanation: 'P(Gambar) = 1/2 → Fh = (1/2) × 60 = 30 kali.' },
      { text: 'Dua dadu dilempar bersamaan. Banyak seluruh titik sampel n(S) adalah...', options: ['36', '12', '18', '24'], correct: 0, explanation: '6 × 6 = 36 titik sampel.' }
    ],
    'aritmetika': [
      { text: 'Jarak dua pulau di peta berskala 1 : 500.000 adalah 4 cm. Jarak sebenarnya adalah...', options: ['20 km', '2 km', '200 km', '5 km'], correct: 0, explanation: '4 × 500.000 cm = 2.000.000 cm = 20 km.' },
      { text: 'Harga kompas Rp100.000 didiskon 20%. Harga yang harus dibayar adalah...', options: ['Rp80.000', 'Rp20.000', 'Rp90.000', 'Rp75.000'], correct: 0, explanation: 'Diskon 20% = 20.000, sehingga bayar 100.000 − 20.000 = Rp80.000.' },
      { text: 'Beli barang 80 Koin lalu laku terjual 100 Koin. Berapa persentase keuntungannya?', options: ['25%', '20%', '15%', '30%'], correct: 0, explanation: 'Untung = 20. %Untung = (20/80) × 100% = 25%.' },
      { text: 'Jika 4 kotak kristal berharga 28 Koin, maka harga 7 kotak kristal adalah...', options: ['49 Koin', '35 Koin', '42 Koin', '56 Koin'], correct: 0, explanation: '1 kotak = 28 ÷ 4 = 7 Koin → 7 kotak = 7 × 7 = 49 Koin.' },
      { text: 'Proyek selesai 12 hari oleh 5 pekerja. Jika dikerjakan 10 pekerja, selesai dalam...', options: ['6 hari', '24 hari', '8 hari', '10 hari'], correct: 0, explanation: 'Perbandingan berbalik nilai: (5 × 12) ÷ 10 = 60 ÷ 10 = 6 hari.' }
    ]
  },

  expeditionTips: [
    'Tips Prof. Maya: Gunakan Lab Alat Peraga dulu sebelum menantang Penjaga Pulau agar makin paham konsepnya!',
    'Fakta Seru: Kata "aljabar" berasal dari buku Al-Jabr karya ilmuwan Al-Khawarizmi pada abad ke-9.',
    'Tahukah kamu? Angka nol (0) pertama kali dipopulerkan sebagai bilangan di India sekitar 1.500 tahun lalu.',
    'Tips Blitz: Di Mode Blitz 60 Detik, Lentera Terumbu memberimu tambahan waktu +15 detik!',
    'Trik Pecahan: Jika membandingkan dua pecahan berbeda penyebut, coba kali silang pembilang dan penyebutnya!'
  ],

  shopItems: [
    { id: 'border-ocean', name: 'Bingkai Samudra Trisula', icon: '🌊', price: 80, type: 'border', slot: 'border', forRole: 'student', borderClass: 'mq-border-ocean', rarity: 'common', description: 'Border Mobile Legends bertaji karang bergerigi, ombak biru & permata trisula!' },
    { id: 'border-emerald', name: 'Bingkai Teratai Zamrud', icon: '🌿', price: 120, type: 'border', slot: 'border', forRole: 'student', borderClass: 'mq-border-emerald', rarity: 'rare', description: 'Border bunga teratai & sulur daun zamrud berukir emas — tampil anggun di Profil & Chat!' },
    { id: 'border-sakura', name: 'Bingkai Bunga Sakura', icon: '🌸', price: 150, type: 'border', slot: 'border', forRole: 'student', borderClass: 'mq-border-sakura', rarity: 'rare', description: 'Border kelopak bunga sakura merah muda & ukiran rose-gold bergaya Mobile Legends!' },
    { id: 'border-flame', name: 'Bingkai Naga Bergerigi', icon: '🔥', price: 180, type: 'border', slot: 'border', forRole: 'student', borderClass: 'mq-border-flame', rarity: 'epic', description: 'Border bilah duri api bergerigi tajam & tanduk naga merah-emas sang juara arena!' },
    { id: 'border-cosmos', name: 'Bingkai Sayap Galaksi', icon: '🌌', price: 260, type: 'border', slot: 'border', forRole: 'student', borderClass: 'mq-border-cosmos', rarity: 'legendary', description: 'Border bersayap kosmos & bintang kristal legendaris di Profil, Podium & Chat Global!' },
    { id: 'border-guru-royal', name: 'Bingkai Mahkota Pendidik', icon: '👑', price: 0, type: 'border', slot: 'border', forRole: 'teacher', borderClass: 'mq-border-guru-royal', rarity: 'Khusus Guru', description: 'Border eksklusif akun Guru dengan mahkota emas kerajaan, ukiran bergerigi & batu rubi!' },
    { id: 'border-guru-sage', name: 'Bingkai Astrolab Safir', icon: '📜', price: 100, type: 'border', slot: 'border', forRole: 'teacher', borderClass: 'mq-border-guru-sage', rarity: 'Khusus Guru', description: 'Border roda bergerigi astrolab emas & kelopak bunga iris safir khusus cendekiawan Guru!' },
    { id: 'border-guru-sovereign', name: 'Bingkai Surya Mahaguru', icon: '☀️', price: 180, type: 'border', slot: 'border', forRole: 'teacher', borderClass: 'mq-border-guru-sovereign', rarity: 'Khusus Guru', description: 'Border tertinggi khusus Guru dengan sinar surya bergerigi, sayap zamrud-emas & diadem!' },
    { id: 'compass-brass', name: 'Kompas Kuningan', icon: '🧭', price: 100, type: 'tool', rarity: 'common', description: 'Kompas andalan navigator. Menambah +10 Koin ekstra setiap selesai misi!' },
    { id: 'spyglass', name: 'Teropong Analisis', icon: '🔭', price: 200, type: 'skill', rarity: 'rare', description: 'Membuka tombol Hapus 2 Jawaban Salah (1x per tantangan).' },
    { id: 'lantern-reef', name: 'Lentera Terumbu', icon: '🏮', price: 250, type: 'blitz', rarity: 'rare', description: 'Menambah +15 detik waktu ekstra di Mode Blitz!' },
    { id: 'journal-gold', name: 'Jurnal Kartografer', icon: '📒', price: 400, type: 'formula', rarity: 'epic', description: 'Membuka tombol Intip Rumus kapan saja saat bertanding.' },
    { id: 'hat-gold', name: 'Topi Emas Koboi', icon: '🤠', price: 80, type: 'cosmetic', slot: 'hat', rarity: 'rare', description: 'Mahkota topi koboi emas — dipakai langsung di Open World & Arena Duel!' },
    { id: 'cape-star', name: 'Jubah Bintang Petualang', icon: '🦸', price: 120, type: 'cosmetic', slot: 'cape', rarity: 'epic', description: 'Jubah biru-emas berkerlap bintang yang berkibar di Open World & Duel!' },
    { id: 'pet-fox', name: 'Rubah Angka (Pet)', icon: '🦊', price: 150, type: 'pet', slot: 'pet', rarity: 'epic', description: 'Pet pendamping rubah cerdik yang selalu mengikuti langkahmu!' },
    { id: 'pet-owl', name: 'Burung Hantu Bijak (Pet)', icon: '🦉', price: 180, type: 'pet', slot: 'pet', rarity: 'legendary', description: 'Pet pendamping burung hantu ilmuwan yang melayang di sampingmu!' },
    { id: 'balloon-sky', name: 'Balon Udara Ekspedisi', icon: '🎈', price: 650, type: 'vehicle', rarity: 'epic', description: 'Balon ekspedisi ikonik yang melayang di Peta Kepulauan!' }
  ],

  badges: [
    { id: 'first-step', name: 'Langkah Pertama', icon: '🧭', description: 'Menjawab soal pertama dengan benar' },
    { id: 'lab-explorer', name: 'Peneliti Lab', icon: '🔬', description: 'Mencoba minimal 4 alat peraga interaktif' },
    { id: 'streak-5', name: 'Kombo Beruntun', icon: '🔥', description: 'Meraih 5 jawaban benar berturut-turut' },
    { id: 'perfect-mission', name: 'Ekspedisi Sempurna', icon: '⭐', description: 'Menyelesaikan 1 misi pulau dengan skor 5/5' },
    { id: 'blitz-master', name: 'Kilat Samudra', icon: '⚡', description: 'Menjawab minimal 8 soal benar dalam Mode Blitz' },
    { id: 'all-islands', name: 'Penakluk Kepulauan', icon: '🗺️', description: 'Meraih stempel di minimal 4 pulau' },
    { id: 'collector', name: 'Kolektor Peralatan', icon: '🎒', description: 'Memiliki minimal 3 perlengkapan ekspedisi' },
    { id: 'night-navigator', name: 'Navigator Malam', icon: '🌙', description: 'Menjelajah pulau di atas pukul 21.00' },
    { id: 'detective-vault', name: 'Detektif Brankas', icon: '🔐', description: 'Membuka Brankas Rahasia di Mode Escape Room' },
    { id: 'master-merchant', name: 'Saudagar Pulau', icon: '⚖️', description: 'Melayani 5 pelanggan Simulasi Pasar tanpa gagal' },
    { id: 'quiz-creator', name: 'Arsitek Soal', icon: '📝', description: 'Membuat atau menaklukkan Tantangan Kuis Kustom' }
  ],

  ranks: [
    { name: 'Kadet Pulau', minCorrect: 0, color: '#64748b' },
    { name: 'Navigator', minCorrect: 10, color: '#0284c7' },
    { name: 'Kartografer', minCorrect: 25, color: '#16a34a' },
    { name: 'Kapten Ekspedisi', minCorrect: 45, color: '#d97706' },
    { name: 'Laksamana', minCorrect: 70, color: '#7c3aed' },
    { name: 'Legenda Samudra', minCorrect: 100, color: '#dc2626' }
  ],

  duelBots: [
    { id: 'guru-muda', name: 'Guru Muda', title: 'Pelatih Dasar', hp: 30, accuracy: 0.55, reward: 60, portrait: 'assets/guardian-bulat.jpg', fighter: 'assets/fighter-bulat.png' },
    { id: 'guru-dewasa', name: 'Guru Senior', title: 'Ahli Strategi', hp: 40, accuracy: 0.72, reward: 100, portrait: 'assets/guardian-himpunan.jpg', fighter: 'assets/fighter-himpunan.png' },
    { id: 'guru-tua', name: 'Mahaguru Angka', title: 'Legenda Arena', hp: 50, accuracy: 0.86, reward: 160, portrait: 'assets/guardian-aljabar.jpg', fighter: 'assets/fighter-aljabar.png' }
  ],

  snakesBoard: {
    size: 100,
    ladders: { 4: 25, 13: 46, 28: 55, 42: 63, 50: 69, 62: 81, 74: 92 },
    snakes: { 27: 5, 40: 3, 54: 31, 66: 45, 76: 58, 89: 53, 97: 78 },
    treasures: [9, 19, 36, 60, 84],
    duels: [15, 35, 57, 71, 86, 94]
  }
};

// ── Dynamic Class Question Bank (Populated by Teacher in Quiz Builder) ──
window.CUSTOM_CLASS_BANK = {
  'bilangan-bulat': [],
  'pecahan': [],
  'himpunan': [],
  'aljabar': [],
  'persamaan-linear': [],
  'pythagoras': [],
  'statistika': [],
  'peluang': [],
  'aritmetika': []
};

// ── Procedural Math Question Generator (Progressive Level 1..5) ─────
function generateQuestionCore(islandId, level) {
  const lvl = (level === undefined || level === null)
    ? (Math.floor(Math.random() * 5) + 1)
    : Math.max(1, Math.min(5, Number(level) || 3));
  const bankPool = window.CUSTOM_CLASS_BANK && window.CUSTOM_CLASS_BANK[islandId];
  if (Array.isArray(bankPool) && bankPool.length > 0 && Math.random() < 0.3) {
    const picked = bankPool[Math.floor(Math.random() * bankPool.length)];
    if (picked && picked.text && Array.isArray(picked.options) && picked.options.length === 4) {
      return {
        text: picked.text,
        options: [...picked.options],
        correct: Number(picked.correct) || 0,
        explanation: picked.explanation || `Jawaban tepat: ${picked.options[Number(picked.correct) || 0]}.`
      };
    }
  }
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));

  const buildOptions = (correctStr, candidateList) => {
    const set = new Set([String(correctStr)]);
    for (const c of candidateList) {
      if (set.size >= 4) break;
      set.add(String(c));
    }
    let pad = 1;
    while (set.size < 4) {
      set.add(String(Number.isFinite(Number(correctStr)) ? Number(correctStr) + pad : `${correctStr} (${pad})`));
      pad++;
    }
    const arr = [...set];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return { options: arr, correct: arr.indexOf(String(correctStr)) };
  };

  if (islandId === 'bilangan-bulat') {
    if (lvl === 1) {
      const a = randInt(-6, 8);
      const b = randInt(1, 8);
      const ans = a + b;
      const fmt = n => (n < 0 ? `(${n})` : `${n}`);
      const { options, correct } = buildOptions(ans, [a - b, -ans, ans + 2, ans - 1]);
      return {
        text: `[Level 1] Berapakah hasil dari ${fmt(a)} + ${b}?`,
        options, correct,
        explanation: `Mulai di ${a}, lalu melangkah ke kanan ${b} satuan → ${ans}.`
      };
    }
    if (lvl === 2) {
      const a = randInt(-10, 10);
      const b = randInt(-10, -1);
      const ans = a - b;
      const { options, correct } = buildOptions(ans, [a + b, -ans, ans + 3, ans - 2]);
      return {
        text: `[Level 2] Berapakah hasil dari ${a} − (${b})?`,
        options, correct,
        explanation: `Mengurangi bilangan negatif sama dengan menjumlahkan: ${a} + ${Math.abs(b)} = ${ans}.`
      };
    }
    if (lvl === 3) {
      const a = randInt(-9, -2);
      const b = pick([randInt(-8, -2), randInt(2, 8)]);
      const ans = a * b;
      const { options, correct } = buildOptions(ans, [-ans, a + b, ans + 4, ans - 4]);
      return {
        text: `[Level 3] Hasil dari (${a}) × ${b < 0 ? `(${b})` : b} adalah...`,
        options, correct,
        explanation: `Perkalian ${b < 0 ? 'tanda sama (− × −) = positif' : 'beda tanda (− × +) = negatif'}, hasilnya ${ans}.`
      };
    }
    if (lvl === 4) {
      const a = randInt(-8, -2);
      const qVal = pick([randInt(-7, -2), randInt(2, 8)]);
      const dividend = a * qVal;
      const { options, correct } = buildOptions(qVal, [-qVal, qVal + 2, qVal - 2, dividend]);
      return {
        text: `[Level 4] Berapakah hasil pembagian (${dividend}) ÷ (${a})?`,
        options, correct,
        explanation: `${dividend} ÷ (${a}) = ${qVal} karena (${a}) × (${qVal}) = ${dividend}.`
      };
    }
    // Level 5 Boss: Mixed 3-term signed operation
    const a = randInt(-6, -2);
    const b = randInt(-5, -2);
    const c = randInt(4, 15);
    const ans = a * b - c;
    const { options, correct } = buildOptions(ans, [-(a * b) - c, a * b + c, ans + 4, ans - 3]);
    return {
      text: `[Boss Lv.5] Hitung operasi campuran: (${a}) × (${b}) − ${c}`,
      options, correct,
      explanation: `Dahulukan perkalian: (${a}) × (${b}) = ${a * b}, lalu ${a * b} − ${c} = ${ans}.`
    };
  }

  if (islandId === 'pecahan') {
    if (lvl === 1) {
      const simples = [
        ['1/2', '50%'], ['1/4', '25%'], ['3/4', '75%'], ['1/5', '20%'],
        ['2/5', '40%'], ['3/5', '60%'], ['4/5', '80%'], ['1/10', '10%'],
        ['3/10', '30%'], ['7/10', '70%'], ['9/10', '90%'], ['1/8', '12,5%']
      ];
      const [fr, pct] = pick(simples);
      const { options, correct } = buildOptions(pct, ['25%', '50%', '75%', '40%', '30%', '60%', '80%', '20%'].filter(x => x !== pct));
      return {
        text: `[Level 1] Ubahlah pecahan ${fr} menjadi bentuk persen!`,
        options, correct,
        explanation: `${fr} senilai dengan ${pct} karena (${fr}) × 100% = ${pct}.`
      };
    }
    if (lvl === 2 || lvl === 3) {
      const dens = lvl === 2 ? [2, 3, 4, 5, 6, 8, 10] : [3, 4, 5, 6, 7, 8, 9, 10, 12];
      let d1 = pick(dens), d2 = pick(dens);
      while (d2 === d1) d2 = pick(dens);
      let n1 = randInt(1, d1 - 1), n2 = randInt(1, d2 - 1);
      const isSub = lvl === 3 && Math.random() > 0.45;
      if (isSub && (n1 / d1) <= (n2 / d2)) {
        [n1, d1, n2, d2] = [n2, d2, n1, d1];
        if (n1 / d1 === n2 / d2) { d1 = 4; n1 = 3; d2 = 3; n2 = 1; }
      }
      const num = isSub ? (n1 * d2 - n2 * d1) : (n1 * d2 + n2 * d1);
      const den = d1 * d2;
      const g = gcd(num, den);
      const sn = num / g, sd = den / g;
      const ans = sd === 1 ? `${sn}` : `${sn}/${sd}`;
      const op = isSub ? '−' : '+';
      const { options, correct } = buildOptions(ans, [
        `${Math.max(1, Math.abs(n1 + (isSub ? -n2 : n2)))}/${d1 + d2}`,
        `${sn + 1}/${Math.max(2, sd)}`,
        `${Math.max(1, sn)}/${sd + 2}`,
        `${Math.max(1, sn - 1)}/${Math.max(2, sd)}`
      ]);
      return {
        text: `[Level ${lvl}] Hitunglah hasil dari ${n1}/${d1} ${op} ${n2}/${d2}!`,
        options, correct,
        explanation: `Samakan penyebut ke KPK: ${n1}/${d1} ${op} ${n2}/${d2} = (${n1 * d2} ${op} ${n2 * d1})/${den} = ${ans}.`
      };
    }
    if (lvl === 4) {
      const dens = [3, 4, 5, 6, 7, 8, 9, 10];
      const d1 = pick(dens), d2 = pick(dens);
      const n1 = randInt(1, d1 - 1), n2 = randInt(1, d2 - 1);
      const num = n1 * n2, den = d1 * d2;
      const g = gcd(num, den);
      const sn = num / g, sd = den / g;
      const ans = sd === 1 ? `${sn}` : `${sn}/${sd}`;
      const { options, correct } = buildOptions(ans, [
        `${n1 + n2}/${d1 + d2}`,
        `${n1 * d2}/${d1 * n2}`,
        `${sn + 1}/${Math.max(2, sd)}`,
        `${Math.max(1, sn)}/${sd + 1}`
      ]);
      return {
        text: `[Level 4] Berapakah hasil perkalian (${n1}/${d1}) × (${n2}/${d2})?`,
        options, correct,
        explanation: `Kalikan pembilang × pembilang dan penyebut × penyebut: ${num}/${den} disederhanakan menjadi ${ans}.`
      };
    }
    // Level 5 Boss: Division of fractions
    const dens = [3, 4, 5, 6, 8, 9, 10];
    let d1 = pick(dens), d2 = pick(dens);
    let n1 = randInt(1, d1 - 1), n2 = randInt(1, d2 - 1);
    if (n1 * d2 === d1 * n2) n1 = Math.max(1, (n1 % (d1 - 1)) + 1);
    const num = n1 * d2, den = d1 * n2;
    const g = gcd(num, den);
    const sn = num / g, sd = den / g;
    const ans = sd === 1 ? `${sn}` : `${sn}/${sd}`;
    const { options, correct } = buildOptions(ans, [
      `${n1 * n2}/${d1 * d2}`,
      `${sd}/${Math.max(1, sn)}`,
      `${sn + 1}/${Math.max(2, sd)}`,
      `${Math.max(1, sn)}/${sd + 2}`
    ]);
    return {
      text: `[Boss Lv.5] Hitung hasil pembagian: (${n1}/${d1}) ÷ (${n2}/${d2})`,
      options, correct,
      explanation: `Balik pecahan kedua lalu kalikan: (${n1}/${d1}) × (${d2}/${n2}) = ${num}/${den} = ${ans}.`
    };
  }

  if (islandId === 'himpunan') {
    const start = randInt(1, 9);
    const stp = pick([1, 2]);
    if (lvl === 1) {
      const A = [start, start + stp, start + 2 * stp];
      const B = [start + stp, start + 2 * stp, start + 3 * stp];
      const inter = A.filter(x => B.includes(x));
      const ans = `{${inter.join(', ')}}`;
      const { options, correct } = buildOptions(ans, [`{${start}, ${start + 3 * stp}}`, `{${A.join(', ')}}`, `{${[...new Set([...A, ...B])].join(', ')}}`]);
      return {
        text: `[Level 1] A = {${A.join(', ')}} dan B = {${B.join(', ')}}. Tentukan irisan A ∩ B!`,
        options, correct,
        explanation: `Anggota yang ada di A sekaligus B adalah ${ans}.`
      };
    }
    if (lvl === 2) {
      const A = [start, start + stp, start + 2 * stp, start + 3 * stp];
      const B = [start + 2 * stp, start + 3 * stp, start + 4 * stp, start + 5 * stp];
      const union = [...new Set([...A, ...B])];
      const ans = `{${union.join(', ')}}`;
      const { options, correct } = buildOptions(ans, [`{${start + 2 * stp}, ${start + 3 * stp}}`, `{${A.join(', ')}}`, `{${start}, ${start + stp}, ${start + 4 * stp}, ${start + 5 * stp}}`]);
      return {
        text: `[Level 2] A = {${A.join(', ')}} dan B = {${B.join(', ')}}. Tentukan gabungan A ∪ B!`,
        options, correct,
        explanation: `Gabungan (∪) menggabungkan seluruh anggota A dan B tanpa duplikat: ${ans}.`
      };
    }
    if (lvl === 3) {
      const A = [start, start + stp, start + 2 * stp, start + 3 * stp];
      const B = [start + 2 * stp, start + 3 * stp, start + 4 * stp, start + 5 * stp];
      const askBMinusA = Math.random() > 0.5;
      const diff = askBMinusA ? B.filter(x => !A.includes(x)) : A.filter(x => !B.includes(x));
      const ans = `{${diff.join(', ')}}`;
      const expr = askBMinusA ? 'B − A' : 'A − B';
      const { options, correct } = buildOptions(ans, [
        `{${start + 2 * stp}, ${start + 3 * stp}}`,
        `{${(askBMinusA ? A.filter(x => !B.includes(x)) : B.filter(x => !A.includes(x))).join(', ')}}`,
        `{${A.join(', ')}}`
      ]);
      return {
        text: `[Level 3] A = {${A.join(', ')}} dan B = {${B.join(', ')}}. Tentukan selisih himpunan ${expr}!`,
        options, correct,
        explanation: `${expr} adalah anggota yang hanya ada di ${askBMinusA ? 'B dan bukan di A' : 'A dan bukan di B'}, yaitu ${ans}.`
      };
    }
    if (lvl === 4) {
      const n = randInt(3, 6);
      const ans = Math.pow(2, n);
      const letters = pick([['a', 'b', 'c', 'd', 'e', 'f'], ['p', 'q', 'r', 's', 't', 'u'], ['1', '2', '3', '4', '5', '6']]);
      const items = letters.slice(0, n);
      const { options, correct } = buildOptions(ans, [n * 2, n * n, ans / 2, ans + 4]);
      return {
        text: `[Level 4] Himpunan P = {${items.join(', ')}}. Berapa banyak seluruh himpunan bagian dari P?`,
        options, correct,
        explanation: `Banyak himpunan bagian dari ${n} anggota adalah 2ⁿ = 2^${n} = ${ans}.`
      };
    }
    // Level 5 Boss: Complement of (A ∪ B) in dynamic universe S
    const base = randInt(1, 5);
    const S = Array.from({ length: 8 }, (_, idx) => base + idx);
    const A = [base, base + 1, base + 2];
    const B = [base + 2, base + 3, base + 4];
    const comp = S.filter(x => !A.includes(x) && !B.includes(x));
    const ans = `{${comp.join(', ')}}`;
    const { options, correct } = buildOptions(ans, [
      `{${[...new Set([...A, ...B])].join(', ')}}`,
      `{${base + 2}}`,
      `{${S.filter(x => !A.includes(x)).join(', ')}}`
    ]);
    return {
      text: `[Boss Lv.5] Diketahui S = {${S[0]}..${S[7]}}, A = {${A.join(', ')}}, B = {${B.join(', ')}}. Tentukan komplemen (A ∪ B)ᶜ!`,
      options, correct,
      explanation: `A ∪ B = {${[...new Set([...A, ...B])].join(', ')}}. Anggota S selain A ∪ B adalah ${ans}.`
    };
  }

  // Aljabar (Level 1..5)
  if (islandId === 'aljabar') {
    if (lvl === 1) {
      const a = randInt(2, 4), b = randInt(1, 6), xVal = randInt(1, 4);
      const ans = a * xVal + b;
      const { options, correct } = buildOptions(ans, [a + xVal + b, a * xVal - b, ans + 2, ans - 1]);
      return {
        text: `[Level 1] Jika x = ${xVal}, berapakah nilai dari ${a}x + ${b}?`,
        options, correct,
        explanation: `Substitusi x = ${xVal}: ${a}(${xVal}) + ${b} = ${a * xVal} + ${b} = ${ans}.`
      };
    }
    if (lvl === 2) {
      const a = randInt(2, 7), b = randInt(2, 6), c = randInt(1, 6);
      const ans = `${a + b}x + ${c}`;
      const { options, correct } = buildOptions(ans, [`${a * b}x + ${c}`, `${a + b}x² + ${c}`, `${a + b + c}x`, `${a + b}x - ${c}`]);
      return {
        text: `[Level 2] Sederhanakan bentuk aljabar: ${a}x + ${c} + ${b}x`,
        options, correct,
        explanation: `Gabungkan suku sejenis: (${a}x + ${b}x) + ${c} = ${ans}.`
      };
    }
    if (lvl === 3) {
      const k = randInt(2, 5), m = randInt(1, 6);
      const ans = `${k}x + ${k * m}`;
      const { options, correct } = buildOptions(ans, [`${k}x + ${m}`, `${k + m}x`, `${k}x + ${k + m}`, `x + ${k * m}`]);
      return {
        text: `[Level 3] Jabarkan dengan sifat distributif: ${k}(x + ${m})`,
        options, correct,
        explanation: `Kalikan ${k} ke setiap suku: ${k}·x + ${k}·${m} = ${ans}.`
      };
    }
    if (lvl === 4) {
      const xAns = randInt(2, 8), a = randInt(2, 5), b = randInt(1, 9);
      const rhs = a * xAns + b;
      const { options, correct } = buildOptions(xAns, [xAns + 1, Math.max(1, xAns - 1), rhs - b, xAns + 2]);
      return {
        text: `[Level 4] Tentukan nilai x yang memenuhi persamaan: ${a}x + ${b} = ${rhs}`,
        options, correct,
        explanation: `${a}x = ${rhs} − ${b} = ${rhs - b}, sehingga x = ${rhs - b} ÷ ${a} = ${xAns}.`
      };
    }
    // Level 5 Boss: Distributive + combine like terms k(ax + b) + cx
    const k = randInt(2, 4), a = randInt(2, 3), b = randInt(2, 5), c = randInt(2, 5);
    const ans = `${k * a + c}x + ${k * b}`;
    const { options, correct } = buildOptions(ans, [`${k * a + c}x + ${b}`, `${k + a + c}x + ${k * b}`, `${k * a}x + ${k * b + c}`, `${k * a - c}x + ${k * b}`]);
    return {
      text: `[Boss Lv.5] Sederhanakan: ${k}(${a}x + ${b}) + ${c}x`,
      options, correct,
      explanation: `Jabarkan dulu: ${k * a}x + ${k * b} + ${c}x, lalu gabungkan suku x → ${ans}.`
    };
  }

  // Persamaan Linear & Pertidaksamaan (Level 1..5)
  if (islandId === 'persamaan-linear') {
    if (lvl === 1) {
      const x = randInt(2, 9), a = randInt(3, 12), b = x + a;
      const { options, correct } = buildOptions(x, [b + a, x + 1, Math.max(1, x - 1), a]);
      return {
        text: `[Level 1] Tentukan nilai x dari persamaan: x + ${a} = ${b}`,
        options, correct,
        explanation: `x = ${b} − ${a} = ${x}.`
      };
    }
    if (lvl === 2) {
      const a = randInt(2, 5), x = randInt(2, 8), b = randInt(1, 9), c = a * x - b;
      const { options, correct } = buildOptions(x, [x + 1, Math.max(1, x - 1), c + b, x + 2]);
      return {
        text: `[Level 2] Tentukan nilai x jika ${a}x − ${b} = ${c}`,
        options, correct,
        explanation: `${a}x = ${c} + ${b} = ${c + b}, maka x = ${c + b} ÷ ${a} = ${x}.`
      };
    }
    if (lvl === 3) {
      const a = randInt(2, 5), k = randInt(2, 7), rhs = a * k;
      const ans = `x > ${k}`;
      const { options, correct } = buildOptions(ans, [`x < ${k}`, `x > ${rhs}`, `x = ${k}`, `x ≥ ${k + 1}`]);
      return {
        text: `[Level 3] Tentukan himpunan penyelesaian dari ${a}x > ${rhs}`,
        options, correct,
        explanation: `Bagi kedua ruas dengan bilangan positif ${a}: x > ${rhs} ÷ ${a} → ${ans}.`
      };
    }
    if (lvl === 4) {
      const c = randInt(1, 3), diff = randInt(2, 4), a = c + diff, x = randInt(2, 7);
      const b = randInt(1, 6), d = diff * x + b;
      const { options, correct } = buildOptions(x, [x + 1, Math.max(1, x - 1), d - b, x + 3]);
      return {
        text: `[Level 4] Cari nilai x dari persamaan dua sisi: ${a}x + ${b} = ${c}x + ${d}`,
        options, correct,
        explanation: `(${a} − ${c})x = ${d} − ${b} → ${diff}x = ${d - b} → x = ${x}.`
      };
    }
    // Level 5 Boss: Negative coefficient inequality flips direction!
    const a = randInt(2, 4), k = randInt(2, 6), rhs = -a * k;
    const ans = `x < ${k}`;
    const { options, correct } = buildOptions(ans, [`x > ${k}`, `x > -${k}`, `x < -${k}`, `x ≤ ${k}`]);
    return {
      text: `[Boss Lv.5] Tentukan penyelesaian pertidaksamaan: -${a}x > ${rhs}`,
      options, correct,
      explanation: `Membagi dengan bilangan negatif (-${a}) membalik tanda > menjadi <: x < (${rhs}) ÷ (-${a}) → ${ans}.`
    };
  }

  // Teorema Pythagoras (Level 1..5)
  if (islandId === 'pythagoras') {
    const prims = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]];
    const pickScaled = (maxK = 3) => {
      const [ba, bb, bc] = pick(prims);
      const k = randInt(1, maxK);
      return [ba * k, bb * k, bc * k];
    };
    if (lvl === 1) {
      const [a, b, c] = pickScaled(2);
      const { options, correct } = buildOptions(c, [a + b, c + 2, Math.max(2, c - 1), Math.abs(b - a)]);
      return {
        text: `[Level 1] Segitiga siku-siku memiliki sisi tegak ${a} cm dan ${b} cm. Panjang sisi miringnya (c) adalah...`,
        options, correct,
        explanation: `c = √(${a}² + ${b}²) = √(${a * a + b * b}) = ${c} cm.`
      };
    }
    if (lvl === 2) {
      const [a, b, c] = pickScaled(3);
      const ctx = Math.random() > 0.5
        ? `Kapal berlayar ${a} mil ke timur lalu ${b} mil ke utara. Jarak lurus kapal dari titik asal adalah...`
        : `Sebuah layang-layang terbang sejauh ${a} m mendatar pada ketinggian ${b} m. Panjang benang lurusnya adalah...`;
      const unit = ctx.includes('mil') ? 'mil' : 'meter';
      const { options, correct } = buildOptions(`${c} ${unit}`, [`${a + b} ${unit}`, `${c + 3} ${unit}`, `${Math.max(2, c - 2)} ${unit}`]);
      return {
        text: `[Level 2] ${ctx}`,
        options, correct,
        explanation: `c = √(${a}² + ${b}²) = √(${a * a} + ${b * b}) = √${c * c} = ${c} ${unit}.`
      };
    }
    if (lvl === 3) {
      const [a, b, c] = pickScaled(3);
      const askA = Math.random() > 0.5;
      const known = askA ? b : a, missing = askA ? a : b;
      const { options, correct } = buildOptions(missing, [c - known, missing + 2, c + known, Math.max(2, missing - 2)]);
      return {
        text: `[Level 3] Diketahui sisi miring segitiga siku-siku ${c} cm dan satu sisi tegaknya ${known} cm. Panjang sisi lainnya adalah...`,
        options, correct,
        explanation: `Sisi tegak = √(${c}² − ${known}²) = √(${c * c} − ${known * known}) = √${missing * missing} = ${missing} cm.`
      };
    }
    if (lvl === 4) {
      const cand = pick([
        { arr: [3, 4, 5], jenis: 'Siku-siku', exp: '3² + 4² = 25 = 5², tepat Siku-siku.' },
        { arr: [5, 12, 13], jenis: 'Siku-siku', exp: '5² + 12² = 169 = 13², tepat Siku-siku.' },
        { arr: [6, 8, 10], jenis: 'Siku-siku', exp: '6² + 8² = 100 = 10², tepat Siku-siku.' },
        { arr: [4, 5, 6], jenis: 'Lancip', exp: '4² + 5² = 41 > 6² (36), maka Lancip.' },
        { arr: [5, 6, 7], jenis: 'Lancip', exp: '5² + 6² = 61 > 7² (49), maka Lancip.' },
        { arr: [6, 7, 8], jenis: 'Lancip', exp: '6² + 7² = 85 > 8² (64), maka Lancip.' },
        { arr: [4, 6, 9], jenis: 'Tumpul', exp: '4² + 6² = 52 < 9² (81), maka Tumpul.' },
        { arr: [5, 7, 10], jenis: 'Tumpul', exp: '5² + 7² = 74 < 10² (100), maka Tumpul.' },
        { arr: [3, 5, 7], jenis: 'Tumpul', exp: '3² + 5² = 34 < 7² (49), maka Tumpul.' }
      ]);
      const { options, correct } = buildOptions(cand.jenis, ['Siku-siku', 'Lancip', 'Tumpul', 'Sama kaki']);
      return {
        text: `[Level 4] Segitiga dengan panjang sisi ${cand.arr.join(' cm, ')} cm merupakan jenis segitiga...`,
        options, correct,
        explanation: cand.exp
      };
    }
    // Level 5 Boss: Scaled triple ladder / tower problem
    const [a, b, c] = pickScaled(4);
    const { options, correct } = buildOptions(`${b} m`, [`${b + 2} m`, `${c - a} m`, `${Math.max(2, b - 2)} m`]);
    return {
      text: `[Boss Lv.5] Tangga sepanjang ${c} m bersandar pada menara dengan kaki tangga berjarak ${a} m dari dinding. Tinggi menara yang dicapai adalah...`,
      options, correct,
      explanation: `Tinggi = √(${c}² − ${a}²) = √(${c * c} − ${a * a}) = √${b * b} = ${b} m.`
    };
  }

  // Statistika Dasar (Level 1..5)
  if (islandId === 'statistika') {
    if (lvl === 1) {
      const m = randInt(4, 9);
      const a = (m % 7) + 2, b = ((m + 2) % 7) + 2;
      const arr = shuffle([m, m, m, a, b, (a + 1) % 9 + 1]);
      const { options, correct } = buildOptions(m, [a, b, m + 1, Math.max(1, m - 1)]);
      return {
        text: `[Level 1] Tentukan Modus dari data berikut: ${arr.join(', ')}`,
        options, correct,
        explanation: `Angka ${m} muncul paling sering (3 kali), jadi Modusnya adalah ${m}.`
      };
    }
    if (lvl === 2) {
      const mean = randInt(5, 12);
      const d1 = mean - 3, d2 = mean - 1, d3 = mean + 1, d4 = mean + 3;
      const arr = shuffle([d1, d2, d3, d4]);
      const { options, correct } = buildOptions(mean, [mean + 2, Math.max(1, mean - 2), d3, d4]);
      return {
        text: `[Level 2] Hitunglah Mean (rata-rata) dari data: ${arr.join(', ')}`,
        options, correct,
        explanation: `(${arr.join(' + ')}) ÷ 4 = ${mean * 4} ÷ 4 = ${mean}.`
      };
    }
    if (lvl === 3) {
      const med = randInt(5, 14);
      const sorted = [med - 4, med - 2, med, med + 2, med + 5];
      const arr = shuffle(sorted);
      const { options, correct } = buildOptions(med, [arr[2], med + 2, Math.max(1, med - 2), med + 5]);
      return {
        text: `[Level 3] Tentukan Median dari data: ${arr.join(', ')}`,
        options, correct,
        explanation: `Urutkan terlebih dahulu: ${sorted.join(', ')}. Nilai tengahnya adalah ${med}.`
      };
    }
    if (lvl === 4) {
      const mn = randInt(4, 15), rng = randInt(6, 18), mx = mn + rng;
      const arr = shuffle([mn, mn + 2, mn + 4, mx - 2, mx]);
      const { options, correct } = buildOptions(rng, [mx, mn, rng + 2, rng - 2]);
      return {
        text: `[Level 4] Tentukan Jangkauan (Range) dari data: ${arr.join(', ')}`,
        options, correct,
        explanation: `Jangkauan = Data Terbesar − Data Terkecil = ${mx} − ${mn} = ${rng}.`
      };
    }
    // Level 5 Boss: Find missing value to achieve target mean
    const meanTarget = randInt(7, 10);
    const x = randInt(6, 12);
    const neededSum = meanTarget * 5;
    const base3 = neededSum - x;
    const v1 = Math.floor(base3 / 4) - 1, v2 = Math.floor(base3 / 4), v3 = Math.floor(base3 / 4) + 1;
    const v4 = base3 - (v1 + v2 + v3);
    const shown = [v1, v2, v3, v4];
    const { options, correct } = buildOptions(x, [x + 2, Math.max(1, x - 2), meanTarget, x + 4]);
    return {
      text: `[Boss Lv.5] Diketahui 5 data: ${shown.join(', ')}, dan x memiliki rata-rata ${meanTarget}. Berapakah nilai x?`,
      options, correct,
      explanation: `Jumlah 5 data = 5 × ${meanTarget} = ${neededSum}. Jumlah 4 data = ${base3}, maka x = ${neededSum} − ${base3} = ${x}.`
    };
  }

  // Peluang Kejadian (Level 1..5)
  if (islandId === 'peluang') {
    if (lvl === 1) {
      const cases = [
        { q: 'mata dadu ganjil ({1, 3, 5})', ans: '1/2', exp: '3 dari 6 sisi adalah ganjil → 3/6 = 1/2.' },
        { q: 'mata dadu genap ({2, 4, 6})', ans: '1/2', exp: '3 dari 6 sisi adalah genap → 3/6 = 1/2.' },
        { q: 'mata dadu kurang dari 3 ({1, 2})', ans: '1/3', exp: '2 dari 6 sisi kurang dari 3 → 2/6 = 1/3.' },
        { q: 'mata dadu lebih dari 4 ({5, 6})', ans: '1/3', exp: '2 dari 6 sisi lebih dari 4 → 2/6 = 1/3.' },
        { q: 'mata dadu faktor dari 6 ({1, 2, 3, 6})', ans: '2/3', exp: '4 dari 6 sisi adalah faktor 6 → 4/6 = 2/3.' },
        { q: 'mata dadu kelipatan 3 ({3, 6})', ans: '1/3', exp: '2 dari 6 sisi kelipatan 3 → 2/6 = 1/3.' },
        { q: 'mata dadu angka 6', ans: '1/6', exp: 'Hanya ada 1 sisi angka 6 dari 6 sisi → 1/6.' },
        { q: 'mata dadu kurang dari 6 ({1, 2, 3, 4, 5})', ans: '5/6', exp: '5 dari 6 sisi bernilai kurang dari 6 → 5/6.' }
      ];
      const cs = pick(cases);
      const { options, correct } = buildOptions(cs.ans, ['1/2', '1/3', '1/6', '2/3', '5/6'].filter(x => x !== cs.ans));
      return {
        text: `[Level 1] Sebuah dadu dilempar 1 kali. Berapa peluang muncul ${cs.q}?`,
        options, correct,
        explanation: cs.exp
      };
    }
    if (lvl === 2) {
      const r = randInt(2, 8), b = randInt(2, 8), g2 = randInt(0, 4), tot = r + b + g2;
      const askColor = pick(['merah', 'biru']);
      const fav = askColor === 'merah' ? r : b;
      const g = gcd(fav, tot);
      const ans = `${fav / g}/${tot / g}`;
      const greenNote = g2 > 0 ? `, dan ${g2} kelereng hijau` : '';
      const { options, correct } = buildOptions(ans, [`${b / gcd(b, tot)}/${tot / gcd(b, tot)}`, `${fav}/${b}`, `1/${tot}`, `${(tot - fav) / gcd(tot - fav, tot)}/${tot / gcd(tot - fav, tot)}`]);
      return {
        text: `[Level 2] Dalam kotak ada ${r} kelereng merah, ${b} kelereng biru${greenNote}. Peluang terambil 1 kelereng ${askColor} adalah...`,
        options, correct,
        explanation: `Total kelereng = ${tot}. Peluang ${askColor} = ${fav}/${tot} = ${ans}.`
      };
    }
    if (lvl === 3) {
      if (Math.random() > 0.45) {
        const pH = randInt(15, 85) / 100;
        const pNot = (1 - pH).toFixed(2).replace('.', ',');
        const pHStr = pH.toFixed(2).replace('.', ',');
        const { options, correct } = buildOptions(pNot, [pHStr, (Math.min(0.95, 1 - pH + 0.15)).toFixed(2).replace('.', ','), (Math.max(0.05, 1 - pH - 0.1)).toFixed(2).replace('.', ',')]);
        return {
          text: `[Level 3] Peluang badai turun di pulau hari ini adalah ${pHStr}. Berapakah peluang TIDAK terjadi badai?`,
          options, correct,
          explanation: `Peluang komplemen P(Aᶜ) = 1 − ${pHStr} = ${pNot}.`
        };
      }
      const coins = pick([
        { txt: '2 uang koin dilempar bersamaan. Peluang muncul keduanya Gambar adalah...', ans: '1/4', exp: 'Ruang sampel {AA, AG, GA, GG} (4 hasil). Peluang GG = 1/4.' },
        { txt: '2 uang koin dilempar bersamaan. Peluang muncul minimal 1 Angka adalah...', ans: '3/4', exp: 'Yang memuat A adalah {AA, AG, GA} → 3 dari 4 hasil = 3/4.' },
        { txt: '1 koin dan 1 dadu dilempar bersamaan. Peluang muncul Angka dan mata dadu genap adalah...', ans: '1/4', exp: 'n(S) = 2 × 6 = 12. (A,2),(A,4),(A,6) ada 3 hasil → 3/12 = 1/4.' }
      ]);
      const { options, correct } = buildOptions(coins.ans, ['1/2', '1/4', '3/4', '1/3'].filter(x => x !== coins.ans));
      return {
        text: `[Level 3] ${coins.txt}`,
        options, correct,
        explanation: coins.exp
      };
    }
    if (lvl === 4) {
      const [num, den] = pick([[1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [2, 3], [3, 4]]);
      const n = den * randInt(4, 24);
      const ans = (num * n) / den;
      const { options, correct } = buildOptions(ans, [ans + 5, Math.max(1, ans - 5), n - ans, n]);
      return {
        text: `[Level 4] Peluang menang suatu permainan adalah ${num}/${den}. Jika dicoba ${n} kali, berapakah Frekuensi Harapan menangnya?`,
        options, correct,
        explanation: `Fh = P(A) × N = (${num}/${den}) × ${n} = ${ans} kali.`
      };
    }
    // Level 5 Boss: Two dice sum probability
    const twoDice = pick([
      { desc: 'berjumlah 7', fav: 6, ans: '1/6', pairs: '(1,6),(2,5),(3,4),(4,3),(5,2),(6,1)' },
      { desc: 'kembar (angka sama)', fav: 6, ans: '1/6', pairs: '(1,1),(2,2),(3,3),(4,4),(5,5),(6,6)' },
      { desc: 'berjumlah kurang dari 4', fav: 3, ans: '1/12', pairs: '(1,1),(1,2),(2,1)' },
      { desc: 'berjumlah lebih dari 10', fav: 3, ans: '1/12', pairs: '(5,6),(6,5),(6,6)' },
      { desc: 'berjumlah 9', fav: 4, ans: '1/9', pairs: '(3,6),(4,5),(5,4),(6,3)' },
      { desc: 'berjumlah 5', fav: 4, ans: '1/9', pairs: '(1,4),(2,3),(3,2),(4,1)' },
      { desc: 'keduanya angka genap', fav: 9, ans: '1/4', pairs: '3 pilihan genap × 3 pilihan genap = 9' },
      { desc: 'berjumlah 8', fav: 5, ans: '5/36', pairs: '(2,6),(3,5),(4,4),(5,3),(6,2)' }
    ]);
    const { options, correct } = buildOptions(twoDice.ans, ['1/6', '1/12', '1/9', '1/4', '5/36', '1/18'].filter(x => x !== twoDice.ans));
    return {
      text: `[Boss Lv.5] Dua dadu dilempar bersama (n(S) = 36). Berapa peluang muncul mata dadu ${twoDice.desc}?`,
      options, correct,
      explanation: `Kejadian yang memenuhi: ${twoDice.pairs} (${twoDice.fav} hasil) → ${twoDice.fav}/36 = ${twoDice.ans}.`
    };
  }

  // Aritmetika Sosial, Skala & Perbandingan (Level 1..5)
  if (lvl === 1) {
    const unit = randInt(4, 15), q1 = randInt(2, 6);
    let q2 = randInt(3, 12);
    if (q2 === q1) q2++;
    const p1 = unit * q1, ans = unit * q2;
    const item = pick(['botol madu', 'kotak kristal', 'lentera kapal', 'peta gulungan']);
    const { options, correct } = buildOptions(`${ans} Koin`, [`${ans + unit} Koin`, `${Math.max(5, ans - unit)} Koin`, `${p1 + q2} Koin`]);
    return {
      text: `[Level 1] Harga ${q1} ${item} adalah ${p1} Koin. Berapakah harga ${q2} ${item}?`,
      options, correct,
      explanation: `Harga 1 buah = ${p1} ÷ ${q1} = ${unit} Koin → ${q2} buah = ${q2} × ${unit} = ${ans} Koin.`
    };
  }
  if (lvl === 2) {
    const base = randInt(3, 20) * 20;
    const pct = pick([10, 15, 20, 25, 30, 40, 50]);
    const disc = (base * pct) / 100, ans = base - disc;
    const item = pick(['peta kompas', 'teropong emas', 'jubah petualang', 'perbekalan pulau']);
    const { options, correct } = buildOptions(`${ans} Koin`, [`${disc} Koin`, `${ans + 10} Koin`, `${Math.max(5, ans - 10)} Koin`]);
    return {
      text: `[Level 2] Harga ${item} ${base} Koin didiskon ${pct}%. Berapa harga yang harus dibayar?`,
      options, correct,
      explanation: `Potongan ${pct}% × ${base} = ${disc}. Harga bayar = ${base} − ${disc} = ${ans} Koin.`
    };
  }
  if (lvl === 3) {
    const kmPerCm = randInt(2, 12);
    const scaleDen = kmPerCm * 100000;
    const cm = randInt(2, 14), ansKm = cm * kmPerCm;
    const { options, correct } = buildOptions(`${ansKm} km`, [`${ansKm * 10} km`, `${Math.max(1, Math.round(ansKm / 2))} km`, `${cm + kmPerCm} km`]);
    return {
      text: `[Level 3] Jarak 2 pulau pada peta berskala 1 : ${scaleDen.toLocaleString('id-ID')} adalah ${cm} cm. Jarak sebenarnya adalah...`,
      options, correct,
      explanation: `1 cm = ${kmPerCm} km, jadi ${cm} cm × ${kmPerCm} km = ${ansKm} km.`
    };
  }
  if (lvl === 4) {
    const buy = pick([40, 50, 60, 80, 100, 120, 160, 200]);
    const pct = pick([10, 15, 20, 25, 30, 40]);
    const isProfit = Math.random() > 0.35;
    const delta = Math.round((buy * pct) / 100);
    const sell = isProfit ? (buy + delta) : (buy - delta);
    const { options, correct } = buildOptions(`${pct}%`, [`${pct + 5}%`, `${Math.max(5, pct - 5)}%`, `${delta}%`]);
    return {
      text: `[Level 4] Pedagang membeli barang seharga ${buy} Koin lalu menjualnya ${sell} Koin. Persentase ${isProfit ? 'keuntungannya' : 'kerugiannya'} adalah...`,
      options, correct,
      explanation: `${isProfit ? 'Untung' : 'Rugi'} = ${delta}. Persentase = (${delta} / ${buy}) × 100% = ${pct}%.`
    };
  }
  // Level 5 Boss: Inverse proportion (workers vs days)
  const [w1, d1, w2, d2] = pick([
    [4, 15, 6, 10], [6, 12, 8, 9], [5, 16, 10, 8], [8, 15, 12, 10],
    [3, 20, 5, 12], [4, 18, 9, 8], [6, 10, 15, 4], [10, 12, 8, 15], [9, 16, 12, 12]
  ]);
  const { options, correct } = buildOptions(`${d2} hari`, [`${Math.round((d1 * w2) / w1)} hari`, `${d2 + 3} hari`, `${Math.max(2, d2 - 2)} hari`]);
  return {
    text: `[Boss Lv.5] Pembangunan dermaga selesai dalam ${d1} hari oleh ${w1} pekerja. Jika pekerja ditambah menjadi ${w2} orang, berapa hari selesainya?`,
    options, correct,
    explanation: `Perbandingan berbalik nilai: (${w1} × ${d1}) ÷ ${w2} = ${w1 * d1} ÷ ${w2} = ${d2} hari.`
  };
}

window.generateQuestion = function (islandId, level) {
  const q = generateQuestionCore(islandId, level);
  if (q && !q.topic) q.topic = islandId;
  return q;
};

// Shared Profanity / Inappropriate Chat Filter (Global Chat & Room Chat)
window.filterProfanityChat = function (rawText) {
  const src = String(rawText || '');
  const badWords = [
    'anjing', 'anjir', 'anjrit', 'anjay', 'asu', 'babi', 'bacot', 'bajingan',
    'bangsat', 'bego', 'bejad', 'bodoh', 'blok', 'brengsek', 'cuk', 'jancok', 'jancuk', 'dancok',
    'geblek', 'goblok', 'idiot', 'jablay', 'kampret', 'keparat', 'kontol', 'kntl', 'kunyuk', 'lonte',
    'memek', 'mmk', 'monyet', 'ngentot', 'ngentd', 'pantek', 'peler', 'perek',
    'sialan', 'sundal', 'tai', 'tolol', 'fk', 'fuck', 'shit', 'bitch', 'asshole', 'bastard'
  ];
  const badSet = new Set(badWords);
  const deLeet = tok => tok.toLowerCase()
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e')
    .replace(/4/g, 'a').replace(/@/g, 'a').replace(/5/g, 's')
    .replace(/\$/g, 's').replace(/7/g, 't').replace(/[^a-z]/g, '');

  let flagged = false;
  const matches = [];
  const cleaned = src.split(/(\s+)/).map(part => {
    if (/^\s+$/.test(part)) return part;
    const norm = deLeet(part);
    const collapse = norm.replace(/(.)\1+/g, '$1');
    if (norm && (badSet.has(norm) || badSet.has(collapse))) {
      flagged = true;
      matches.push(norm);
      return part.length > 1 ? part[0] + '*'.repeat(Math.min(6, part.length - 1)) : '***';
    }
    return part;
  }).join('');

  return { text: cleaned, flagged, matches };
};
