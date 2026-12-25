// Dessins dans l'esprit des gravures coloriées à la main : aplats, traits d'encre et hachures.
// Le tremblé du trait vient du filtre « main », posé une fois dans la page par <Plume />.
const ROUGE = '#c23b28', BLEU = '#2f6190', VERT = '#5f8a3f', OCRE = '#e3a336', CREME = '#f7e8c1'

export const Plume = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
    <filter id="main" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="1" seed="4" /><feDisplacementMap in="SourceGraphic" scale="5" xChannelSelector="R" yChannelSelector="G" /></filter>
  </svg>
)

const Etoile = ({ x, y, r = 8 }: { x: number; y: number; r?: number }) =>
  <path transform={`translate(${x} ${y}) scale(${r / 10})`} d="M0-10 2.500-3 9-5 4 0 9 5 2.500 3 0 10-2.500 3-9 5-4 0-9-5-2.500-3Z" fill={OCRE} strokeWidth="2" />

const Fleur = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}><path d="M0 0V-20M0-6q9-9 13-2q-6 6-13 2M0-2q-9-9-13-2q6 6 13 2" fill={VERT} /><path d="M-7-32l3 5 4-7 4 7 3-5q3 14-7 14t-7-14Z" fill={ROUGE} /></g>
)

const Arbre = ({ x, y, e = 1 }: { x: number; y: number; e?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${e})`}><path d="M-5 0Q-3-20-6-34H6Q3-18 6 0Z" fill="#8a5a2b" /><path d="M0-92q14-4 18 10q16 2 12 18q10 14-6 22q-6 12-24 7q-18 5-24-7q-16-8-6-22q-4-16 12-18q4-14 18-10Z" fill={VERT} />
    <path d="M-18-62l8 5M-6-76l8 5M8-60l8 5M-8-46l8 4M14-74l5 4" fill="none" /><circle cx="-14" cy="-50" r="4" fill={ROUGE} /><circle cx="10" cy="-68" r="4" fill={ROUGE} /><circle cx="14" cy="-48" r="4" fill={ROUGE} /></g>
)

export const Soleil = () => (
  <g>{Array.from({ length: 16 }, (_, i) => <path key={i} transform={`rotate(${i * 22.5})`} d={i % 2 ? 'M-7-27L0-46 7-27Z' : 'M-8-27Q-5-42 2-58Q0-42 8-27Z'} fill={i % 2 ? OCRE : ROUGE} />)}
    <circle r="29" fill="#f0b63c" /><path d="M-15-9q5-5 10 0M5-9q5-5 10 0M-1-6l-4 12q4 4 8 1M-10 13q10 8 20 0" fill="none" /><circle cx="-10" cy="-4" r="2" fill="#23180c" /><circle cx="10" cy="-4" r="2" fill="#23180c" /><g stroke="none" fill={ROUGE} opacity=".45"><circle cx="-17" cy="6" r="5" /><circle cx="17" cy="6" r="5" /></g></g>
)

export const Lune = () => (
  <g><circle r="36" fill={BLEU} /><path d="M8-35A36 36 0 1 1 8 35Q22 26 20 14L28 8 20 2Q24-24 8-35Z" fill={CREME} transform="scale(-1 1)" /><path d="M-20-6q-5-5-10 0M-17 14q-5 3-9 0" fill="none" /><circle cx="-24" cy="-2" r="2" fill="#23180c" /><circle cx="-24" cy="9" r="4" fill={ROUGE} opacity=".45" stroke="none" /><Etoile x={12} y={-14} r={7} /><Etoile x={14} y={14} r={6} /></g>
)

export const Dragon = () => (
  <g>
    <path d="M30 66Q8 58-8 68Q2 68 4 72Q-10 74-18 84Q-2 80 6 82Q2 86 2 92Q16 78 32 74Z" fill={ROUGE} /><path d="M28 68Q12 66 4 74Q16 74 28 72Z" fill={OCRE} />
    <path d="M116 92Q100 44 158 4Q152 26 172 28Q164 44 188 50Q170 60 182 80Q156 74 146 96Z" fill={ROUGE} /><path d="M126 90Q122 52 158 4M132 90Q140 56 172 28M138 92Q154 68 188 50" fill="none" />
    <path d="M28 64L40 56Q44 46 56 42L50 28 68 40 74 24 80 46Q96 54 98 72Q104 88 130 88Q168 90 184 114Q200 142 226 132Q240 124 232 110L222 112 236 92 252 110 243 112Q250 138 226 148Q200 156 178 142L186 162 200 168Q196 174 164 172L156 148Q132 156 114 148L112 164 124 170Q120 176 90 173L94 144Q74 128 78 102Q78 88 64 82L46 84 32 78 50 72Z" fill={VERT} />
    <path d="M84 104Q88 132 112 142Q134 148 152 142Q124 132 110 114Q100 100 98 88Q86 90 84 104Z" fill={OCRE} strokeWidth="1.600" /><path d="M86 106l16-6M89 118l20-6M98 130l20-8M114 140l14-10" fill="none" strokeWidth="1.600" />
    <path d="M100 74l10-6-2 14 12-6 0 11M152 90l8-8 3 13 11-5 0 13 10-1-3 11" fill={VERT} /><circle cx="57" cy="55" r="3" fill={CREME} /><path d="M128 104q8 4 6 12M150 108q8 4 6 12M168 124q6 4 4 10" fill="none" strokeWidth="1.600" />
  </g>
)

export const Lapin = () => (
  <g><path d="M44 46Q58 10 98 8Q92 28 58 50Z" fill="#d98a4a" /><path d="M48 48Q74 22 108 26Q94 42 62 54Z" fill="#e2a062" />
    <path d="M14 62Q18 46 36 42Q50 38 60 48Q96 34 132 46Q162 52 170 70L204 90Q200 98 188 94L154 86Q120 94 92 84L56 102Q44 106 42 98L66 80Q52 78 46 72Q30 78 14 62Z" fill="#d98a4a" /><path d="M66 80Q74 78 80 70M132 64Q124 84 154 86M92 84Q80 92 76 104L64 106" fill="none" />
    <circle cx="172" cy="62" r="8" fill={CREME} /><circle cx="36" cy="55" r="2.600" fill="#23180c" /><path d="M100 52l8 4M112 50l8 4M106 62l8 4" fill="none" strokeWidth="1.600" /></g>
)

export const ChateauFort = () => (
  <g>
    <path d="M14 172V92h10v10h11v-10h11v10h11v-10h11v80Z" fill={BLEU} /><path d="M92 172V104h9v9h10v-9h10v9h10v-9h9v68Z" fill={BLEU} />
    <path d="M62 172V64h36v108Z" fill={ROUGE} /><path d="M56 66V54h48v12Z" fill={CREME} /><path d="M56 54L80 6 104 54Z" fill={ROUGE} />
    <path d="M136 172V56h36v116Z" fill={ROUGE} /><path d="M130 58V46h48v12Z" fill={CREME} /><path d="M130 46L154-4 178 46Z" fill={BLEU} />
    <path d="M180 172V100h34v72Z" fill={OCRE} /><path d="M175 102V92h44v10Z" fill={CREME} /><path d="M175 92L197 54 219 92Z" fill={ROUGE} />
    <path d="M98 172V142a19 20 0 0 1 38 0V172Z" fill={CREME} /><path d="M104 172V143a13 15 0 0 1 26 0V172Z" fill="#3a2412" /><path d="M111 172V131M117 172V129M123 172V131M104 146H130M104 158H130" stroke={OCRE} strokeWidth="1.800" fill="none" />
    <path d="M76 82h8v14h-8ZM150 74h8v14h-8ZM194 114h7v12h-7Z" fill="#3a2412" />
    <path d="M22 118h12M38 128h12M24 142h12M42 154h12M66 116h9M84 128h9M68 146h9M140 104h9M158 118h9M142 134h9M186 140h9M200 152h9M70 40l8 2M74 28l6 2M144 32l8 2M148 18l6 2M188 80l8 2" fill="none" strokeWidth="1.600" />
    <path d="M80 6V-20M154-4V-32M197 54V34" fill="none" /><path d="M80-20L104-12 80-5Z" fill={OCRE} /><path d="M154-32L180-23 154-15Z" fill={ROUGE} /><path d="M197 34L216 41 197 47Z" fill={BLEU} />
  </g>
)

const Navire = () => (
  <g><path d="M8 62Q50 74 96 56Q92 86 74 90H34Q14 86 8 62Z" fill="#a8692f" /><path d="M14 72Q50 82 92 68M22 82Q50 88 84 80" fill="none" strokeWidth="1.600" /><path d="M50 66V0M50 10Q82 22 78 54Q62 46 50 52ZM50 14Q24 24 20 52Q36 46 50 50Z" fill={CREME} /><path d="M66 22Q74 34 72 48M36 24Q28 34 28 46" stroke={ROUGE} strokeWidth="4" fill="none" /><path d="M50 0L72 6 50 12Z" fill={ROUGE} /></g>
)

const Poisson = () => <g><path d="M4 20Q26-2 54 16L70 4Q66 20 72 34L54 24Q28 40 4 20Z" fill={OCRE} /><circle cx="17" cy="17" r="2.400" fill="#23180c" /><path d="M26 10q6 10 0 20M36 12q5 8 0 14M45 14q4 6 0 10" fill="none" strokeWidth="1.600" /></g>

const Encre = () => (
  <g><path d="M60 74Q66 30 108 2Q112 36 78 70Z" fill={CREME} /><path d="M54 92L104 10M72 54l-6-10M80 44l-5-12M90 32l-3-12M70 62l16-6M80 48l18-8M90 34l16-10" fill="none" strokeWidth="1.700" /><path d="M20 92Q18 82 34 82V74H66V82Q82 82 80 92V122Q50 130 20 122Z" fill={BLEU} /><path d="M20 100Q50 108 80 100M20 110Q50 118 80 110" fill="none" stroke={OCRE} /><path d="M30 74V66H70V74Z" fill={OCRE} />
    <path d="M88 100H138Q146 100 146 109T138 118H88Q80 118 80 109T88 100Z" fill={CREME} /><circle cx="140" cy="109" r="5" fill="none" /><path d="M94 107h30M94 112h22" fill="none" strokeWidth="1.500" /></g>
)

const Sablier = () => (
  <g><path d="M18 14Q18 46 40 58Q18 70 18 104H78Q78 70 56 58Q78 46 78 14Z" fill="#e9f0e4" /><path d="M26 32Q30 48 48 56Q66 48 70 32ZM24 102Q28 82 48 78Q68 82 72 102Z" fill={OCRE} /><path d="M48 56V80" fill="none" /><path d="M8 4H88V16H8ZM8 102H88V114H8Z" fill={ROUGE} /><path d="M14 16V102M82 16V102" stroke="#8a5a2b" strokeWidth="5" fill="none" /></g>
)

const Balance = () => (
  <g><path d="M70 16V116M22 30Q70 16 118 30" fill="none" strokeWidth="5" stroke={OCRE} /><path d="M46 124Q48 108 70 108T94 124Z" fill={ROUGE} /><circle cx="70" cy="16" r="8" fill={OCRE} /><path d="M22 30L4 74M22 30L40 74M118 30L100 66M118 30L136 66" fill="none" /><path d="M0 74H44Q38 92 22 92T0 74ZM96 66H140Q134 84 118 84T96 66Z" fill={BLEU} /><ellipse cx="16" cy="71" rx="9" ry="4" fill={OCRE} /><ellipse cx="29" cy="70" rx="9" ry="4" fill={OCRE} /><ellipse cx="22" cy="64" rx="9" ry="4" fill={OCRE} /><circle cx="118" cy="58" r="8" fill={ROUGE} /><path d="M118 50q2-7 8-7" fill="none" /></g>
)

const Parchemin = () => (
  <g><path d="M22 14H112Q104 20 106 32V104H32V32Q32 16 22 14Z" fill={CREME} /><path d="M22 14Q10 14 10 25T22 36H32M106 104H118Q130 104 130 114T116 124H40Q28 124 30 112T32 104" fill={OCRE} /><path d="M44 34h48M44 46h48M44 58h48M44 70h30" fill="none" strokeWidth="1.800" /><path d="M78 84l-6 34 12-8 8 12 2-36Z" fill={ROUGE} /><circle cx="84" cy="84" r="15" fill={ROUGE} /><path d="M84 92Q74 84 78 79T84 80T90 79T84 92Z" fill={OCRE} strokeWidth="1.500" /></g>
)

const Livre = () => (
  <g><path d="M4 26Q40 6 76 26Q112 6 148 26V112Q112 94 76 112Q40 94 4 112Z" fill={ROUGE} /><path d="M10 20Q44 2 76 22Q108 2 142 20V102Q108 86 76 104Q44 86 10 102Z" fill={CREME} /><path d="M76 22V104M20 82Q46 74 66 86M20 92Q46 84 66 96M88 40Q108 30 132 36M88 52Q108 42 132 48M88 64Q108 54 132 60M88 76Q108 66 132 72" fill="none" strokeWidth="1.700" /><g transform="translate(22 30) scale(.2)"><g strokeWidth="9"><ChateauFort /></g></g></g>
)

const Enclume = () => (
  <g><path d="M10 74H112Q128 74 134 68Q132 92 104 94Q96 104 104 116H40Q50 102 40 94Q18 92 10 74Z" fill={BLEU} /><path d="M20 80h60M46 108h48" fill="none" strokeWidth="1.700" /><path d="M58 64L112 18" stroke="#8a5a2b" strokeWidth="8" /><path d="M38 40L62 70 78 56 54 26Z" fill={OCRE} /><g fill={ROUGE}><path d="M20 62l-14-10 12 2-4-14 10 12 4-12 2 16Z" /></g></g>
)

const SUJETS = {
  conseil: [150, 130, <Encre key="c" />], intendance: [142, 128, <Balance key="i" />], chroniques: [152, 116, <Livre key="h" />], serments: [140, 130, <Parchemin key="s" />],
  forge: [142, 120, <Enclume key="f" />], porte: [224, 212, <g key="p" transform="translate(0 36)"><ChateauFort /></g>], sablier: [96, 118, <Sablier key="t" />], lapin: [210, 110, <Lapin key="l" />], dragon: [276, 180, <g key="d" transform="translate(20 0)"><Dragon /></g>],
} as const

/** Petite illustration de marge, comme dans les manuscrits. */
export function Vignette({ sujet, largeur = 96 }: { sujet: keyof typeof SUJETS; largeur?: number }) {
  const [l, h, dessin] = SUJETS[sujet]
  return <svg className="gravure vignette" viewBox={`-3 -3 ${l + 6} ${h + 6}`} width={largeur} aria-hidden>{dessin}</svg>
}

/** Titre de page : lettrine, sous-titre et illustration. */
export const Titre = ({ titre, sous, sujet }: { titre: string; sous: string; sujet: keyof typeof SUJETS }) =>
  <div className="titre"><div><h1>{titre}</h1><p className="soft">{sous}</p></div><Vignette sujet={sujet} /></div>

/** Grande scène de l'accueil : soleil le jour, lune la nuit. */
export function Scene() {
  return (
    <svg className="scene gravure" viewBox="-200 0 1300 440" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <g className="jour" transform="translate(655 74)"><Soleil /></g>
      <g className="nuit"><g transform="translate(650 74)"><Lune /></g><Etoile x={560} y={50} /><Etoile x={585} y={112} r={6} /><Etoile x={740} y={56} /><Etoile x={800} y={120} r={6} /><Etoile x={850} y={50} r={9} /><Etoile x={500} y={90} r={6} /></g>
      <path d="M770 108q2-14 18-12q8-14 22-4q16-4 18 12q8 12-6 12h-48q-14-2-4-8ZM500 150q2-10 14-9q6-10 17-3q12-3 14 9q6 8-4 8h-38q-10-1-3-5Z" fill="var(--nuage)" />
      <path d="M-220 330Q-120 270-10 312Q90 262 170 300T330 286T540 292T720 268T900 306Q1000 262 1120 300V460H-220Z" fill="#8fa9a0" /><path d="M60 300l14 10M84 288l14 12M112 284l12 12M690 280l14 12M720 276l14 12M752 280l12 12M612 288l10 8" fill="none" strokeWidth="1.600" />
      <path d="M-220 346Q-60 326 60 340Q160 328 260 350V460H-220Z" fill={BLEU} /><path d="M8 362q12-10 24 0t24 0 24 0 24 0 24 0 24 0M0 384q12-10 24 0t24 0 24 0 24 0 24 0 24 0M10 406q12-10 24 0t24 0 24 0 24 0 24 0" fill="none" stroke={CREME} strokeWidth="2.500" />
      <path d="M-190 372q12-10 24 0t24 0 24 0 24 0 24 0M-170 398q12-10 24 0t24 0 24 0 24 0M-190 422q12-10 24 0t24 0 24 0 24 0 24 0 24 0" fill="none" stroke={CREME} strokeWidth="2.500" />
      <g transform="translate(-20 256) scale(1.150)"><Navire /></g><g transform="translate(-150 376) scale(.7)"><Poisson /></g>
      <path d="M170 460Q200 366 300 356Q430 344 560 360T900 350Q1000 340 1120 362V460Z" fill={VERT} />
      <path d="M320 372l12 8M350 368l12 8M600 376l12 8M640 372l12 8M760 372l12 8M800 378l12 8M850 370l12 8M230 396l12 8M720 398l12 8M560 402l12 8" fill="none" strokeWidth="1.600" />
      <g transform="translate(300 366) scale(1.080) translate(0 -172)"><ChateauFort /></g>
      <path d="M422 440Q412 396 418 366H436Q448 400 486 440Z" fill={CREME} />
      <g transform="translate(546 252) scale(.7)"><Dragon /></g>
      <Arbre x={272} y={384} e={0.95} /><Arbre x={770} y={378} /><Arbre x={838} y={386} e={0.85} />
      <g transform="translate(900 300)"><path d="M10 66V30H72V66Z" fill={CREME} /><path d="M0 32L14 4H68L82 32Z" fill={ROUGE} /><path d="M52 6V-8H62V6Z" fill={OCRE} /><path d="M34 66V46H48V66Z" fill="#3a2412" /><path d="M18 42h9v9h-9ZM56 42h9v9h-9Z" fill={BLEU} /><path d="M22 14l-4 8M36 12l-3 8M50 14l-3 8M62 12l4 8" fill="none" strokeWidth="1.600" /></g>
      <Arbre x={1026} y={372} e={1.050} /><Fleur x={880} y={424} /><Fleur x={1000} y={414} /><Fleur x={1060} y={430} /><g transform="translate(790 400) scale(.3)"><Lapin /></g>
      <g transform="translate(506 384) scale(.42)"><Lapin /></g><g transform="translate(120 398) scale(.8)"><Poisson /></g>
      <Fleur x={320} y={418} /><Fleur x={346} y={428} /><Fleur x={690} y={420} /><Fleur x={240} y={424} />
    </svg>
  )
}

export function DessinCoffre({ plein }: { plein: number }) {
  const r = Math.min(1, plein)
  return (
    <svg className="gravure" viewBox="-2 -2 66 58" width="66" height="58" strokeWidth="1.800" aria-hidden>
      <path d="M7 25V16Q7 4 19 4H43Q55 4 55 16V25Z" fill="#a8692f" /><path d="M14 10h12M12 16h16M36 9h10M34 17h16" fill="none" strokeWidth="1.100" />
      {r > 0.02 && <><ellipse cx="31" cy="25" rx={10 + 12 * r} ry={3 + 5 * r} fill={OCRE} /><path d={`M${26 - 6 * r} 23q3-3 6 0M${32 + 4 * r} 22q3-3 6 0`} fill="none" strokeWidth="1.200" /></>}
      <path d="M5 26H57V52H5Z" fill="#8f5426" /><path d="M20 34h8M38 34h7M18 45h12M36 46h9" fill="none" strokeWidth="1.100" /><path d="M10 26H18V52H10ZM44 26H52V52H44Z" fill={ROUGE} /><path d="M26 23H36V36Q31 40 26 36Z" fill={OCRE} /><circle cx="31" cy="30" r="1.800" fill="#23180c" />
    </svg>
  )
}

export const SYMBOLES = {
  fief: <><path d="M3 21V10h3v2h2V6h8v6h2v-2h3v11Z" fill={CREME} /><path d="M7 6l5-5 5 5Z" fill={ROUGE} /><path d="M10 21v-4a2 2 0 0 1 4 0v4Z" fill="#3a2412" /></>,
  intendance: <><path d="M12 3v17M4 7h16" stroke={OCRE} strokeWidth="2.200" fill="none" /><path d="M7 21.500h10l-2-2.500H9Z" fill={ROUGE} /><path d="M4 7L1 14M4 7l3 7M20 7l-3 7M20 7l3 7" fill="none" /><path d="M.5 14h7Q7 17.500 4 17.500T.5 14ZM16.500 14h7q-.5 3.500-3.500 3.500T16.500 14Z" fill={CREME} /></>,
  chroniques: <><path d="M1.500 6Q7 3 12 6Q17 3 22.500 6V20.500Q17 17.500 12 20.500Q7 17.500 1.500 20.500Z" fill={ROUGE} /><path d="M3 4.500Q8 2 12 5Q16 2 21 4.500V18Q16 15.500 12 18.500Q8 15.500 3 18Z" fill={CREME} /><path d="M12 5V18.500M5.500 8q2-.8 4 0M5.500 11q2-.8 4 0M14.500 8q2-.8 4 0M14.500 11q2-.8 4 0" fill="none" /></>,
  serments: <><path d="M5 3H20Q18 4 18 7V18H7V7Q7 3.500 5 3Z" fill={CREME} /><path d="M5 3Q2.500 3 2.500 5T5 7H7M9.500 8h6M9.500 11h6" fill="none" /><path d="M13 16l-1 6 2.500-1.500L16.500 22.500 17 16Z" fill={ROUGE} /><circle cx="15" cy="15.500" r="3.500" fill={ROUGE} /></>,
  forge: <><path d="M2 12H20Q22 12 23 11Q22.500 15 17.500 15Q16 17.500 17.500 21H7Q9 17.500 7 15Q3 15 2 12Z" fill={CREME} /><path d="M11 10L19 3" stroke="#a8692f" strokeWidth="2.600" /><path d="M7 5l4 6 3-2.500-4-6Z" fill={OCRE} /></>,
}
