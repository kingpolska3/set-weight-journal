/**
 * Katalog wad postawy, testów diagnostycznych i ćwiczeń korekcyjnych.
 */
import type { PlanExercise, PlanSet } from "@/lib/trainer-plans";
import { uid } from "@/lib/workout-store";

export type CorrectiveExercise = {
  id: string;
  name: string;
  /** np. 3×10–15, przytrzymanie 5 s */
  prescription: string;
  note?: string;
};

export type PostureDefect = {
  id: string;
  title: string;
  /** krótkie nazwy EN / potoczne */
  aliases: string[];
  characteristics: string;
  tests: { name: string; how: string }[];
  exercises: CorrectiveExercise[];
  caution?: string;
};

export const POSTURE_DEFECTS: PostureDefect[] = [
  {
    id: "forward-head",
    title: "Wysunięta głowa do przodu",
    aliases: ["forward head", "text neck"],
    characteristics:
      "Głowa wysunięta przed linię barków, często z pogłębieniem lordozy szyjnej. Częste przy długiej pracy przy telefonie / biurku.",
    tests: [
      {
        name: "Test ścienny",
        how: "Poproś podopiecznego, by stanął prosto plecami do ściany: pięty ok. 5–10 cm od ściany, pośladki i łopatki przylegają do ściany, ręce luźno wzdłuż tułowia. Nie oddala głowy na siłę — ma stanąć naturalnie. Jeśli tył głowy nie dotyka ściany (zostaje luka), a żeby dotknąć musi mocno cofnąć brodę lub wygiąć kark, wynik wskazuje na wysunięcie głowy do przodu.",
      },
      {
        name: "Ocena z profilu",
        how: "Patrz z boku na stojącą osobę (stopy na szerokość bioder, wzrok przed siebie). Wyobraź sobie pionową linię przez środek barku. Płatek ucha powinien leżeć blisko tej linii. Jeśli ucho jest wyraźnie przed barkiem, a broda „wystaje” do przodu, masz obraz forward head / text neck.",
      },
    ],
    exercises: [
      {
        id: "chin-tuck",
        name: "Chin tuck (ściąganie brody)",
        prescription: "3×10–15, przytrzymaj 5 s",
        note: "Siedź lub stań prosto. Delikatnie cofnij brodę jak do podwójnego podbródka, wydłuż kark (czujesz rozciągnięcie z tyłu szyi). Nie odchylaj głowy do góry. Oddychaj spokojnie w trakcie przytrzymania.",
      },
      {
        id: "thoracic-roll",
        name: "Mobilizacja odcinka piersiowego na wałku",
        prescription: "2–3×8–12",
        note: "Połóż wałek w poprzek pod górną częścią pleców (nie pod lędźwie). Ręce za głową lub na klatce, miednica na podłodze. Lekko przeprostuj się przez wałek i wróć. Ruch mały, bez bólu.",
      },
      {
        id: "chin-tuck-roll",
        name: "Chin tuck leżąc na wałku",
        prescription: "2×10, przytrzymaj 5 s",
        note: "W tej samej pozycji na wałku dodaj ściągnięcie brody. Połącz wyprost piersiowy z neutralną szyją.",
      },
      {
        id: "face-pull-fh",
        name: "Face pull",
        prescription: "3×12–15",
        note: "Guma lub wyciąg na wysokości twarzy. Przyciągnij do twarzy, łokcie szeroko, ściągnij łopatki do tyłu i w dół. Zatrzymaj 1 s. Ciężar mały — ważniejsza jest jakość.",
      },
      {
        id: "band-pull-apart-fh",
        name: "Band pull-apart",
        prescription: "3×12–15",
        note: "Guma przed sobą na wysokości klatki, ramiona proste. Rozciągnij gumę na boki, aż dotknie klatki. Łopatki schodzą się, barki nie unoszą się do uszu.",
      },
    ],
  },
  {
    id: "rounded-shoulders",
    title: "Zaokrąglone barki + hiperkifoza piersiowa",
    aliases: ["plecy okrągłe", "upper crossed syndrome"],
    characteristics:
      "Barki wysunięte do przodu, odstające łopatki, zapadnięta klatka. Typowy upper crossed syndrome.",
    tests: [
      {
        name: "Test ścienny",
        how: "Podopieczny staje plecami do ściany: pięty lekko odsunięte, pośladki przy ścianie, łopatki starają się przylegać. Ręce wzdłuż ciała, bez napinania. Sprawdź trzy rzeczy naraz: (1) czy tył głowy spokojnie dotyka ściany, (2) czy przednia część barków nie „ucieka” mocno do przodu względem ściany, (3) czy osoba nie musi mocno wyginać odcinka lędźwiowego, żeby w ogóle stanąć przy ścianie. Trudność z utrzymaniem barków i głowy przy ścianie bez forsowania sugeruje zaokrąglone barki / pogłębioną kifozę.",
      },
      {
        name: "Ocena z boku i z tyłu",
        how: "Z profilu: barki powinny być nad biodrami, a nie wyraźnie przed klatką; klatka nie powinna wyglądać na zapadniętą. Z tyłu (w lekkim skłonie lub w staniu): porównaj wysokość barków, czy łopatki odstają od klatki („skrzydełka”), czy jedna strona jest wyżej. Odstające łopatki + barki do przodu to typowy obraz upper crossed.",
      },
      {
        name: "Overhead squat assessment",
        how: "Podopieczny stoi stopy na szerokość barków, unosi wyprostowane ramiona nad głowę (biceps przy uchu, jeśli da radę) i robi wolny przysiad do komfortowej głębokości. Patrz z boku i z przodu: czy ramiona zostają w linii nad głową, czy spadają do przodu; czy tułów mocno „składa się” do przodu; czy pięty odrywają się od podłoża. Ucieczka ramion do przodu i zaokrąglenie górnego odcinka pleców w przysiadzie wzmacnia podejrzenie ograniczenia wyprostu piersiowego i zablokowanych barków.",
      },
    ],
    exercises: [
      {
        id: "doorway-stretch",
        name: "Rozciąganie piersiowych w framudze (doorway stretch)",
        prescription: "2–3×30–45 s na stronę",
        note: "Przedramię na framudze, łokieć na wysokości barku lub niżej. Krok do przodu, aż poczujesz rozciągnięcie w klatce/przodzie barku. Bez bólu, spokojny oddech.",
      },
      {
        id: "pec-roll",
        name: "Rozciąganie piersiowych na wałku",
        prescription: "2×30–45 s",
        note: "Leż na wałku wzdłuż kręgosłupa, ręce w bok lub w „kaktusa”. Pozwól klatce się otworzyć. Nie wyginaj lędźwi w łuk.",
      },
      {
        id: "row-horizontal",
        name: "Wiosłowanie w poziomie",
        prescription: "3×10–12",
        note: "Przyciągnij uchwyt do brzucha/dolnej klatki. Na końcu ruchu ściągnij łopatki do kręgosłupa i lekko w dół. Nie szarp barkami do uszu.",
      },
      {
        id: "row-vertical",
        name: "Wiosłowanie w pionie (np. ściąganie drążka)",
        prescription: "3×10–12",
        note: "Tułów stabilny, przyciągnij do górnej klatki. Łopatki w dół i do tyłu. Unikaj odchylania się w tył z impetem.",
      },
      {
        id: "ytw-y",
        name: "Y raises",
        prescription: "2–3×10–12",
        note: "Leż przodem lub stój pochylony. Unieś ramiona w kształt litery Y (ok. 45° od głowy). Kciuk w górę, łopatki stabilne. Mały ciężar lub bez.",
      },
      {
        id: "ytw-t",
        name: "T raises",
        prescription: "2–3×10–12",
        note: "Ramiona w bok w linii barków (litera T). Unieś z kontrolą, ściągnij lekko łopatki. Bez unoszenia barków do uszu.",
      },
      {
        id: "ytw-w",
        name: "W raises",
        prescription: "2–3×10–12",
        note: "Łokcie ugięte, ramiona w kształt W. Ściągnij łopatki w dół i do tyłu, jakbyś chciał włożyć je do tylnych kieszeni.",
      },
      {
        id: "face-pull-rs",
        name: "Face pull",
        prescription: "3×12–15",
        note: "Przyciągnij do twarzy, zewnętrzna rotacja ramion, łopatki do tyłu. Priorytet techniki, nie obciążenia.",
      },
      {
        id: "band-pull-apart-rs",
        name: "Band pull-apart",
        prescription: "3×12–15",
        note: "Rozciągnij gumę przed klatką na boki. Bark nie „ucieka” do przodu na końcu ruchu.",
      },
      {
        id: "thoracic-ext",
        name: "Thoracic extension na wałku",
        prescription: "2–3×8–10",
        note: "Wałek tylko pod odcinek piersiowy. Miednica na ziemi, przeprost przez wałek i powrót. Nie opieraj wałka pod lędźwiami.",
      },
      {
        id: "superman-rs",
        name: "Superman",
        prescription: "2–3×8–12",
        note: "Leż przodem, unieś jednocześnie ręce i nogi lekko nad podłoże. Patrz w podłogę, nie wyginaj mocno lędźwi. Przytrzymaj 1–2 s.",
      },
      {
        id: "cobra-rs",
        name: "Cobra (kontrola)",
        prescription: "2–3×8–12",
        note: "Leż przodem, dłonie pod barkami. Odepchnij klatkę lekko w górę, miednica zostaje na macie. Ruch z piersiowego, nie z „złamania” w lędźwiach.",
      },
    ],
  },
  {
    id: "anterior-tilt",
    title: "Hiperlordoza lędźwiowa + przodopochylenie miednicy",
    aliases: ["anterior pelvic tilt", "lower crossed syndrome"],
    characteristics:
      "Wypięty brzuch, pogłębiona lordoza lędźwiowa, często ból dolnego odcinka. Lower crossed syndrome.",
    tests: [
      {
        name: "Test ścienny (luka lędźwiowa)",
        how: "Podopieczny staje plecami do ściany (pośladki i łopatki przy ścianie, kolana lekko miękkie). Wsuń płasko dłoń między dolne plecy a ścianę w okolicy lędźwi. U większości osób zmieści się dłoń lub mniej. Jeśli bez problemu wchodzi cała ręka / duże przedramię i lordoza wygląda na „wydętą”, a brzuch wypycha się do przodu, to sygnał możliwego przodopochylenia miednicy i hiperlordozy.",
      },
      {
        name: "Zmodyfikowany test Thomasa",
        how: "Podopieczny siada na samym brzegu ławki/stołu, obejmuje jedno kolano i kładzie się na plecach, przyciągając tę udo do klatki. Druga noga swobodnie zwisa poza brzeg. Patrz na zwisającą nogę: udo powinno móc zejść co najmniej do poziomu ławki (lub lekko poniżej), a kolano powinno się uginać. Jeśli udo „wisi” wysoko nad poziomem ławki albo kolano zostaje mocno wyprostowane mimo rozluźnienia, to wskazuje na przykurcz zginaczy biodra (i/lub prostego uda).",
      },
      {
        name: "Ocena z profilu (miednica)",
        how: "Osoba stoi bokiem do Ciebie, ciężar równomiernie na stopach. Znajdź kolec biodrowy przedni górny (ASIS — „kostka” z przodu biodra) i kolec tylny (PSIS — dołeczki nad pośladkami). Przy neutralnej miednicy ASIS i PSIS są zbliżone wysokością (lekki naturalny przechył do przodu jest OK). Gdy ASIS jest wyraźnie niżej niż PSIS, a pośladki i brzuch „wystają”, masz obraz przodopochylenia miednicy.",
      },
    ],
    exercises: [
      {
        id: "hip-flexor-stretch",
        name: "Rozciąganie zginaczy bioder w klęku",
        prescription: "2–3×30–45 s na stronę",
        note: "Klęk jednonóż, tylne kolano na macie. Delikatnie podwiń miednicę (pubis do żeber), napnij pośladek tylnej nogi i przesuń biodra do przodu. Rozciągnięcie z przodu biodra, bez wyginania lędźwi w łuk.",
      },
      {
        id: "posterior-tilt-drill",
        name: "Posterior pelvic tilt (świadome podwinięcie miednicy)",
        prescription: "2–3×10, przytrzymaj 5 s",
        note: "Leż na plecach, kolana ugięte. Wciśnij lędźwie w matę (miednica „podwinięta”), brzuch lekko aktywny. Naucz się tej pozycji — przyda się w mostku i staniu.",
      },
      {
        id: "glute-bridge",
        name: "Glute bridge",
        prescription: "3×10–15",
        note: "Leż na plecach, stopy na ziemi. Unieś biodra, napnij pośladki, nie przeprostowuj lędźwi. Utrzymaj 1 s na górze i zejdź z kontrolą.",
      },
      {
        id: "hip-thrust",
        name: "Hip thrust",
        prescription: "3×8–12",
        note: "Górne plecy oparte o ławkę, stopy stabilnie. Wypchnij biodra w górę pośladkami, broda lekko przy klatce. Zatrzymaj, gdy tułów i uda są w linii — bez wyginania dolnych pleców.",
      },
      {
        id: "dead-bug",
        name: "Dead bug",
        prescription: "3×8–12 na stronę",
        note: "Leż na plecach, ramiona w górę, biodra i kolana 90°. Powoli wyprostuj przeciwną rękę i nogę, lędźwie przyciśnięte do maty. Jeśli plecy się odklejają — zmniejsz zakres.",
      },
      {
        id: "bird-dog",
        name: "Bird dog",
        prescription: "3×8–12 na stronę",
        note: "Na czworakach. Wyprostuj przeciwną rękę i nogę w linii z tułowiem. Miednica nie rotuje, wzrok w podłogę. Wróć wolno i zmień stronę.",
      },
      {
        id: "hollow-hold",
        name: "Hollow body hold",
        prescription: "3×20–40 s",
        note: "Leż na plecach, dociśnij lędźwie, unieś barki i nogi lekko nad matę (lub ugnij kolana, jeśli za trudno). Brzuch pracuje równo — bez wstrzymywania oddechu na siłę.",
      },
      {
        id: "side-plank",
        name: "Side plank",
        prescription: "3×20–40 s na stronę",
        note: "Na przedramieniu, ciało w linii. Miednica nie opada. Łatwiej: kolano na macie.",
      },
      {
        id: "clam",
        name: "Clamshell",
        prescription: "3×12–15 na stronę",
        note: "Leż na boku, kolana ugięte, stopy razem. Otwórz górne kolano bez odchylania miednicy do tyłu. Poczuj pośladek z boku.",
      },
    ],
    caution:
      "Unikaj nadmiernego wyprostu lędźwi (np. w martwym ciągu). Priorytet: neutralna miednica.",
  },
  {
    id: "posterior-tilt",
    title: "Tylopochylenie miednicy / plecy płaskie",
    aliases: ["posterior pelvic tilt", "flat back"],
    characteristics: "Spłaszczone krzywizny, miednica „podwinięta”, często sztywność.",
    tests: [
      {
        name: "Test ścienny (luka lędźwiowa)",
        how: "Podopieczny staje plecami do ściany (pośladki i łopatki przy ścianie). Spróbuj wsunąć dłoń między lędźwie a ścianę. Przy plecach płaskich / tylopochyleniu miednicy luka jest bardzo mała albo jej nie ma — dłoń ledwo wchodzi lub wcale. Osoba często „podwija” miednicę, żeby w ogóle stanąć przy ścianie.",
      },
      {
        name: "Ocena z profilu (miednica)",
        how: "Z boku oceń linię tułowia: spłaszczona naturalna lordoza lędźwiowa, pośladki mniej „wystające”, miednica wygląda na podwiniętą pod żebra. Kolce tylne (PSIS) mogą być niżej względem przednich (ASIS) niż zwykle. Często widać też sztywność przy próbie świadomego „wypchnięcia” brzucha w lordozę.",
      },
    ],
    exercises: [
      {
        id: "back-extension",
        name: "Prostowanie grzbietu (back extension)",
        prescription: "3×10–12",
        note: "Na ławce rzymskiej lub leżąc. Unieś tułów w kontrolowanym zakresie, bez szarpania i bez bólu. Zatrzymaj krótko na górze.",
      },
      {
        id: "hip-flexor-act",
        name: "Aktywacja zginaczy bioder (march / lift)",
        prescription: "3×10 na stronę",
        note: "W staniu lub siadzie unieś kolano w kierunku klatki z kontrolą. Tułów stabilny — uczysz zginacz pracować w użytecznym zakresie.",
      },
      {
        id: "cat-cow",
        name: "Cat-cow (nacisk na fazę cow)",
        prescription: "2–3×10",
        note: "Na czworakach. W fazie cow spokojnie wpuść brzuch w dół i lekko unieś wzrok — przywracasz ruch i lordozę. Cat tylko jako kontrast, bez forsowania.",
      },
      {
        id: "superman-fb",
        name: "Superman",
        prescription: "3×8–12",
        note: "Leż przodem, unieś ręce i nogi. Patrz w matę, trzymaj 1–2 s. Ruch płynny.",
      },
      {
        id: "reverse-hyper",
        name: "Reverse hyperextension",
        prescription: "3×8–12",
        note: "Tułów stabilny na ławce, unosisz nogi z bioder. Bez huśtania — pośladki i prostowniki pracują równo.",
      },
      {
        id: "neutral-pelvis",
        name: "Nauka neutralnego ustawienia miednicy",
        prescription: "2–3×10 świadomych powtórzeń",
        note: "Przed lustrem: naprzemiennie lekko podwijaj i wypychaj miednicę, potem znajdź środek (neutral). Zapamiętaj to czucie w staniu i w ćwiczeniach.",
      },
    ],
  },
  {
    id: "asymmetry",
    title: "Asymetria barków / bioder + skolioza funkcjonalna",
    aliases: ["asymetria", "skolioza funkcjonalna"],
    characteristics: "Różnica wysokości barków lub bioder, czasem garb żebrowy przy skłonie.",
    tests: [
      {
        name: "Test Adamsa (skłon w przód)",
        how: "Podopieczny stoi tyłem do Ciebie, stopy równolegle, skłania się powoli w przód z luźnymi rękami (jak do sięgnięcia do podłogi), kolana proste lub lekko ugięte jednakowo. Patrz od góry / z tyłu na klatkę i łopatki: czy jedna strona żeber unosi się wyżej (garb żebrowy), czy jedna łopatka odstaje mocniej. Asymetria w skłonie to sygnał do ostrożności (skolioza funkcjonalna vs strukturalna) — przy wyraźnym garbię kieruj do specjalisty.",
      },
      {
        name: "Ocena w staniu",
        how: "Osoba stoi swobodnie, ciężar na obu stopach, Ty patrzysz od tyłu i z przodu. Porównaj: wysokość barków, trójkąty talii (odległość ręka–tułów), wysokość kolców biodrowych, czy tułów „pływa” bardziej na jedną stronę. Zanotuj, która strona jest wyżej / bardziej obciążona — to baza do ćwiczeń jednostronnych i antyrotacyjnych.",
      },
    ],
    exercises: [
      {
        id: "unilateral-row",
        name: "Wiosłowanie jednorącz",
        prescription: "3×8–12 na stronę",
        note: "Tułów prawie równoległy do podłogi lub w podporze. Przyciągnij hantel do biodra, łopatka do kręgosłupa. Strona słabsza: możesz zrobić 1 serię więcej.",
      },
      {
        id: "farmer-walk",
        name: "Spacer farmera jednorącz",
        prescription: "3×20–40 m na stronę",
        note: "Ciężar w jednej ręce, tułów prosty, nie przechylaj się. Bark obciążony „w dół”, wolna ręka luźna. Buduje stabilność boczną.",
      },
      {
        id: "pallof",
        name: "Pallof press",
        prescription: "3×8–12 na stronę",
        note: "Guma lub wyciąg z boku na wysokości klatki. Wypchnij uchwyt przed siebie i trzymaj — tułów nie może się skręcić w stronę oporu. Wróć z kontrolą.",
      },
      {
        id: "weak-side-mob",
        name: "Mobilizacja barku / biodra strony słabszej",
        prescription: "2–3×30–45 s",
        note: "Po ocenie trenera: spokojna mobilizacja ograniczonej strony (np. 90/90 biodro, open book bark). Bez forsowania bólu.",
      },
      {
        id: "weak-side-strength",
        name: "Wzmocnienie strony słabszej (dobór trenera)",
        prescription: "3 serie",
        note: "Ćwiczenie wskazane przez trenera pod Twoją asymetrię — zwykle lekko wyższa objętość na słabszą stronę, idealna technika.",
      },
    ],
    caution:
      "Przy podejrzeniu skoliozy strukturalnej — współpraca z fizjoterapeutą / ortopedą. To nie zastępuje diagnostyki medycznej.",
  },
  {
    id: "knee-valgus-varus",
    title: "Kolana koślawe (valgus) / szpotawe (varus)",
    aliases: ["valgus", "varus", "kolana do środka"],
    characteristics:
      "Kolana „do środka” lub na zewnątrz — szczególnie widoczne w przysiadzie i lądowaniu.",
    tests: [
      {
        name: "Przysiad z masą ciała (opcjonalnie overhead)",
        how: "Stopy na szerokość barków, palce lekko na zewnątrz. Wolny przysiad do komfortowej głębokości, pięty na ziemi, wzrok przed siebie. Patrz z przodu na kolana: czy idą w linii nad 2.–3. palcem stopy, czy zapadają do środka (valgus), czy mocno rozjeżdżają się na zewnątrz (varus). Z boku: czy tułów zapada się, czy pięty odrywają. Możesz powtórzyć z rękami nad głową — wtedy łatwiej zobaczyć utratę kontroli całego łańcucha.",
      },
      {
        name: "Step-down / przysiad na jednej nodze",
        how: "Podopieczny stoi na stabilnym stopniu lub skrzyni (ok. 15–30 cm), jedna stopa na krawędzi. Wolno ugina kolano stojącej nogi i opuszcza piętę drugiej nogi w kierunku podłogi (nie musi dotknąć), potem wraca. Zrób 3–5 powtórzeń na stronę. Patrz: czy kolano ucieka do środka, czy miednica opada na bok, czy tułów mocno się przechyla. Utrata kontroli po jednej stronie = praca nad biodrem, pośladkiem średnim i stopą.",
      },
    ],
    exercises: [
      {
        id: "clam-knee",
        name: "Clamshell",
        prescription: "3×12–15 na stronę",
        note: "Leż na boku, stopy razem, otwieraj kolano w górę. Miednica nieruchoma — pracuje bok biodra/pośladek średni.",
      },
      {
        id: "side-lying-abd",
        name: "Odwodzenie biodra leżąc (side-lying hip abduction)",
        prescription: "3×12–15 na stronę",
        note: "Leż na boku, noga prosta. Unieś górną nogę lekko do tyłu i w bok. Bez rotowania miednicy do tyłu.",
      },
      {
        id: "monster-walk",
        name: "Monster walk",
        prescription: "3×10–12 kroków na stronę",
        note: "Guma nad kolanami (lub przy kostkach). Lekki przysiad, kroki w bok z napięciem gumy. Kolana nie zapadają do środka.",
      },
      {
        id: "squat-band",
        name: "Przysiad z gumą wokół kolan",
        prescription: "3×8–12",
        note: "Guma tuż nad kolanami. W przysiadzie aktywnie rozpychaj kolana na zewnątrz w linii stóp. Tempo kontrolowane.",
      },
      {
        id: "short-foot-knee",
        name: "Short foot",
        prescription: "2–3×10–15 na stopę",
        note: "Stojąc lub siedząc: skróć stopę, unosząc łuk przyśrodkowy bez kurczenia palców „w pazur”. Utrzymaj 3–5 s.",
      },
      {
        id: "sl-balance-knee",
        name: "Stanie na jednej nodze",
        prescription: "2–3×30–45 s na nogę",
        note: "Kolano stabilne nad stopą, miednica równa. Jeśli kolano ucieka do środka — skróć czas i wróć do clamshell / monster walk.",
      },
    ],
  },
    {
    id: "foot-pronation",
    title: "Pronacja stóp / płaskostopie",
    aliases: ["pronacja", "płaskostopie"],
    characteristics: "Zapadnięte łuki stóp, często powiązane z koślawością kolan i biodrem.",
    tests: [
      {
        name: "Ocena stóp w staniu i w chodzie",
        how: "Najpierw stanie boso: spójrz od przodu i od tyłu na linię Achillesa oraz łuk przyśrodkowy. Czy pięta „zawala się” do środka, czy łuk prawie znika przy obciążeniu. Potem prośba o spokojny chód tam i z powrotem — obserwuj, czy stopa mocno pronuje w propulsji i czy kolano podąża do środka razem ze stopą.",
      },
      {
        name: "Stanie na jednej nodze",
        how: "Podopieczny stoi boso na jednej nodze 30–60 s (można lekko trzymać się stabilnego punktu na start). Patrz na stopę podporową: czy łuk zapada się, czy palce mocno „szukają” podłogi, czy kostka ucieka do środka, czy miednica i tułów mocno krążą. Powtórz na drugą nogę i porównaj stabilność oraz jakość ustawienia stopy.",
      },
    ],
    exercises: [
      {
        id: "short-foot",
        name: "Short foot",
        prescription: "3×10–15, przytrzymaj 5 s",
        note: "Stojąc: dociśnij poduszkę pod palcami i piętę, a środek stopy lekko „skróć”, unosząc łuk. Palce leżą spokojnie — nie zgniataj ich w pazur.",
      },
      {
        id: "towel-curls",
        name: "Towel curls (zgarnianie ręcznika)",
        prescription: "2–3×10–15",
        note: "Ręcznik na podłodze, stopą zgarniaj go pod siebie palcami. Ruch z całej stopy, bez pośpiechu.",
      },
      {
        id: "sl-rdl",
        name: "Single-leg RDL",
        prescription: "3×6–10 na nogę",
        note: "Na jednej nodze pochyl tułów z biodra, druga noga idzie w tył. Miednica równa, stopa stabilna. Zacznij bez ciężaru.",
      },
      {
        id: "sl-balance-foot",
        name: "Stanie na jednej nodze (balance)",
        prescription: "3×30–45 s na nogę",
        note: "Trzymaj short foot na nodze podporowej. Jeśli tracisz równowagę — dotknij ściany lekko palcami, wróć do kontroli.",
      },
      {
        id: "tib-post",
        name: "Wzmocnienie tylnego piszczelowego (inwersja z gumą)",
        prescription: "3×12–15 na stopę",
        note: "Guma wokół stóp, ciągnij stopę do środka (inwersja) z kontrolą. Ruch mały, czujesz wewnętrzną stronę podudzia/stopy.",
      },
      {
        id: "glute-foot",
        name: "Aktywacja pośladka (bridge lub clam)",
        prescription: "3×12–15",
        note: "Połącz stopę z biodrem: najpierw short foot, potem mostek lub clamshell. Stabilna stopa + pracujące biodro.",
      },
    ],
  },
];


export function correctiveToPlanExercise(ex: CorrectiveExercise): PlanExercise {
  const sets: PlanSet[] = [
    { reps: "", weight: "", warmup: false, note: ex.prescription },
  ];
  return {
    id: uid(),
    name: ex.name,
    sets,
    note: [ex.note, "Korekcja postawy"].filter(Boolean).join(" · "),
    range: ex.prescription,
    coachRange: ex.prescription,
    coachNote: [ex.note, "Ćwiczenie korekcyjne — najlepiej po głównej sesji."]
      .filter(Boolean)
      .join(" "),
    coachRest: "",
    rest: "",
  };
}
