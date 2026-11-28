# Tanie auto do zabawy do 30 000 zł — research

Ten dokument odpowiada na pytanie: **jakie używane auto sprawia dużo frajdy i da się kupić
za maksymalnie 30 000 zł**. Nie jest to lista „najszybszych aut za 30 tys.” — frajda z jazdy
to nie tylko konie mechaniczne, ale też masa, napęd, skrzynia, prowadzenie i koszt eksploatacji.

- **Data snapshotu:** 2026-11-27, ok. 22:20–22:40 UTC.
- **Budżet:** do 30 000 zł za samochód. Rekomendowana rezerwa: 4 000–7 000 zł na pakiet startowy.
- **Zakres:** rynek ogólnopolski (Otomoto). Bez ograniczenia do Lubelszczyzny — przy rzadszych
  modelach zawężenie do regionu mocno zmniejsza wybór.
- **Charakter danych:** snapshot ofert i opinii. Ceny są cenami ofertowymi, nie transakcyjnymi.
- **Zasada:** nie uzupełniam brakujących danych. Jeśli czegoś nie było w ogłoszeniu, jest
  oznaczone jako „brak danych”, a nie zgadywane.

---

## 1. Wnioski w skrócie

1. **Za 30 tys. zł kupisz albo zadbany, prosty samochód, albo mocniejsze auto po przejściach.**
   Nie da się mieć jednocześnie niskiego przebiegu, mocnego silnika, dobrej blachy i pełnej historii.
2. **Najwięcej frajdy za złotówkę daje lekki samochód z wolnossącym silnikiem i manualem.**
   MX-5, Swift Sport, Fiesta ST150 i Clio 197 są tańsze w utrzymaniu niż 300-konne turbo.
3. **Napęd na tył to największa różnica jakościowa.** MX-5, Z3/Z4, E46 i 130i dają zupełnie inne
   odczucia niż nawet szybki hot hatch z napędem na przód.
4. **Mocne turbo to podwójny koszt:** kupujesz auto, a potem dokładasz na turbinę, sprzęgło,
   wtryskiwacze, rozrząd i olej. W tym budżecie lepiej wybrać słabszy, ale zdrowy egzemplarz.
5. **Rdza jest droższa od mechaniki.** Dotyczy to szczególnie MX-5, Fiesty Mk6, E36/E46, Z3,
   Subaru i starszych Audi TT. Blacharka potrafi zjeść cały budżet.
6. **Automaty i modyfikacje to czerwona flaga.** DSG, SMG, zautomatyzowane sprzęgła, swapy silnika,
   „chip na 300 KM” — w aucie za 30 tys. zł każda z tych rzeczy zwiększa ryzyko.
7. **Najlepszy zakup to nie najtańsza sztuka, tylko najlepiej udokumentowana.** Książka serwisowa,
   faktury, VIN, historia szkód i możliwość jazdy próbnej są warte więcej niż 2 tys. zł różnicy w cenie.

---

## 2. Rynek w liczbach — snapshot Otomoto

Dane pobrane lokalnym serwerem MCP (`get_listing_stats` i `search_offers`) 2026-11-27.
Filtry: `condition=used`, `priceMax=30000`, benzyna (tam, gdzie nie zaznaczono inaczej),
sortowanie od najniższej ceny. Liczby dotyczą **obserwowanej próbki**, a nie całego rynku.

| Model / wersja | Ofert w próbce | Cena min. | Mediana | Cena maks. | Mediana przebiegu | Co dostajesz za 30 tys. |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Mazda MX-5 (NA/NB/NC) | 19 | 10 900 zł | 21 999 zł | 29 900 zł | 182 000 km | zadbany NB lub NC 1.8, zwykle 170–230 tys. km |
| BMW Z3 | 10 | 10 500 zł | 24 900 zł | 27 900 zł | 222 000 km | 1.8/1.9 albo zmęczone 2.8; mały wybór |
| BMW Z4 (E85) | 2 | 18 900 zł | 29 900 zł | 29 900 zł | 248 951 km | 2.5i/3.0i, często automat, 130–250 tys. km |
| Audi TT (8N/8J) | 42 | 7 900 zł | 21 000 zł | 30 000 zł | 231 302 km | 8N 225 quattro albo 8J 2.0 TFSI |
| Mini Cooper / Cooper S | 170 / 9 | 11 999 zł | 21 900 zł | 29 900 zł | 180 000 km | Cooper S R53/R56, 90–210 tys. km |
| Suzuki Swift Sport | 8 | 10 900 zł | 24 500 zł | 27 900 zł | 231 123 km | ZC31S 125 KM lub ZC32S 136 KM |
| Ford Fiesta ST150 | 3 | 7 500 zł | 7 500 zł | 10 500 zł | 212 000 km | ST150 Mk6, często po modach lub z rdzą |
| Renault Clio RS | 4 | 22 500 zł | 25 900 zł | 29 600 zł | 191 345 km | Clio 197/200 albo nowsze RS 220 |
| Honda Civic Type R | 1 | 28 700 zł | 28 700 zł | 28 700 zł | 311 000 km | EP3 z wysokim przebiegiem; dobry egzemplarz to już 35–45 tys. |
| VW Golf GTI | 33 | 8 500 zł\* | 25 900 zł | 30 000 zł | 230 751 km | Mk5 GTI 200 KM, często 230–350 tys. km |
| Ford Focus ST | 14 | 13 500 zł | 27 500 zł | 29 900 zł | 269 492 km | ST225 Mk2, 150–340 tys. km |
| Renault Megane RS | 1 | 25 000 zł | 25 000 zł | 25 000 zł | 306 000 km | pojedyncza oferta, wysokie ryzyko |
| BMW E46 325i/330i | 63 (próbka 50) | 6 900 zł | 19 900 zł | 26 000 zł | 275 000 km | 325i/330i, zwykle 220–380 tys. km |
| BMW 130i (E87) | 2 | 19 000 zł | 30 000 zł | 30 000 zł | 221 125 km | 265 KM, hatchback, RWD; mały wybór |
| Subaru Impreza WRX | 4 | 23 900 zł | 29 900 zł | 30 000 zł | 225 012 km | bug-eye/blob-eye, często po remoncie silnika |
| Toyota Celica VII | 12 | 3 900 zł | 19 500 zł | 29 900 zł | 252 466 km | 1.8 VVT-i 143 KM, 200–300 tys. km |
| Mazda RX-8 | 2 | 24 999 zł | 26 000 zł | 26 000 zł | 126 642 km | Wankel; remont silnika to zwykle 8–15 tys. zł |
| Hyundai Coupe | 18 | 999 zł | 11 000 zł | 26 500 zł | 224 000 km | 2.0 143 KM lub 2.7 V6 167 KM, często zmęczone |
| Alfa Romeo Brera (benzyna) | 5 | 14 300 zł | 15 000 zł | 29 900 zł | 195 000 km | 2.2 JTS 185 KM lub 3.2 V6; wygląd, nie osiągi |
| Peugeot 208 GTI | 5 | 12 800 zł | 23 900 zł | 27 500 zł | 120 113 km | 1.6 THP 200/208 KM; ryzyko rozrządu i nagaru |
| Citroën DS3 THP | 35 | 6 200 zł | 15 900 zł | 29 900 zł | 156 900 km | 1.6 THP 150/165 KM; to samo ryzyko co 208 GTI |
| Seat Leon FR / Cupra | 18 | 16 999 zł | 23 890 zł | 30 000 zł | 251 000 km | 2.0 TFSI 200 KM; praktyczny hot hatch |
| Skoda Octavia RS | 19 | 9 500 zł | 17 900 zł | 29 900 zł | 200 000 km | 2.0 TFSI/TSI 200 KM; kombi lub liftback |
| Toyota GT86 | 2 | 26 999 zł | 29 000 zł | 29 000 zł | 171 094 km | sztuki poniżej 30 tys. wymagają szczególnej weryfikacji |

\* Golf GTI: w próbce była jedna oczywiście błędna oferta (2026 r., 2 350 zł); podana cena
minimalna 8 500 zł dotyczy realnych ogłoszeń. Przy próbkach mniejszych niż 5 ofert mediana
jest tylko orientacyjna. Fiesta: filtr mocy ≥140 KM obejmował też nowsze ST-Line; czystych
ST150 w próbce było 3.

> **Ograniczenie wyszukiwania:** narzędzie nie potrafiło wiarygodnie zawęzić wyników do
> Nissana 350Z/370Z, Hondy S2000 i Mazdy 3 MPS — filtr modelu zwracał całą markę.
> Dlatego te modele nie mają osobnego wiersza w tabeli. Orientacyjnie: sensowne 350Z i S2000
> zaczynają się wyraźnie powyżej 30 tys. zł, a Mazda 3 MPS to zwykle 35–45 tys. zł.

---

## 3. Ranking „frajda za złotówkę”

Kolejność jest subiektywna. Kryteria: **odczucia z jazdy**, **stosunek ceny do stanu**,
**koszt utrzymania** i **ryzyko wtopy**. Nie jest to ranking osiągów.

| # | Model | Frajda | Ryzyko | Koszt utrzymania | Dlaczego tutaj |
| ---: | --- | --- | --- | --- | --- |
| 1 | **Mazda MX-5 NB/NC** | 5/5 | średnie | niskie/średnie | lekki, RWD, manual, świetne prowadzenie; najczystsza definicja frajdy |
| 2 | **Suzuki Swift Sport ZC31S** | 4/5 | niskie | niskie | 125 KM, ok. 1 060 kg, prosty wolnossący silnik, tanie części |
| 3 | **Ford Fiesta ST150** | 4/5 | średnie | niskie | najlepsze prowadzenie w segmencie B za niewielkie pieniądze; rdza to główny wróg |
| 4 | **Mini Cooper S R53** | 4/5 | wysokie | średnie/wysokie | kompresor, charakter, gokartowe prowadzenie; skrzynia i zawieszenie lubią się psuć |
| 5 | **Ford Focus ST225** | 4/5 | średnie | średnie | 5-cylindrowe turbo, dźwięk, 225 KM i praktyczne nadwozie |
| 6 | **BMW E46 325i/330i** | 4/5 | wysokie | średnie | RWD, rzędowa szóstka, świetny układ kierowniczy; rdza i wiek podzespołów |
| 7 | **Renault Clio 197** | 4/5 | średnie | średnie | 197 KM, znakomite zawieszenie, tanie w zakupie; droższe w serwisie |
| 8 | **Audi TT 8N 225 quattro** | 4/5 | średnie/wysokie | średnie | 1.8T, Haldex, ponadczasowa sylwetka; auto ma już 20+ lat |
| 9 | **Toyota Celica VII** | 3/5 | niskie/średnie | niskie | lekkie coupe, 143 KM, tanie części; rdza i wysokie przebiegi |
| 10 | **BMW 130i E87** | 4/5 | średnie/wysokie | średnie/wysokie | 265 KM, RWD, sześciocylindrowy dźwięk; egzemplarze są drogie i zmęczone |

**Poza pierwszą dziesiątką, ale warte uwagi:**

- **Skoda Octavia RS / Seat Leon FR 2.0 TFSI** — 200 KM, praktyczne, tanie w zakupie; ryzyko
  poboru oleju, napinacza łańcucha i nagaru w dolocie.
- **Peugeot 208 GTI / Citroën DS3 THP** — nowocześniejsze i szybkie, ale 1.6 THP to silnik
  „specjalnej troski”: rozrząd, napinacz, nagar, pobór oleju.
- **Alfa Romeo Brera 2.2 JTS** — kupujesz wygląd i klimat, nie osiągi. Łańcuch rozrządu,
  słaby dół obrotów, droższe zawieszenie.
- **Hyundai Coupe 2.0/2.7** — tanie coupe, ale większość egzemplarzy jest zmęczona, a V6
  w automacie nie daje sportowych wrażeń.
- **Toyota GT86 / Subaru BRZ** — ideał do jazdy bokiem, ale dobre egzemplarze to 45–60 tys. zł;
  sztuki za 27 tys. zł wymagają sprawdzenia historii i napraw powypadkowych.

---

## 4. Kategorie — co wybrać i czego unikać

### 4.1. Roadstery RWD: MX-5, Z3, Z4

**Mazda MX-5** to najbezpieczniejszy wybór „fun car” w tym budżecie. Silnik i skrzynia są
proste, części tanie, a społeczność ogromna. NB 1.8 ma 146 KM i jest wystarczająco szybka,
NC 1.8 ma 126 KM i jest cięższa, ale nadal prowadzi się świetnie. NC 2.0 (160 KM) to najlepsza
wersja do jazdy na co dzień, ale trudniej zmieścić się w 30 tys. zł.

- **Zalety:** RWD, niska masa, manual, otwarty dach, tanie części, duża baza wiedzy.
- **Wady:** rdza progów, podłogi, nadkoli i tylnych kieszeni; cieknący dach; zużyte zawieszenie.
- **Na co uważać:** stan blacharki ważniejszy niż przebieg. Sprawdzić odpływy, progi od środka,
  mocowania tylnej belki i podłogę pod fotelami. W NC sprawdzić mechanizm dachu PRHT.
- **Wybór:** NB 1.8 (146 KM) lub NC 1.8/2.0. Unikać NA z powodu rdzy i cen części.

**BMW Z3** jest lżejsze i ma bardziej klasyczny charakter, ale rynek jest mały. Wersja 1.8
(115 KM) jest wolna — to auto „na klimat”, nie do szybkiej jazdy. 1.9 ma 140 KM, a dopiero
2.8/3.0 daje wyraźny skok osiągów, ale takie egzemplarze są droższe i rzadsze.

- **Zalety:** klasyczna sylwetka, RWD, prosta mechanika, rosnąca wartość.
- **Wady:** rdza (progi, podłoga, bagażnik), stara instalacja elektryczna, droższe części niż MX-5.
- **Na co uważać:** tylne mocowanie wahaczy, korozja podłogi, praca dachu, wycieki z silnika.

**BMW Z4 E85** w budżecie 30 tys. zł to zwykle 2.5i albo 3.0i z przebiegiem 130–250 tys. km.
3.0i ma 265 KM i jest naprawdę szybkie, ale częściej występuje z automatem. To bardziej GT
niż lekki roadster.

- **Zalety:** mocny silnik, RWD, świetna trakcja, ponadczasowy wygląd.
- **Wady:** elektryczna pompa wspomagania, mechanizm dachu, korozja, droższe opony i hamulce.
- **Na co uważać:** wycieki z silnika, stan dachu, pracę elektryki, zawieszenie i opony run-flat.

**Werdykt:** MX-5 NC 1.8/2.0 to najlepszy stosunek frajdy do ryzyka. Z4 3.0i to najlepszy
„dorosły” roadster, jeśli znajdziesz zadbany egzemplarz. Z3 tylko dla miłośników klasyki.

---

### 4.2. Hot hatche FWD: Swift Sport, Fiesta ST, Clio RS, Cooper S, 208 GTI

**Suzuki Swift Sport ZC31S** to jeden z najlepszych „tanich fun carów”. Ma 125 KM, waży ok.
1 060 kg, ma sztywno zestrojone zawieszenie i precyzyjną skrzynię. Silnik 1.6 jest wolnossący,
prosty i tani w naprawach. To auto, którym można jeździć codziennie i na torze.

- **Zalety:** niska masa, dobre prowadzenie, tanie części, wysoka niezawodność.
- **Wady:** skromne wyposażenie, głośno w środku, rdza w starszych egzemplarzach.
- **Na co uważać:** stan zawieszenia, korozja progów i nadkoli, wycieki z silnika, zużycie sprzęgła.

**Ford Fiesta ST150** ma 150 KM i jedno z najlepszych podwozi w historii segmentu B. To auto
daje więcej frajdy niż sugerują osiągi. Niestety Mk6 rdzewieje, a egzemplarze za 7–10 tys. zł
są zwykle po modach, z rdzą lub po stłuczce.

- **Zalety:** prowadzenie, masa, tanie części, prosty silnik 2.0 Duratec.
- **Wady:** rdza, wysokie spalanie przy dynamicznej jeździe, często „wiejski tuning”.
- **Na co uważać:** progi, tylne nadkola, podłogę, stan zawieszenia i hamulców.

**Renault Clio 197** to 197 KM, świetne zawieszenie i bardzo dobre prowadzenie. W budżecie
30 tys. zł znajdziesz egzemplarz z przebiegiem 190–220 tys. km. To bardziej „hot hatch” niż
Swift, ale też droższy w utrzymaniu.

- **Zalety:** osiągi, prowadzenie, hamulce, charakter.
- **Wady:** droższe części, zużyte zawieszenie, problemy ze skrzynią i wspomaganiem.
- **Na co uważać:** synchropierścienie, wycieki, stan maglownicy, tylne belki i amortyzatory.

**Mini Cooper S** to najbardziej charakterystyczne auto w tym zestawieniu. R53 ma kompresor
i 170 KM, R56 ma turbo i 175 KM. Prowadzenie jest gokartowe, wnętrze stylowe, a dźwięk
niepowtarzalny. Ale to też auto, które potrafi kosztownie zaskoczyć.

- **Zalety:** charakter, prowadzenie, moc, kultowy wygląd.
- **Wady:** drogie części, skrzynia biegów (szczególnie wczesne R53), sprzęgło, zawieszenie,
  rozrząd i nagar w R56.
- **Na co uważać:** hałas skrzyni, pracę sprzęgła, wycieki, stan kompresora (R53), łańcuch
  rozrządu i zawór PCV (R56).

**Peugeot 208 GTI** to 200–208 KM i nowoczesne nadwozie. Za 23–27 tys. zł kupisz egzemplarz
z 2013–2017 r. Niestety 1.6 THP ma opinię silnika, który wymaga dyscypliny serwisowej:
rozrząd, napinacz, nagar, pobór oleju.

- **Zalety:** osiągi, prowadzenie, nowoczesne wnętrze, dobre hamulce.
- **Wady:** ryzyko silnika THP, drogie części, często auta po szkodach.
- **Na co uważać:** historię napraw, rozrząd, kompresję, pobór oleju, stan turbiny.

**Werdykt:** Swift Sport to najrozsądniejszy wybór. Fiesta ST150 daje najwięcej frajdy za
najmniejsze pieniądze, jeśli znajdziesz zdrową blacharkę. Cooper S i Clio 197 są dla osób,
które akceptują wyższe koszty. 208 GTI tylko z udokumentowanym serwisem.

---

### 4.3. RWD coupe i sedany: E36, E46, 130i, 350Z

**BMW E46 325i/330i** to klasyk „frajda z jazdy”. Rzędowa szóstka, napęd na tył, świetny układ
kierowniczy i zbalansowane podwozie. 325i ma 192 KM, 330i — 231 KM. W budżecie 30 tys. zł
kupisz egzemplarz z przebiegiem 220–380 tys. km, więc stan będzie ważniejszy niż wersja.

- **Zalety:** prowadzenie, silnik, dźwięk, dostępność części, duża baza wiedzy.
- **Wady:** rdza (progi, nadkola, podłoga, tylne kielichy), układ chłodzenia, VANOS, zawieszenie.
- **Na co uważać:** pęknięcia mocowania tylnej belki w nadwoziu, korozję podłogi, wycieki,
  stan chłodnicy i pompy wody, pracę VANOS, luz na wałku.

**BMW E36** jest lżejsze i bardziej „mechaniczne”, ale zdrowe egzemplarze stały się drogie.
W budżecie 30 tys. zł znajdziesz 320i/323i/325i, często z dużym przebiegiem i rdzą.

- **Zalety:** lekkość, RWD, klasyczny design, prosta mechanika.
- **Wady:** rdza, zmęczone zawieszenie, drożejące części, często po modach.
- **Na co uważać:** podłogę, progi, kielichy, mocowania zawieszenia, stan silnika.

**BMW 130i E87** to 265 KM, RWD i hatchback — połączenie bardzo rzadkie. Silnik N52 jest
trwały, ale wymaga regularnego serwisu. W budżecie 30 tys. zł wybór jest minimalny (3 oferty
w snapshocie), a przebiegi przekraczają 180 tys. km.

- **Zalety:** moc, dźwięk, RWD, praktyczne nadwozie, świetne prowadzenie.
- **Wady:** droższe części, zawieszenie, elektryka, wycieki, mały wybór.
- **Na co uważać:** stan silnika (N52), rozrząd, pompę wody, termostat, zawieszenie, korozję.

**Nissan 350Z** to 280–313 KM, V6, RWD i kultowy status. Niestety w budżecie 30 tys. zł
znajdziesz głównie egzemplarze z wysokim przebiegiem, po modach lub zaniedbane. Koszty paliwa,
opon i części są wyraźnie wyższe niż w MX-5.

- **Zalety:** moc, dźwięk V6, RWD, wygląd.
- **Wady:** masa, spalanie, drogie opony i hamulce, wysokie przebiegi, rdza.
- **Na co uważać:** stan silnika VQ35, sprzęgło, skrzynię, dyferencjał, korozję podłogi.

**Werdykt:** E46 325i to najlepszy kompromis między frajdą, ceną i dostępnością części.
130i jest lepsze do jazdy, ale droższe w utrzymaniu. 350Z tylko jeśli budżet obejmuje
paliwo i serwis, a egzemplarz ma udokumentowaną historię.

---

### 4.4. AWD i turbo: Audi TT 225, Impreza WRX, Focus ST225

**Audi TT 8N 225 quattro** to 1.8T, 225 KM, Haldex i ponadczasowa sylwetka. W budżecie
25–26 tys. zł znajdziesz egzemplarz z przebiegiem 150–200 tys. km. To auto, które daje
przyczepność i poczucie bezpieczeństwa, ale nie jest tak „mechaniczne” jak MX-5.

- **Zalety:** moc, AWD, design, dobre hamulce, części dostępne.
- **Wady:** wiek, turbina, rozrząd, cewki, osad w silniku, Haldex, elektryka.
- **Na co uważać:** stan turbiny, ciśnienie oleju, rozrząd, cewki, sprzęgło Haldex, korozję.

**Subaru Impreza WRX** (bug-eye/blob-eye) to 218 KM, AWD i boxer. Dźwięk i trakcja są
wyjątkowe, ale to auto wymaga budżetu na paliwo i serwis. W budżecie 30 tys. zł znajdziesz
egzemplarze po remoncie silnika lub z przebiegiem 200–320 tys. km.

- **Zalety:** AWD, dźwięk boxera, trakcja, frajda na śniegu i szutrze.
- **Wady:** spalanie, koszty części, ryzyko uszczelki pod głowicą, panewek i rdzy.
- **Na co uważać:** ciśnienie sprężania, wycieki, stan turbiny, skrzyni, dyferencjałów, korozję.

**Ford Focus ST225** to 2.5 turbo, 225 KM i 5 cylindrów. Brzmi świetnie, jedzie bardzo
dobrze, a nadwozie jest praktyczne. W budżecie 30 tys. zł znajdziesz egzemplarz z 150–250 tys. km.
To prawdopodobnie najlepszy „codzienny fun car” z turbo w tym zestawieniu.

- **Zalety:** dźwięk, moc, prowadzenie, praktyczność, dostępność części.
- **Wady:** spalanie, turbina, sprzęgło, zawieszenie, rdza w starszych egzemplarzach.
- **Na co uważać:** stan turbiny, ciśnienie oleju, rozrząd, sprzęgło, korozję podłogi.

**Werdykt:** Focus ST225 to najlepszy all-rounder. TT 225 to najlepszy wybór dla osoby,
która chce AWD i designu. Impreza tylko dla świadomego entuzjasty z rezerwą finansową.

---

### 4.5. Styl i GT: Celica, Brera, Hyundai Coupe, C30

**Toyota Celica VII** to lekkie coupe z 1.8 VVT-i (143 KM), które wygląda szybciej, niż jedzie.
Silnik jest prosty i tani, a prowadzenie przyjemne. Główny problem to rdza i wysokie przebiegi.

- **Zalety:** niska masa, tanie części, niezawodny silnik, oryginalny wygląd.
- **Wady:** rdza, słaby dół obrotów, głośno w środku, mało egzemplarzy z dobrym lakierem.
- **Na co uważać:** progi, nadkola, podłogę, stan zawieszenia, wycieki.

**Alfa Romeo Brera** to jedno z najpiękniejszych coupe za 30 tys. zł. 2.2 JTS ma 185 KM,
ale nie jest sportowe w odczuciu — auto jest ciężkie, a silnik lubi olej i ma problemy
z łańcuchem rozrządu. To wybór „sercem”, nie „rozsądkiem”.

- **Zalety:** wygląd, wnętrze, klimat, stosunkowo niska cena.
- **Wady:** łańcuch rozrządu, pobór oleju, masa, droższe zawieszenie, elektryka.
- **Na co uważać:** historię serwisową, łańcuch, wycieki, zawieszenie, korozję.

**Hyundai Coupe** to tanie coupe z 2.0 (143 KM) lub 2.7 V6 (167 KM). Większość egzemplarzy
jest zmęczona, a automatyczna skrzynia w V6 odbiera sportowe wrażenia. To opcja dla osoby,
która chce coupe za 10–15 tys. zł i akceptuje kompromisy.

**Volvo C30** to stylowe, czteromiejscowe coupe oparte na Fordzie Focusie. W budżecie 30 tys. zł
znajdziesz głównie diesle 1.6/2.0 i słabe benzyny 1.6/1.8. Mocne wersje T5 są droższe.

- **Zalety:** wygląd, komfort, dobre prowadzenie, części Forda.
- **Wady:** mały bagażnik, słabe benzyny, droższe elementy wnętrza, korozja.
- **Na co uważać:** stacyjkę, multimedia, zawieszenie, wycieki.

**Werdykt:** Celica to najlepszy „tani fun car” z tej grupy. Brera tylko dla miłośników marki.
C30 to style, nie sport. Hyundai Coupe to budżetowy kompromis.

---

## 5. Konkretne oferty ze snapshotu

Poniżej wyłącznie oferty, które przeszły wstępną weryfikację: brak flagi `Uszkodzony: Tak`,
brak oczywistych sprzeczności w opisie i sensowny stosunek ceny do przebiegu. To nadal
**tylko ogłoszenia** — każdy egzemplarz wymaga oględzin i jazdy próbnej.

| # | Oferta | Cena | Rok | Przebieg | Moc | Lokalizacja | Sprzedawca | Uwagi |
| ---: | --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| 1 | [Mazda MX-5 NC 1.8](https://www.otomoto.pl/osobowe/oferta/mazda-mx-5-ID6IjLgO.html) | 28 500 zł | 2005 | 179 000 km | 126 KM | Wrocław | prywatny | bezwypadkowa, krajowa, konserwacja podwozia, zawory, hamulce; dobra baza |
| 2 | [Mazda MX-5 NC 1.8 PRHT](https://www.otomoto.pl/osobowe/oferta/mazda-mx-5-ID6IjhRA.html) | 28 900 zł | 2009 | 176 188 km | 126 KM | Żmigród | prywatny | twardy dach, dokumentacja, import; całoroczny roadster |
| 3 | [Mazda MX-5 NB 1.6](https://www.otomoto.pl/osobowe/oferta/mazda-mx-5-ID6IkCuA.html) | 18 900 zł | 2000 | 181 000 km | 110 KM | Police | profesjonalny | bezwypadkowa, import z Niemiec, zarejestrowana; najtańsza sensowna MX-5 |
| 4 | [BMW Z4 3.0i](https://www.otomoto.pl/osobowe/oferta/bmw-z4-ID6IjfsD.html) | 18 900 zł | 2005 | 127 150 km | 265 KM | Ostrowiec Świętokrzyski | profesjonalny | bezwypadkowa, import z Niemiec, automat; dużo auta za pieniądze |
| 5 | [Suzuki Swift Sport](https://www.otomoto.pl/osobowe/oferta/suzuki-swift-ID6IhyEP.html) | 22 500 zł | 2010 | 182 402 km | 125 KM | Świdnica | prywatny | bezwypadkowy, LPG, 3 drzwi, klimatronik; najlepszy „codzienny fun car” |
| 6 | [Mini Cooper S](https://www.otomoto.pl/osobowe/oferta/mini-cooper-ID6H5F2u.html) | 19 900 zł | 2009 | 89 437 km | 175 KM | Giżycko | prywatny | import z Włoch, rozrząd i zawieszenie robione; niski przebieg jak na rok |
| 7 | [Ford Focus ST225](https://www.otomoto.pl/osobowe/oferta/ford-focus-ID6Ig0di.html) | 24 999 zł | 2008 | 151 443 km | 225 KM | Oborniki | prywatny | bezwypadkowy, import z Niemiec, 1 właściciel, książka serwisowa, rozrząd przy 147 tys. km |
| 8 | [Audi TT 8N 225 quattro](https://www.otomoto.pl/osobowe/oferta/audi-tt-ID6IkJ6h.html) | 25 900 zł | 2001 | 157 312 km | 225 KM | Bierwiecka Wola | profesjonalny | bezwypadkowe, import ze Szwajcarii, manual, quattro; klasyk |
| 9 | [Renault Clio 197](https://www.otomoto.pl/osobowe/oferta/renault-clio-ID6IiR3A.html) | 23 999 zł | 2006 | 191 345 km | 197 KM | Żagań | prywatny | garażowany, pełna elektryka, klimatronik; sprawdzić skrzynię i zawieszenie |
| 10 | [Skoda Octavia RS](https://www.otomoto.pl/osobowe/oferta/skoda-octavia-ID6IkDO8.html) | 16 500 zł | 2010 | 185 174 km | 200 KM | Maszewo | prywatny | praktyczny sleeper, 2.0 TFSI; sprawdzić pobór oleju i rozrząd |
| 11 | [Seat Leon FR](https://www.otomoto.pl/osobowe/oferta/seat-leon-ID6IjPh8.html) | 17 900 zł | 2007 | 185 000 km | 200 KM | Jastrzębie-Zdrój | prywatny | import, manual, 5 drzwi; ta sama mechanika co Octavia RS |
| 12 | [Subaru Impreza WRX](https://www.otomoto.pl/osobowe/oferta/subaru-impreza-ID6IjsMj.html) | 26 900 zł | 2000 | 200 200 km | 218 KM | Górno-Parcele | prywatny | bezwypadkowa, krajowa, remont silnika 30 tys. km temu; dla świadomego entuzjasty |
| 13 | [Alfa Romeo Brera 2.2 JTS](https://www.otomoto.pl/osobowe/oferta/alfa-romeo-brera-ID6IjwNX.html) | 14 300 zł | 2006 | 149 800 km | 185 KM | Gdańsk | prywatny | import z Francji, garażowana, dużo serwisu; `Bezwypadkowy: Nie` — sprawdzić zakres szkody |

### Oferty odrzucone — i dlaczego

| Oferta | Powód odrzucenia |
| --- | --- |
| Mazda MX-5 1.8, 1998, 200 778 km, 16 300 zł | `Uszkodzony: Tak`; opis: „uszkodzony tylny prawy wahacz”. |
| Mazda MX-5 2.0, 2017, 89 165 km, 27 000 zł | `Uszkodzony: Tak`; licytacja powypadkowa z USA, szkoda przodu. Cena nie jest okazją, tylko ceną auta powypadkowego. |
| BMW E46 330i, 2001, 221 811 km, 17 900 zł | `Uszkodzony: Tak`; „sprowadzone z Niemiec po delikatnej kolizji”. |
| BMW 330i, 2006, 289 891 km, 24 000 zł | To E90, nie E46; `Uszkodzony: Tak`, mimo `Bezwypadkowy: Tak`. |
| Peugeot 208 GTI, 2017, 81 750 km, 23 900 zł | `Uszkodzony: Tak`, `Bezwypadkowy: Nie`. |
| Hyundai Coupe 2.7 V6, 2005, 176 763 km, 6 500 zł | `Uszkodzony: Tak`; automat i LPG. |
| Ford Fiesta ST150, 2006, 205 000 km, 7 500 zł | Sprzedawca wprost pisze o rdzy progów i wcześniejszym uderzeniu w przód. |
| BMW 130i, 2005, 181 000 km, 19 000 zł | To nie 130i, tylko 1.6 po swapie na 2.5 + LPG; sprzedawca sam odradza wierzyć danym z Otomoto. |
| Toyota GT86, 2019, 79 543 km, 26 999 zł | Cena znacznie poniżej rynku jak na 2019 r.; import. Może być naprawiane po szkodzie — sprawdzić VIN i historię, zanim uzna się ją za okazję. |
| Porsche Boxster 2.5, 1998, 188 000 km, 31 000 zł | Poza budżetem; 986 to auto z drogimi częściami i ryzykiem remontu silnika. |
| Mazda RX-8, 2004/2007, 25–26 tys. zł | Silnik Wankla; remont to zwykle 8–15 tys. zł, a egzemplarze bez historii są loterią. |

---

## 6. Koszty utrzymania — rząd wielkości

Wartości orientacyjne. Rzeczywiste spalanie zależy od stylu jazdy, a koszty części od tego,
czy kupujesz zamienniki, czy oryginały.

| Model | Spalanie (l/100 km) | Części | Ubezpieczenie | Ryzyko serwisowe |
| --- | ---: | --- | --- | --- |
| Mazda MX-5 1.6/1.8 | 7–10 | niskie/średnie | niskie/średnie | rdza, zawieszenie, dach |
| Suzuki Swift Sport | 7–9 | niskie | niskie | rdza, sprzęgło, zawieszenie |
| Ford Fiesta ST150 | 8–11 | niskie | niskie/średnie | rdza, zawieszenie, hamulce |
| Mini Cooper S | 8–11 | średnie/wysokie | średnie | skrzynia, sprzęgło, rozrząd, nagar |
| Ford Focus ST225 | 9–13 | średnie | średnie | turbina, sprzęgło, zawieszenie |
| BMW E46 325i/330i | 10–14 | średnie | średnie | rdza, chłodzenie, VANOS, zawieszenie |
| Renault Clio 197 | 9–12 | średnie | średnie | skrzynia, maglownica, zawieszenie |
| Audi TT 225 | 9–12 | średnie/wysokie | średnie | turbina, rozrząd, Haldex, elektryka |
| Toyota Celica 1.8 | 7–9 | niskie/średnie | niskie | rdza, zawieszenie |
| BMW 130i | 11–14 | średnie/wysokie | średnie/wysokie | N52, pompa wody, zawieszenie |
| Subaru Impreza WRX | 12–16 | wysokie | wysokie | uszczelka, panewki, turbina, rdza |
| Skoda Octavia RS / Leon FR | 9–12 | średnie | średnie | pobór oleju, rozrząd, nagar |
| Alfa Romeo Brera 2.2 | 10–13 | wysokie | średnie | łańcuch, olej, zawieszenie |
| Toyota GT86 | 8–11 | średnie | średnie | boxer, sprzęgło, rdza |

**Budżet na pierwszy rok:** przy aucie za 20–25 tys. zł zostaw 4–7 tys. zł na:

- olej, filtry, płyn hamulcowy i chłodniczy;
- klocki i tarcze, jeśli są zużyte;
- opony (komplet performance to 1 200–2 500 zł);
- rozrząd lub łańcuch, jeśli nie ma dokumentacji;
- zawieszenie (bushings, łączniki, amortyzatory);
- ewentualną naprawę blacharki.

---

## 7. Checklista przed zakupem fun cara

1. **VIN i historia.** Sprawdź historię szkód, przebieg w CEP/AutoDNA/carVertical, import
   i właścicieli. Nie ufaj zapewnieniom sprzedawcy bez dokumentów.
2. **Rdza.** Progi, podłoga, nadkola, kielichy, mocowania zawieszenia, tylna belka, bagażnik,
   podszybie. W MX-5 dodatkowo odpływy i podłoga pod fotelami. W E36/E46 — kielichy i podłoga.
3. **Silnik na zimno.** Odpal po nocy, sprawdź dym, stukanie, ciśnienie oleju, wycieki,
   poziom płynu chłodniczego, pracę wentylatora.
4. **Rozrząd.** Pasek czy łańcuch? Kiedy wymieniany? W 1.8T, THP, N52 i TFSI to krytyczny punkt.
5. **Turbo i dolot.** Luz na wirniku, wycieki oleju, nagar, stan intercoolera, zawór upustowy.
6. **Skrzynia i sprzęgło.** Synchropierścienie, hałas, szarpanie, ślizganie, stan dwumasy.
   W AWD sprawdź Haldex i dyferencjały.
7. **Zawieszenie.** Luz na wahaczach, łącznikach, amortyzatorach, łożyskach. Przejedź po
   nierównej drodze i sprawdź, czy auto nie „pływa”.
8. **Hamulce i opony.** Grubość tarcz i klocków, płyn hamulcowy, DOT opon, jednakowy rozmiar
   i marka. Performance opony są drogie — uwzględnij to w budżecie.
9. **Modyfikacje.** Chip, downpipe, coilovers, swap silnika, LPG. Każda modyfikacja może
   oznaczać problem z legalizacją, ubezpieczeniem i trwałością.
10. **Jazda próbna 30+ minut.** Miasto, trasa, zakręty, hamowanie, parking. Sprawdź temperaturę,
    ciśnienie oleju, dziwne dźwięki i zapachy.
11. **Specjalista.** RX-8 — test kompresji; Subaru — leak-down; BMW — stan podłogi i zawieszenia;
    Mini — skrzynia i rozrząd. 300–600 zł za przegląd przedzakupowy to najlepiej wydane pieniądze.

---

## 8. Rekomendacja końcowa

### Jeśli dziś miałbym wybrać jedno auto

**Mazda MX-5 NC 1.8** — najlepszy stosunek frajdy do ryzyka. RWD, manual, lekki, tani w częściach,
z ogromną bazą wiedzy. W snapshocie są dwie sensowne sztuki: za 28 500 zł (Wrocław) i 28 900 zł
(Żmigród, twardy dach). Obie zostawiają jednak małą rezerwę, więc przed zakupem trzeba
potwierdzić stan blacharki i zawieszenia.

### Jeśli budżet ma zostać na serwis

**Suzuki Swift Sport za 22 500 zł** — 125 KM, 1 060 kg, prosty silnik i tanie części.
Zostaje ok. 7 500 zł na pakiet startowy. To najlepszy wybór dla osoby, która chce jeździć
codziennie i nie bać się rachunków.

### Jeśli frajda ma być „głośna”

**Ford Focus ST225 za 24 999 zł** — 5 cylindrów, 225 KM, praktyczne nadwozie i udokumentowana
historia. Alternatywa: **Mini Cooper S za 19 900 zł** — więcej charakteru, ale większe ryzyko.

### Jeśli chcesz klasyka

**BMW E46 325i** — ale tylko z zdrową podłogą i udokumentowanym serwisem. Budżet na auto
to maksymalnie 20–22 tys. zł; resztę zostaw na zawieszenie i chłodzenie.

### Czego nie kupować w tym budżecie

- **Mazda RX-8** — chyba że jesteś mechanikiem lub masz sprawdzony warsztat od Wankla.
- **Nissan 350Z / Honda S2000** — sensowne egzemplarze zaczynają się powyżej 30 tys. zł.
- **Auta powypadkowe i „okazje” z USA** — tanie MX-5 ND i GT86 za 27 tys. zł to zwykle
  licytacje powypadkowe, a nie okazje.
- **Swapy silnika i mocne modyfikacje** — trudno sprzedać, trudno ubezpieczyć, trudno naprawić.
- **Wysilone turbo bez historii serwisowej** — 208 GTI, DS3 THP, 1.8T, TFSI. Ryzyko napraw
  przewyższa różnicę w cenie.

---

## 9. Źródła

### Dane rynkowe

- Otomoto MCP, snapshot `search_offers` / `get_offer_details` / `get_listing_stats`,
  2026-11-27, ok. 22:20–22:40 UTC.
- [Otomoto News — Auto sportowe do 30 tys. zł? Oto 5 modeli wartych uwagi](https://www.otomoto.pl/news/ranking-samochodow-sportowych-za-30-tys-zl)
- [WyborKierowcow — Najlepsze sportowe auta do 30 tys. zł](https://www.wyborkierowcow.pl/sportowe-auta-do-30-tys/)

### Opinie i typowe usterki

- [Motokącik — Mazda MX-5 NA/NB, warto?](https://forum.autokacik.pl/topic/377692-mazda-mx5-nanb-warto/)
- [Motokącik — BMW 330i E46, wrażenia z jazdy](https://forum.autokacik.pl/topic/450108-330i-e46-moje-wra%C5%BCenia-z-jazdy/)
- [Motokącik — Toyota GT86 / Subaru BRZ, opinie](https://forum.autokacik.pl/topic/394344-toyota-gt86-subaru-brz-opinie/)
- [BMW Klub Polska — E46 2.5Ci vs 3.0Ci](https://www.bmwklubpolska.pl/forum/topic/125338-e46-25ci-vs-30ci/)
- [Klub Clio — Clio Sport 182, opinie](https://klubclio.pl/viewtopic.php?f=50&t=35913&start=20)
- [Klub TT — Audi TT 8N 225 KM, awaryjność](https://www.klubtt.pl/showthread.php?20992-225km-awaryjny)
- [Mini forum — Mini Cooper S, opinie użytkowników](https://mini.org.pl/viewtopic.php?t=15930)
- [Mini forum — skrzynie biegów R53](https://mini.org.pl/viewtopic.php?t=18434)
- [Suzuki Klub Polska — Swift Sport 1.6](https://suzukiklub.pl/forum/viewtopic.php?t=16752)
- [Fiesta Klub Polska — Fiesta ST150](http://fiestaklubpolska.pl/forum/viewtopic.php?t=67827)
- [Fiesta Klub Polska — Mk6 a korozja](http://www.fiestaklubpolska.pl/forum/viewtopic.php?t=48141)
- [Nissan Klub — 350Z, opinie i koszty](https://forum.nissanklub.pl/topic/44552-par%C4%99-pyta%C5%84-o-350zchcesz-kupi%C4%87-tu-ocena-komentarz/)
- [RX Klub — FAQ Mazda RX-8](http://forum.rxklub.pl/index.php?/topic/1783-faq-mazda-rx8-dla-zielonych-przeczytaj-zanim-napiszesz/)
- [Subaru Forum — Impreza WRX 2001–2002, na co uważać](https://forum.subaru.pl/topic/27550-subaru-impreza-2-czy-warto-kupic/)
- [Autokult — Subaru Impreza WRX/STI, typowe awarie](https://autokult.pl/subaru-impreza-wrx-sti-awarie-i-problemy,6816817003395201a)
- [Octavia Team — 2.0 TFSI, usterki i pobór oleju](https://octavia.team/temat/4155-silnik-20-tfsi-2008-opinia/)
- [Autokarma — Seat Leon Mk2 2.0 TFSI 200 KM](https://autokarma.pl/seat-leon-mk2-mk2-2-0-tfsi-200-km/)
- [Autokarma — BMW 130i E87 265 KM](https://autokarma.pl/bmw-seria-1-e87-130i-265-km/)
- [Autokarma — Renault Clio II RS 182 KM](https://autokarma.pl/renault-clio-ii-2-0-16v-rs-182-km/)
- [CarChecker — Suzuki Swift Sport 1.6 Mk3](https://www.carchecker.pro/reports/suzuki_swift_mk3_sport_1.6.html)
- [CarChecker — Alfa Romeo Brera 2.2 JTS](https://www.carchecker.pro/reports/alfa_romeo_brera_939_2.2_jts.html)
- [Wybór Kierowców — używana Mazda MX-5 NC](https://www.wyborkierowcow.pl/uzywana-mazda-mx-5-nc-2005-2015-opinie-dane-techniczne-typowe-usterki/)
- [Wybór Kierowców — używana Toyota GT86](https://www.wyborkierowcow.pl/uzywana-toyota-gt86-2012-2020-opinie-dane-techniczne-typowe-usterki/)
- [Wybór Kierowców — używane Audi TT 8J](https://www.wyborkierowcow.pl/uzywane-audi-tt-8j-2006-2014-opinie-dane-techniczne-typowe-usterki/)
- [Wybór Kierowców — używane BMW E46](https://www.wyborkierowcow.pl/uzywane-bmw-serii-3-e46-1998-2007-opinie-dane-techniczne-typowe-usterki/)

### Oceny użytkowników

- [AutoCentrum — Mazda MX-5 III](https://www.autocentrum.pl/oceny/mazda/mx-5/iii/)
- [AutoCentrum — Ford Fiesta VI ST 150 KM](https://www.autocentrum.pl/oceny/ford/fiesta/vi/silnik-benzynowy-2.0-i-16v-st-150km-2004-2008/)
- [AutoCentrum — Audi TT 8N](https://www.autocentrum.pl/oceny/audi/tt/8n/oceny/)
- [AutoCentrum — Subaru Impreza WRX 218 KM](https://www.autocentrum.pl/oceny/subaru/impreza/ii/sedan/silnik-benzynowy-2.0-i-16v-wrx-218km-2000-2002/)
- [AutoCentrum — Seat Leon II 2.0 TFSI FR 200 KM](https://www.autocentrum.pl/oceny/seat/leon/ii/silnik-benzynowy-2.0-tfsi-fr-200km-2006-2010/)
- [AutoCentrum — Peugeot 208 GTI](https://www.autocentrum.pl/oceny/peugeot/208/i/gti/)

---

## 10. Ograniczenia

- **Snapshot, nie wycena.** Ceny w tabelach to ceny ofertowe z 2026-11-27. Mogą się zmienić
  w ciągu godzin, a część aut może zniknąć.
- **Próbka, nie cały rynek.** Statystyki liczone są z ograniczonej liczby ogłoszeń. Mediana
  z 10 ofert nie jest medianą rynku.
- **Flagi sprzedawcy.** `Uszkodzony`, `Bezwypadkowy` i `Importowany` to deklaracje z ogłoszenia,
  a nie wynik niezależnej weryfikacji.
- **Brak oględzin.** Żaden egzemplarz nie został obejrzany ani sprawdzony VIN-em. Rekomendacja
  oznacza „warty oględzin”, nie „pewny zakup”.
- **Narzędzie wyszukiwania.** Filtr modelu nie obsłużył wiarygodnie 350Z/370Z, S2000 i Mazdy 3 MPS.
  Te modele są opisane jakościowo, bez pełnych statystyk.
- **Opinie są subiektywne.** Wpisy na forach dotyczą często pojedynczych egzemplarzy i nie
  zastępują przeglądu przedzakupowego.
- **Koszty orientacyjne.** Spalanie, części i ubezpieczenie zależą od regionu, warsztatu,
  historii kierowcy i stylu jazdy.
