// Tabletin hazır makro listesi, karşılaştırmak için
import { missingDefaults } from '../../plazma-tablet/www/js/store.js';
export const tabletMakrolari = () => missingDefaults([]).map((m) => [m.name, m.gcode]);
