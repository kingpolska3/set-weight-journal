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
        how: "Podopieczny stoi plecami do ściany (pięty, pośladki i łopatki dotykają ściany). Sprawdź, czy tył głowy też naturalnie dotyka ściany. Jeśli nie — wada jest obecna.",
      },
      {
        name: "Ocena z profilu",
        how: "Uszy powinny być w jednej linii z barkami. Wysunięcie ucha przed bark = forward head.",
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
        how: "Jak przy wysuniętej głowie — czy barki i tył głowy dotykają ściany bez forsowania.",
      },
      {
        name: "Ocena z boku i z tyłu",
        how: "Czy łopatki odstają, czy barki są na równym poziomie, czy klatka jest „zapadnięta”.",
      },
      {
        name: "Overhead squat assessment",
        how: "Przysiad z rękami w górze — czy ramiona uciekają do przodu / tracą linię.",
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
        how: "Luka lędźwiowa powinna zmieścić dłoń, nie całą rękę. Duża luka = możliwe przodopochylenie.",
      },
      {
        name: "Zmodyfikowany test Thomasa",
        how: "Leżenie na brzegu ławki, jedna noga zwisa. Jeśli udo unosi się lub kolano słabo ugina — przykurcz zginaczy bioder.",
      },
      {
        name: "Ocena z profilu",
        how: "Kolce biodrowe przednie wyraźnie niżej niż tylne = anterior pelvic tilt.",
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
        name: "Test ścienny",
        how: "Bardzo mała lub brak luki lędźwiowej — możliwe plecy płaskie / posterior tilt.",
      },
      {
        name: "Ocena z profilu",
        how: "Spłaszczona lordoza, miednica podwinięta pod tułów.",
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
        how: "Obserwuj z tyłu asymetrię żeber / łopatek przy skłonie.",
      },
      {
        name: "Ocena w staniu",
        how: "Wysokość barków i kolców biodrowych, lateralizacja tułowia.",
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
        name: "Overhead / bodyweight squat",
        how: "Obserwuj tor ruchu kolan — czy zapadają do środka (valgus) lub uciekają na zewnątrz (varus).",
      },
      {
        name: "Single-leg squat / step-down",
        how: "Kontrola kolana na jednej nodze — stabilność biodra i stopy.",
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
        name: "Ocena stóp",
        how: "W staniu i w chodzie — zapadanie łuku przyśrodkowego, rotacja piszczeli.",
      },
      {
        name: "Single-leg balance",
        how: "30–60 s na jednej nodze — stabilność i „zapadanie” stopy.",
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
