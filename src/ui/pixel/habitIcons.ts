/**
 * Colored 8x8 habit icons in a blocky item style. Each row is 8 characters; each letter maps to
 * a color in the icon's palette and `.` is transparent. Most icons use 2 to 3 colors plus a shade.
 */
export interface HabitIconDef {
  label: string;
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
}

export const HABIT_ICONS = {
  dumbbell: {
    label: 'Gym',
    rows: ['........', 'HD....HD', 'DD....DD', 'DDLLLLDD', 'DDLLLLDD', 'DD....DD', 'DD....DD', '........'],
    palette: { D: '#5c6670', H: '#c9d1d9', L: '#9aa3ad' },
  },
  droplet: {
    label: 'Water',
    rows: ['...BB...', '...BB...', '..BBBB..', '.BWLBBB.', '.BLLBBB.', '.BBBBBD.', '..BBDD..', '........'],
    palette: { B: '#339af0', L: '#74c0fc', W: '#e7f5ff', D: '#1c5fa8' },
  },
  book: {
    label: 'Reading',
    rows: ['.RRRRRR.', '.RWWWWR.', '.RWGGWR.', '.RWWWWR.', '.RWGGWR.', '.RWWWWR.', '.RRRRRR.', '.DDDDDD.'],
    palette: { R: '#c92a2a', W: '#f8f0e3', G: '#868e96', D: '#5c1a1a' },
  },
  flame: {
    label: 'Fire',
    rows: ['...R....', '..RR.R..', '.RRORR..', '.ROOORR.', 'RROYYORR', 'ROYYYYOR', 'ROYWWYOR', '.RRRRRR.'],
    palette: { R: '#e03131', O: '#fd7e14', Y: '#fcc419', W: '#fff3bf' },
  },
  lotus: {
    label: 'Meditation',
    rows: ['...PP...', '..PLLP..', '.P.PP.P.', 'PLPLLPLP', 'PPLPPLPP', '.PPPPPP.', 'GGGGGGGG', '.GG..GG.'],
    palette: { P: '#e64980', L: '#fcc2d7', G: '#2f9e44' },
  },
  apple: {
    label: 'Healthy Food',
    rows: ['....D...', '...DGG..', '.RRDRRR.', 'RWRRRRRR', 'RWRRRRRR', 'RRRRRRRK', '.RRRRRK.', '..RR.R..'],
    palette: { R: '#e03131', W: '#ffa8a8', D: '#6b4423', G: '#40c057', K: '#a61e1e' },
  },
  carrot: {
    label: 'Veggies',
    rows: ['......G.', '....G.GG', '.....GG.', '....OOG.', '...OOO..', '..OOD...', '.OOD....', 'OD......'],
    palette: { O: '#fd7e14', D: '#c2560c', G: '#2f9e44' },
  },
  shoe: {
    label: 'Running',
    rows: ['........', '.BB.....', '.BWB....', '.BBBB...', '.BBWBBB.', 'BBBBBBBB', 'WWWWWWWG', '........'],
    palette: { B: '#1c7ed6', W: '#f8f9fa', G: '#868e96' },
  },
  sleep: {
    label: 'Sleep',
    rows: ['ZZZ.....', '..Z.YYY.', '.Z.YY...', 'ZZZYY...', '...YY...', '...YY..Y', '....YYYY', '.....YY.'],
    palette: { Z: '#4dabf7', Y: '#fcc419' },
  },
  heart: {
    label: 'Cardio',
    rows: ['.RR..RR.', 'RWRRRRRR', 'RWRRRRRR', 'RRRRRRRR', '.RRRRRD.', '..RRRD..', '...RD...', '........'],
    palette: { R: '#f03e3e', W: '#ffc9c9', D: '#a61e1e' },
  },
  pencil: {
    label: 'Writing',
    rows: ['......EE', '.....YEE', '....YYY.', '...YYY..', '..YYY...', '.WYY....', 'WW......', 'K.......'],
    palette: { E: '#f783ac', Y: '#fcc419', W: '#d4a373', K: '#343a40' },
  },
  laptop: {
    label: 'Coding',
    rows: ['.KKKKKK.', '.KSSSSK.', '.KSGSSK.', '.KSSGGK.', '.KSSSSK.', '.KKKKKK.', 'KKKKKKKK', 'LLLLLLLL'],
    palette: { K: '#343a40', S: '#1864ab', G: '#69db7c', L: '#adb5bd' },
  },
  music: {
    label: 'Music',
    rows: ['...PPPPP', '...PPPPP', '...P...P', '...P...P', '.PPP.PPP', 'PWPP.PWP', '.PP...PP', '........'],
    palette: { P: '#7048e8', W: '#b197fc' },
  },
  paint: {
    label: 'Art',
    rows: ['..TTTT..', '.TRTTBT.', 'TTTTTTTT', 'TGTT..TT', 'TTTT..TT', 'TTYTTTTT', '.TTTTTT.', '..TTTT..'],
    palette: { T: '#d4a373', R: '#e03131', B: '#1c7ed6', G: '#2f9e44', Y: '#fcc419' },
  },
  coin: {
    label: 'Saving',
    rows: ['..YYYY..', '.YWYYYD.', 'YWYDDYYD', 'YWYDYYYD', 'YYYDYYYD', 'YYYDDYYD', '.YYYYYD.', '..DDDD..'],
    palette: { Y: '#fcc419', W: '#fff3bf', D: '#e67700' },
  },
  leaf: {
    label: 'Nature',
    rows: ['......GG', '....GGLG', '...GLGGG', '..GLGGG.', '.GLGGG..', '.LGGG...', 'B.GG....', 'B.......'],
    palette: { G: '#2f9e44', L: '#8ce99a', B: '#6b4423' },
  },
  sun: {
    label: 'Morning',
    rows: ['...OO...', '.O....O.', '..YYYY..', 'OYYWYYYO', 'OYYYYYYO', '..YYYY..', '.O....O.', '...OO...'],
    palette: { Y: '#fcc419', W: '#fff3bf', O: '#fd7e14' },
  },
  tea: {
    label: 'Tea',
    rows: ['..S.S...', '...S.S..', 'MMMMMM..', 'MCCCCMMM', 'MMMMMM.M', 'MMMMMMM.', '.MMMM...', '........'],
    palette: { M: '#12b886', C: '#6b4423', S: '#ced4da' },
  },
  broom: {
    label: 'Cleaning',
    rows: ['......BB', '.....BB.', '....BB..', '...BB...', '..RR....', '.YYYY...', 'YYYY....', 'YY.Y....'],
    palette: { B: '#8d5524', R: '#c92a2a', Y: '#fcc419' },
  },
  tooth: {
    label: 'Dental Care',
    rows: ['.GGGGGG.', 'GWWWWWWG', 'GHWWWWWG', 'GWWWWWWG', '.GWWWWG.', '.GWGGWG.', '.GWG.GW.', '.GG..GG.'],
    palette: { W: '#ffffff', H: '#a5d8ff', G: '#868e96' },
  },
  pill: {
    label: 'Medicine',
    rows: ['........', '........', '.RRRBBB.', 'RLRRBBBB', 'RRRRBBBB', '.RRRBBB.', '........', '........'],
    palette: { R: '#e03131', L: '#ffa8a8', B: '#4dabf7' },
  },
  sword: {
    label: 'Discipline',
    rows: ['......LL', '.....LWL', '....LWL.', '...LWL..', 'B.LWL...', '.BBL....', '.HB.....', 'H.B.....'],
    palette: { L: '#adb5bd', W: '#f1f3f5', B: '#8d5524', H: '#5c3b1e' },
  },
  pickaxe: {
    label: 'Work',
    rows: ['..CCCCC.', '.C...BCD', '....B..C', '...B...C', '..B.....', '.B......', 'B.......', '........'],
    palette: { C: '#3bc9db', D: '#0c8599', B: '#8d5524' },
  },
  diamond: {
    label: 'Goals',
    rows: ['..CCCC..', '.CWCCDC.', 'CWCCCCDC', 'CCCCCCDD', '.CCCCDD.', '..CCDD..', '...CD...', '........'],
    palette: { C: '#3bc9db', W: '#e3fafc', D: '#0c8599' },
  },
  brain: {
    label: 'Learning',
    rows: ['..PPPP..', '.PPLPPP.', 'PLPPDPPP', 'PPDPPLPP', 'PLPPDPPP', '.PPPPPP.', '...PP...', '........'],
    palette: { P: '#f783ac', L: '#ffd8e8', D: '#c2255c' },
  },
} as const satisfies Record<string, HabitIconDef>;

export type HabitIconKey = keyof typeof HABIT_ICONS;
