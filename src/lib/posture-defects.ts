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
        note: "Siedząco lub stojąco — delikatnie cofnij brodę, wydłuż kark.",
      },
      {
        id: "thoracic-chin",
        name: "Mobilizacja odcinka piersiowego na wałku + chin tuck",
        prescription: "2–3×8–12",
        note: "Wałek pod piersiowy, połącz z lekkim chin tuck.",
      },
      {
        id: "face-pull-fh",
        name: "Face pull / band pull-apart",
        prescription: "3×12–15",
        note: "Nacisk na retrakcję łopatek, nie na ciężar.",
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
        name: "Rozciąganie mięśni piersiowych (doorway / wałek)",
        prescription: "2–3×30–45 s na stronę",
        note: "Bez bólu, spokojny oddech.",
      },
      {
        id: "row-h",
        name: "Wiosłowanie w poziomie / pionie",
        prescription: "3×10–12",
        note: "Retrakcja i depresja łopatek na końcu ruchu.",
      },
      {
        id: "ytw",
        name: "Y-T-W raises / face pull / band pull-apart",
        prescription: "3×10–15",
        note: "Kontrola, mały ciężar lub guma.",
      },
      {
        id: "thoracic-ext",
        name: "Thoracic extension na wałku (foam roller)",
        prescription: "2–3×8–10",
        note: "Wsparcie pod odcinek piersiowy, nie lędźwiowy.",
      },
      {
        id: "cobra",
        name: "Superman / Cobra (kontrola)",
        prescription: "2–3×8–12",
        note: "Bez przeprostu lędźwi — stabilny core.",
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
        id: "hip-flexor",
        name: "Rozciąganie zginaczy bioder (kneeling) + posterior pelvic tilt",
        prescription: "2–3×30–45 s na stronę",
        note: "Miednica „podwinięta”, pośladek napięty, bez przeprostu lędźwi.",
      },
      {
        id: "glute-bridge",
        name: "Hip thrust / glute bridge",
        prescription: "3×10–15",
        note: "Nauka neutralnego ustawienia miednicy.",
      },
      {
        id: "dead-bug",
        name: "Dead bug / bird dog / hollow body hold",
        prescription: "3×8–12 / 20–40 s",
        note: "Core bez ruchu miednicy.",
      },
      {
        id: "glute-core",
        name: "Wzmocnienie brzucha głębokiego + pośladków",
        prescription: "3 serie",
        note: "Np. side plank, clam, glute bridge — jakość > ciężar.",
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
        id: "erectors",
        name: "Wzmocnienie prostowników grzbietu i zginaczy bioder",
        prescription: "3×10–12",
        note: "Kontrolowany zakres, bez bólu.",
      },
      {
        id: "cat-cow",
        name: "Cat-cow (nacisk na fazę „cow”)",
        prescription: "2–3×10",
        note: "Przywracanie ruchu i lekkiej lordozy.",
      },
      {
        id: "superman-fb",
        name: "Superman / reverse hyperextension",
        prescription: "3×8–12",
        note: "Bez szarpania, spokojne trzymanie.",
      },
      {
        id: "neutral-pelvis",
        name: "Nauka neutralnego ustawienia miednicy",
        prescription: "2–3×10 świadomych powtórzeń",
        note: "Przed lustrem lub z feedbackiem trenera.",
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
        name: "Praca jednostronna (unilateral row, single-arm farmer)",
        prescription: "3×8–12 / 20–40 m",
        note: "Wyrównuj stronę słabszą — więcej objętości po tej stronie.",
      },
      {
        id: "pallof",
        name: "Ćwiczenia antyrotacyjne (Pallof press)",
        prescription: "3×8–12 na stronę",
        note: "Tułów stabilny, bez skrętu.",
      },
      {
        id: "weak-side",
        name: "Mobilizacja + wzmocnienie słabszej strony",
        prescription: "3 serie",
        note: "Dobierz mobilność barku/biodra wg oceny.",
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
        id: "glute-med",
        name: "Pośladek średni (clamshell, side-lying abduction, monster walk)",
        prescription: "3×12–15",
        note: "Guma nad kolanami przy monster walk.",
      },
      {
        id: "squat-band",
        name: "Kontrola w przysiadzie (guma wokół kolan)",
        prescription: "3×8–12",
        note: "Kolana „rozpychają” gumę na zewnątrz.",
      },
      {
        id: "foot-knee",
        name: "Praca nad stopą (short foot, single-leg balance)",
        prescription: "2–3×30–45 s",
        note: "Stabilna stopa = stabilniejsze kolano.",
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
        name: "Short foot + towel curls",
        prescription: "3×10–15 / 20–30 s",
        note: "Aktywny łuk, bez kurczenia palców na siłę.",
      },
      {
        id: "sl-rdl",
        name: "Single-leg RDL + balance work",
        prescription: "3×6–10 na nogę",
        note: "Kontrola miednicy i stopy.",
      },
      {
        id: "tib-post",
        name: "Wzmocnienie tylnego piszczelowego + pośladków",
        prescription: "3 serie",
        note: "Łącz stopę z biodrem — łańcuch od podłoża.",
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
