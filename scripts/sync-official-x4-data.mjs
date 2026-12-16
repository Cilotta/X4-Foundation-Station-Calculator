import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Official X4 Unpacked Data & Multi-Language Locale Synchronizer
 * Source: slepher/x4-station-calculator (unpacked from Egosoft X4 game XMLs + official locale files)
 *
 * Architecture:
 * - Generates a pure, language-neutral `src/data/defaultX4Database.ts` (no hardcoded nameZh/nameEn fields!)
 * - Automatically populates `entities` translations for every locale file in `src/i18n/locales/<lang>.json`
 *   (e.g. zh-CN.json, en.json, and any future de.json, ja.json, zh-TW.json, fr.json, ru.json, ko.json!)
 *
 * Usage:
 *   node scripts/sync-official-x4-data.mjs                  (fetches latest version from GitHub API)
 *   node scripts/sync-official-x4-data.mjs --version 9.0-Empire
 *   node scripts/sync-official-x4-data.mjs --local <dir>    (reads unpacked JSONs from local dir)
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUTPUT_TS_PATH = path.join(PROJECT_ROOT, 'src', 'data', 'defaultX4Database.ts');
const LOCALES_DIR = path.join(PROJECT_ROOT, 'src', 'i18n', 'locales');

const GITHUB_API_BASE =
  'https://api.github.com/repos/slepher/x4-station-calculator/contents/src/assets';

async function fetchGithubRaw(relPath) {
  const res = await fetch(`${GITHUB_API_BASE}/${relPath}`, {
    headers: {
      'User-Agent': 'X4-Production-Storage-Calculator',
      Accept: 'application/vnd.github.raw+json',
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${relPath}: HTTP ${res.status}`);
  }
  return res.json();
}

function mapWareGroup(rawWare) {
  if (
    rawWare.id.includes('terran') ||
    [
      'computronicsubstrate',
      'siliconcarbide',
      'metallicmicrolattice',
      'proteinpaste',
      'stimulants',
    ].includes(rawWare.id)
  ) {
    return 'terran';
  }
  switch (rawWare.group) {
    case 'minerals':
    case 'ice':
      return 'minerals';
    case 'gases':
      return 'gases';
    case 'energy':
      return 'energy';
    case 'refined':
    case 'water':
      return 'refined';
    case 'hightech':
      return 'hightech';
    case 'shiptech':
      return 'shiptech';
    case 'agricultural':
      return 'agricultural';
    case 'food':
    case 'pharmaceutical':
      return 'food_medical';
    default:
      return 'intermediate';
  }
}

function normalizeMethod(mod) {
  if (mod.method === 'recycling' || mod.type === 'processingmodule') {
    return 'scrap';
  }
  if (mod.method === 'default' || mod.method === 'none') {
    if (['terran', 'boron', 'split'].includes(mod.race)) {
      return mod.race;
    }
    return 'universal';
  }
  if (mod.method === 'argon') {
    return 'argon';
  }
  return mod.method;
}

async function main() {
  const args = process.argv.slice(2);
  const localIdx = args.indexOf('--local');
  const verIdx = args.indexOf('--version');

  let versionFolder = verIdx >= 0 ? args[verIdx + 1] : '9.0-Empire';

  // Discover all active locale files in src/i18n/locales/*.json
  const localeFiles = fs
    .readdirSync(LOCALES_DIR)
    .filter((f) => f.endsWith('.json'));
  const localeCodes = localeFiles.map((f) => path.basename(f, '.json'));

  let waresRaw, modulesRaw, consumptionRaw;
  const officialLocales = {};

  if (localIdx >= 0 && args[localIdx + 1]) {
    const dir = path.resolve(args[localIdx + 1]);
    waresRaw = JSON.parse(fs.readFileSync(path.join(dir, 'wares.json'), 'utf8'));
    modulesRaw = JSON.parse(fs.readFileSync(path.join(dir, 'modules.json'), 'utf8'));
    consumptionRaw = JSON.parse(
      fs.readFileSync(path.join(dir, 'consumption.json'), 'utf8')
    );
    for (const code of localeCodes) {
      const locPath = path.join(dir, `${code}.json`);
      if (fs.existsSync(locPath)) {
        officialLocales[code] = JSON.parse(fs.readFileSync(locPath, 'utf8'));
      }
    }
  } else {
    if (verIdx < 0) {
      const versionsJson = await fetchGithubRaw('versions.json');
      const latest =
        versionsJson.versions.find(
          (v) => v.version === versionsJson.current_version && !v.beta
        ) ?? versionsJson.versions[versionsJson.versions.length - 1];
      if (latest?.folder_name) versionFolder = latest.folder_name;
    }
    console.log(
      `Syncing official X4 dataset [${versionFolder}] for locales [${localeCodes.join(', ')}]...`
    );
    const prefix = `x4_game_data/${versionFolder}`;
    [waresRaw, modulesRaw, consumptionRaw] = await Promise.all([
      fetchGithubRaw(`${prefix}/data/wares.json`),
      fetchGithubRaw(`${prefix}/data/modules.json`),
      fetchGithubRaw(`${prefix}/data/consumption.json`),
    ]);
    for (const code of localeCodes) {
      try {
        officialLocales[code] = await fetchGithubRaw(`${prefix}/locales/${code}.json`);
      } catch {
        console.warn(`Warning: upstream locale ${code}.json not found; falling back to English.`);
      }
    }
  }

  const prodModules = modulesRaw.filter(
    (m) =>
      (m.type === 'production' || m.type === 'processingmodule') &&
      m.isPlayerBlueprint &&
      m.cycleTime > 0 &&
      Object.keys(m.outputs || {}).length > 0
  );

  const producedWareIds = new Set();
  for (const m of prodModules) {
    for (const outId of Object.keys(m.outputs)) {
      producedWareIds.add(outId);
    }
  }

  // 1. Language-neutral Wares
  const validTransports = new Set(['container', 'solid', 'liquid']);
  const wares = waresRaw
    .filter((w) => validTransports.has(w.transport))
    .map((w) => {
      const isRaw = !producedWareIds.has(w.id);
      return {
        id: w.id,
        nameId: w.nameId,
        fallbackName: w.name,
        volume: w.volume,
        transport: w.transport,
        group: mapWareGroup(w),
        ...(isRaw ? { isRaw: true } : {}),
        avgPrice: w.price,
      };
    });

  const groupOrder = {
    minerals: 1,
    gases: 2,
    energy: 3,
    refined: 4,
    intermediate: 5,
    hightech: 6,
    shiptech: 7,
    terran: 8,
    agricultural: 9,
    food_medical: 10,
    custom: 11,
  };
  wares.sort(
    (a, b) =>
      (groupOrder[a.group] ?? 99) - (groupOrder[b.group] ?? 99) ||
      a.id.localeCompare(b.id)
  );

  const validWareSet = new Set(wares.map((w) => w.id));

  // 2. Language-neutral Recipes (plus metadata for multi-output translation generation)
  const recipes = [];
  const multiOutputMeta = new Map(); // recipeId -> { baseNameId, baseFallback, primaryWareId }

  for (const m of prodModules) {
    const cyclesPerHour = 3600 / m.cycleTime;
    const method = normalizeMethod(m);

    const inputs = Object.entries(m.inputs || {})
      .filter(([wId]) => validWareSet.has(wId))
      .map(([wareId, hourlyAmt]) => ({
        wareId,
        amount: Math.round((hourlyAmt / cyclesPerHour) * 1000) / 1000,
      }));

    const outEntries = Object.entries(m.outputs || {}).filter(([wId]) =>
      validWareSet.has(wId)
    );

    if (outEntries.length === 1) {
      const [outputWareId, hourlyOut] = outEntries[0];
      recipes.push({
        id: m.id,
        nameId: m.nameId,
        fallbackName: m.name,
        outputWareId,
        outputAmount: Math.round((hourlyOut / cyclesPerHour) * 1000) / 1000,
        cycleTime: m.cycleTime,
        method,
        inputs,
        workforceMax: m.workforce?.needed ?? 0,
        workforceBonus: m.workforce?.maxBonus ?? 0,
        ...(outputWareId === 'energycells' ? { affectedBySunlight: true } : {}),
      });
    } else if (outEntries.length > 1) {
      for (const [primaryWareId, primaryHourly] of outEntries) {
        const primaryWare = wares.find((w) => w.id === primaryWareId);
        const byproducts = outEntries
          .filter(([wId]) => wId !== primaryWareId)
          .map(([wareId, hourlyAmt]) => ({
            wareId,
            amount: Math.round((hourlyAmt / cyclesPerHour) * 1000) / 1000,
          }));

        const recId = `${m.id}_${primaryWareId}`;
        multiOutputMeta.set(recId, {
          baseNameId: m.nameId,
          baseFallback: m.name,
          primaryWareId,
        });

        recipes.push({
          id: recId,
          nameId: m.nameId,
          fallbackName: `${m.name} (${primaryWare?.fallbackName ?? primaryWareId})`,
          outputWareId: primaryWareId,
          outputAmount: Math.round((primaryHourly / cyclesPerHour) * 1000) / 1000,
          byproducts,
          cycleTime: m.cycleTime,
          method,
          inputs,
          workforceMax: m.workforce?.needed ?? 0,
          workforceBonus: m.workforce?.maxBonus ?? 0,
        });
      }
    }
  }

  // 3. Language-neutral Habitats
  const raceConfigs = [
    { raceKey: 'default', habModuleId: 'module_arg_hab_l_01', id: 'hab_argon' },
    { raceKey: 'teladi', habModuleId: 'module_tel_hab_l_01', id: 'hab_teladi' },
    { raceKey: 'paranid', habModuleId: 'module_par_hab_l_01', id: 'hab_paranid' },
    { raceKey: 'split', habModuleId: 'module_spl_hab_l_01', id: 'hab_split' },
    { raceKey: 'terran', habModuleId: 'module_ter_hab_l_01', id: 'hab_terran' },
    { raceKey: 'boron', habModuleId: 'module_bor_hab_l_01', id: 'hab_boron' },
  ];

  const habitats = raceConfigs
    .filter((rc) => consumptionRaw[rc.raceKey])
    .map((rc) => {
      const habMod = modulesRaw.find((m) => m.id === rc.habModuleId);
      const busy = consumptionRaw[rc.raceKey].busy || {};
      return {
        id: rc.id,
        nameId: habMod?.nameId,
        fallbackName: habMod?.name || rc.id,
        largeModuleCapacity: habMod?.workforce?.capacity ?? 1000,
        consumptions: Object.entries(busy).map(([wareId, perPersonPerHour]) => ({
          wareId,
          amountPer1000PerHour:
            Math.round(Number(perPersonPerHour) * 1000 * 100) / 100,
        })),
      };
    });

  // 4. Language-neutral Storage Modules
  const storageModuleIds = [
    { id: 'sto_cont_s', modId: 'module_arg_stor_container_s_01', size: 'S' },
    { id: 'sto_cont_m', modId: 'module_arg_stor_container_m_01', size: 'M' },
    { id: 'sto_cont_l', modId: 'module_arg_stor_container_l_01', size: 'L' },
    { id: 'sto_sol_s', modId: 'module_arg_stor_solid_s_01', size: 'S' },
    { id: 'sto_sol_m', modId: 'module_arg_stor_solid_m_01', size: 'M' },
    { id: 'sto_sol_l', modId: 'module_arg_stor_solid_l_01', size: 'L' },
    { id: 'sto_liq_s', modId: 'module_arg_stor_liquid_s_01', size: 'S' },
    { id: 'sto_liq_m', modId: 'module_arg_stor_liquid_m_01', size: 'M' },
    { id: 'sto_liq_l', modId: 'module_arg_stor_liquid_l_01', size: 'L' },
  ];

  const storageModules = storageModuleIds.map((item) => {
    const mod = modulesRaw.find((m) => m.id === item.modId);
    return {
      id: item.id,
      nameId: mod?.nameId,
      fallbackName: mod?.name || item.id,
      transport: mod?.cargo?.type ?? 'container',
      size: item.size,
      capacity: mod?.cargo?.capacity ?? 1000000,
    };
  });

  // Write language-neutral defaultX4Database.ts
  const dbObject = {
    schemaVersion: '3.0.0',
    gameVersion: versionFolder,
    updatedAt: new Date().toISOString().slice(0, 10),
    wares,
    recipes,
    habitats,
    storageModules,
  };

  const tsContent = `// AUTO-GENERATED LANGUAGE-NEUTRAL X4 DATABASE (${versionFolder})
// Translations are decoupled into per-language JSON files under \`src/i18n/locales/<lang>.json\`.
// Run \`npm run sync-data\` to re-sync game stats and all locale dictionaries when X4 10.0 releases.

import type { X4Database } from '../types/x4';

export const DEFAULT_X4_DATABASE: X4Database = ${JSON.stringify(dbObject, null, 2)};
`;

  fs.writeFileSync(OUTPUT_TS_PATH, tsContent, 'utf8');
  console.log(
    `Generated language-neutral database: ${wares.length} wares, ${recipes.length} recipes, ${habitats.length} habitats, ${storageModules.length} storage specs.`
  );

  // 5. Inject official entity translations into every locale file in src/i18n/locales/*.json
  for (const fileName of localeFiles) {
    const code = path.basename(fileName, '.json');
    const filePath = path.join(LOCALES_DIR, fileName);
    const localeBundle = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const dict = officialLocales[code] || officialLocales['en'] || {};
    const mainPrefix = localeBundle.ui?.coProducedMainPrefix || '';

    const wareTrans = {};
    for (const w of wares) {
      wareTrans[w.id] = (w.nameId && dict[w.nameId]) || w.fallbackName;
    }

    const recipeTrans = {};
    for (const r of recipes) {
      if (multiOutputMeta.has(r.id)) {
        const meta = multiOutputMeta.get(r.id);
        const baseName = (meta.baseNameId && dict[meta.baseNameId]) || meta.baseFallback;
        const wareLabel = wareTrans[meta.primaryWareId] || meta.primaryWareId;
        recipeTrans[r.id] = mainPrefix
          ? `${baseName} (${mainPrefix} ${wareLabel})`
          : `${baseName} (${wareLabel})`;
      } else {
        recipeTrans[r.id] = (r.nameId && dict[r.nameId]) || r.fallbackName;
      }
    }

    const habitatTrans = {};
    for (const h of habitats) {
      habitatTrans[h.id] = (h.nameId && dict[h.nameId]) || h.fallbackName;
    }

    const storageTrans = {};
    for (const s of storageModules) {
      storageTrans[s.id] = (s.nameId && dict[s.nameId]) || s.fallbackName;
    }

    localeBundle.entities = {
      wares: wareTrans,
      recipes: recipeTrans,
      habitats: habitatTrans,
      storage: storageTrans,
    };

    fs.writeFileSync(filePath, JSON.stringify(localeBundle, null, 2) + '\n', 'utf8');
    console.log(`Updated locale bundle: src/i18n/locales/${fileName}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
