# Co kupić za 5–10 tys. zł — przegląd opinii z polskich forów

Ten dokument zbiera **opinie właścicieli i forumowiczów** o małych samochodach dostępnych
w budżecie 5–10 tys. zł. Nie jest listą konkretnych ofert — od tego jest
[`RECOMMENDATIONS.md`](./RECOMMENDATIONS.md). Jest natomiast próbą odpowiedzi na pytanie:
*które modele i wersje silnikowe mają sens w tym budżecie, a czego unikać.*

- **Data przeglądu:** 2026-11-27.
- **Budżet:** 5 000–10 000 zł za samochód, bez kosztów pierwszego serwisu.
- **Zakres:** głównie hatchbacki segmentu A/B (miejskie), dodatkowo kompakty (segment C),
  jeśli mieszczą się w budżecie.
- **Charakter danych:** snapshot. Ceny, dostępność i opinie zmieniają się; forumowe wpisy
  są subiektywne i dotyczą często pojedynczych egzemplarzy.

---

## 1. Wnioski w skrócie

1. **W tym budżecie stan egzemplarza wygrywa z modelem.** Forumowicze powtarzają to
   niemal jednogłośnie: lepiej kupić prostsze auto bez rdzy niż „lepszy” model
   z gnijącymi progami i niewiadomą historią.
2. **Blacharka jest droższa od mechaniki.** Korozja progów, podłużnic, podłogi i kielichów
   to najczęstszy powód odrzucenia auta. Mechanika w popularnych modelach jest tania,
   blacharstwo — nie.
3. **Zostaw 1 500–2 000 zł na pakiet startowy:** olej i filtry, płyn hamulcowy, klocki,
   opony, ewentualnie pasek/łańcuch, akumulator. Auto za 9 500 zł bez tej rezerwy często
   okazuje się droższe niż egzemplarz za 8 000 zł po serwisie.
4. **Wolnossąca benzyna + LPG lub bez gazu.** Proste silniki 1.2–1.6 są tanie w naprawach
   i dobrze znoszą gaz. Wysilone diesle z tego okresu (turbosprężarka, wtryskiwacze,
   dwumas, DPF) przy przebiegach 200 tys.+ to loteria.
5. **Automaty w tym przedziale wiekowym to ryzyko.** Zautomatyzowane sprzęgła (Toyota MMT),
   DSG i PowerShift mają drogie naprawy. Jeśli automat — tylko klasyczny hydrokinetyk
   i po jeździe próbnej.
6. **Najbezpieczniejsze kierunki:** Toyota Yaris II 1.3, Honda Jazz 1.2/1.4,
   Fiat Panda II 1.2, Suzuki Swift 1.3, Hyundai Getz 1.3, Kia Picanto 1.1.
7. **Największe pułapki:** Mazda 2 (rdza), wczesne 1.2/1.4 TSI, 1.6 FSI, Corsa/207/Astra
   z zaniedbaną elektryką, „okazje” z cofniętym licznikiem i auta po szkodach strukturalnych.

---

## 2. Kontekst rynkowy — snapshot Otomoto

Dane pobrane przez lokalny serwer MCP (`get_listing_stats`) w dniu **2026-11-27**,
w dwóch oknach: **21:47–21:48 UTC** (kompakty) i **21:51–21:53 UTC** (segment B).

Filtry: `priceMin=5000`, `priceMax=10000`, `condition=used`, `bodyType=hatchback`.
Serwer mapuje `hatchback` na źródłowy filtr Otomoto `filter_enum_body_type=compact`,
czyli szeroką kategorię „kompakt/hatchback” — nie da się z tego wyciągnąć wyłącznie
trzydrzwiowych miejskich hatchbacków.

> **Ważne:** statystyki liczone są z **obserwowanej próbki** ofert, a nie z całego rynku.
> Przy próbce 100 z 119 ofert (Corsa) mediana może się różnić między zapytaniami.
> Traktuj liczby jako rząd wielkości, nie jako wycenę konkretnego auta.

### Segment B — miejskie hatchbacki

| Model               | Ofert | Mediana ceny | Mediana przebiegu | Uwaga                                      |
| ------------------- | ----: | -----------: | ----------------: | ------------------------------------------ |
| Toyota Yaris        |    55 |     7 700 zł |        222 849 km | drogi w zakupie, mocna reputacja            |
| Honda Jazz          |    13 |     6 600 zł |        210 030 km | mało ofert, korozja to główny filtr        |
| Suzuki Swift        |    29 |     8 000 zł |        205 000 km | droższy, dobra mechanika                   |
| Fiat Panda          |    15 |     6 030 zł |        142 700 km | najtaniej, najniższe przebiegi             |
| Skoda Fabia         |    75 |     7 900 zł |        192 128 km | dużo ofert, najwięcej części               |
| Ford Fiesta         |    84 |     7 999 zł |        203 791 km | dużo ofert, tanie części                   |
| Opel Corsa          |   119 |     7 800 zł |        190 449 km | największa podaż                           |
| Renault Clio        |    45 |     7 400 zł |        198 000 km | 1.2 tylko do miasta                        |
| Nissan Micra        |    21 |     7 000 zł |        175 000 km | niska mediana przebiegu                    |
| Mazda 2             |    26 |     7 750 zł |        197 895 km | korozja — sprawdzać przede wszystkim       |
| Hyundai Getz        |     6 |     7 150 zł |        127 000 km | mała podaż, dobra opinia                   |
| Kia Picanto         |     0 |            — |                 — | pusty wynik w tym filtrze                  |
| Volkswagen Polo     |    51 |     7 700 zł |        190 326 km | dużo 1.2 3-cyl.                            |
| Peugeot 207         |    28 |     7 900 zł |        195 218 km | komfort, ale elektryka i drobne usterki    |
| Fiat Punto          |    25 |     7 900 zł |        200 000 km | tanie części, zmienna jakość egzemplarzy   |
| Seat Ibiza          |    49 |     8 500 zł |        220 834 km | najdroższa mediana w zestawieniu           |

Puste pole przy Kia Picanto **nie oznacza braku aut na rynku** — oznacza jedynie, że
w tym konkretnym filtrze (budżet + `compact`) w momencie zapytania nie było ofert.
Przy węższym lub innym filtrze nadwozia wynik może być inny.

### Kompakty (segment C) w tym samym budżecie

| Model            | Ofert | Mediana ceny | Mediana przebiegu |
| ---------------- | ----: | -----------: | ----------------: |
| Ford Focus       |   124 |     8 550 zł |        198 627 km |
| Opel Astra       |   158 |     8 400 zł |        180 144 km |
| Volkswagen Golf  |   166 |     7 900 zł |        195 412 km |
| Toyota Corolla   |    30 |     6 900 zł |        223 120 km |
| Honda Civic      |    54 |     7 440 zł |        271 500 km |
| Renault Megane   |    32 |     7 500 zł |        233 714 km |
| Skoda Octavia    |    23 |     8 400 zł |        248 709 km |
| SEAT Leon        |    68 |     8 000 zł |        259 000 km |
| Peugeot 307      |     8 |     7 500 zł |        212 132 km |

Kompakt za 8 tys. zł to zwykle auto z przebiegiem ok. 200 tys. km i większym ryzykiem
korozji oraz zawieszenia niż miejski hatchback. Ma za to więcej miejsca i lepszy komfort
na trasie.

---

## 3. Oceny właścicieli — dane liczbowe

Uzupełnienie forumowych opinii: oceny z serwisu **AutoCentrum** (dostęp 2026-11-27).
To dane deklaratywne, od osób, które zdecydowały się ocenić własne auto — próbka jest
samoselekcją, ale przy dużej liczbie ocen daje użyteczny sygnał.

| Wersja                     |  Oceny | Średnia | Kupiłoby ponownie |
| -------------------------- | -----: | ------: | ----------------: |
| Honda Jazz II 1.4 83 KM    |    135 |    4,43 |               87% |
| Kia Picanto I 1.1 65 KM    |     37 |    4,35 |               94% |
| Nissan Micra III 1.2 80 KM |     11 |    4,36 |               91% |
| Hyundai Getz 1.3 82 KM     |    219 |    4,32 |               84% |
| Renault Clio III 1.2 75 KM |     22 |    4,32 |               86% |
| Suzuki Swift IV 1.3 92 KM  |    154 |    4,29 |               74% |
| Peugeot 207 1.4 16V 88 KM  |     81 |    4,25 |               80% |
| Fiat Panda II 1.2 60 KM    |      5 |    4,20 |              100% |
| VW Polo IV 1.4 16V 75 KM   |    143 |    3,97 |               76% |
| Opel Corsa D 1.4 90 KM     |     46 |    3,96 |               71% |
| Skoda Fabia I (całość)     |  1 445 |    3,94 |               66% |
| Toyota Yaris II 1.3 86 KM  |    127 |    3,82 |               66% |

Oceny całych generacji (wszystkie wersje i nadwozia):

| Generacja      | Oceny | Średnia | Kupiłoby ponownie |
| -------------- | ----: | ------: | ----------------: |
| Honda Civic VII |   719 |    4,27 |               81% |
| Ford Focus II   | 1 197 |    4,16 |               82% |
| Opel Astra H    | 1 016 |    4,13 |               80% |
| VW Golf IV      | 1 463 |    4,04 |               76% |

**Jak to czytać:** Yaris II ma średnią 3,82 i tylko 66% „kupiłoby ponownie”, a mimo to
jest jednym z najczęściej polecanych modeli w budżecie. Powód: ocena obejmuje też
wyciszenie, komfort i koszty części, a nie tylko trwałość mechaniki. Właściciele chwalą
silnik i korozję, narzekają na przeniesienie napędu, elektrykę, ceny części i komfort
na trasie. Silnik i skrzynia to dwa różne pytania.

---

## 4. Segment B — modele po kolei

### 4.1. Toyota Yaris II (2005–2011), 1.3 VVT-i 86 KM — **główny kandydat**

**Co mówią fora.** Yaris II jest stawiany jako wzorzec prostego, taniej eksploatacji auta
miejskiego. W wątku porównawczym do 10 tys. zł użytkownicy ostrzegają jednak, że egzemplarz
z ogłoszenia za równe 10 tys. zł bywa mocno zużyty — „okazja” w tym przedziale cenowym
często oznacza auto po przejściach ([ForumSamochodowe](https://www.forumsamochodowe.pl/yaris-jazz-ignis-mazda-2-forfour-auto-do-10-tys-vt107383.htm)).

**Mocne strony.** Łańcuch rozrządu, prosty silnik, dostępne części, dobra widoczność
i zwrotność. Wersja 1.3 ma wystarczającą dynamikę w mieście.

**Na co uważać.**

- Rdza: progi, tylne nadkola, klapa bagażnika, mocowania zawieszenia.
- Łańcuch i koła faz — nasłuchiwać grzechotania na zimnym silniku; sprawdzić historię oleju.
- Skrzynia biegów i przeniesienie napędu — to najczęściej krytykowany obszar w ocenach.
- Elektryka i zamki, zużycie wnętrza, słabe lakierowanie.
- Na trasie 86 KM i krótka skrzynia oznaczają hałas i wysokie obroty — to auto miejskie.

**Budżet.** Yaris trzyma cenę, więc w 5–10 tys. zł wybór jest ograniczony. Często lepiej
kupić zadbanego Yarisa I 1.0/1.3 niż zmęczonego Yarisa II.

---

### 4.2. Honda Jazz II (2002–2008), 1.2/1.4 — **najlepsza ocena właścicieli**

**Co mówią fora.** Jazz jest chwalony za praktyczność, oszczędność i kulturę pracy silnika.
W wątku o bezproblemowym aucie klasy B pojawia się jednak jednoznaczne ostrzeżenie:
„jazz 1.2–1.4, funkcjonalny, powinien być bezawaryjny, niestety trzeba znaleźć bez rudej,
większość niestety ma” ([Autokącik](https://forum.autokacik.pl/topic/404202-bezproblemowa-b-klasa/)).

**Dane właścicieli.** 135 ocen, średnia 4,43, 87% kupiłoby ponownie — najlepszy wynik
w całym zestawieniu. Najwyżej oceniane: silnik, zawieszenie, przeniesienie napędu.

**Na co uważać.**

- **Korozja to główny filtr zakupowy.** Progi, podłoga, tylne zawieszenie, okolice
  mocowania amortyzatorów. Bez oględzin na podnośniku nie ma sensu jechać dalej.
- Maglownica i przekładnia kierownicza, hałas zawieszenia.
- Sprzęgło i skrzynia — jazda próbna obowiązkowa.
- Mała podaż: 13 ofert w snapshocie, mediana 6 600 zł, ale mediana przebiegu 210 tys. km.

**Budżet.** Jazz bywa tańszy od Yarisa, bo rdza odstrasza kupujących. To okazja dla kogoś,
kto jest gotów zapłacić za oględziny blacharskie.

---

### 4.3. Fiat Panda II (2003–2012), 1.2 8V — **najtańszy sensowny wybór**

**Co mówią fora.** Na FiatKlubPolska właściciele zgodnie wybierają **1.2 zamiast 1.1**:
mniej pali i jest wyraźnie żwawszy. Przy regularnym serwisie silnik potrafi przejechać
350–400 tys. km ([FiatKlubPolska](https://fiatklubpolska.pl/panda-442/zakup-pandy-ii-silnik-1-1-vs-1-2-a-36659/)).

**Na co uważać.**

- Progi i podłoga — rdza to typowa przypadłość Pand.
- Luz zaworowy co ok. 40 tys. km, szczególnie przy LPG. Zaniedbany luz = wypalone gniazda.
- Olej w skrzyni co ok. 80 tys. km; sprawdzić, czy biegi nie chrupią.
- Zawieszenie i sprzęgło przy przebiegach 200 tys.+.
- Auto jest głośne i ubogie — to nie wada, to cecha konstrukcyjna.

**Dane właścicieli.** Tylko 5 ocen wersji 1.2 (4,20; 100% kupiłoby ponownie) — zbyt mało,
by wyciągać wnioski statystyczne, ale kierunek zgadza się z forum.

**Budżet.** Najniższa mediana ceny (6 030 zł) i najniższa mediana przebiegu (142 700 km)
w segmencie B. Najwięcej zostaje na pakiet startowy.

---

### 4.4. Suzuki Swift IV (2004–2010), 1.3 92 KM — **mechanicznie mocny, komfortowo słabszy**

**Co mówią fora.** Swift jest chwalony za trwałą mechanikę, ale krytykowany za wnętrze
i komfort: „mechanicznie mocny, ale wyeksploatowane wnętrze” to powtarzający się motyw
w porównaniu do 10 tys. zł ([ForumSamochodowe](https://www.forumsamochodowe.pl/yaris-jazz-ignis-mazda-2-forfour-auto-do-10-tys-vt107383.htm)).
Właściciele 1.3 zwracają uwagę, że silnik lubi obroty, w mieście potrafi spalić ok. 8 l/100 km,
a zawieszenie jest mniej stabilne przy wyższych prędkościach
([Autokącik](https://forum.autokacik.pl/topic/163885-suzuki-swift-13-92km-opinie-potrzebne/)).

**Dane właścicieli.** 154 oceny, 4,29, 74% kupiłoby ponownie. Najwyżej oceniane:
układ jezdny i karoseria; najniżej — koszty utrzymania i wyciszenie.

**Na co uważać.** Rdza nadkoli i progów, zużyte wnętrze, hałas, zawieszenie.
Silnik jest prosty i tani w naprawach.

---

### 4.5. Skoda Fabia I (1999–2007), 1.4 16V 75 KM — **najlepsza dostępność części**

**Co mówią dane.** 1 445 ocen całej generacji, średnia 3,94, 66% kupiłoby ponownie.
Najwyżej oceniana jest skrzynia biegów (4,22), najniżej **karoseria (3,59)** — to
bezpośredni sygnał, że rdza jest słabym punktem.

**Co mówią fora.** Fabia jest najczęściej wskazywana jako „auto, do którego wszystko jest”:
tanie części, prosta konstrukcja, dużo egzemplarzy. W dyskusjach o budżecie 5–10 tys. zł
pojawia się w każdym zestawieniu segmentu B.

**Na co uważać.**

- Progi, błotniki, klapa bagażnika, podłoga — obowiązkowe oględziny blacharskie.
- 1.4 16V: cewki zapłonowe, pasek rozrządu i pompa wody, wycieki oleju.
- 1.2 HTP (3 cylindry) jest prosty, ale słaby i głośny — do miasta wystarczy, na trasę nie.
- Zawieszenie przednie i sprzęgło przy 200 tys. km.

**Budżet.** 75 ofert i mediana 7 900 zł — największa podaż razem z Fiestą i Corsą.

---

### 4.6. Ford Fiesta MK6 (2002–2008), 1.3/1.4 — **tanie i bezproblemowe**

**Co mówią fora.** W wątku o pierwszym aucie do 10–30 tys. zł Fiesta MK6 1.3 jest
określona jako „totalnie bezproblemowe” auto: łańcuch rozrządu, spalanie ok. 5 l/100 km,
tanie części ([ForumSamochodowe](https://www.forumsamochodowe.pl/pierwsze-auto-do-10-20-30-tys-pogubilem-sie-przez-opinie-znajomych-vt131667.htm)).

**Na co uważać.**

- Rdza progów, tylnych nadkoli i klapy — typowe dla egzemplarzy po 15 latach.
- 1.3 (Duratec 8V) jest prosty i tani; 1.4 16V żwawszy, ale droższy w serwisie.
- Zawieszenie, sprzęgło, elektryka szyb i centralnego zamka.
- Sprawdzić, czy „łańcuch” nie jest tylko hasłem z ogłoszenia — nasłuchać na zimno.

**Budżet.** 84 oferty, mediana 7 999 zł. Jedna z najlepszych relacji ceny do kosztów
utrzymania w zestawieniu.

---

### 4.7. Opel Corsa C/D (2000–2010), 1.2/1.4 — **duża podaż, zmienna jakość**

**Co mówią fora.** Corsa C za ok. 6 tys. zł jest uznawana za sensowną, o ile nie oczekuje
się ideału: „rdza w 20-letnim aucie jest normalna” ([ForumSamochodowe](https://www.forumsamochodowe.pl/corsa-c-wystarczy-mi-takie-auto-opinie-mankamenty-vt106196.htm)).

**Dane właścicieli.** Corsa D 1.4 90 KM: 46 ocen, 3,96, 71% kupiłoby ponownie —
najniższy wynik w segmencie B obok Fabii I. Najlepiej oceniany układ jezdny (4,37),
najsłabiej karoseria (4,00).

**Na co uważać.**

- Rdza: progi, nadkola, klapa, podłoga — szczególnie Corsa C.
- Elektryka: czujniki, wiązki, moduły, centralny zamek.
- Silniki 1.2/1.4 są proste, ale wrażliwe na zaniedbane wymiany oleju.
- Zawieszenie i sprzęgło.
- Unikać egzemplarzy po nauce jazdy — zużyte sprzęgło, skrzynia i zawieszenie.

**Budżet.** 119 ofert — największa podaż, mediana 7 800 zł. Łatwo o dobrą sztukę,
ale też o minę.

---

### 4.8. Renault Clio III (2005–2012), 1.2 16V / 1.6 16V — **1.2 tylko do miasta**

**Co mówią fora.** Właściciele Clio III 1.2 16V 75 KM chwalą je w mieście, ale na trasie
narzekają na brak mocy i hałas. **1.6 16V** jest wskazywany jako sprawdzona, trwalsza
wersja ([KlubClio](https://klubclio.pl/viewtopic.php?t=12181)).

**Dane właścicieli.** 1.2 75 KM: 22 oceny, 4,32, 86% kupiłoby ponownie. Silnik oceniany
najwyżej (4,55), skrzynia najniżej (3,95).

**Na co uważać.**

- Elektryka i elektronika: czujniki, moduł komfortu, centralny zamek.
- Zawieszenie przednie, sprzęgło, cieknące uszczelniacze.
- Rdza progów i tylnej klapy — mniej niż w Corsie, ale sprawdzać.
- Przy 1.2 nie planować częstych tras z pełnym obciążeniem.

**Budżet.** 45 ofert, mediana 7 400 zł.

---

### 4.9. Nissan Micra K12 (2003–2010), 1.2 80 KM — **„auto niezniszczalne”**

**Co mówią fora.** Na Autokąciku Micra K12 jest nazywana „autem niezniszczalnym”:
łańcuch, egzemplarze po 250 tys. km na LPG, tani swap silnika (ok. 1 400 zł)
([Autokącik](https://forum.autokacik.pl/topic/312639-nissan-micra-k12-12-80km/)).

**Na co uważać.**

- Elektryczne wspomaganie kierownicy i rozrusznik w wersjach przed liftingiem.
- Unikać aut po szkole jazdy — zużyte sprzęgło, skrzynia, zawieszenie.
- Rdza nadkoli i progów, choć mniejsza niż w Mazdzie 2.
- Zawieszenie i hałas wnętrza.

**Dane właścicieli.** 11 ocen, 4,36, 91% kupiłoby ponownie — mała próbka, ale bardzo dobra.

**Budżet.** 21 ofert, mediana 7 000 zł, mediana przebiegu 175 tys. km.

---

### 4.10. Hyundai Getz (2002–2008), 1.3 82 KM — **najwyższa ocena niezawodności**

**Co mówią dane.** 219 ocen, 4,32, 84% kupiłoby ponownie. Bezawaryjność przy poważnych
usterkach: **4,62** — jeden z najwyższych wyników w zestawieniu. Silnik 1.3 pochodzi
z licencji Mitsubishi i jest chwalony za prostotę i kulturę pracy.

**Na co uważać.**

- Rdza progów i nadkoli — auto tanie, więc egzemplarze bywają zaniedbane.
- Zawieszenie i sprzęgło.
- Elektryka: szyby, centralny zamek, czujniki.
- Części dostępne, ale droższe niż do Fabii czy Corsy.

**Budżet.** Tylko 6 ofert w snapshocie (mediana 7 150 zł, przebieg 127 tys. km) —
dobra sztuka może wymagać cierpliwości.

---

### 4.11. Kia Picanto I (2004–2010), 1.1 65 KM — **mały, tani, zaskakująco trwały**

**Co mówią fora.** Właściciele chwalą bezawaryjność: egzemplarze po 143 tys. km bez
poważnych napraw. Wady: twarde zawieszenie, rdza na klapie bagażnika, utrudniona wymiana
żarówek H4 ([Autokącik](https://forum.autokacik.pl/topic/337745-kia-picanto-i-11-jakie%C5%9B-opinie/)).

**Dane właścicieli.** 37 ocen, 4,35, 94% kupiłoby ponownie — najwyższy odsetek w zestawieniu.

**Na co uważać.** Rdza klapy i progów, zawieszenie, sprzęgło, elektryka.
Silnik 1.1 jest wystarczający do miasta, na trasę słaby.

**Budżet.** W snapshocie 0 ofert w filtrze `compact` — rynek jest bardzo wąski.
Nie zakładaj, że „nie ma ich wcale”; sprawdź szerszy filtr nadwozia.

---

### 4.12. Mazda 2 I (2003–2007), 1.3/1.4 — **dobra mechanika, ale rdza**

**Co mówią fora.** Mazda 2 jest wielokrotnie odradzana ze względu na korozję — dotyczy to
całej rodziny Mazd z tego okresu. W wątku porównawczym do 10 tys. zł rdza jest głównym
zarzutem ([ForumSamochodowe](https://www.forumsamochodowe.pl/yaris-jazz-ignis-mazda-2-forfour-auto-do-10-tys-vt107383.htm),
[Autokącik](https://forum.autokacik.pl/topic/364088-mazda-2-pierwszej-generacji/)).

**Na co uważać.** Progi, podłoga, nadkola, mocowania zawieszenia, klapa. Bez oględzin
blacharskich lepiej odpuścić.

**Budżet.** 26 ofert, mediana 7 750 zł. Mechanicznie sensowna, blacharsko ryzykowna.

---

### 4.13. Volkswagen Polo 9N (2001–2009), 1.4 16V — **solidny, ale uważaj na 1.2**

**Co mówią fora.** Polo/ibiza w budżecie 5–10 tys. zł to często wersje z silnikiem
**1.2 3-cylindrowym**, który „dobrze nie wróży” — tak oceniają to forumowicze szukający
bezproblemowego auta klasy B ([Autokącik](https://forum.autokacik.pl/topic/404202-bezproblemowa-b-klasa/)).
Lepszym wyborem jest 1.4 16V.

**Dane właścicieli.** Polo IV 1.4 16V 75 KM: 143 oceny, 3,97, 76% kupiłoby ponownie.
Silnik 4,21, układ jezdny 4,22, karoseria 3,60.

**Na co uważać.** Rdza progów i klapy, cewki, przepływomierz, zawieszenie, sprzęgło.
1.2 3-cyl. — tylko świadomie, do miasta.

**Budżet.** 51 ofert, mediana 7 700 zł.

---

### 4.14. Peugeot 207 (2006–2012), 1.4 16V 88 KM — **komfortowy, ale elektryka**

**Co mówią dane.** 81 ocen, 4,25, 80% kupiłoby ponownie. Najwyżej oceniane: prowadzenie
(4,27), komfort i wyciszenie; **najniżej karoseria (3,00)**.

**Na co uważać.**

- Elektryka i elektronika: czujniki, silniczki, moduły, klimatyzacja.
- Silnik 1.4 16V: rozrząd, cewki, wycieki; przy LPG — regulacja i jakość instalacji.
- Rdza progów i klapy, zawieszenie przednie.
- Unikać wersji z automatyczną skrzynią i silników 1.6 THP (drogie w naprawach).

**Budżet.** 28 ofert, mediana 7 900 zł. Auto daje więcej komfortu niż japońskie maluchy,
ale wymaga uważnej kontroli elektroniki.

---

### 4.15. Fiat Grande Punto (2005–2012), 1.4 8V — **tanie, ale nierówne**

**Co mówią fora.** Grande Punto pojawia się na liście sensownych aut segmentu B obok
Fiesty, Corsy, Ibizy, Polo i Fabii — jako auto tanie i proste
([ForumSamochodowe](https://www.forumsamochodowe.pl/pierwsze-auto-do-10-20-30-tys-pogubilem-sie-przez-opinie-znajomych-vt131667.htm)).

**Na co uważać.**

- Elektryka: wspomaganie kierownicy, czujniki, licznik, centralny zamek.
- Zawieszenie przednie i sprzęgło.
- Rdza podłogi i progów, szczególnie w egzemplarzach z południa Europy.
- Silnik 1.4 8V jest prosty i tani; 1.4 T-Jet — tylko po dokładnym sprawdzeniu turbo.

**Budżet.** 25 ofert, mediana 7 900 zł, mediana przebiegu 200 tys. km. Duża zmienność
jakości — oględziny obowiązkowe.

---

## 5. Kompakty — jeśli potrzebujesz więcej miejsca

W budżecie 5–10 tys. zł da się kupić kompakt, ale zwykle z przebiegiem ok. 200 tys. km.
To sensowne, jeśli samochód ma jeździć w trasie, a nie tylko po mieście.

### Ford Focus II (2004–2011), 1.6 16V — **najlepszy kompromis**

- Forumowicze chwalą 1.6 i 2.0 za prostą konstrukcję, tanie części i brak dużych
  problemów technologicznych ([ForumSamochodowe](https://www.forumsamochodowe.pl/pierwsze-auto-do-10-20-30-tys-pogubilem-sie-przez-opinie-znajomych-vt131667.htm)).
- 1 197 ocen generacji: 4,16, 82% kupiłoby ponownie.
- Uwaga: zawieszenie, sprzęgło, elektryka, rdza progów i klapy.
- 124 oferty, mediana 8 550 zł.

### Opel Astra H (2004–2010), 1.6 16V — **dużo aut, średnia reputacja**

- 1 016 ocen generacji: 4,13, 80% kupiłoby ponownie.
- Uwaga: elektryka, zawieszenie, korozja nadkoli, skrzynia M32 (łożyska) w niektórych
  wersjach.
- 158 ofert — największa podaż wśród kompaktów, mediana 8 400 zł.

### Volkswagen Golf IV (1997–2004), 1.6 MPI — **prosty, ale wiekowy**

- 1 463 oceny generacji: 4,04, 76% kupiłoby ponownie.
- 1.6 MPI jest ceniony za łatwą obsługę i dostępność części
  ([ForumSamochodowe](https://www.forumsamochodowe.pl/vw-golf-plus-1-4-75-80km-vt103914.htm)).
- Uwaga: rdza progów, klapy i błotników, zawieszenie, elektryka.
- 166 ofert, mediana 7 900 zł.

### Toyota Corolla E12 (2002–2007), 1.4 VVT-i — **trwała, ale droższa**

- W wątkach o aucie do 10 tys. zł Corolla jest wskazywana jako konstrukcja prosta
  i nadająca się do gazu, ale znalezienie zadbanego egzemplarza w dobrych pieniądzach
  jest trudne ([Autokącik](https://forum.autokacik.pl/topic/408125-jaki-samoch%C3%B3d-wybra%C4%87-w-przedziale-6-10-tys-nadaj%C4%85cy-si%C4%99-do-za%C5%82o%C5%BCenia-gazu/)).
  Wątek dotyczy głównie starszej Corolli E11; E12 to kolejna generacja o podobnej reputacji,
  ale z wyższą ceną i większym przebiegiem.
- Uwaga: zużycie oleju w niektórych 1.4/1.6 VVT-i, łańcuch, korozja, zawieszenie.
- 30 ofert, mediana 6 900 zł, ale mediana przebiegu 223 tys. km.

### Honda Civic VII (2001–2005), 1.4/1.6 — **dobra opinia, wysokie przebiegi**

- 719 ocen generacji: 4,27, 81% kupiłoby ponownie.
- 1.4 jest wystarczający do miasta, ale na trasie słabszy; 1.6 żwawszy.
- Uwaga: zawieszenie, sprzęgło, korozja, elektryka.
- 54 oferty, mediana 7 440 zł, **mediana przebiegu 271 500 km** — najwyższa w zestawieniu.

### Renault Megane II i Skoda Octavia I

- Megane II 1.6 16V: 32 oferty, mediana 7 500 zł, przebieg 234 tys. km. Uwaga na
  elektrykę, kartę dostępu, zawieszenie i korozję.
- Octavia I 1.6: 23 oferty, mediana 8 400 zł, przebieg 249 tys. km. Prosta mechanika,
  ale egzemplarze często mocno zużyte.

---

## 6. Czego unikać w budżecie 5–10 tys. zł

| Kategoria                     | Dlaczego                                                                 |
| ----------------------------- | ------------------------------------------------------------------------ |
| Wczesne 1.2/1.4 TSI          | rozrząd, pierścienie, kosztowne naprawy; w tym budżecie zwykle po przejściach |
| 1.6 FSI (VW)                 | wtrysk bezpośredni, nagar, drogie wtryskiwacze                           |
| Toyota MMT / DSG / PowerShift | drogie sprzęgła i mechatronika; jazda próbna obowiązkowa                 |
| Diesel 1.4–2.0 z DPF         | turbina, wtryskiwacze, dwumas, DPF — jedna naprawa bywa równa znacznej części ceny auta |
| Auta po szkodach strukturalnych | geometria, poduszki, wartości; ryzyko bezpieczeństwa                   |
| „Okazje” z cofniętym licznikiem | zużycie niedopasowane do przebiegu; sprawdzać historię i VIN            |
| Rdza na progach/podłużnicach | naprawa blacharska często przewyższa wartość auta                        |
| LPG bez dokumentacji         | nieznana instalacja, brak regulacji, ryzyko wypalenia gniazd             |

---

## 7. Lista kontrolna przed zakupem

### Blacharka (najważniejsze)

- Progi od spodu, podłużnice, podłoga, kielichy amortyzatorów, mocowania zawieszenia.
- Tylne nadkola i klapa bagażnika (Panda, Picanto, Mazda 2, Fabia, Corsa).
- Progi i błotniki (Fabia, Polo, Fiesta, 207).
- Oględziny na podnośniku lub kanale — bez tego nie kupuj.

### Mechanika

- Silnik na zimno: grzechotanie łańcucha, stukanie, dym, wycieki.
- Olej: poziom, kolor, zapach paliwa; historia wymian.
- Skrzynia: biegi wchodzą bez chrupania, sprzęgło nie ślizga się.
- Zawieszenie: stuki, luzy, geometria.
- Hamulce: tarcze, klocki, przewody, płyn.
- Elektryka: szyby, zamki, klimatyzacja, wspomaganie, wszystkie kontrolki.

### Dokumenty i historia

- VIN zgodny z nadwoziem i dokumentami; sprawdzić historię szkód i przebiegu.
- Książka serwisowa lub faktury — brak dokumentacji to nie wyrok, ale ryzyko.
- Liczba właścicieli, kraj pochodzenia, ostatni przegląd.
- Przy LPG: homologacja zbiornika, dokumentacja instalacji, regulacja.

### Budżet startowy (kwoty orientacyjne)

- Olej + filtry: 150–300 zł.
- Płyn hamulcowy, klocki, ewentualnie tarcze: 300–800 zł.
- Opony: 600–1 200 zł.
- Pasek/łańcuch i pompa wody (jeśli potrzebne): 400–1 200 zł.
- Rezerwa celowa: **1 500–2 000 zł**.

### Inspekcja przed zakupem

- Forumowicze polecają inspekcję w ASO lub specjalistycznym warsztacie:
  **350–550 zł** ([ForumSamochodowe](https://www.forumsamochodowe.pl/yaris-jazz-ignis-mazda-2-forfour-auto-do-10-tys-vt107383.htm)).
- To zwykle najlepiej wydane pieniądze w całym procesie — szczególnie przy Yarisie,
  Jazzie, Mazdzie 2 i każdym egzemplarzu z podejrzaną blacharką.

---

## 8. Jak szukać w Otomoto

Praktyczny zestaw filtrów dla tego budżetu:

```
priceMin = 5000
priceMax = 10000
condition = used
bodyType = hatchback   # mapowane na filter_enum_body_type=compact
```

- **Sortuj po cenie rosnąco**, ale nie kupuj najtańszego egzemplarza „na ślepo” —
  w tym budżecie najtańsze auta to często te, które wymagają 3–4 tys. zł wkładu.
- **Czytaj opis pod kątem sygnałów:** „do drobnych poprawek”, „blacharka do zrobienia”,
  „uszkodzony licznik”, „bez dokumentacji”, „auto sprowadzone, nieopłacone”.
- **Sprawdź zdjęcia:** progi, nadkola, podłoga, wnętrze, kierownica, pedały, licznik.
- **Porównaj przebieg z rocznikiem:** 15-letnie auto z 120 tys. km wymaga weryfikacji
  historii; 250 tys. km nie jest samo w sobie złe, jeśli auto było serwisowane.
- **Sprzedawca prywatny vs firma:** obie opcje są w porządku, ale firma powinna dać
  fakturę i jasną historię. Unikaj „komisów” bez danych firmy.
- **Zawsze jedź na oględziny z kimś, kto zna się na blacharce** albo od razu do warsztatu.

---

## 9. Ograniczenia tego przeglądu

1. **To nie jest ranking niezawodności.** Opinie forumowe są subiektywne, dotyczą
   pojedynczych egzemplarzy i często mieszają model z konkretnym autem.
2. **Próbki są małe i nierówne.** AutoCentrum: od 5 ocen (Panda 1.2) do 1 445 (Fabia I).
   Otomoto: od 0 (Picanto) do 119 ofert (Corsa).
3. **Dane rynkowe to snapshot.** Ceny i dostępność zmieniają się codziennie; mediana
   przebiegu zależy od próbki i filtrów.
4. **Nie każdy model ma dobrą reprezentację forumową.** Dla Fabii I, Polo 9N, 207 i
   Grande Punto opieram się głównie na ocenach właścicieli i danych rynkowych, a nie na
   długich wątkach tematycznych.
5. **Brak weryfikacji konkretnych ofert.** Ten dokument nie sprawdza VIN, historii szkód
   ani stanu egzemplarzy. To robi się dopiero przy konkretnym aucie.
6. **Opinie o niezawodności nie są gwarancją.** Nawet najlepszy model może mieć
   zaniedbany egzemplarz — i odwrotnie.

---

## 10. Źródła

### Fora i dyskusje

- ForumSamochodowe — porównanie Yarisa, Jazza, Swifta, Mazdy 2 i Forfour do 10 tys. zł:
  <https://www.forumsamochodowe.pl/yaris-jazz-ignis-mazda-2-forfour-auto-do-10-tys-vt107383.htm>
- ForumSamochodowe — pierwsze auto do 10–30 tys. zł, Fiesta MK6, Focus MK2:
  <https://www.forumsamochodowe.pl/pierwsze-auto-do-10-20-30-tys-pogubilem-sie-przez-opinie-znajomych-vt131667.htm>
- ForumSamochodowe — Corsa C za ok. 6 tys. zł:
  <https://www.forumsamochodowe.pl/corsa-c-wystarczy-mi-takie-auto-opinie-mankamenty-vt106196.htm>
- ForumSamochodowe — dlaczego uniwersalne listy polecanych aut nie działają:
  <https://www.forumsamochodowe.pl/polecane-samochody-vt138212.htm>
- FiatKlubPolska — Panda II 1.1 vs 1.2, luz zaworowy, rdza:
  <https://fiatklubpolska.pl/panda-442/zakup-pandy-ii-silnik-1-1-vs-1-2-a-36659/>
- Autokącik — Micra K12 1.2 80 KM:
  <https://forum.autokacik.pl/topic/312639-nissan-micra-k12-12-80km/>
- Autokącik — Kia Picanto I 1.1:
  <https://forum.autokacik.pl/topic/337745-kia-picanto-i-11-jakie%C5%9B-opinie/>
- Autokącik — Mazda 2 pierwszej generacji, rdza:
  <https://forum.autokacik.pl/topic/364088-mazda-2-pierwszej-generacji/>
- Autokącik — Suzuki Swift 1.3 92 KM:
  <https://forum.autokacik.pl/topic/163885-suzuki-swift-13-92km-opinie-potrzebne/>
- Autokącik — bezproblemowe auto klasy B (Jazz, Yaris, Polo/Ibiza 1.2):
  <https://forum.autokacik.pl/topic/404202-bezproblemowa-b-klasa/>
- Autokącik — auto 6–10 tys. zł do gazu (Corolla):
  <https://forum.autokacik.pl/topic/408125-jaki-samoch%C3%B3d-wybra%C4%87-w-przedziale-6-10-tys-nadaj%C4%85cy-si%C4%99-do-za%C5%82o%C5%BCenia-gazu/>
- KlubClio — Clio III 1.2 16V vs 1.6 16V:
  <https://klubclio.pl/viewtopic.php?t=12181>

### Oceny właścicieli (AutoCentrum)

- Toyota Yaris II 1.3 VVT-i 86 KM: <https://www.autocentrum.pl/oceny/toyota/yaris/ii/hatchback-5d/silnik-benzynowy-1.3-i-vvt-i-86km-2005-2010/>
- Honda Jazz II 1.4 83 KM: <https://www.autocentrum.pl/oceny/honda/jazz/ii/silnik-benzynowy-1.4-83km-2002-2008/>
- Suzuki Swift IV 1.3 92 KM: <https://www.autocentrum.pl/oceny/suzuki/swift/iv/hatchback-5d/silnik-benzynowy-1.3-92km-2004-2010/>
- Fiat Panda II 1.2 8V 60 KM: <https://www.autocentrum.pl/oceny/fiat/panda/ii/hatchback-5d/silnik-benzynowy-1.2-8v-60km-2003-2012/>
- Skoda Fabia I (generacja): <https://www.autocentrum.pl/oceny/skoda/fabia/i/hatchback/>
- Opel Corsa D 1.4 Twinport 90 KM: <https://www.autocentrum.pl/oceny/opel/corsa/d/hatchback/silnik-benzynowy-1.4-twinport-ecotec-90km-2006-2010/>
- Renault Clio III 1.2 16V 75 KM: <https://www.autocentrum.pl/oceny/renault/clio/iii/hatchback-5d/silnik-benzynowy-1.2-16v-75km-2005-2012/>
- Nissan Micra III 1.2 80 KM: <https://www.autocentrum.pl/oceny/nissan/micra/iii/hatchback-3d/silnik-benzynowy-1.2-i-16v-80km-2003-2010/>
- Hyundai Getz 1.3 82 KM: <https://www.autocentrum.pl/oceny/hyundai/getz/silnik-benzynowy-1.3-mpi-82km-2002-2008/>
- Kia Picanto I 1.1 65 KM: <https://www.autocentrum.pl/oceny/kia/picanto/i/silnik-benzynowy-1.1-dohc-65km-2004-2010/>
- VW Polo IV 1.4 16V 75 KM: <https://www.autocentrum.pl/oceny/volkswagen/polo/iv/hatchback/silnik-benzynowy-1.4-16v-75km-2001-2005/>
- Peugeot 207 1.4 16V 88 KM: <https://www.autocentrum.pl/oceny/peugeot/207/hatchback-5d/silnik-benzynowy-1.4-16v-88km-2006-2011/>
- Ford Focus II (generacja): <https://www.autocentrum.pl/oceny/ford/focus/ii/>
- Opel Astra H (generacja): <https://www.autocentrum.pl/oceny/opel/astra/h/>
- VW Golf IV (generacja): <https://www.autocentrum.pl/oceny/volkswagen/golf/iv/>
- Honda Civic VII (generacja): <https://www.autocentrum.pl/oceny/honda/civic/vii/>

### Dane rynkowe

- Lokalny serwer MCP Otomoto, narzędzie `get_listing_stats`, snapshot 2026-11-27
  (21:47–21:53 UTC). Filtry i ograniczenia opisane w sekcji 2 oraz w
  [`DATA_SOURCE.md`](./DATA_SOURCE.md).

---

## 11. Rekomendacja końcowa

- **Najrozsądniejszy wybór:** Toyota Yaris II 1.3 — jeśli znajdziesz egzemplarz bez rdzy
  i z historią oleju. Alternatywa: Honda Jazz 1.2/1.4 po oględzinach blacharskich.
- **Najlepszy stosunek ceny do kosztów utrzymania:** Ford Fiesta MK6 1.3, Skoda Fabia I
  1.4 16V, Opel Corsa C 1.2/1.4.
- **Najtaniej z rezerwą na serwis:** Fiat Panda II 1.2.
- **Najlepsza ocena właścicieli:** Honda Jazz (4,43), Kia Picanto (4,35),
  Nissan Micra (4,36), Hyundai Getz (4,32).
- **Największe ryzyko:** Mazda 2 (rdza), Corsa D i 207 (elektryka), każdy egzemplarz
  z niewyjaśnioną historią i rdzą strukturalną.
- **Zawsze:** oględziny blacharskie, jazda próbna, kontrola VIN i 1 500–2 000 zł rezerwy.
