// Slovak translation of the FanCloisterZone locale page (User:Bumsakalaka/JCloisterZoneLocale): saves 271 units directly as
// Translations:User:Bumsakalaka/JCloisterZoneLocale/<unit>/sk, like the translation editor does: every unit the Slovak page
// marks untranslated (269) or outdated (@fcz-version, @version — set to the English value, as all others are now done),
// as of the locale sync of 2026-12-07. Unit numbers come from the page source (each "key": "<translate><!--T:n-->" line).
// Use: open https://wikicarpedia.com logged in, F12 > Console, paste this whole file, Enter.
// Units whose Slovak is already the same are skipped, so it is safe to run again. On "ratelimited" it waits and retries.
// Then it re-marks the page, so its /sk page is rebuilt.
// Keep this tab IN FRONT while it runs: Chrome slows timers in background tabs to about once a minute.
// Every request times out after 60 s and is retried, so a lost request no longer hangs the script.
(async () => {
  const UNITS = {
"Translations:User:Bumsakalaka/JCloisterZoneLocale/665/sk": "7.4.0",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/3/sk": "0.15.7",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1194/sk": "Očakávané zlyhanie (engine nesúhlasí)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1195/sk": "Filtrovať testy podľa herných prvkov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1022/sk": "Filtrovať testy podľa názvu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1196/sk": "Známy nesúlad enginu: engine sa tu zatiaľ neriadi pravidlom",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1028/sk": "Krok späť v uloženej hre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/928/sk": "Prepnúť online server",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/929/sk": "Máte otvorených {count} online hier. Prepnutie servera ich zatvorí.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/930/sk": "Prepnúť a zatvoriť hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/931/sk": "Ponechať súčasný server",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/878/sk": "Testovací scenár bol uložený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/879/sk": "Testovací scenár bol uložený. Otvorte ho na prehranie a kontrolu jeho podmienok.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/880/sk": "Zatvoriť všetky hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/881/sk": "Pokračovať v hre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/882/sk": "Otvorené okná hier",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/883/sk": "Sú otvorené okná hier. Zatvorením hlavného okna sa všetky zatvoria a aplikácia sa ukončí.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1101/sk": "Akčné kartičky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1109/sk": "Osem kartičiek plných prvkov oficiálnych rozšírení: lietacie stroje, tajné chodby, draky, mág a čarodejnica, veže, kopce, vinice, bazár a hostince.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1110/sk": "Kartička s listom privolá neutrálneho kuriéra. Umiestnite spoločníka na jeho kartičku či vedľa a on vám poďakuje: získate body za nedokončené prvky so spoločníkmi okolo.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1053/sk": "Priložte svoj Palác kráľovstva k mestu so svojím spoločníkom. Dokončené sa stane hlavným mestom vášho kráľovstva: 3 body za dokončené mesto susediace s jeho lúkami.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1111/sk": "Kríky ukončujú cesty a delia lúky, kvety vašej farby pridajú +3 body, somár bráni dokončeniu prvkov na svojej kartičke a veterné mlyny bodujú, keď sú obkolesené.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1095/sk": "Umiestnite notu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1096/sk": "Hráč musí umiestniť notu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1063/sk": "Vyberte si kartičku z ruky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1024/sk": "Hostiteľ ukončil hru. Spojenie bolo ukončené.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1054/sk": "Priložiť namiesto toho túto kartičku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/947/sk": "Niektoré otočenia tu umiestnia most, iné nie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/948/sk": "Každé umiestnenie tu vyžaduje most",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1064/sk": "Hráč vyberá kartičku z ruky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1201/sk": "Položte žetón kráľovského privilégia z políčka {place} bodovacej stupnice lícom nadol vedľa kartičiek",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1202/sk": "Hráč musí umiestniť žetón kráľovského privilégia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1203/sk": "Táto kartička otočí žetón kráľovského privilégia.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/977/sk": "Vyberte, ktoré územie sa vyhodnotí ako prvé",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/978/sk": "Hráč si musí vybrať, ktoré územie sa vyhodnotí ako prvé",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1042/sk": "Tieto kartičky sa nedajú nikam umiestniť, preto boli vyradené | Táto kartička sa nedá nikam umiestniť, preto bola vyradená | Tieto kartičky sa nedajú nikam umiestniť, preto boli vyradené | Tieto kartičky sa nedajú nikam umiestniť, preto boli vyradené",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/995/sk": "Príčina: {cause}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1070/sk": "presun cirkusu na novo položenú kartičku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/997/sk": "umiestnený spoločník",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/998/sk": "Gróf sa posunul v smere hodinových ručičiek",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1071/sk": "kruh v obilí",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/999/sk": "vyhodnotený Děčínský Sněžník",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1000/sk": "záverečné vyhodnotenie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1001/sk": "žetón ovce vytiahnutý pre stádo",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1002/sk": "vyhodnotené stádo",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1003/sk": "začiatok hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1004/sk": "spojenie území Mága a Čarodejnice",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1005/sk": "žiadne otvorené mesto ani cesta pre figúrku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1006/sk": "dopad meteoritu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1007/sk": "vyhodnotený obelisk",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1008/sk": "pasca",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1009/sk": "vyhodnotený veterný mlyn",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1010/sk": "vytiahnutý vlk",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1011/sk": "umiestnená kartička",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/884/sk": "Všetci hráči vyhrávajú!",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/885/sk": "Všetci hráči prehrávajú",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/886/sk": "{name} nerozšíril obsadenú oblasť ani neobsadil novú.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/887/sk": "Skóre tímu: 0 bodov | Skóre tímu: 1 bod | Skóre tímu: {points} body | Skóre tímu: {points} bodov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1072/sk": "Žetón zvieraťa",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1097/sk": "Nota bardov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1098/sk": "Noty bardov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/927/sk": "Predbežné ťahanie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/960/sk": "Získal figúrku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/961/sk": "Zaplnil dieru",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/888/sk": "Stavaj ďalej (kooperatívna)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/889/sk": "Položené kartičky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1186/sk": "Tok rieky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1045/sk": "Sledujú",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1012/sk": "Premenil hráč {player}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1013/sk": "Umiestnil hráč {player}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1043/sk": "Nedá sa nikam umiestniť, preto bola ťahaná iná kartička",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1049/sk": "Každý hráč dostal späť svojho spoločníka",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1014/sk": "Presunul hráč {player}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1015/sk": "Položil hráč {player}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1023/sk": "{source}, hráč {player}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1073/sk": "Jeho lúka sa spojila s lúkou so stodolou",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1074/sk": "Stodola umiestnená na jeho lúku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1050/sk": "Zajatie: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1020/sk": "Malé mesto premenené na hrad",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1046/sk": "Vyradená",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1051/sk": "Výmena zajatcov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1016/sk": "Presun: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1017/sk": "Umiestnenie: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1018/sk": "Umiestnenie na List: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1192/sk": "Získanie: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1019/sk": "Odstránenie: {figure}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1075/sk": "{figure} odhalený a vyhodnotený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1021/sk": "Položená kartička",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1029/sk": "V tomto ťahu už bol jeden spoločník vykúpený — len jeden za ťah",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1030/sk": "Vykúpiť za 3 body",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1212/sk": "Najprv vyberte, ktorý z vašich spoločníkov sa vymení za zajatého",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1031/sk": "Nedostatok bodov na výkupné — sú potrebné 3 body",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1032/sk": "Zajatý — jeho majiteľ ho môže vo svojom ťahu vykúpiť za 3 body",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1117/sk": "Naozaj sa chcete vzdať? Hra sa hneď skončí a ostatní hráči vyhrajú.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1118/sk": "{name} sa vzdal hry.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1119/sk": "Vyhráva {name}.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1120/sk": "Vzdali ste hru.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/985/sk": "Dom",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/986/sk": "Kartičky rieky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/988/sk": "Kartičky na východ",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/989/sk": "Kartičky na sever",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/990/sk": "Kartičky na juh",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/991/sk": "Kartičky na západ",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1205/sk": "pás oboma smermi",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1206/sk": "pás jedným smerom",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1207/sk": "roh",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1208/sk": "kríž",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1209/sk": "žetón umiestnený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1210/sk": "kvadrant",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1211/sk": "celá plocha",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1151/sk": "Turnajový režim: kartičky hry sa nezobrazujú.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1197/sk": "Štandardný počet: {count}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/932/sk": "Položené kartičky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1152/sk": "Prijať",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1153/sk": "Všetci hráči súhlasia – zvyšok hry je bez časového limitu.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1154/sk": "Musia súhlasiť všetci hráči – dovtedy časový limit platí.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1155/sk": "Odmietnuť",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1156/sk": "{name} odmietol – časový limit zostáva.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1157/sk": "Napriek tomu odísť",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1158/sk": "Môžete navrhnúť dohrať zvyšok hry bez časového limitu. Musia súhlasiť všetci ostatní hráči.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1159/sk": "Počas vašej neprítomnosti vám na vašich ťahoch ďalej beží čas a môžete prehrať na čas.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1160/sk": "Hra s časovým limitom",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1161/sk": "Jeden z hráčov už prehral na čas",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1162/sk": "Navrhli ste dohrať zvyšok hry bez časového limitu.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1163/sk": "Prechod na hru bez časového limitu nie je možný: {names} používajú staršiu verziu aplikácie.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1164/sk": "Navrhnúť hru bez limitu a odísť",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1165/sk": "Navrhnúť dohrať zvyšok hry bez časového limitu?",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1166/sk": "{name} navrhuje dohrať zvyšok hry bez časového limitu.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1168/sk": "Nie s AI hráčmi tejto hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1034/sk": "AI nie je k dispozícii",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1035/sk": "AI hráči nie sú pre toto nastavenie hry k dispozícii",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1036/sk": "AI nehrá",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1037/sk": "AI toto vie hrať",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1076/sk": "AI to vie hrať — nie s: {elements}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1077/sk": "AI to vie hrať len bez: {elements}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1038/sk": "zvoliť",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1040/sk": "AI hráč",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1069/sk": "Farba nie je k dispozícii",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/949/sk": "Hra je plná",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1039/sk": "Uvoľniť pozíciu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1078/sk": "Prvky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/890/sk": "Predbežné ťahanie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/891/sk": "Kooperatívny variant",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/892/sk": "V každom ťahu musíte rozšíriť obsadené mesto, cestu alebo podobnú oblasť, alebo položiť figúrku na neobsadenú. Ak hráč neurobí ani jedno, hra sa končí a všetci prehrávajú. Ak vydržíte do poslednej kartičky, všetci vyhrávajú so spoločným tímovým skóre.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/893/sk": "Nastavenie hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/894/sk": "Variant",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1079/sk": "Mechaniky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1080/sk": "Modifikátory",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1169/sk": "Povoliť AI hráčov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/950/sk": "Max. hráčov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/951/sk": "Bez limitu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1041/sk": "Žiaden človek v hre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1185/sk": "Nepripravený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1124/sk": "Ste pripravení – kliknutím to vezmete späť",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1125/sk": "Pripravený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1126/sk": "Dajte hostiteľovi vedieť, že ste pripravení hrať",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1171/sk": "Bez zoznamu kartičiek, bez nápovedy útvarov a polí (väčšín), bez možného konečného skóre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1127/sk": "Čaká sa na pripravenosť: {names}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1084/sk": "Mesto je dokončené, keď sú jeho hradby úplne uzavreté.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1085/sk": "Mesto získa 2 body za každú kartičku a za každý erb. Nedokončené mesto získa na konci hry len 1 bod za kartičku a za erb.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1081/sk": "Kartičky s týmto prvkom",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1082/sk": "Kartičiek v hre: {count} z {total}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1086/sk": "Položenie kartičky s kráterom spôsobí dopad meteoritu: hod kockou rozhodne, kam až výbuch siahne, a všetci spoločníci aj neutrálne figúrky na zasiahnutých kartičkách sú zmetení z plánu.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1087/sk": "Kláštor je dokončený, keď ho obklopuje osem kartičiek.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1088/sk": "Kláštor získa 9 bodov. Nedokončený kláštor získa na konci hry 1 bod za seba a 1 bod za každú susednú kartičku.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1089/sk": "Cesta je dokončená, keď sú uzavreté všetky jej konce (križovatkou, mestom, kláštorom alebo slučkou).",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1090/sk": "Cesta získa 1 bod za každú kartičku. Nedokončená cesta získa na konci hry tiež 1 bod za kartičku.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1083/sk": "Svätyňa sa boduje ako kláštor.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1093/sk": "Spoločník na kartičke so strážnou vežou získa pri vyhodnotení svojho územia bonus: body za každú zodpovedajúcu vec (erb, kláštor, mesto, cestu alebo spoločníka) na kartičkách okolo strážnej veže.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1094/sk": "V hre nie je žiadna kartička so strážnou vežou.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1187/sk": "Vodopády dávajú riekam smer: voda tečie od prameňov k jazerám a každé rozvetvenie rieky potrebuje rieku, ktorá do neho priteká, a rieku, ktorá z neho odteká. Kartičky možno položiť len tam, kadiaľ voda ešte môže tiecť.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1188/sk": "V hre nie je žiadna kartička s vodopádom (riekou so smerom toku).",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/933/sk": "Vlastná sada kartičiek (zmenené počty)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1113/sk": "Zatiaľ mimo poradia ťahania: {count}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1114/sk": "Poradie ťahania má viac kartičiek, než má hra: {tiles}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/895/sk": "Povoliť zmenu počtu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/896/sk": "Ďalšie rozšírenie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/897/sk": "Predchádzajúce rozšírenie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/900/sk": "Oddeliť rozšírenia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/901/sk": "Počet začiatočných kartičiek je nastavený na 0 – obnovte ho, aby ste mohli vytvoriť hru",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1058/sk": "V zásobe hráčov, nie medzi kartičkami na ťahanie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1115/sk": "Prehra na čas",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1116/sk": "Prekročený čas",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1091/sk": "Začiatok hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1092/sk": "Každý ťah",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1099/sk": "Pokročilý variant: noty bardov sa sčítajú — každá nota na prvku pridá svoj bonus (+1 za každú kartičku, pri lúke za každé dokončené mesto).",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/902/sk": "Vyberte variant hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/903/sk": "Štandardné pravidlá",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/904/sk": "Klasická súťažná hra — každý hráč hrá za seba a vyhráva ten s najvyšším skóre.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/905/sk": "Najlepšie nastavenia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/906/sk": "Pripojte sa k online serveru, aby ste si mohli prezrieť najlepšie kooperatívne nastavenia a skóre.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/907/sk": "Načítavajú sa najlepšie nastavenia zo servera…",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/908/sk": "Zatiaľ žiadne dokončené kooperatívne hry — pripravte si vlastnú hru a buďte prvý v tabuli!",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/909/sk": "0 hráčov | 1 hráč | {players} hráči | {players} hráčov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/910/sk": "Zahrať si",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/911/sk": "Najpopulárnejšie nastavenia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/912/sk": "Pripojte sa k online serveru, aby ste si mohli prezrieť najhranejšie nastavenia.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/913/sk": "Zatiaľ žiadne dokončené hry — pripravte si vlastnú hru a začnite štatistiku!",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/914/sk": "zahrané {count}×",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/915/sk": "{percent} % dokončených hier",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/935/sk": "Najpopulárnejšie rozšírenia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/936/sk": "Najpopulárnejšie doplnky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/937/sk": "Posledný mesiac",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/938/sk": "Posledný rok",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/939/sk": "Celé obdobie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/940/sk": "Najpopulárnejšie komponenty",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/941/sk": "Vaše skóre — najlepšie {best}, posledné {latest}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1172/sk": "Nie s webovými hráčmi tejto hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1122/sk": "Vzdať hru",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/916/sk": "Pripája sa k serveru…",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/943/sk": "Odpojiť sa od servera",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/944/sk": "Máte otvorených {count} online hier. Odpojením sa zatvoria.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/945/sk": "Odpojiť a zatvoriť hry",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/946/sk": "Zostať pripojený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1173/sk": "Túto hru vytvorila iná verzia aplikácie. Hráči s nekompatibilnými verziami spolu hrať nemôžu – aktualizujte aplikáciu.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/971/sk": "Hra sa nenašla. Skontrolujte kľúč hry a skúste to znova.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1174/sk": "Hra zmazaná",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1175/sk": "Hru zmazal jej zakladateľ.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1176/sk": "{name} zmazal túto hru.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/979/sk": "Staršia verzia, nemožno hrať spolu (protokol {version})",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/980/sk": "Novšia verzia, nemožno hrať spolu (protokol {version})",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/981/sk": "Neznáma verzia, nemožno hrať spolu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/918/sk": "Načítavajú sa údaje hry…",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1177/sk": "Uvoľniť moje miesto",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/952/sk": "Hráči (max.)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1178/sk": "Chýbajúce doplnky",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1179/sk": "Táto hra vyžaduje doplnky, ktoré nie sú nainštalované: {names}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1180/sk": "{name} (verzia {version} alebo novšia)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/953/sk": "Nikto nie je pripojený",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1181/sk": "Táto aplikácia nemá kartičky pre: {names}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1182/sk": "Hra tu nie je dostupná",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/919/sk": "Offline – nepripojené k {0}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/920/sk": "Pripojte sa k serveru, aby ste videli verejnú lobby a svoje prebiehajúce hry.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/922/sk": "Otvoriť v okne",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/954/sk": "Hráči online ({count})",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/955/sk": "V hre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/956/sk": "Nečinný",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/942/sk": "Hry hostované na lokálnom dev serveri",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/957/sk": "Domov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1048/sk": "Nová miestna hra",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/970/sk": "Koncové skóre",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1183/sk": "Navrhnúť hru bez časového limitu",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/962/sk": "Otvorené okná hier",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/963/sk": "Nie sú otvorené žiadne okná hier",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/964/sk": "Preniesť okno do popredia",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/965/sk": "Zatvoriť okno",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/966/sk": "Položené kartičky / celkovo",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/868/sk": "Vaša ruka",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/874/sk": "Potiahnuť kartičku",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/869/sk": "—",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/870/sk": "Nie je dostupné so Staviteľom, Drakom, Vozom, Hradom, Pastierom, Riekou, Únikom, Grófom ani Kruhmi v obilí",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/871/sk": "Nie je povolené v lokálnych hrách",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1065/sk": "Už nezostali žiadne kartičky na potiahnutie",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/872/sk": "Hra s predbežným ťahaním — každý hráč hrá na svojom zariadení, takže môžete obsadiť len jedno miesto.",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/875/sk": "Preskočiť opátstvo (potiahnuť poslednú kartičku)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1061/sk": "Preskočiť {name} (potiahnuť poslednú kartičku)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1066/sk": "Preskočiť umiestnenie kartičky zo zásoby (potiahnuť poslednú kartičku)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/873/sk": "Kliknite na kartičku, ktorú chcete položiť, a potom vyberte miesto na hracej ploche",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1068/sk": "Kartičky v ruke",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1059/sk": "Doplnok vyžaduje FanCloisterZone {version} alebo novší",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1112/sk": "Sťahuje sa doplnok {current} z {total}: {name}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1060/sk": "Sťahuje sa klasická grafika",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1025/sk": "Chybný doplnok: chýba minimumJczVersion",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1026/sk": "Chybný doplnok: verzia musí byť číslo, nie text",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1027/sk": "Chybný doplnok: verzia musí byť celé číslo, nájdené {version}",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1198/sk": "Počítadlo bodov",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/1200/sk": "Vždy zobraziť počítadlo bodov (inak len v hrách s prvkami, ktoré ho používajú)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/923/sk": "Panel úloh systému Windows",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/924/sk": "Samostatné tlačidlá na paneli úloh (jedno pre každé okno)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/925/sk": "Zoskupiť okná (aktívnu hru vyniesť do popredia, keď ste na ťahu)",
"Translations:User:Bumsakalaka/JCloisterZoneLocale/926/sk": "Mení spôsob, akým sa lobby a okná hier zobrazujú na paneli úloh systému Windows."
};
  const MARK = ["User:Bumsakalaka/JCloisterZoneLocale"];
  await mw.loader.using('mediawiki.api');
  const api = new mw.Api();
  const AJAX = { timeout: 60000 }; // ms — mw.Api has no timeout of its own, a lost request would hang the script
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const getRetry = async params => {
    for (let tries = 1; ; tries++) {
      try { return await Promise.race([api.get(params, AJAX), sleep(75000).then(() => { throw new Error('no answer in 75 s'); })]); }
      catch (e) { if (tries >= 5) throw e; console.log('Read failed (' + e + '), retrying in 10 s...'); await sleep(10000); }
    }
  };
  const BASE_DELAY = 300, WINDOW = 62, MAX_WAIT = 300;
  let nWaits = 0, burstStart = Date.now();
  const post = async params => {
    for (let wait = 0, extra = 0, tries = 0; ; ) {
      // a hard limit of our own (independent of mw.Api / jQuery): a request whose answer never arrives
      // counts as 'timeout' and is retried — a save that did reach the wiki is then a no-op / 'articleexists'
      const started = Date.now();
      const tick = setInterval(() => console.log(`  ...still waiting for the wiki's answer on ${params.title} (${Math.round((Date.now() - started) / 1000)} s)`), 20000);
      const res = await Promise.race([
        api.postWithToken('csrf', params, AJAX).then(r => ({ ok: r }), (code, d) => ({ code, info: d && d.error ? d.error.info : '' })),
        sleep(75000).then(() => ({ code: 'timeout', info: 'no answer in 75 s' }))
      ]).finally(() => clearInterval(tick));
      const net = res.code === 'http' || res.code === 'ok-but-empty' || res.code === 'timeout';
      if (res.code !== 'ratelimited' && !(net && ++tries <= 5)) { await sleep(BASE_DELAY); return res; }
      if (!wait) wait = Math.max(5, Math.ceil(WINDOW - (Date.now() - burstStart) / 1000));
      else wait = extra = Math.min(extra ? extra * 2 : 15, MAX_WAIT);
      nWaits++;
      console.log(`${res.code === 'ratelimited' ? 'Rate limit' : 'Connection problem'}: waiting ${wait} s, then trying ${params.title} again...`);
      await sleep(wait * 1000);
      burstStart = Date.now();
    }
  };
  const user = (await getRetry({ action: 'query', meta: 'userinfo', formatversion: 2 })).query.userinfo;
  if (user.anon) { console.error('Not logged in. Log in on wikicarpedia.com and run the script again.'); return; }
  const titles = Object.keys(UNITS);
  const current = {};
  for (let i = 0; i < titles.length; i += 50) {
    const r = await getRetry({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
      titles: titles.slice(i, i + 50).join('|'), formatversion: 2 });
    const norm = {};
    (r.query.normalized || []).forEach(n => { norm[n.to] = n.from; });
    (r.query.pages || []).forEach(p => {
      if (!p.missing && p.revisions) current[norm[p.title] || p.title] = p.revisions[0].slots.main.content;
    });
  }
  let saved = 0, skipped = 0, failed = 0;
  for (const title of titles) {
    if (current[title] === UNITS[title]) { skipped++; continue; }
    const res = await post({ action: 'edit', title, text: UNITS[title], summary: 'Slovak translation import', formatversion: 2 });
    if (res.ok) { saved++; console.log(`OK   ${saved + skipped + failed}/${titles.length}`, title); }
    else { failed++; console.warn('FAIL', title, res.code, res.info); }
  }
  console.log(`Saved ${saved}, already the same ${skipped}, failed ${failed}, rate-limit waits ${nWaits}.`);
  for (const title of MARK) {
    const res = await post({ action: 'markfortranslation', title, formatversion: 2 });
    console.log(res.ok ? 'Re-marked ' + title : 'Re-mark FAILED: ' + title + ' ' + res.code + ' ' + res.info);
  }
  console.log('Done. Check https://wikicarpedia.com/car/User:Bumsakalaka/JCloisterZoneLocale/sk');
})();
