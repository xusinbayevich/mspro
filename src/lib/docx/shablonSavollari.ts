/** Mualliflik o‘quv namunalari. Rasmiy imtihondan ko‘chirilgan variant emas. */
export type NamunaYopiq = { matn: string; javob: string; chalgituvchilar: string[] };
export type NamunaBand = { matn: string; javoblar: string[]; ball?: number };
export type NamunaOchiq = { matn: string; bandlar: NamunaBand[] };
export type FanNamunasi = {
  fan: string;
  yopiq: NamunaYopiq[];
  mos: { matn: string; variantlar: string[]; savollar: [string, string][] };
  ochiq: NamunaOchiq[];
  yozma?: NamunaOchiq[];
};
const y = (matn: string, javob: string, ...chalgituvchilar: string[]): NamunaYopiq => ({ matn, javob, chalgituvchilar });
const b = (matn: string, javoblar: string[], ball?: number): NamunaBand => ({ matn, javoblar, ...(ball !== undefined ? { ball } : {}) });
const o = (matn: string, ...bandlar: NamunaBand[]): NamunaOchiq => ({ matn, bandlar });

export const MATEMATIKA_NAMUNA: FanNamunasi = {
  fan: 'Matematika',
  yopiq: [
    y('3x − 7 = 11 tenglamani yeching.', '6', '4', '8', '12'),
    y('x² − 5x + 6 = 0 tenglamaning ildizlari yig‘indisini toping.', '5', '2', '3', '6'),
    y('Arifmetik progressiyada a₁ = 7, d = 3. O‘ninchi hadni toping.', '34', '27', '30', '37'),
    y('Geometrik progressiyada b₁ = 2, q = 3. Beshinchi hadni toping.', '162', '54', '81', '243'),
    y('log₂32 ning qiymatini toping.', '5', '4', '8', '16'),
    y('(∛27)² ifodaning qiymatini toping.', '9', '3', '6', '18'),
    y('|2x − 4| = 6 tenglamaning barcha ildizlari yig‘indisini toping.', '4', '2', '5', '6'),
    y('2ˣ = 16 tenglamani yeching.', '4', '2', '3', '8'),
    y('f(x) = x³ − 2x bo‘lsa, f′(2) ni toping.', '10', '6', '8', '12'),
    y('f(x) = 3x² funksiyaning 0 dan 2 gacha aniq integralini toping.', '8', '4', '6', '12'),
    y('To‘g‘ri burchakli uchburchakning katetlari 6 va 8. Gipotenuzani toping.', '10', '12', '14', '16'),
    y('Radiusi 5 ga teng doiraning yuzini toping.', '25π', '5π', '10π', '50π'),
    y('sin 30° ning qiymatini toping.', '1/2', '0', '1', '√3/2'),
    y('cos 120° ning qiymatini toping.', '−1/2', '1/2', '−1', '√3/2'),
    y('2, 4, 7, 9, 13 sonlarining medianasini toping.', '7', '4', '9', '13'),
    y('3, 5, 7, 9 sonlarining o‘rta arifmetigini toping.', '6', '5', '7', '8'),
    y('Adolatli o‘yin kubigi bir marta tashlandi. Juft son tushish ehtimolini toping.', '1/2', '1/6', '1/3', '2/3'),
    y('Beshta o‘quvchidan ikki kishilik guruh necha xil usulda tanlanadi?', '10', '5', '20', '25'),
    y('a = (1; 2) va b = (3; 4) vektorlarning skalyar ko‘paytmasini toping.', '11', '7', '10', '14'),
    y('A(1; 2) va B(4; 6) nuqtalar orasidagi masofani toping.', '5', '4', '6', '7'),
    y('y = 2x + 3 to‘g‘ri chiziqda x = 2 bo‘lganda y ni toping.', '7', '4', '5', '8'),
    y('x + y = 7 va x − y = 1 bo‘lsa, x ni toping.', '4', '2', '3', '6'),
    y('3x − 6 > 0 tengsizlikni yeching.', 'x > 2', 'x < 2', 'x > −2', 'x < −2'),
    y('1/3 + 1/6 yig‘indini hisoblang.', '1/2', '1/9', '2/9', '2/3'),
    y('120 000 so‘mlik mahsulot narxi 15 foizga oshdi. Yangi narx necha so‘m?', '138 000', '135 000', '132 000', '140 000'),
    y('Silindr radiusi 3, balandligi 4. Hajmini toping.', '36π', '12π', '24π', '48π'),
    y('Radiusi 3 bo‘lgan sharning hajmini toping.', '36π', '9π', '27π', '108π'),
    y('Uchburchak asosi 10, shu asosga tushirilgan balandligi 6. Yuzini toping.', '30', '16', '60', '120'),
    y('y = x² parabola urinmasining x = 3 nuqtadagi burchak koeffitsiyentini toping.', '6', '3', '9', '12'),
    y('1 dan 100 gacha natural sonlar orasida 3 ga bo‘linadiganlari nechta?', '33', '30', '32', '34'),
    y('P(x) = x³ + 2x + 1 ko‘phadni x − 2 ga bo‘lgandagi qoldiqni toping.', '13', '9', '11', '15'),
    y('y = √(x − 4) funksiyaning aniqlanish sohasini toping.', 'x ≥ 4', 'x > 4', 'x ≤ 4', 'x ≥ 0'),
  ],
  mos: { matn: '33–35. Hisoblash natijalarini A–F qiymatlar bilan moslashtiring.', variantlar: ['2', '3', '4', '6', '8', '9'], savollar: [['√64 ni hisoblang.', 'E'], ['log₃81 ni hisoblang.', 'C'], ['x² − 5x + 6 = 0 tenglamaning ildizlari ko‘paytmasini toping.', 'D']] },
  ochiq: [
    o('To‘g‘ri burchakli uchburchakning katetlari 3 sm va 4 sm.', b('Gipotenuza uzunligini sm da toping.', ['5', '5 sm']), b('Uchburchak yuzini sm² da toping.', ['6', '6 sm²'])),
    o('Arifmetik progressiyada a₁ = 3 va d = 4.', b('O‘ninchi hadni toping.', ['39']), b('Dastlabki o‘nta had yig‘indisini toping.', ['210'])),
    o('To‘g‘ri to‘rtburchak perimetri 28 sm, uzunligi 8 sm.', b('Enini sm da toping.', ['6', '6 sm']), b('Yuzini sm² da toping.', ['48', '48 sm²'])),
    o('f(x) = 2x² − 3x + 1 funksiya berilgan.', b('f(3) ni toping.', ['10']), b('f′(3) ni toping.', ['9'])),
    o('Sharning radiusi 3 sm. Uning hajmi V sm³ ga teng.', b('Diametrni sm da toping.', ['6', '6 sm']), b('V/π qiymatini toping.', ['36'])),
    o('x + y = 10 va xy = 21. x va y haqiqiy sonlar.', b('x² + y² ni toping.', ['58']), b('|x − y| ni toping.', ['4'])),
    o('Geometrik progressiyada b₁ = 3 va q = 2.', b('Beshinchi hadni toping.', ['48']), b('Dastlabki beshta had yig‘indisini toping.', ['93'])),
    o('Qutida 5 ta qizil va 3 ta ko‘k shar bor. Sharlar tasodifiy, qaytarilmasdan olinadi.', b('Birinchi shar qizil bo‘lish ehtimolini toping.', ['5/8', '0,625', '0.625']), b('Birinchi ikkala shar qizil bo‘lish ehtimolini toping.', ['5/14', '10/28'])),
    o('x² − 6x + 5 = 0 tenglamaning ildizlari x₁ va x₂.', b('x₁ + x₂ ni toping.', ['6']), b('x₁x₂ ni toping.', ['5'])),
    o('log₂x = 3 tenglama berilgan.', b('x ni toping.', ['8']), b('x² ni toping.', ['64'])),
  ],
};

export const FIZIKA_NAMUNA: FanNamunasi = {
  fan: 'Fizika',
  yopiq: [
    y('Avtomobil 20 m/s tezlikda 15 s tekis harakatlandi. Qancha yo‘l bosdi?', '300 m', '150 m', '200 m', '450 m'),
    y('Jism tezligi 4 s ichida 2 m/s dan 10 m/s gacha tekis oshdi. Tezlanishni toping.', '2 m/s²', '3 m/s²', '4 m/s²', '8 m/s²'),
    y('Massasi 3 kg jismga natijaviy 12 N kuch ta’sir etmoqda. Tezlanishni toping.', '4 m/s²', '2 m/s²', '3 m/s²', '36 m/s²'),
    y('2 kg jism 5 m/s tezlikda harakatlanmoqda. Impulsini toping.', '10 kg·m/s', '5 kg·m/s', '7 kg·m/s', '25 kg·m/s'),
    y('2 kg jismning tezligi 4 m/s. Kinetik energiyasini toping.', '16 J', '8 J', '12 J', '32 J'),
    y('2 kg jism 5 m balandlikda turibdi. g = 10 m/s². Potensial energiyasini toping.', '100 J', '10 J', '25 J', '50 J'),
    y('Prujina bikrligi 200 N/m, cho‘zilishi 0,05 m. Elastiklik kuchini toping.', '10 N', '4 N', '20 N', '40 N'),
    y('100 N kuch 0,5 m² sirtga tik ta’sir etadi. Bosimni toping.', '200 Pa', '50 Pa', '100 Pa', '500 Pa'),
    y('Jism massasi 540 g, hajmi 200 cm³. Zichligini g/cm³ da toping.', '2,7', '0,37', '1,8', '5,4'),
    y('Qurilma 600 J ishni 3 s da bajardi. Quvvatini toping.', '200 W', '100 W', '300 W', '1800 W'),
    y('2 kg suv 10 °C ga isitildi. c = 4200 J/(kg·°C). Issiqlik miqdorini toping.', '84 000 J', '8400 J', '42 000 J', '168 000 J'),
    y('27 °C haroratni Kelvin shkalasiga o‘tkazing. 0 °C = 273 K deb oling.', '300 K', '246 K', '273 K', '327 K'),
    y('Izotermik jarayonda gaz hajmi ikki marta kamaydi. Bosimi qanday o‘zgaradi?', '2 marta ortadi', '2 marta kamayadi', '4 marta ortadi', 'O‘zgarmaydi'),
    y('Gaz izobarik ravishda 100 kPa bosimda 0,02 m³ ga kengaydi. Gaz bajargan ishni toping.', '2000 J', '200 J', '500 J', '20 000 J'),
    y('O‘tkazgich kesimidan 3 s da 6 C zaryad o‘tdi. Tok kuchini toping.', '2 A', '0,5 A', '3 A', '18 A'),
    y('4 Ω rezistor uchlaridagi kuchlanish 12 V. Tok kuchini toping.', '3 A', '2 A', '4 A', '48 A'),
    y('2 Ω va 3 Ω rezistorlar ketma-ket ulangan. Umumiy qarshilikni toping.', '5 Ω', '1 Ω', '1,2 Ω', '6 Ω'),
    y('6 Ω va 3 Ω rezistorlar parallel ulangan. Umumiy qarshilikni toping.', '2 Ω', '3 Ω', '4,5 Ω', '9 Ω'),
    y('Rezistordan 2 A tok o‘tadi, kuchlanish 12 V. Elektr quvvatini toping.', '24 W', '6 W', '12 W', '48 W'),
    y('2 Ω rezistordan 3 A tok 10 s davomida o‘tdi. Ajralgan issiqlikni toping.', '180 J', '60 J', '90 J', '360 J'),
    y('2 µF kondensator 100 V gacha zaryadlangan. Zaryadini toping.', '200 µC', '50 µC', '100 µC', '400 µC'),
    y('4 µF kondensator 100 V gacha zaryadlangan. Energiyasini toping.', '0,02 J', '0,002 J', '0,2 J', '2 J'),
    y('Elektron elektr maydonida qaysi yo‘nalishda kuch oladi?', 'Maydon kuchlanganligiga qarama-qarshi', 'Maydon kuchlanganligi bo‘ylab', 'Doimo maydonga tik', 'Doimo kuchsiz qoladi'),
    y('0,2 T magnit maydonga tik joylashgan 0,5 m simdan 4 A tok o‘tmoqda. Amper kuchini toping.', '0,4 N', '0,1 N', '0,2 N', '4 N'),
    y('Tebranish davri 0,02 s. Chastotani toping.', '50 Hz', '20 Hz', '100 Hz', '200 Hz'),
    y('To‘lqin tezligi 340 m/s, chastotasi 170 Hz. To‘lqin uzunligini toping.', '2 m', '0,5 m', '4 m', '170 m'),
    y('Yig‘uvchi linzaning fokus masofasi 0,25 m. Optik kuchini toping.', '+4 dptr', '+0,25 dptr', '−4 dptr', '+25 dptr'),
    y('Yassi ko‘zguda buyum ko‘zgudan 2 m uzoqda turibdi. Buyum va tasvir orasidagi masofa qancha?', '4 m', '1 m', '2 m', '8 m'),
    y('Vakuumda yorug‘lik tezligi 3·10⁸ m/s. Chastota 6·10¹⁴ Hz bo‘lsa, to‘lqin uzunligini toping.', '500 nm', '200 nm', '600 nm', '1800 nm'),
    y('Atom yadrosida 11 proton va 12 neytron bor. Massa sonini toping.', '23', '11', '12', '1'),
    y('Radioaktiv moddaning yarim yemirilish davri 2 soat. 8 g moddadan 4 soat keyin qancha qoladi?', '2 g', '1 g', '4 g', '6 g'),
    y('Yer sirtida tinch turgan 5 kg jismning og‘irligini toping. g = 10 m/s².', '50 N', '0,5 N', '5 N', '500 N'),
  ],
  mos: { matn: '33–35. Fizik kattaliklarni ularning SI birliklari bilan moslashtiring.', variantlar: ['N', 'J', 'W', 'Pa', 'C', 'Ω'], savollar: [['Mexanik ish birligi.', 'B'], ['Elektr qarshiligi birligi.', 'F'], ['Bosim birligi.', 'D']] },
  ochiq: [
    o('Jism 20 m balandlikdan boshlang‘ich tezliksiz erkin tushadi. g = 10 m/s², havo qarshiligi hisobga olinmasin.', b('Tushish vaqtini sekundda toping.', ['2', '2 s']), b('Yerga urilish tezligini m/s da toping.', ['20', '20 m/s'])),
    o('2 kg jism tinch holatdan 3 m/s² tezlanish bilan 4 s harakatlandi.', b('Oxirgi tezligini m/s da toping.', ['12', '12 m/s']), b('Bosib o‘tgan yo‘lini metrda toping.', ['24', '24 m'])),
    o('12 V kuchlanishga ulangan 6 Ω rezistor 10 s ishladi.', b('Tok kuchini amperda toping.', ['2', '2 A']), b('Ajralgan issiqlikni joulda toping.', ['240', '240 J'])),
    o('1 kg suv 20 °C dan 50 °C gacha isitildi. c = 4200 J/(kg·°C), isitgich quvvati 2100 W. Yo‘qotishlar yo‘q.', b('Issiqlik miqdorini joulda toping.', ['126000', '126 000']), b('Isitish vaqtini sekundda toping.', ['60', '60 s'])),
    o('5 Ω va 15 Ω rezistorlar 40 V manbaga ketma-ket ulangan.', b('Zanjir tokini amperda toping.', ['2', '2 A']), b('15 Ω rezistordagi kuchlanishni voltda toping.', ['30', '30 V'])),
    o('200 N/m bikrlikdagi prujina 0,1 m ga cho‘zildi.', b('Elastiklik kuchini nyutonda toping.', ['20', '20 N']), b('Prujina energiyasini joulda toping.', ['1', '1 J'])),
    o('To‘lqin chastotasi 50 Hz, uzunligi 4 m.', b('Tarqalish tezligini m/s da toping.', ['200', '200 m/s']), b('Tebranish davrini sekundda toping.', ['0,02', '0.02', '1/50'])),
    o('Yig‘uvchi linzaning fokus masofasi 20 cm. Buyum undan 60 cm uzoqlikda joylashgan.', b('Haqiqiy tasvir masofasini cm da toping.', ['30', '30 cm']), b('Chiziqli kattalashtirish modulini toping.', ['0,5', '0.5', '1/2'])),
    o('Ideal gaz 200 kPa o‘zgarmas bosimda 0,01 m³ dan 0,03 m³ gacha kengaydi. Unga 7000 J issiqlik berildi.', b('Gaz bajargan ishni joulda toping.', ['4000', '4 000']), b('Ichki energiya o‘zgarishini joulda toping.', ['3000', '3 000'])),
    o('Yarim yemirilish davri 3 soat bo‘lgan moddaning dastlabki massasi 16 g.', b('6 soat keyingi massasini grammda toping.', ['4', '4 g']), b('9 soat davomida yemirilgan massasini grammda toping.', ['14', '14 g'])),
  ],
};

export const BIOLOGIYA_NAMUNA: FanNamunasi = {
  fan: 'Biologiya',
  yopiq: [
    y('Eukariot hujayrada irsiy axborotning asosiy qismi qayerda joylashgan?', 'Yadroda', 'Ribosomada', 'Lizosomada', 'Golji majmuasida'),
    y('Oqsil sintezi bevosita qaysi tuzilmada kechadi?', 'Ribosomada', 'Lizosomada', 'Vakuolada', 'Sentriolada'),
    y('Aerob nafas olishda ATFning katta qismi eukariot hujayraning qaysi organoidida sintezlanadi?', 'Mitoxondriyada', 'Golji majmuasida', 'Lizosomada', 'Yadrochada'),
    y('Fotosintezning yorug‘lik bosqichi xloroplastning qaysi qismida kechadi?', 'Tilakoid membranasida', 'Tashqi membranasida', 'Stromadagi ribosomada', 'Yadroda'),
    y('O‘simlik hujayrasi devorining asosiy polisaxaridi qaysi?', 'Selluloza', 'Glikogen', 'Xitin', 'Kraxmal'),
    y('DNK tarkibiga kiradigan pentozani aniqlang.', 'Dezoksiriboza', 'Riboza', 'Glyukoza', 'Fruktoza'),
    y('RNKda timin o‘rnida qaysi azotli asos uchraydi?', 'Uratsil', 'Adenin', 'Guanin', 'Sitozin'),
    y('DNKning ikki zanjirida adenin qaysi asos bilan komplementar juft hosil qiladi?', 'Timin', 'Guanin', 'Sitozin', 'Uratsil'),
    y('Somatik hujayrada 2n = 16 bo‘lsa, meyozdan keyingi gametada nechta xromosoma bo‘ladi?', '8', '4', '16', '32'),
    y('Mitoz natijasida bitta ona hujayradan odatda nechta qiz hujayra hosil bo‘ladi?', '2', '1', '3', '4'),
    y('Krossingover meyozning qaysi bosqichida sodir bo‘ladi?', 'Profaza I', 'Metafaza II', 'Anafaza II', 'Telofaza I'),
    y('To‘liq dominantlikda Aa × Aa chatishtirishining genotipik nisbati qanday?', '1 AA : 2 Aa : 1 aa', '3 AA : 1 aa', '1 Aa : 1 aa', 'Faqat Aa'),
    y('AaBb individ genlari mustaqil irsiylansa, necha xil gameta hosil qiladi?', '4', '2', '6', '8'),
    y('Bir xil genning muqobil shakllari nima deb ataladi?', 'Allellar', 'Kodonlar', 'Antikodonlar', 'Nukleosomalar'),
    y('Organizmning barcha genlari yig‘indisi qanday ataladi?', 'Genotip', 'Fenotip', 'Biotsenoz', 'Areal'),
    y('Odam eritrotsitlaridagi qaysi oqsil kislorod tashiydi?', 'Gemoglobin', 'Insulin', 'Kollagen', 'Pepsin'),
    y('Odam yuragining qaysi bo‘limi katta qon aylanish doirasiga qon haydaydi?', 'Chap qorincha', 'O‘ng qorincha', 'Chap bo‘lmacha', 'O‘ng bo‘lmacha'),
    y('Qaysi qon tomir o‘pkadan yurakka kislorodga boy qon olib keladi?', 'O‘pka venasi', 'O‘pka arteriyasi', 'Yuqori kovak vena', 'Pastki kovak vena'),
    y('Odamda gazlar almashinuvi o‘pkadagi qaysi tuzilmalarda kechadi?', 'Alveolalarda', 'Traxeyada', 'Hiqildoqda', 'Burun bo‘shlig‘ida'),
    y('Buyrakning tuzilish va funksional birligini aniqlang.', 'Nefron', 'Neyron', 'Alveola', 'Osteon'),
    y('Oshqozon osti bezining qaysi gormoni qondagi glyukoza miqdorini kamaytiradi?', 'Insulin', 'Adrenalin', 'Tiroksin', 'Glukagon'),
    y('Odamda oqsillarni parchalashni oshqozonda boshlaydigan ferment qaysi?', 'Pepsin', 'Amilaza', 'Maltaza', 'Laktaza'),
    y('O‘simlikda suv va mineral tuzlarni ildizdan yuqoriga asosan qaysi to‘qima tashiydi?', 'Ksilema', 'Floema', 'Epiderma', 'Kollenxima'),
    y('Barglardan organik moddalarni boshqa organlarga asosan nima tashiydi?', 'Floema', 'Ksilema', 'Po‘stloqning o‘lik qavati', 'Ildiz qinchasi'),
    y('Yopiq urug‘li o‘simliklarda qo‘sh urug‘lanish natijasida embrion va odatda qanday ploidli endosperm hosil bo‘ladi?', '3n', 'n', '2n', '4n'),
    y('Fotosintezda ajraladigan erkin kislorodning manbai qaysi modda?', 'Suv', 'Karbonat angidrid', 'Glyukoza', 'Azot'),
    y('Bir turning muayyan hududda yashovchi, o‘zaro erkin chatisha oladigan individlari guruhi nima?', 'Populyatsiya', 'Biosfera', 'Biom', 'Oila'),
    y('Oziq zanjirida yashil o‘simliklar qaysi guruhga kiradi?', 'Produtsentlar', 'Birlamchi konsumentlar', 'Ikkilamchi konsumentlar', 'Faqat redutsentlar'),
    y('Bakteriyalar va zamburug‘larning organik qoldiqlarni mineral moddalarga aylantiruvchi guruhi qanday ataladi?', 'Redutsentlar', 'Produtsentlar', 'Yirtqichlar', 'Parazit o‘simliklar'),
    y('Tabiiy tanlanish bevosita nimadagi farqlar orqali namoyon bo‘ladi?', 'Individlarning yashab qolishi va ko‘payish muvaffaqiyatida', 'Barcha mutatsiyalarning foydali bo‘lishida', 'Barcha individlarning bir xil nasl qoldirishida', 'Muhitning o‘zgarmasligida'),
    y('Viruslar mustaqil ko‘payish uchun nimaga muhtoj?', 'Tirik xo‘jayin hujayrasiga', 'Faqat distillangan suvga', 'Faqat mineral tuzlarga', 'Faqat yorug‘likka'),
    y('Odamning odatiy somatik hujayrasida nechta autosoma bor?', '44', '22', '23', '46'),
  ],
  mos: { matn: '33–35. Hujayra tuzilmalari va ularning asosiy vazifalarini moslashtiring.', variantlar: ['Ribosoma', 'Lizosoma', 'Mitoxondriya', 'Xloroplast', 'Yadro', 'Golji majmuasi'], savollar: [['Fotosintez kechadigan organoid.', 'D'], ['Oqsil sintezi amalga oshadigan tuzilma.', 'A'], ['Hujayra ichidagi moddalarni gidrolitik parchalovchi organoid.', 'B']] },
  ochiq: [
    o('No‘xatda A alleli a allelidan to‘liq dominant. Aa × aa chatishtirildi.', b('aa avlodning nazariy ulushini yozing.', ['1/2', '0,5', '0.5']), b('Agar 120 ta avlod olinsa, dominant fenotipli avlodning kutilgan sonini toping.', ['60'])),
    o('Ikki zanjirli DNK molekulasida jami 200 ta nukleotid bor. Adenin barcha nukleotidlarning 30 foizini tashkil etadi.', b('Timin nukleotidlari sonini toping.', ['60']), b('Guanin nukleotidlari sonini toping.', ['40'])),
    o('Organizmning somatik hujayrasida 2n = 24.', b('Gametasidagi xromosomalar sonini toping.', ['12']), b('Mitoz metafazasida bitta hujayradagi xromatidalar sonini toping.', ['48'])),
    o('O‘t → chigirtka → qurbaqa oziq zanjirida o‘tlar 2000 kJ energiya to‘pladi. Har bosqichda energiyaning 10 foizi keyingi bosqichga o‘tadi.', b('Chigirtkalarga o‘tadigan energiyani kJ da toping.', ['200']), b('Qurbaqalarga o‘tadigan energiyani kJ da toping.', ['20'])),
    o('Oqsil 100 ta aminokislotadan tuzilgan. Stop kodon va intronlarni hisobga olmang.', b('Ularni kodlovchi iRNK qismidagi nukleotidlar sonini toping.', ['300']), b('Oqsildagi peptid bog‘lari sonini toping.', ['99'])),
  ],
  yozma: [
    o('Genlari mustaqil irsiylanadigan AaBb × AaBb individlar chatishtirildi. Har ikkala gen bo‘yicha to‘liq dominantlik kuzatiladi. 400 ta avlod uchun nazariy hisoblang.', b('Ikkala dominant belgiga ega avlod sonini toping.', ['225'], 15), b('Ikkala retsessiv belgiga ega avlod sonini toping.', ['25'], 5), b('AaBb genotipli avlod sonini toping.', ['100'], 5), b('A_bb fenotipli avlod sonini toping.', ['75'], 5)),
    o('Chiziqli, ikki zanjirli DNKda jami 1000 ta nukleotid bor. Adenin ulushi 20 foiz. A–T juftida 2 ta, G–C juftida 3 ta vodorod bog‘i bor; qo‘shni juftlar oralig‘i 0,34 nm.', b('Adenin nukleotidlari sonini toping.', ['200'], 7), b('Guanin nukleotidlari sonini toping.', ['300'], 7), b('Jami vodorod bog‘lari sonini toping.', ['1300', '1 300'], 7), b('DNK uzunligini nm da toping.', ['170', '170 nm'], 7), b('Ikkala zanjirdagi jami fosfodiester bog‘lari sonini toping.', ['998'], 7)),
    o('O‘t → chigirtka → qurbaqa → ilon oziq zanjirida o‘tlar 10 000 kJ energiya to‘pladi. Har bir keyingi trofik darajaga 10 foiz energiya o‘tadi.', b('Chigirtkalarga o‘tadigan energiyani kJ da toping.', ['1000', '1 000'], 6), b('Qurbaqalarga o‘tadigan energiyani kJ da toping.', ['100'], 2), b('Ilonlarga o‘tadigan energiyani kJ da toping.', ['10'], 2)),
  ],
};

export const KIMYO_NAMUNA: FanNamunasi = {
  fan: 'Kimyo',
  yopiq: [
    y('Natriy atomining tartib raqami 11. Neytral atomda nechta elektron bor?', '11', '10', '12', '23'),
    y('¹²C atomida 6 ta proton bor. Neytronlar sonini toping.', '6', '12', '18', '0'),
    y('Kislorodning odatiy birikmalaridagi oksidlanish darajasi qanday?', '−2', '−1', '+1', '+2'),
    y('Na₂SO₄ tarkibida oltingugurtning oksidlanish darajasini toping.', '+6', '+2', '+4', '−2'),
    y('H₂O ning molyar massasini g/mol da toping. Ar(H) = 1, Ar(O) = 16.', '18', '16', '17', '34'),
    y('44 g CO₂ modda miqdorini toping. M(CO₂) = 44 g/mol.', '1 mol', '0,5 mol', '2 mol', '44 mol'),
    y('0,5 mol NaOH massasini toping. M(NaOH) = 40 g/mol.', '20 g', '10 g', '40 g', '80 g'),
    y('Normal sharoitda 1 mol ideal gaz hajmi 22,4 L. 2 mol gaz hajmini toping.', '44,8 L', '11,2 L', '22,4 L', '67,2 L'),
    y('100 g eritmada 15 g tuz bor. Tuzning massa ulushini toping.', '15%', '10%', '20%', '85%'),
    y('0,5 mol modda 2 L eritmada bor. Molyar konsentratsiyani toping.', '0,25 mol/L', '0,5 mol/L', '1 mol/L', '4 mol/L'),
    y('2H₂ + O₂ → 2H₂O tenglamada 2 mol H₂ to‘liq yonsa, qancha O₂ sarflanadi?', '1 mol', '0,5 mol', '2 mol', '4 mol'),
    y('CaCO₃ qizdirilganda qaysi moddalar hosil bo‘ladi?', 'CaO va CO₂', 'Ca va CO', 'Ca(OH)₂ va H₂', 'CaO va O₂'),
    y('Qaysi modda asosiy oksid hisoblanadi?', 'CaO', 'CO₂', 'SO₃', 'P₂O₅'),
    y('Qaysi modda amfoter gidroksid hisoblanadi?', 'Al(OH)₃', 'NaOH', 'KOH', 'Ba(OH)₂'),
    y('HCl + NaOH reaksiyasining asosiy mahsulotlari qaysi?', 'NaCl va H₂O', 'Na₂O va H₂', 'NaH va Cl₂', 'NaCl va O₂'),
    y('AgNO₃ eritmasi NaCl eritmasiga qo‘shilsa, qaysi cho‘kma hosil bo‘ladi?', 'AgCl', 'NaNO₃', 'Ag₂O', 'Na₂CO₃'),
    y('Rux suyultirilgan HCl bilan reaksiyada qaysi gazni ajratadi?', 'H₂', 'O₂', 'Cl₂', 'N₂'),
    y('Qaysi jarayon oksidlanish hisoblanadi?', 'Elektron berish', 'Elektron qabul qilish', 'Proton qabul qilishning barcha turlari', 'Faqat suv bug‘lanishi'),
    y('Fe³⁺ + e⁻ → Fe²⁺ jarayoni qanday ataladi?', 'Qaytarilish', 'Oksidlanish', 'Dissotsilanish', 'Neytrallanish'),
    y('25 °C da neytral suvning pH qiymati qancha?', '7', '0', '1', '14'),
    y('Kuchli kislota HCl ning 0,01 mol/L eritmasi to‘liq dissotsilanadi. pH ni toping.', '2', '1', '7', '12'),
    y('Metanning molekulyar formulasi qaysi?', 'CH₄', 'C₂H₄', 'C₂H₂', 'C₂H₆'),
    y('Alkenlarning bitta qo‘sh bog‘li, ochiq zanjirli vakillari umumiy formulasi qaysi?', 'CₙH₂ₙ', 'CₙH₂ₙ₊₂', 'CₙH₂ₙ₋₂', 'CₙHₙ'),
    y('Etanolning qisqartirilgan tuzilish formulasi qaysi?', 'CH₃CH₂OH', 'CH₃COOH', 'CH₃CHO', 'CH₃OCH₃'),
    y('Sirka kislotasidagi funksional guruhni aniqlang.', 'Karboksil', 'Aldegid', 'Amino', 'Nitro'),
    y('CH₂=CH₂ + H₂ → CH₃–CH₃ reaksiyasi qanday turga kiradi?', 'Birikish', 'Ajralish', 'Almashinish', 'Neytrallanish'),
    y('Etenga bromli suv qo‘shilganda kuzatiladigan asosiy belgi qaysi?', 'Bromli suv rangsizlanadi', 'Kislorod ajraladi', 'Qora metall cho‘kadi', 'Eritma binafsha bo‘ladi'),
    y('Etanol bilan sirka kislotasi esterlanganda qaysi organik mahsulot hosil bo‘ladi?', 'Etilatsetat', 'Metilatsetat', 'Atsetilen', 'Glitserin'),
    y('Glyukozaning molekulyar formulasi qaysi?', 'C₆H₁₂O₆', 'C₁₂H₂₂O₁₁', 'C₂H₆O', 'CH₂O₂'),
    y('Oqsillar gidrolizining yakuniy organik mahsulotlari qaysi?', 'Aminokislotalar', 'Monosaxaridlar', 'Alkanlar', 'Yuqori spirtlar'),
    y('Ekzotermik reaksiyada tizimning entalpiya o‘zgarishi qanday?', 'ΔH < 0', 'ΔH > 0', 'Doimo ΔH = 0', 'ΔH aniqlanmaydi'),
    y('Katalizator kimyoviy muvozanatga qanday ta’sir qiladi?', 'Muvozanatga erishishni tezlatadi, muvozanat tarkibini o‘zgartirmaydi', 'Har doim mahsulotlar tomon siljitadi', 'Har doim reagentlar tomon siljitadi', 'Muvozanat konstantasini oshiradi'),
  ],
  mos: { matn: '33–35. Modda formulalarini birikmalar sinflari bilan moslashtiring.', variantlar: ['Kislota', 'Asos', 'Tuz', 'Asosiy oksid', 'Kislotali oksid', 'Oddiy modda'], savollar: [['H₂SO₄', 'A'], ['Na₂CO₃', 'C'], ['CO₂', 'E']] },
  ochiq: [
    o('10 g NaOH dan 0,5 L eritma tayyorlandi. M(NaOH) = 40 g/mol.', b('NaOH modda miqdorini molda toping.', ['0,25', '0.25', '1/4']), b('Eritmaning molyar konsentratsiyasini mol/L da toping.', ['0,5', '0.5', '1/2'])),
    o('16 g Fe₂O₃ ortiqcha vodorod bilan to‘liq qaytarildi. Ar(Fe) = 56, Ar(O) = 16.', b('Fe₂O₃ modda miqdorini molda toping.', ['0,1', '0.1']), b('Hosil bo‘lgan temir massasini grammda toping.', ['11,2', '11.2'])),
    o('0,25 mol metan to‘liq yondirildi. M(O₂) = 32 g/mol. Normal sharoitda gazning molyar hajmi 22,4 L/mol.', b('Sarflangan kislorod massasini grammda toping.', ['16', '16 g']), b('Hosil bo‘lgan CO₂ hajmini normal sharoitda litrda toping.', ['5,6', '5.6'])),
    o('200 g 10 foizli osh tuzi eritmasi berilgan.', b('Tuz massasini grammda toping.', ['20', '20 g']), b('Suv massasini grammda toping.', ['180', '180 g'])),
    o('10 g CaCO₃ to‘liq parchalanadi. M(CaCO₃) = 100 g/mol, M(CO₂) = 44 g/mol, M(CaO) = 56 g/mol.', b('CO₂ massasini grammda toping.', ['4,4', '4.4']), b('CaO massasini grammda toping.', ['5,6', '5.6'])),
  ],
  yozma: [
    o('25 g ohaktoshda CaCO₃ ning massa ulushi 80 foiz. Qolgan qismi inert aralashma. CaCO₃ to‘liq parchalanganda CaO va CO₂ hosil bo‘ladi. M(CaCO₃) = 100 g/mol, M(CaO) = 56 g/mol. Normal sharoitda molyar hajm 22,4 L/mol.', b('Namunadagi sof CaCO₃ massasini grammda toping.', ['20', '20 g'], 10), b('CaCO₃ modda miqdorini molda toping.', ['0,2', '0.2'], 5), b('CO₂ hajmini normal sharoitda litrda toping.', ['4,48', '4.48'], 5), b('CaO massasini grammda toping.', ['11,2', '11.2'], 5)),
    o('23 g etanol kislorod bilan to‘liq sirka kislotasigacha oksidlandi. Neytrallash va esterlanish hisoblari bir-biridan mustaqil: har birida olingan kislotaning butun miqdori ishlatiladi. M(etanol) = 46, M(sirka kislotasi) = 60, M(NaOH) = 40, M(etilatsetat) = 88 g/mol. Barcha reaksiyalar unumi 100 foiz.', b('Dastlabki etanol modda miqdorini molda toping.', ['0,5', '0.5'], 10), b('Hosil bo‘lgan sirka kislotasi massasini grammda toping.', ['30', '30 g'], 5), b('Hosil bo‘lgan barcha kislotani neytrallash uchun kerakli NaOH massasini grammda toping.', ['20', '20 g'], 5), b('Hosil bo‘lgan barcha kislota ortiqcha qo‘shimcha etanol bilan esterlanganda etilatsetat massasini grammda toping.', ['44', '44 g'], 5)),
    o('11,15 g NaCl va Na₂CO₃ aralashmasiga ortiqcha HCl qo‘shilganda normal sharoitda 1,12 L CO₂ ajraldi. M(Na₂CO₃) = 106 g/mol; normal sharoitdagi molyar hajm 22,4 L/mol.', b('Aralashmadagi Na₂CO₃ modda miqdorini molda toping.', ['0,05', '0.05'], 10), b('Aralashmadagi Na₂CO₃ massasini grammda toping.', ['5,3', '5.3'], 10), b('Aralashmadagi NaCl massasini grammda toping.', ['5,85', '5.85'], 5)),
  ],
};

export const TARIX_NAMUNA: FanNamunasi = {
  fan: 'Tarix',
  yopiq: [
    y('Qadimgi Misr sivilizatsiyasi asosan qaysi daryo vodiysida shakllangan?', 'Nil', 'Dajla', 'Hind', 'Xuanxe'),
    y('Mesopotamiya nomi qaysi ikki daryo oralig‘idagi hududni anglatadi?', 'Dajla va Frot', 'Amudaryo va Sirdaryo', 'Nil va Kongo', 'Hind va Gang'),
    y('Qadimgi Misrda hukmdor qanday nom bilan atalgan?', 'Fir’avn', 'Konsul', 'Shogun', 'Xalifa'),
    y('Qadimgi Afinada fuqarolarning xalq yig‘ini orqali boshqaruvda qatnashishi qaysi tushunchaga mos?', 'Demokratiya', 'Absolyut monarxiya', 'Teokratiya', 'Harbiy diktatura'),
    y('Makedoniyalik Aleksandrning mashhur ustozi kim bo‘lgan?', 'Aristotel', 'Gerodot', 'Ptolemey', 'Gippokrat'),
    y('Qadimgi Rim respublikasida bir yil muddatga saylangan oliy mansabdorlar qanday atalgan?', 'Konsullar', 'Fir’avnlar', 'Shogunlar', 'Xonlar'),
    y('G‘arbiy Rim imperiyasi tugatilishi bilan bog‘lanadigan sana qaysi?', '476-yil', '395-yil', '622-yil', '1453-yil'),
    y('Hijriy yil hisobi boshlanishi qaysi voqea bilan bog‘liq?', 'Muhammad payg‘ambarning Makkadan Madinaga hijrati', 'Bag‘dod shahriga asos solinishi', 'Konstantinopolning olinishi', 'Salib yurishlari boshlanishi'),
    y('Abbosiylar davrida muhim ilm markazi bo‘lgan Bayt ul-hikma qaysi shaharda joylashgan?', 'Bag‘dod', 'Rim', 'Dehli', 'Parij'),
    y('Somoniylar davlatining X asrdagi asosiy poytaxti qaysi shahar bo‘lgan?', 'Buxoro', 'Xiva', 'Toshkent', 'Termiz'),
    y('“Al-jabr val-muqobala” asari qaysi allomaga tegishli?', 'Muhammad al-Xorazmiy', 'Abu Rayhon Beruniy', 'Mirzo Ulug‘bek', 'Ahmad Yassaviy'),
    y('“Tib qonunlari” asarining muallifi kim?', 'Abu Ali ibn Sino', 'Mahmud Koshg‘ariy', 'Yusuf Xos Hojib', 'Ahmad Donish'),
    y('“Qutadg‘u bilig” asarining muallifi kim?', 'Yusuf Xos Hojib', 'Mahmud Koshg‘ariy', 'Alisher Navoiy', 'Zahiriddin Muhammad Bobur'),
    y('“Devonu lug‘otit turk” asarining muallifi kim?', 'Mahmud Koshg‘ariy', 'Abu Ali ibn Sino', 'Abu Nasr Forobiy', 'Mirzo Ulug‘bek'),
    y('Jaloliddin Manguberdi qaysi sulola vakili bo‘lgan?', 'Xorazmshohlar', 'Somoniylar', 'Temuriylar', 'Shayboniylar'),
    y('Amir Temur Movarounnahrda hokimiyatni egallagan yilni aniqlang.', '1370-yil', '1336-yil', '1405-yil', '1500-yil'),
    y('Amir Temur davlatining poytaxti qaysi shahar bo‘lgan?', 'Samarqand', 'Qo‘qon', 'Xiva', 'Toshkent'),
    y('Mirzo Ulug‘bek rasadxonasi qaysi shaharda qurilgan?', 'Samarqand', 'Buxoro', 'Marv', 'Urganch'),
    y('Alisher Navoiy qalamiga mansub besh doston turkumi qanday nomlanadi?', 'Xamsa', 'Boburnoma', 'Qutadg‘u bilig', 'Hidoya'),
    y('Zahiriddin Muhammad Bobur 1526-yilda Hindistonda qaysi jangda g‘alaba qozongan?', 'Panipat jangi', 'Anqara jangi', 'Marafon jangi', 'Vaterloo jangi'),
    y('“Boburnoma” dastlab asosan qaysi tilda yozilgan?', 'Chig‘atoy turkiy tilida', 'Lotin tilida', 'Arab tilida', 'Sanskrit tilida'),
    y('1453-yilda Konstantinopolni egallagan hukmdor kim?', 'Mehmed II', 'Sulaymon I', 'Salim I', 'Usmon I'),
    y('1492-yilda Atlantika orqali Amerikaga yetib borgan ekspeditsiya rahbari kim?', 'Xristofor Kolumb', 'Vasko da Gama', 'Jeyms Kuk', 'Abel Tasman'),
    y('1519–1522-yillardagi ilk dunyo bo‘ylab sayohatni boshlagan ekspeditsiya rahbari kim?', 'Fernan Magellan', 'Marko Polo', 'Xristofor Kolumb', 'Amerigo Vespuchchi'),
    y('Amerika Qo‘shma Shtatlari Mustaqillik deklaratsiyasi qaysi yili qabul qilingan?', '1776-yil', '1789-yil', '1812-yil', '1861-yil'),
    y('Fransiyada Bastiliyaning olinishi qaysi yilga to‘g‘ri keladi?', '1789-yil', '1776-yil', '1815-yil', '1848-yil'),
    y('Birinchi sanoat inqilobi XVIII asrda dastlab qaysi davlatda keng rivojlangan?', 'Buyuk Britaniyada', 'Yaponiyada', 'Braziliyada', 'Avstraliyada'),
    y('Jadidchilik harakatida “usuli jadid” tushunchasi avvalo nimaga tegishli edi?', 'Yangi usuldagi maktab ta’limiga', 'Faqat harbiy xizmatga', 'Faqat yer solig‘iga', 'Yangi pul birligiga'),
    y('“Padarkush” dramasining muallifi kim?', 'Mahmudxo‘ja Behbudiy', 'Abdulla Qodiriy', 'Cho‘lpon', 'Fitrat'),
    y('“Turkiy guliston yoxud axloq” asarining muallifi kim?', 'Abdulla Avloniy', 'Abdulla Qodiriy', 'Furqat', 'Muqimiy'),
    y('Birlashgan Millatlar Tashkiloti qaysi yili tashkil etilgan?', '1945-yil', '1919-yil', '1939-yil', '1991-yil'),
    y('O‘zbekiston Respublikasining davlat mustaqilligi e’lon qilingan sanani aniqlang.', '1991-yil 31-avgust', '1991-yil 1-sentabr', '1992-yil 2-mart', '1992-yil 8-dekabr'),
  ],
  mos: { matn: '33–35. Tarixiy shaxslarni ularning asarlari bilan moslashtiring.', variantlar: ['Boburnoma', 'Tib qonunlari', 'Qutadg‘u bilig', 'Xamsa', 'Devonu lug‘otit turk', 'Al-jabr val-muqobala'], savollar: [['Alisher Navoiy.', 'D'], ['Muhammad al-Xorazmiy.', 'F'], ['Abu Ali ibn Sino.', 'B']] },
  ochiq: [
    o('Amir Temur tarixiga oid savollarga javob bering.', b('Amir Temur tug‘ilgan yilni yozing.', ['1336', '1336-yil']), b('Uning Movarounnahrdagi davlati poytaxtini yozing.', ['Samarqand', 'Samarqand shahri'])),
    o('Temuriylar davri ilm-faniga oid savollarga javob bering.', b('Samarqandda rasadxona qurgan hukmdor olimni yozing.', ['Mirzo Ulug‘bek', 'Mirzo Ulugbek', 'Ulug‘bek', 'Ulugbek']), b('Mazkur rasadxona qurilgan asrni arab raqamida yozing.', ['15', 'XV', '15-asr'])),
    o('Zahiriddin Muhammad Bobur faoliyatiga oid savollarga javob bering.', b('Bobur tug‘ilgan yilni yozing.', ['1483', '1483-yil']), b('Uning tarixiy-memuar asari nomini yozing.', ['Boburnoma'])),
    o('Buyuk geografik kashfiyotlar davriga oid savollarga javob bering.', b('1492-yilda Kolumb ekspeditsiyasi yetib borgan qit’ani yozing.', ['Amerika']), b('Hindistonga Afrikani aylanib o‘tadigan dengiz yo‘lini 1498-yilda bosib o‘tgan portugal sayyohini yozing.', ['Vasko da Gama', 'Vasco da Gama'])),
    o('Jahon tarixidagi ikki voqea sanasini aniqlang.', b('Birinchi jahon urushi boshlangan yilni yozing.', ['1914', '1914-yil']), b('Ikkinchi jahon urushi tugagan yilni yozing.', ['1945', '1945-yil'])),
    o('Fransuz inqilobiga oid savollarga javob bering.', b('Bastiliya olingan yilni yozing.', ['1789', '1789-yil']), b('Mazkur voqea sodir bo‘lgan shaharni yozing.', ['Parij', 'Paris'])),
    o('Jadid ma’rifatparvarlari va ularning asarlarini aniqlang.', b('“Padarkush” muallifining ism-familiyasini yozing.', ['Mahmudxo‘ja Behbudiy', 'Mahmudxoja Behbudiy', 'Behbudiy']), b('“Turkiy guliston yoxud axloq” muallifini yozing.', ['Abdulla Avloniy', 'Avloniy'])),
    o('Birlashgan Millatlar Tashkilotiga oid tarixiy ma’lumotlarni yozing.', b('BMT tashkil etilgan yilni yozing.', ['1945', '1945-yil']), b('O‘zbekiston BMTga a’zo bo‘lgan yilni yozing.', ['1992', '1992-yil'])),
    o('O‘zbekiston davlat ramzlari tarixiga oid savollarga javob bering.', b('Davlat bayrog‘i qabul qilingan yilni yozing.', ['1991', '1991-yil']), b('Davlat gerbi qabul qilingan yilni yozing.', ['1992', '1992-yil'])),
    o('O‘zbekiston mustaqilligi va dastlabki Konstitutsiyasiga oid sanalarni aniqlang.', b('Davlat mustaqilligi e’lon qilingan yilni yozing.', ['1991', '1991-yil']), b('Mustaqil O‘zbekistonning dastlabki Konstitutsiyasi qabul qilingan yilni yozing.', ['1992', '1992-yil'])),
  ],
};

export const FAN_NAMUNALARI: readonly FanNamunasi[] = [MATEMATIKA_NAMUNA, FIZIKA_NAMUNA, BIOLOGIYA_NAMUNA, KIMYO_NAMUNA, TARIX_NAMUNA];
export const fanNamunasiniOl = (fan: string): FanNamunasi | undefined => FAN_NAMUNALARI.find(n => n.fan.toLocaleLowerCase('uz') === fan.trim().toLocaleLowerCase('uz'));

/** Javoblarning o‘rni turlicha, matn va Word uchun bitta manba. */
export function yopiqQatorlari(savol: NamunaYopiq, raqam: number): string[] {
  const variantlar = [...savol.chalgituvchilar];
  const togri = (raqam - 1) % 4;
  variantlar.splice(togri, 0, savol.javob);
  return [`${raqam}. ${savol.matn}`, ...variantlar.map((v, i) => `${i === togri ? '*' : ''}${String.fromCharCode(65 + i)}) ${v}`)];
}
export function ochiqQatorlari(savol: NamunaOchiq, raqam: number, kichikHarf = false): string[] {
  return [`${raqam}. ${savol.matn}`, ...savol.bandlar.flatMap((band, i) => [
    `${String.fromCharCode((kichikHarf ? 97 : 65) + i)}) ${band.ball !== undefined ? `[ball=${band.ball}] ` : ''}${band.matn}`,
    ...band.javoblar.map(j => `* ${j}`),
  ])];
}
export function mosQatorlari(mos: FanNamunasi['mos'], raqam = 33): string[] {
  return [`${raqam}. ${mos.matn.replace(/^33–35\.\s*/, '')}`, ...mos.variantlar.map((v, i) => `${String.fromCharCode(65 + i)}) ${v}`), ...mos.savollar.map(([savol, kalit], i) => `*${kalit}${raqam + i}. ${savol}`)];
}

/** Oddiy test shablonida ham tanlangan fanning barcha import turlari ko‘rsatiladi. */
export function standartShablonMatni(fan = 'Matematika'): string {
  const namuna = fanNamunasiniOl(fan) ?? MATEMATIKA_NAMUNA;
  const ochiq = namuna.ochiq[0];
  return [
    `Test nomi: ${namuna.fan} namunaviy test`, `Fan: ${namuna.fan}`, 'Test turi: Standart test',
    'Namuna: mualliflik o‘quv savollari. Rasmiy imtihon varianti emas.', '',
    ...yopiqQatorlari(namuna.yopiq[0], 1), '', ...yopiqQatorlari(namuna.yopiq[1], 2), '',
    `3. ${ochiq.matn} ${ochiq.bandlar[0].matn}`, ...ochiq.bandlar[0].javoblar.map(j => `* ${j}`), '',
    ...ochiqQatorlari(namuna.ochiq[1], 4, true), '',
    ...mosQatorlari(namuna.mos, 5),
  ].join('\n');
}
