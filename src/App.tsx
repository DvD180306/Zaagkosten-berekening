import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Calculator,
  Settings,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Scissors,
  Truck,
  Factory,
  Search,
  ChevronDown,
  X,
  Trash2,
  Layers,
  Archive,
  Coins,
  Plus,
  RotateCcw,
  CloudDownload,
  Package,
  Unlock,
  Edit2,
  Info,
  Trophy,
  ThumbsUp,
  ChevronRight,
  MousePointer2,
  AlertTriangle,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceDot,
  ReferenceLine,
} from "recharts";

// --- CONSTANTEN & CONFIGURATIE ---

const GOOGLE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vRjNf1x2CaakxK26ahRfSuxA3S9vnfrVSeBGz-WZmsdGej8GDLkTPmjNlurFi4iAx-kNlwTK8tN-qwO/pub?output=csv";

const DEFAULT_CONFIG = {
  uurtarief: 50.0,
  zaagbladPrijs: 232.05,
  // Advanced settings:
  machineKosten: 15.0,
  instelTijd: 120,
  handlingTijd: 10,
  handlingWeightFactor: 1.0,
  zaagVerlies: 2.0,
};

const CONFIG_LABELS = {
  uurtarief: "Uurtarief (€/u)",
  zaagbladPrijs: "Prijs Zaagblad (€)",
  machineKosten: "Machinekosten (€/u)",
  instelTijd: "Insteltijd (seconden)",
  handlingTijd: "Basis Handlingstijd (sec/stuk)",
  handlingWeightFactor: "Extra tijd per KG (sec/kg)",
  zaagVerlies: "Zaagverlies (mm)",
};

// Categorieën voor de settings modal
const BASIC_SETTINGS = ["uurtarief", "zaagbladPrijs"];
const ADVANCED_SETTINGS = [
  "machineKosten",
  "instelTijd",
  "handlingTijd",
  "handlingWeightFactor",
  "zaagVerlies",
];

const SHAPES = {
  ROUND: { id: "round", label: "Rond (Massief)" },
  RECT: { id: "rect", label: "Vierkant / Strip" },
  TUBE_R: { id: "tube_round", label: "Buis (Rond)" },
  TUBE_S: { id: "tube_square", label: "Koker (Vierkant)" },
  HEX: { id: "hex", label: "Zeskant" },
};

const SUPPLIERS = [
  { id: "auto", name: "Automatisch (Goedkoopste)", isAuto: true },
  { id: "ods", name: "ODS", isAuto: false },
  { id: "ob", name: "O.B.", isAuto: false },
  { id: "hemimex", name: "Hemimex", isAuto: false },
  { id: "valbruna", name: "Valbruna", isAuto: false },
  { id: "other", name: "Andere leverancier (Gemiddeld)", isAuto: false },
];

// --- LOGICA & PARSING ---

const mapSupplierToId = (rawName) => {
  if (!rawName) return null;
  const lower = rawName.toLowerCase().trim();
  if (lower.includes("ods")) return "ods";
  if (lower.includes("hemimex")) return "hemimex";
  if (lower.includes("valbruna")) return "valbruna";
  if (
    lower === "ob" ||
    lower === "o.b." ||
    lower === "o.b" ||
    /(^|\s)o\.?b\.?($|\s)/.test(lower)
  ) {
    return "ob";
  }
  return null;
};

const guessCategoryAndPrice = (name, csvCategory = "", csvPrice = 0) => {
  const n = name.toLowerCase();
  const c = csvCategory ? String(csvCategory).toLowerCase() : "";

  const build = (cat, density, defaultPrice) => ({
    cat,
    density,
    price: csvPrice > 0 ? parseFloat(csvPrice) : defaultPrice,
  });

  if (
    c.includes("kunststof") ||
    c.match(/(pom|hmpe|nylon|pa6|peek|ptfe|teflon|ertalon|petp|abs)/)
  ) {
    return build("Kunststof", 1400, 21.72);
  }
  if (c.includes("messing")) return build("Messing", 8500, 9.18);
  if (c.includes("koper") || c.includes("brons") || c.includes("rg7")) {
    return build("Brons/Koper", 8900, 17.68);
  }
  if (c.includes("alu")) return build("Aluminium", 2700, 7.83);
  if (
    c.includes("rvs") ||
    c.includes("inox") ||
    c.includes("304") ||
    c.includes("316")
  ) {
    return build("RVS", 8000, 7.41);
  }
  if (c.includes("titanium")) return build("Titanium", 4500, 40.0);
  if (
    c.includes("speciaal") ||
    c.includes("tool") ||
    c.includes("1.2") ||
    c.includes("hardox")
  ) {
    return build("Overige (Speciaal)", 7850, 18.93);
  }
  if (
    c.includes("staal") ||
    c.includes("st.") ||
    c.includes("ijzer") ||
    c.includes("s235") ||
    c.includes("s355")
  ) {
    return build("Standaard Staal", 7850, 3.66);
  }

  if (
    n.match(
      /(pom|hmpe|nylon|pa6|peek|ptfe|teflon|kunststof|werkstof-s|ertalon|petp|abs)/
    )
  )
    return build("Kunststof", 1400, 21.72);
  if (n.match(/(koper|brons|cusn|rg7|ampco|cucrzr)/) && !n.includes("messing"))
    return build("Brons/Koper", 8900, 17.68);
  if (n.includes("messing")) return build("Messing", 8500, 9.18);
  if (n.match(/(alu|toolingplate|6082|5083|7075)/))
    return build("Aluminium", 2700, 7.83);
  if (n.match(/(rvs|304|316|inox|nitronic|1\.4)/))
    return build("RVS", 8000, 7.41);
  if (
    n.includes("titanium") ||
    n.match(/(toolsteel|1\.2|1\.2379|hardox|böhler|stavax|elmax|vanadis)/)
  )
    return build("Overige (Speciaal)", 7850, 18.93);

  return build("Standaard Staal", 7850, 3.66);
};

const parseMaterialInfo = (nameString) => {
  const name = nameString.toLowerCase();
  let detectedShape = SHAPES.ROUND.id;
  let d = 0,
    w = 0,
    h = 0,
    wall = 0,
    l = 0;
  let hasMatch = false;

  const clean = (s) => s.replace(",", ".");
  const matchDia = name.match(/[øØ]\s*(\d+[.,]?\d*)/);
  if (matchDia) {
    d = parseFloat(clean(matchDia[1]));
    hasMatch = true;
  } else {
    const matchHyphen = name.match(/[-\u2010-\u2015\u2212]\s*(\d+[.,]?\d*)/);
    if (matchHyphen) {
      d = parseFloat(clean(matchHyphen[1]));
      hasMatch = true;
    }
  }

  const matchDims = name.match(
    /(\d+[.,]?\d*)\s*[xX*]\s*(\d+[.,]?\d*)(?:\s*[xX*]\s*(\d+[.,]?\d*))?/
  );

  if (name.includes("koker")) {
    detectedShape = SHAPES.TUBE_S.id;
    if (matchDims) {
      w = parseFloat(clean(matchDims[1]));
      h = parseFloat(clean(matchDims[2]));
      if (matchDims[3]) wall = parseFloat(clean(matchDims[3]));
      hasMatch = true;
    }
  } else if (
    name.includes("strip") ||
    name.includes("plaat") ||
    name.includes("flat") ||
    name.includes("plat")
  ) {
    detectedShape = SHAPES.RECT.id;
    if (matchDims) {
      const v1 = parseFloat(clean(matchDims[1]));
      const v2 = parseFloat(clean(matchDims[2]));
      const v3 = matchDims[3] ? parseFloat(clean(matchDims[3])) : null;
      if (v3 !== null) {
        w = v1;
        l = v2;
        h = v3;
      } else {
        w = Math.max(v1, v2);
        h = Math.min(v1, v2);
      }
      hasMatch = true;
    } else if (name.includes("plaat") || name.includes("strip")) {
      const matchThick = name.match(/(\d+[.,]?\d*)\s*(?:mm)?\s*dik/);
      if (matchThick) {
        h = parseFloat(clean(matchThick[1]));
        hasMatch = true;
      }
    }
  } else if (
    name.includes("buis") ||
    (name.includes("ø") && matchDims && !name.includes("trapezium"))
  ) {
    detectedShape = SHAPES.TUBE_R.id;
    if (d === 0 && matchDims) {
      d = parseFloat(clean(matchDims[1]));
      hasMatch = true;
    }
    if (matchDims && matchDims[2]) wall = parseFloat(clean(matchDims[2]));
  } else if (name.includes("zeskant")) {
    detectedShape = SHAPES.HEX.id;
    const matchHex = name.match(/zeskant\s*-?\s*(\d+[.,]?\d*)/);
    if (matchHex) {
      d = parseFloat(clean(matchHex[1]));
      hasMatch = true;
    } else if (matchDia) {
      d = parseFloat(clean(matchDia[1]));
      hasMatch = true;
    }
  } else if (name.includes("vierkant")) {
    detectedShape = SHAPES.RECT.id;
    const matchSq = name.match(/vierkant\s*-?\s*(\d+[.,]?\d*)/);
    if (matchSq) {
      w = parseFloat(clean(matchSq[1]));
      h = w;
      hasMatch = true;
    }
  } else if (name.includes("trapezium") || name.match(/\btr\s*\d/)) {
    detectedShape = SHAPES.ROUND.id;
    const matchTR = name.match(/tr\s*-?\s*(\d+)/) || matchDims;
    if (matchTR) {
      d = parseFloat(clean(matchTR[1]));
      hasMatch = true;
    }
  } else if (matchDims && !name.includes("ø")) {
    detectedShape = SHAPES.RECT.id;
    const v1 = parseFloat(clean(matchDims[1]));
    const v2 = parseFloat(clean(matchDims[2]));
    w = Math.max(v1, v2);
    h = Math.min(v1, v2);
    hasMatch = true;
  }

  if (detectedShape === SHAPES.ROUND.id && d === 0) d = 50;
  if (detectedShape === SHAPES.TUBE_R.id && d === 0) d = 50;
  if (detectedShape === SHAPES.RECT.id && w === 0) {
    w = 50;
    if (h === 0) h = 10;
  }
  if (detectedShape === SHAPES.TUBE_S.id && w === 0) {
    w = 40;
    h = 40;
    wall = 3;
  }

  return { shape: detectedShape, d, w, h, wall, l, hasMatch };
};

const processImportedData = (rawData) => {
  return rawData.map((row, index) => {
    const safeRow = {};
    Object.keys(row).forEach((key) => {
      safeRow[key.toLowerCase().trim()] = row[key];
    });

    const name =
      safeRow["omschrijving"] || safeRow["description"] || `Materiaal ${index}`;

    let categoryRaw =
      safeRow["soort"] ||
      safeRow["groep"] ||
      safeRow["kwaliteit"] ||
      safeRow["materiaal"] ||
      safeRow["grade"] ||
      "";

    let preferredSupplierRaw =
      safeRow["voorkeursleverancier"] ||
      safeRow["leverancier"] ||
      safeRow["voorkeur"] ||
      "";

    if (!preferredSupplierRaw) {
      const levKey = Object.keys(safeRow).find(
        (k) =>
          k.includes("leverancier") ||
          k.includes("voorkeur") ||
          k === "lev" ||
          k === "lev."
      );
      if (levKey) preferredSupplierRaw = safeRow[levKey];
    }

    let stockRaw = 0;
    let stockFound = false;
    const stockKeys = ["voorraad", "stock", "magazijn", "rest", "lengte"];

    for (const key of stockKeys) {
      if (safeRow[key] !== undefined) {
        let val = safeRow[key];
        if (typeof val === "string") val = parseFloat(val.replace(",", "."));
        if (!isNaN(val) && val >= 0) {
          stockRaw = val;
          stockFound = true;
          break;
        }
      }
    }

    let priceRaw = 0;
    if (safeRow["prijs"]) {
      if (typeof safeRow["prijs"] === "number") priceRaw = safeRow["prijs"];
      else priceRaw = parseFloat(safeRow["prijs"].toString().replace(",", "."));
    }

    const { cat, density, price } = guessCategoryAndPrice(
      name,
      categoryRaw,
      priceRaw
    );
    const parsed = parseMaterialInfo(name);

    const explicitD = parseFloat(
      safeRow["diameter"]?.toString().replace(",", ".")
    );
    const explicitW = parseFloat(
      safeRow["width"]?.toString().replace(",", ".")
    );
    const explicitH = parseFloat(
      safeRow["height"]?.toString().replace(",", ".")
    );
    const explicitL = parseFloat(
      safeRow["length"]?.toString().replace(",", ".")
    );

    if (explicitD > 0) {
      parsed.d = explicitD;
      parsed.hasMatch = true;
    }
    if (explicitW > 0) {
      parsed.w = explicitW;
      parsed.hasMatch = true;
    }
    if (explicitH > 0) {
      parsed.h = explicitH;
      parsed.hasMatch = true;
    }
    if (explicitL > 0) {
      parsed.l = explicitL;
    }

    return {
      id: 1000 + index,
      name: name,
      category: cat,
      density,
      price,
      defaultParams: parsed,
      preferredSupplier: preferredSupplierRaw,
      stock: stockFound ? stockRaw : undefined,
    };
  });
};

const parseCSV = (text) => {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  if (lines.length < 2) return [];

  let separator = lines[0].includes(";") ? ";" : ",";

  const splitCSVLine = (line) => {
    const result = [];
    let start = 0;
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') inQuotes = !inQuotes;
      else if (line[i] === separator && !inQuotes) {
        let field = line.substring(start, i).trim();
        if (field.startsWith('"') && field.endsWith('"'))
          field = field.substring(1, field.length - 1);
        result.push(field.replace(/""/g, '"'));
        start = i + 1;
      }
    }
    let lastField = line.substring(start).trim();
    if (lastField.startsWith('"') && lastField.endsWith('"'))
      lastField = lastField.substring(1, lastField.length - 1);
    result.push(lastField.replace(/""/g, '"'));
    return result;
  };

  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const values = splitCSVLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = values[i] || "";
    });
    return obj;
  });
};

const DEMO_MATERIALS = [
  {
    id: 1,
    name: "RVS 304 Ø50",
    category: "RVS",
    density: 8000,
    price: 5,
    defaultParams: {
      shape: "round",
      d: 50,
      w: 0,
      h: 0,
      wall: 0,
      l: 0,
      hasMatch: true,
    },
    preferredSupplier: "ODS",
    stock: 12000,
  },
  {
    id: 2,
    name: "Alu 6082 Strip 100x10",
    category: "Aluminium",
    density: 2700,
    price: 7,
    defaultParams: {
      shape: "rect",
      d: 0,
      w: 100,
      h: 10,
      wall: 0,
      l: 0,
      hasMatch: true,
    },
    preferredSupplier: "OB",
    stock: 0,
  },
];

const getProcessParameters = (category) => {
  switch (category) {
    case "RVS":
      return { speed: 2.5, life: 600 };
    case "Overige (Speciaal)":
    case "Toolsteel Hard":
      return { speed: 2.0, life: 350 };
    case "Aluminium":
      return { speed: 4.5, life: 2500 };
    case "Brons/Koper":
    case "Messing":
      return { speed: 3.0, life: 1800 };
    case "Kunststof":
      return { speed: 6.0, life: 5000 };
    case "Titanium":
      return { speed: 1.5, life: 300 };
    default:
      return { speed: 3.0, life: 1200 };
  }
};

const formatCurrency = (val) =>
  new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(val);
const formatNumber = (val) =>
  new Intl.NumberFormat("nl-NL", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(val);

// --- COMPONENTS ---

const CleanInput = ({
  value,
  onChange,
  className,
  placeholder,
  disabled = false,
}) => (
  <input
    type="number"
    className={`${className} transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
      disabled ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""
    }`}
    value={value === 0 || value === null ? "" : value}
    onChange={(e) => {
      if (disabled) return;
      const val = e.target.value;
      onChange(val === "" ? 0 : parseFloat(val));
    }}
    readOnly={disabled}
    onFocus={(e) => !disabled && e.target.select()}
    placeholder={placeholder}
  />
);

const SettingsModal = ({ config, onSave, onClose, onReset, lastSync }) => {
  const [localConfig, setLocalConfig] = useState(config);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleChange = (key, val) =>
    setLocalConfig((prev) => ({ ...prev, [key]: parseFloat(val) || 0 }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-300 animate-in fade-in zoom-in duration-200">
        <div className="bg-slate-800 p-4 flex justify-between items-center text-white">
          <h3 className="font-bold flex items-center gap-2">
            <Settings size={18} /> Instellingen
          </h3>
          <button onClick={onClose} className="hover:bg-slate-700 p-1 rounded">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-6">
          {lastSync && (
            <div className="bg-green-50 p-3 rounded-lg border border-green-100 flex items-center gap-2 text-xs text-green-800">
              <CloudDownload size={14} />
              <span>
                Gesynchroniseerd met Google Sheets (
                {new Date(lastSync).toLocaleTimeString()})
              </span>
            </div>
          )}

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {BASIC_SETTINGS.map((key) => (
                <div key={key}>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    {CONFIG_LABELS[key] || key}
                  </label>
                  <input
                    type="number"
                    className="w-full p-2 border border-slate-300 rounded mt-1 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                    value={localConfig[key]}
                    onChange={(e) => handleChange(key, e.target.value)}
                  />
                </div>
              ))}

              {showAdvanced &&
                ADVANCED_SETTINGS.map((key) => (
                  <div key={key} className="animate-in fade-in zoom-in-95">
                    <label className="text-[10px] font-bold text-indigo-500 uppercase">
                      {CONFIG_LABELS[key] || key}
                    </label>
                    <input
                      type="number"
                      className="w-full p-2 border border-indigo-200 bg-indigo-50/30 rounded mt-1 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                      value={localConfig[key]}
                      onChange={(e) => handleChange(key, e.target.value)}
                    />
                  </div>
                ))}
            </div>

            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full text-xs font-semibold text-slate-500 hover:text-slate-700 flex items-center justify-center gap-1 py-2 border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {showAdvanced ? (
                <>Verberg geavanceerde instellingen</>
              ) : (
                <>
                  Toon geavanceerde instellingen <ChevronDown size={14} />
                </>
              )}
            </button>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              onClick={() => onSave(localConfig)}
              className="flex-1 bg-indigo-600 text-white font-bold py-3 rounded-xl hover:bg-indigo-700 transition flex items-center justify-center gap-2 shadow-lg"
            >
              Opslaan
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 mt-2">
            <button
              onClick={() => {
                if (
                  window.confirm("Weet je zeker dat je alles wilt resetten?")
                ) {
                  onReset();
                  onClose();
                }
              }}
              className="w-full text-red-400 text-xs font-semibold py-2 hover:bg-red-50 rounded transition flex items-center justify-center gap-1"
            >
              <RotateCcw size={14} /> Reset naar fabrieksinstellingen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SingleBarRow = ({
  tradeLength,
  productLength,
  sawLoss,
  itemsInThisBar,
  label,
  minStockLength,
}) => {
  const totalProductMm = itemsInThisBar * productLength;
  const totalSawMm = itemsInThisBar * sawLoss;
  const totalRestMm = Math.max(0, tradeLength - totalProductMm - totalSawMm);
  const isScrap = totalRestMm < minStockLength;
  const productPct = (totalProductMm / tradeLength) * 100;
  const sawPct = (totalSawMm / tradeLength) * 100;
  const restPct = (totalRestMm / tradeLength) * 100;

  return (
    <div className="mb-4 last:mb-0">
      <div className="flex justify-between text-[11px] mb-1.5 font-bold text-slate-500 uppercase tracking-wider">
        <span>{label}</span>
        <span>
          {itemsInThisBar} stuks{" "}
          <span className={`${isScrap ? "text-red-500" : "text-emerald-600"}`}>
            ({formatNumber(totalRestMm)}mm {isScrap ? "afval" : "retour"})
          </span>
        </span>
      </div>
      <div className="w-full h-10 rounded-lg overflow-hidden flex shadow-inner text-[10px] font-bold text-white leading-tight cursor-default select-none border border-slate-300 relative bg-slate-100">
        <div
          style={{ width: `${productPct}%` }}
          className="bg-emerald-500 flex items-center justify-center relative group hover:bg-emerald-600 transition-colors shadow-[inset_-1px_0_0_rgba(255,255,255,0.2)]"
        >
          {productPct > 10 && <span className="drop-shadow-md">Product</span>}
        </div>
        <div
          style={{ width: `${sawPct}%` }}
          className="bg-amber-400 flex items-center justify-center relative group hover:bg-amber-500 transition-colors border-l border-r border-white/20"
        ></div>
        <div
          style={{ width: `${restPct}%` }}
          className={`flex items-center justify-center relative group transition-colors ${
            !isScrap
              ? "bg-[url('https://www.transparenttextures.com/patterns/diagmonds-light.png')] bg-emerald-100 text-emerald-700 shadow-inner"
              : "bg-red-500 hover:bg-red-600 text-white shadow-[inset_1px_0_0_rgba(0,0,0,0.1)]"
          }`}
        >
          {restPct > 15 && (
            <span className={!isScrap ? "font-semibold" : "drop-shadow-md"}>
              {!isScrap ? "Voorraad" : "Afval"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const VisualWasteBar = ({
  tradeLength,
  productLength,
  sawLoss,
  piecesPerBar,
  totalRequired,
  minStockLength,
  setMinStockLength,
}) => {
  if (!piecesPerBar || piecesPerBar === 0) return null;
  const totalBarsNeeded = Math.ceil(totalRequired / piecesPerBar);
  const barsToRender = [];

  if (totalBarsNeeded <= 3) {
    for (let i = 0; i < totalBarsNeeded; i++) barsToRender.push(i);
  } else {
    barsToRender.push(0);
    barsToRender.push(1);
    barsToRender.push("spacer");
    barsToRender.push(totalBarsNeeded - 1);
  }

  const itemsInLast = totalRequired % piecesPerBar;
  const countStandardBars = totalBarsNeeded - (itemsInLast > 0 ? 1 : 0);
  const countLastBar = itemsInLast > 0 ? 1 : 0;

  const stdRestMm = Math.max(
    0,
    tradeLength - piecesPerBar * productLength - piecesPerBar * sawLoss
  );
  const stdRestIsStock = stdRestMm >= minStockLength;
  const lastItems = itemsInLast === 0 ? piecesPerBar : itemsInLast;
  const lastRestMm = Math.max(
    0,
    tradeLength - lastItems * productLength - lastItems * sawLoss
  );
  const lastRestIsStock = lastRestMm >= minStockLength;

  const grandTotalProductMm = totalRequired * productLength;
  const grandTotalSawMm = totalRequired * sawLoss;
  let grandTotalStockMm =
    (stdRestIsStock ? stdRestMm * countStandardBars : 0) +
    (countLastBar > 0 && lastRestIsStock ? lastRestMm : 0);
  let grandTotalScrapMm =
    (!stdRestIsStock ? stdRestMm * countStandardBars : 0) +
    (countLastBar > 0 && !lastRestIsStock ? lastRestMm : 0);
  const grandTotalBoughtMm = totalBarsNeeded * tradeLength;

  const dataRows = [
    {
      label: "Product (Netto)",
      color: "bg-emerald-500",
      mm: grandTotalProductMm,
      pct: (grandTotalProductMm / grandTotalBoughtMm) * 100,
      textColor: "text-emerald-900",
    },
    {
      label: "Zaagverlies",
      color: "bg-amber-400",
      mm: grandTotalSawMm,
      pct: (grandTotalSawMm / grandTotalBoughtMm) * 100,
      textColor: "text-amber-900",
    },
    {
      label: "Rest (Naar Voorraad)",
      color: "bg-emerald-200 border border-emerald-300",
      mm: grandTotalStockMm,
      pct: (grandTotalStockMm / grandTotalBoughtMm) * 100,
      icon: <Archive size={16} className="inline mr-2 text-emerald-600" />,
      textColor: "text-emerald-800",
    },
    {
      label: "Afval (Schroot)",
      color: "bg-red-500",
      mm: grandTotalScrapMm,
      pct: (grandTotalScrapMm / grandTotalBoughtMm) * 100,
      icon: <Trash2 size={16} className="inline mr-2 text-red-100" />,
      textColor: "text-red-900",
    },
  ];

  return (
    <div className="w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 border-b border-slate-300 pb-4">
        <div className="flex items-center gap-2 text-slate-800 font-bold text-lg">
          <div className="p-2 bg-indigo-100 rounded-lg text-indigo-600 border border-indigo-200">
            <Layers size={20} />
          </div>
          <span>Nesting & Verdeling</span>
        </div>
        <div className="flex items-center gap-3 bg-white p-1 rounded-lg border border-slate-300 shadow-sm self-end sm:self-auto">
          <span className="text-slate-500 font-semibold text-xs uppercase px-2">
            Voorraad grens:
          </span>
          <div className="relative flex items-center">
            <CleanInput
              value={minStockLength}
              onChange={setMinStockLength}
              className="w-24 pl-3 pr-8 py-1.5 rounded-md border border-slate-300 text-right font-mono font-bold text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              placeholder="0"
            />
            <span className="absolute right-2 text-xs text-slate-400 font-medium pointer-events-none">
              mm
            </span>
          </div>
        </div>
      </div>
      <div className="bg-slate-50 p-5 rounded-2xl border border-slate-300 mb-8 shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]">
        {barsToRender.map((barIndex) => {
          if (barIndex === "spacer")
            return (
              <div
                key="spacer"
                className="py-4 flex items-center justify-center gap-2"
              >
                <div className="h-px bg-slate-300 w-12"></div>
                <span className="text-xs text-slate-400 font-medium italic">
                  + {totalBarsNeeded - 3} identieke volle staven
                </span>
                <div className="h-px bg-slate-300 w-12"></div>
              </div>
            );
          const isLastBar = barIndex === totalBarsNeeded - 1;
          const countInThisBar = isLastBar
            ? itemsInLast === 0
              ? piecesPerBar
              : itemsInLast
            : piecesPerBar;
          return (
            <SingleBarRow
              key={barIndex}
              label={`Staf #${barIndex + 1} ${
                isLastBar ? "(Laatste / Restant)" : "(Volle lengte)"
              }`}
              tradeLength={tradeLength}
              productLength={productLength}
              sawLoss={sawLoss}
              itemsInThisBar={countInThisBar}
              minStockLength={minStockLength}
            />
          );
        })}
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-300 shadow-sm bg-white">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs tracking-wider border-b border-slate-300">
            <tr>
              <th className="px-6 py-4">Categorie</th>
              <th className="px-6 py-4 text-right">Lengte</th>
              <th className="px-6 py-4 text-right">Percentage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataRows.map((row, i) => (
              <tr
                key={i}
                className="hover:bg-slate-50/50 transition-colors group"
              >
                <td className="px-6 py-3.5 font-semibold text-slate-700 flex items-center gap-3">
                  <div
                    className={`w-3.5 h-3.5 rounded-md shadow-sm ${row.color}`}
                  ></div>
                  <span className={`flex items-center ${row.textColor}`}>
                    {row.icon} {row.label}
                  </span>
                </td>
                <td className="px-6 py-3.5 text-right font-mono text-slate-600 bg-slate-50/30">
                  {formatNumber(row.mm)}{" "}
                  <span className="text-slate-400 text-xs">mm</span>
                </td>
                <td className="px-6 py-3.5 text-right font-bold text-slate-600">
                  {row.pct.toFixed(1)}%
                </td>
              </tr>
            ))}
            <tr className="bg-slate-100/50 font-bold text-slate-900 border-t-2 border-slate-300">
              <td className="px-6 py-4">Totaal Ingekocht</td>
              <td className="px-6 py-4 text-right font-mono text-indigo-700">
                {formatNumber(grandTotalBoughtMm)}{" "}
                <span className="text-indigo-400 text-xs">mm</span>
              </td>
              <td className="px-6 py-4 text-right text-indigo-700">100.0%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

const SearchableSelect = ({ options, value, onChange, onAdd, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef(null);
  const selectedItem = options.find((o) => o.id === parseInt(value));

  // --- AANGEPAST: Update search text of maak leeg als value null is ---
  useEffect(() => {
    if (!isOpen) {
      if (selectedItem) {
        setSearch(selectedItem.name);
      } else if (value === null) {
        // Als de externe value null is (bij reset), maak het tekstveld leeg
        setSearch("");
      }
    }
  }, [selectedItem, isOpen, value]);
  // -------------------------------------------------------------------

  // --- AANGEPAST: Fuzzy/Smart Search Logic ---
  const filteredOptions = useMemo(() => {
    if (!search) return options.slice(0, 50);

    // Maak zoekterm schoon: lowercase en verwijder alles wat geen letter/cijfer is (dus ook spaties en Ø)
    const cleanSearch = search.toLowerCase().replace(/[\s\W]/g, "");

    return options
      .filter((option) => {
        // Maak optie naam ook schoon
        const cleanName = option.name.toLowerCase().replace(/[\s\W]/g, "");
        // Vergelijk de 'kale' versies
        return cleanName.includes(cleanSearch);
      })
      .slice(0, 100);
  }, [options, search]);
  // -------------------------------------------

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
        if (selectedItem) setSearch(selectedItem.name);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedItem]);

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <div className="relative">
        <input
          type="text"
          className="w-full p-2.5 pr-10 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-medium text-slate-700 transition-all placeholder:text-slate-400"
          placeholder={placeholder}
          value={search}
          onClick={() => {
            setIsOpen(true);
            // Auto-clear alleen als de tekst exact overeenkomt met de huidige selectie
            if (selectedItem && search === selectedItem.name) {
              setSearch("");
            }
          }}
          onChange={(e) => {
            setSearch(e.target.value);
            setIsOpen(true);
          }}
        />
        {search && isOpen && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setSearch("");
              onChange(null);
            }}
            className="absolute right-8 top-3 text-slate-300 hover:text-slate-500"
          >
            <X size={14} />
          </button>
        )}
        <div className="absolute right-3 top-2.5 text-slate-400 pointer-events-none">
          {isOpen ? <Search size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {filteredOptions.map((option) => (
            <div
              key={option.id}
              className="px-4 py-3 hover:bg-indigo-50 cursor-pointer border-b border-slate-50 last:border-0"
              onClick={() => {
                onChange(option.id);
                setSearch(option.name);
                setIsOpen(false);
              }}
            >
              <div className="font-medium text-slate-800 text-sm">
                {option.name}
              </div>
              <div className="text-xs text-slate-500 flex justify-between mt-0.5">
                <span>{option.category}</span>
                <span className="font-mono">€{option.price.toFixed(2)}/kg</span>
              </div>
            </div>
          ))}
          {onAdd &&
            search.trim() &&
            !options.some(
              (o) => o.name.toLowerCase() === search.toLowerCase()
            ) && (
              <div
                className="px-4 py-3 hover:bg-indigo-50 cursor-pointer border-t border-slate-100 text-indigo-600 font-bold flex items-center gap-2"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd(search);
                  setIsOpen(false);
                }}
              >
                <Plus size={16} /> Voeg "{search}" toe
              </div>
            )}
          {filteredOptions.length === 0 && !search.trim() && (
            <div className="p-4 text-sm text-slate-400 text-center">
              Typ om te zoeken of toe te voegen...
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default function ZaagkostenApp() {
  // Config state met fallback naar Nederlands.
  // We checken of 'uurtarief' bestaat in opgeslagen data, zo niet (oude data), resetten we naar default.
  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem("zaagkosten_config");
      if (saved) {
        const parsed = JSON.parse(saved);
        // FIX: Merge met DEFAULT_CONFIG om nieuwe velden toe te voegen aan oude saves
        if (parsed.uurtarief !== undefined)
          return { ...DEFAULT_CONFIG, ...parsed };
      }
      return DEFAULT_CONFIG;
    } catch (e) {
      return DEFAULT_CONFIG;
    }
  });

  useEffect(() => {
    localStorage.setItem("zaagkosten_config", JSON.stringify(config));
  }, [config]);

  // --- NIEUWE STATE VOOR HISTORISCHE BESPARINGEN & JAAR CHECK ---
  const [totalHistorySavings, setTotalHistorySavings] = useState(() => {
    try {
      const currentYear = new Date().getFullYear();
      const savedYear = localStorage.getItem("zaagkosten_savings_year");
      const savedAmount =
        parseFloat(localStorage.getItem("zaagkosten_history_savings")) || 0;

      // Als het opgeslagen jaar overeenkomt met het huidige jaar, laad het bedrag.
      // Anders (nieuw jaar of geen jaar opgeslagen), begin met 0.
      if (savedYear && parseInt(savedYear) === currentYear) {
        return savedAmount;
      } else {
        localStorage.setItem("zaagkosten_savings_year", currentYear);
        localStorage.setItem("zaagkosten_history_savings", 0);
        return 0;
      }
    } catch {
      return 0;
    }
  });

  // Sla het bedrag EN het jaartal op bij elke wijziging
  useEffect(() => {
    localStorage.setItem("zaagkosten_history_savings", totalHistorySavings);
    localStorage.setItem("zaagkosten_savings_year", new Date().getFullYear());
  }, [totalHistorySavings]);

  const [isAdviceTaken, setIsAdviceTaken] = useState(false);
  const [hoverUndo, setHoverUndo] = useState(false);
  const [stockWarningDismissed, setStockWarningDismissed] = useState(false); // Nieuw
  // --- NIEUW: State om de modal vertraagd te tonen ---
  const [showStockModal, setShowStockModal] = useState(false);

  const [materialsList, setMaterialsList] = useState(() => {
    try {
      const saved = localStorage.getItem("zaagkosten_materials");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.length > 0) return parsed;
      }
      return DEMO_MATERIALS;
    } catch (e) {
      return DEMO_MATERIALS;
    }
  });
  useEffect(() => {
    localStorage.setItem("zaagkosten_materials", JSON.stringify(materialsList));
  }, [materialsList]);

  const [extraCosts, setExtraCosts] = useState(() => {
    try {
      const saved = localStorage.getItem("zaagkosten_extra_costs");
      return saved ? parseFloat(saved) : 0;
    } catch (e) {
      return 0;
    }
  });
  useEffect(() => {
    localStorage.setItem("zaagkosten_extra_costs", extraCosts.toString());
  }, [extraCosts]);

  const [lastSync, setLastSync] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  // --- STATE WITH LOCALSTORAGE PERSISTENCE ---
  const useStickyState = (key, defaultValue) => {
    const [value, setValue] = useState(() => {
      try {
        const saved = localStorage.getItem(key);
        return saved !== null ? JSON.parse(saved) : defaultValue;
      } catch {
        return defaultValue;
      }
    });

    useEffect(() => {
      localStorage.setItem(key, JSON.stringify(value));
    }, [key, value]);

    return [value, setValue];
  };

  const [selectedMatId, setSelectedMatId] = useStickyState(
    "zaagkosten_selectedMatId",
    null
  );
  const [supplierMode, setSupplierMode] = useStickyState(
    "zaagkosten_supplierMode",
    "auto"
  );
  const [manualPriceKg, setManualPriceKg] = useStickyState(
    "zaagkosten_manualPriceKg",
    0
  );
  const [manualPriceM, setManualPriceM] = useStickyState(
    "zaagkosten_manualPriceM",
    0
  );
  const [shape, setShape] = useStickyState("zaagkosten_shape", SHAPES.ROUND.id);
  const [diameter, setDiameter] = useStickyState("zaagkosten_diameter", 50);
  const [width, setWidth] = useStickyState("zaagkosten_width", 40);
  const [height, setHeight] = useStickyState("zaagkosten_height", 2);
  const [wall, setWall] = useStickyState("zaagkosten_wall", 3);
  const [length, setLength] = useStickyState("zaagkosten_length", "");
  const [count, setCount] = useStickyState("zaagkosten_count", "");
  const [tradeLength, setTradeLength] = useStickyState(
    "zaagkosten_tradeLength",
    6000
  );
  const [minStockLength, setMinStockLength] = useStickyState(
    "zaagkosten_minStockLength",
    500
  );
  const [includeMaterialCost, setIncludeMaterialCost] = useStickyState(
    "zaagkosten_includeMaterialCost",
    true
  );
  const [isDimensionsLocked, setIsDimensionsLocked] = useStickyState(
    "zaagkosten_isDimensionsLocked",
    true
  );
  const [isAdviceTakenPersisted, setIsAdviceTakenPersisted] = useStickyState(
    "zaagkosten_isAdviceTaken",
    false
  );

  // Sync persisted advice state with local state
  useEffect(() => {
    setIsAdviceTaken(isAdviceTakenPersisted);
  }, [isAdviceTakenPersisted]);

  // Sync back when advice changes (but only on direct action, handled in toggler)

  // AUTOMATISCHE SCRIPT INJECTIE VOOR XLSX, TAILWIND EN FONTS
  useEffect(() => {
    // 1. Tailwind CSS (Voor de opmaak/stijl)
    if (!document.querySelector('script[src="https://cdn.tailwindcss.com"]')) {
      const script = document.createElement("script");
      script.src = "https://cdn.tailwindcss.com";
      script.async = true;
      document.head.appendChild(script);
    }

    // 2. Fonts
    if (
      !document.querySelector(
        'link[href*="fonts.googleapis.com/css2?family=Inter"]'
      )
    ) {
      const link = document.createElement("link");
      link.href =
        "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap";
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    const style = document.createElement("style");
    style.innerHTML = `body { font-family: 'Inter', system-ui, -apple-system, sans-serif; background-color: #f8fafc; }`;
    document.head.appendChild(style);

    // 3. XLSX CDN Injectie
    if (!document.querySelector('script[src*="xlsx.full.min.js"]')) {
      const script = document.createElement("script");
      script.src =
        "https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // GOOGLE SHEETS FETCH
  useEffect(() => {
    const fetchGoogleSheet = async () => {
      try {
        const response = await fetch(GOOGLE_SHEET_URL);
        if (!response.ok) throw new Error("Kon Google Sheet niet ophalen");
        const csvText = await response.text();
        const parsedData = parseCSV(csvText);
        const processedMaterials = processImportedData(parsedData);
        if (processedMaterials.length > 0) {
          setMaterialsList(processedMaterials);
          setLastSync(new Date());
        }
      } catch (error) {
        console.error("Fout bij laden Google Sheet:", error);
      }
    };
    fetchGoogleSheet();
  }, []);

  const [results, setResults] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [intersectPoint, setIntersectPoint] = useState(null);
  const currentMat = useMemo(
    () => materialsList.find((m) => m.id === parseInt(selectedMatId)),
    [selectedMatId, materialsList]
  );

  // Effect: Als er resultaten zijn, voorraad is > 0 en nog niet weggedrukt:
  // Wacht 1500ms (1.5 sec) nadat de gebruiker stopt met typen (results veranderen)
  // voordat de modal op true gaat.
  useEffect(() => {
    // Reset modal state direct als de condities niet kloppen (bv. ander materiaal zonder voorraad)
    if (
      !results ||
      !currentMat ||
      (currentMat.stock || 0) <= 0 ||
      stockWarningDismissed ||
      isAdviceTaken
    ) {
      setShowStockModal(false);
      return;
    }

    // Start timer
    const timer = setTimeout(() => {
      setShowStockModal(true);
    }, 1500); // <-- HIER PAS JE DE TIJD AAN (1500ms = 1.5 seconden)

    // Clear timer als dependencies veranderen (dus als je typt update results, en reset de timer)
    return () => clearTimeout(timer);
  }, [results, currentMat, stockWarningDismissed, isAdviceTaken]);

  // Only reset stock warning if material changes or it's a new calculation context
  useEffect(() => {
    if (!results) setStockWarningDismissed(false);
  }, [results]);

  // Effect to update supplierMode when material changes
  useEffect(() => {
    if (currentMat) {
      const pref = currentMat.preferredSupplier;
      const mappedId = mapSupplierToId(pref);
      if (mappedId) {
        setSupplierMode(mappedId);
      } else {
        setSupplierMode("auto"); // Default to auto if no specific match
      }
    }
  }, [currentMat]);

  // UNIVERSELE IMPORT HANDLER (XLSX, XLS en CSV) - NU WEER VIA CDN WINDOW OBJECT
  const handleFileUpload = (file) => {
    const reader = new FileReader();
    const isExcel = file.name.endsWith(".xlsx") || file.name.endsWith(".xls");

    reader.onload = (e) => {
      let data = e.target.result;
      let parsedData = [];

      if (isExcel) {
        if (!window.XLSX) {
          alert(
            "Excel bibliotheek laadt nog. Probeer het over enkele seconden opnieuw."
          );
          return;
        }
        try {
          const workbook = window.XLSX.read(data, { type: "array" });
          parsedData = window.XLSX.utils.sheet_to_json(
            workbook.Sheets[workbook.SheetNames[0]]
          );
        } catch (error) {
          alert("Fout bij lezen Excel.");
          return;
        }
      } else {
        parsedData = parseCSV(data);
      }

      const newMaterials = processImportedData(parsedData);
      if (newMaterials.length > 0) {
        setMaterialsList(newMaterials);
        setSelectedMatId(newMaterials[0].id);
        alert(`Succes: ${newMaterials.length} materialen geïmporteerd!`);
      } else {
        alert(
          "Geen geldige data gevonden. Check kolommen 'Omschrijving', 'Soort', 'Prijs'."
        );
      }
    };

    if (isExcel) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  };

  useEffect(() => {
    if (currentMat && currentMat.defaultParams) {
      const p = currentMat.defaultParams;
      setShape(p.shape);
      if (p.d > 0) setDiameter(p.d);
      if (p.w > 0) setWidth(p.w);
      if (p.h > 0) setHeight(p.h);
      if (p.wall > 0) setWall(p.wall);
      if (p.l > 0) setTradeLength(p.l);
      else setTradeLength(6000);

      // NIEUWE LOGICA VOOR VERGRENDELING
      // Als we zeker weten dat we afmetingen gevonden hebben (hasMatch),
      // zetten we het slot erop om verwarring te voorkomen.
      // Als we twijfelen (geen match), zetten we het open.
      setIsDimensionsLocked(!!p.hasMatch);
    }
  }, [currentMat]);

  const handleAddMaterial = (nameToAdd) => {
    if (!nameToAdd || !nameToAdd.trim()) return;
    const { cat, density, price } = guessCategoryAndPrice(nameToAdd);
    const parsed = parseMaterialInfo(nameToAdd);
    const newMaterial = {
      id: Date.now(),
      name: nameToAdd.trim(),
      category: cat,
      density,
      price,
      defaultParams: parsed,
      preferredSupplier: "", // Default empty for custom added
    };
    setMaterialsList([newMaterial, ...materialsList]);
    setSelectedMatId(newMaterial.id);
  };

  const handleReset = () => {
    localStorage.removeItem("zaagkosten_config");
    localStorage.removeItem("zaagkosten_materials");
    localStorage.removeItem("zaagkosten_extra_costs");
    setConfig(DEFAULT_CONFIG);
    setMaterialsList(DEMO_MATERIALS);
    setExtraCosts(0);
    window.location.reload();
  };

  // Nieuwe berekening reset knop functie
  const handleNewCalculation = () => {
    setSelectedMatId(null);
    setLength("");
    setCount("");
    setManualPriceKg(0);
    setManualPriceM(0);
    setExtraCosts(0);
    setSupplierMode("auto");
    setIsAdviceTakenPersisted(false); // Reset persisted advice
    setIsAdviceTaken(false); // Reset local advice
    setStockWarningDismissed(false); // Reset warning
    setResults(null);
  };

  useEffect(() => {
    if (!currentMat || !length || !count) {
      setResults(null);
      return;
    }

    const { speed, life } = getProcessParameters(currentMat.category);
    let criticalDimMM = 0;
    let areaMm2 = 0;

    if (shape === SHAPES.ROUND.id) {
      criticalDimMM = diameter;
      areaMm2 = Math.PI * Math.pow(diameter / 2, 2);
    } else if (shape === SHAPES.HEX.id) {
      criticalDimMM = diameter;
      areaMm2 = 0.866 * Math.pow(diameter, 2);
    } else if (shape === SHAPES.RECT.id) {
      criticalDimMM = Math.max(width, height);
      areaMm2 = width * height;
    } else if (shape === SHAPES.TUBE_R.id) {
      criticalDimMM = diameter;
      areaMm2 = Math.max(
        0,
        Math.PI * (Math.pow(diameter / 2, 2) - Math.pow(diameter / 2 - wall, 2))
      );
    } else if (shape === SHAPES.TUBE_S.id) {
      criticalDimMM = Math.max(width, height);
      areaMm2 = width * height - (width - 2 * wall) * (height - 2 * wall);
    }

    const weightPerMeter = (areaMm2 / 1000000) * currentMat.density;
    let activePricePerKg = currentMat.price;
    let activePricePerMeter = weightPerMeter * currentMat.price;

    if (manualPriceM > 0) {
      activePricePerMeter = manualPriceM;
      if (weightPerMeter > 0) activePricePerKg = manualPriceM / weightPerMeter;
    } else if (manualPriceKg > 0) {
      activePricePerKg = manualPriceKg;
      activePricePerMeter = weightPerMeter * manualPriceKg;
    }

    const calculateScenario = (qty) => {
      // Gebruik hier de Nederlandse variabele namen uit config
      const productLengthWithCut = length + config.zaagVerlies;
      const validTradeLength = tradeLength > 0 ? tradeLength : 6000;
      const piecesPerBar = Math.floor(validTradeLength / productLengthWithCut);

      // --- NIEUWE LOGICA: VOORRAAD VERREKENING ---
      const stockMm = currentMat?.stock || 0;

      // Hoeveel stuks kunnen we volledig uit de bestaande voorraad zagen?
      // (Alleen als de voorraad > 0 is)
      const piecesFromStock =
        stockMm > 0 ? Math.floor(stockMm / productLengthWithCut) : 0;

      // Hoeveel stuks moeten we daadwerkelijk nog inkopen (via nieuwe staven)?
      // Als voorraad genoeg is, wordt dit 0.
      const itemsToBuy = Math.max(0, qty - piecesFromStock);

      // We berekenen het aantal in te kopen staven op basis van wat we nog missen (itemsToBuy)
      // in plaats van het totaal aantal (qty).
      const barsNeeded =
        piecesPerBar > 0 ? Math.ceil(itemsToBuy / piecesPerBar) : 0;

      // --- EINDE NIEUWE LOGICA ---

      const unusableWastePerBar =
        validTradeLength - piecesPerBar * productLengthWithCut;

      // itemsInLastBar is gebaseerd op de inkoop (itemsToBuy)
      const itemsInLastBar = itemsToBuy % piecesPerBar;
      const hasPartialBar = itemsInLastBar > 0;
      const lastBarWaste = hasPartialBar
        ? validTradeLength - itemsInLastBar * productLengthWithCut
        : unusableWastePerBar;

      const totalMetersBought = barsNeeded * (validTradeLength / 1000);
      const costMatSelf = totalMetersBought * activePricePerMeter;

      // Waste wordt berekend over de INGEKOCHTE meters.
      // itemsToBuy * lengte is wat je nodig hebt van de nieuwe inkoop.
      const metersActuallyNeededFromBuy =
        itemsToBuy * (productLengthWithCut / 1000);
      const wasteMeters = Math.max(
        0,
        totalMetersBought - metersActuallyNeededFromBuy
      );
      const wasteCost = wasteMeters * activePricePerMeter;
      const wastePercentage =
        totalMetersBought > 0 ? (wasteMeters / totalMetersBought) * 100 : 0;
      const sawTimePerCut = criticalDimMM / speed;

      // DYNAMISCHE HANDLINGSTIJD BEREKENING
      // Gewicht per gezaagd stuk (lengte in mm, weightPerMeter in kg/m)
      const weightPerPiece = weightPerMeter * (length / 1000);

      // Heuristiek: Zwaarder = lastiger te hanteren.
      // We nemen de ingestelde 'handlingTijd' als minimum (basis), en tellen er tijd bij op voor gewicht.
      // Formule: Basis + (factor * kg gewicht)
      // Dit dekt zowel dikte als lengte af, want die bepalen samen het gewicht.
      const handlingTimePerPiece = Math.max(
        config.handlingTijd,
        config.handlingTijd + weightPerPiece * config.handlingWeightFactor
      );

      // De arbeid wordt berekend over QTY (totaal aantal), want je moet ook de voorraad zagen.
      const totalTimeSec =
        config.instelTijd + qty * (sawTimePerCut + handlingTimePerPiece);
      const costTimeSelf =
        (totalTimeSec / 3600) * (config.uurtarief + config.machineKosten);

      // Slijtage ook over totaal aantal
      const totalCutDistanceM = qty * (criticalDimMM / 1000);
      const costWearSelf = (totalCutDistanceM / life) * config.zaagbladPrijs;

      const finalMatCostSelf = includeMaterialCost ? costMatSelf : 0;
      const totalSelf = finalMatCostSelf + costTimeSelf + costWearSelf;

      const netLengthM = (length / 1000) * qty;
      const costMatBuy = netLengthM * activePricePerMeter;

      let obDim =
        shape === SHAPES.RECT.id || shape === SHAPES.TUBE_S.id
          ? (width + height) / 2
          : criticalDimMM;
      let obRate = qty >= 100 ? 0.04 : qty >= 10 ? 0.06 : 0.1;
      const costOB = qty * obDim * obRate;

      let odsDim =
        shape === SHAPES.RECT.id || shape === SHAPES.TUBE_S.id
          ? Math.max(width, height)
          : criticalDimMM;
      const costODS = qty * odsDim * 0.05;

      let hemDim = odsDim;
      const isTough = ["RVS", "Titanium", "Brons/Koper"].includes(
        currentMat.category
      );
      const isTube = [SHAPES.TUBE_R.id, SHAPES.TUBE_S.id].includes(shape);
      let hemRate = 0.05;
      if (hemDim <= 102)
        hemRate = isTube ? (isTough ? 0.05 : 0.04) : isTough ? 0.07 : 0.05;
      else if (hemDim <= 202)
        hemRate = isTube ? (isTough ? 0.07 : 0.05) : isTough ? 0.09 : 0.07;
      else hemRate = isTube ? (isTough ? 0.07 : 0.05) : isTough ? 0.14 : 0.09;
      const costHem = qty * hemDim * hemRate;
      const costVal = qty * criticalDimMM * 0.157;

      // Calculate average for 'other'
      const avgSawCost = (costOB + costODS + costHem + costVal) / 4;

      const options = [
        { id: "ob", name: "O.B.", saw: costOB, fixed: 0 },
        { id: "ods", name: "ODS", saw: costODS, fixed: 0 },
        { id: "hemimex", name: "Hemimex", saw: costHem, fixed: 0 },
        { id: "valbruna", name: "Valbruna", saw: costVal, fixed: 0 },
        { id: "other", name: "Andere (Gemiddeld)", saw: avgSawCost, fixed: 0 },
      ];

      let selectedSup =
        supplierMode !== "auto"
          ? options.find((s) => s.id === supplierMode) || options[0]
          : options
              .filter((o) => o.id !== "other") // Exclude average from auto calculation
              .sort((a, b) => a.saw + a.fixed - (b.saw + b.fixed))[0];

      const finalMatCostBuy = includeMaterialCost ? costMatBuy : 0;
      const totalBuy =
        finalMatCostBuy + selectedSup.saw + selectedSup.fixed + extraCosts;

      return {
        self: {
          total: totalSelf,
          mat: finalMatCostSelf,
          realMatCost: costMatSelf,
          time: costTimeSelf,
          wear: costWearSelf,
          wasteCost,
          wastePercentage,
          wasteMeters,
          unusableWastePerBar,
          lastBarWaste,
          hasPartialBar,
          barsNeeded,
          piecesPerBar,
          productLengthWithCut,
          handlingTimePerPiece, // Voor weergave in UI
          weightPerPiece, // Voor weergave in UI
        },
        buy: {
          total: totalBuy,
          mat: finalMatCostBuy,
          realMatCost: costMatBuy,
          surcharge: selectedSup.saw,
          fixed: selectedSup.fixed,
          supplierName: selectedSup.name,
          extra: extraCosts,
        },
      };
    };

    const currentResult = calculateScenario(count);
    setResults(currentResult);

    const points = [];
    const maxGraphX = Math.ceil(count * 1.5);
    const stepSize = Math.max(1, Math.floor(maxGraphX / 50));
    let intersectionFound = null;
    let prevSelf = null;
    let prevBuy = null;

    for (let i = 1; i <= maxGraphX; i += stepSize) {
      const r = calculateScenario(i);
      points.push({ pieces: i, Zelf: r.self.total, Uitbesteden: r.buy.total });
      if (prevSelf !== null) {
        if (
          (prevSelf > prevBuy && r.self.total < r.buy.total) ||
          (prevSelf < prevBuy && r.self.total > r.buy.total)
        )
          intersectionFound = i;
      }
      prevSelf = r.self.total;
      prevBuy = r.buy.total;
    }
    setChartData(points);
    setIntersectPoint(intersectionFound);
  }, [
    currentMat,
    materialsList,
    shape,
    diameter,
    width,
    height,
    wall,
    length,
    count,
    tradeLength,
    supplierMode,
    config,
    includeMaterialCost,
    extraCosts,
    manualPriceKg,
    manualPriceM,
  ]);

  const isSelfCheaper = results
    ? results.self.total < results.buy.total
    : false;
  const savings = results
    ? Math.abs(results.self.total - results.buy.total)
    : 0;

  const handleToggleAdvice = () => {
    if (!isAdviceTaken) {
      setTotalHistorySavings((prev) => prev + savings);
      setIsAdviceTaken(true);
      setIsAdviceTakenPersisted(true);
    } else {
      setTotalHistorySavings((prev) => Math.max(0, prev - savings));
      setIsAdviceTaken(false);
      setIsAdviceTakenPersisted(false);
      setHoverUndo(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 font-sans text-slate-900 p-4 md:p-8">
      {/* STOCK WARNING MODAL - AANGEPAST MET VERTRAGING */}
      {showStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center border-t-4 border-amber-500">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={24} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Let op: Voorraad aanwezig!
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              Er ligt nog <strong>{formatNumber(currentMat.stock)} mm</strong>{" "}
              van dit materiaal op voorraad. Maak dit eerst op voordat je nieuwe
              bestelt en pas de voorraadhoeveelheid aan in PITS!
            </p>
            <button
              onClick={() => setStockWarningDismissed(true)}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg transition-colors"
            >
              Begrepen, ik check de voorraad
            </button>
          </div>
        </div>
      )}
      {/* EINDE MODAL */}

      {showSettings && (
        <SettingsModal
          config={config}
          onSave={(newConfig) => {
            setConfig(newConfig);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
          onReset={handleReset}
          lastSync={lastSync}
        />
      )}
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-6 rounded-2xl shadow-md border border-slate-300">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="text-indigo-600" /> Zaagkosten calculator
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Slimme zaagkosten analyse & vergelijking
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-3 mt-4 md:mt-0 items-end md:items-center">
            <button
              onClick={() => setIncludeMaterialCost(!includeMaterialCost)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition-all ${
                includeMaterialCost
                  ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                  : "bg-white border-slate-300 text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Coins size={16} />{" "}
              {includeMaterialCost
                ? "Met materiaalkosten"
                : "Zonder materiaalkosten"}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition text-sm font-semibold border border-slate-300"
            >
              <Settings size={16} /> Instellingen
            </button>
            <div className="bg-yellow-50 px-4 py-2 rounded-lg border border-yellow-200 text-right min-w-[160px] shadow-sm">
              <div className="text-xs text-yellow-600 uppercase font-bold tracking-wider flex items-center justify-end gap-1">
                Bespaard in {new Date().getFullYear()}{" "}
                <Trophy size={14} className="text-yellow-500" />
              </div>
              <div className="font-mono text-yellow-900 font-bold text-lg">
                {formatCurrency(totalHistorySavings)}
              </div>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-300 sticky top-4">
              <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200">
                <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-700">
                  <Settings size={20} className="text-slate-400" /> Parameters
                </h2>
                <button
                  onClick={handleNewCalculation}
                  className="bg-white border border-slate-200 shadow-sm hover:bg-red-50 hover:text-red-600 hover:border-red-200 px-3 py-1.5 rounded-md text-xs font-bold text-slate-500 flex items-center gap-1 transition-all"
                  title="Start een schone berekening"
                >
                  <RotateCcw size={14} /> Nieuwe Berekening
                </button>
              </div>
              <div className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase mb-1.5 block">
                    Materiaal
                  </label>
                  <SearchableSelect
                    options={materialsList}
                    value={selectedMatId}
                    onChange={setSelectedMatId}
                    onAdd={handleAddMaterial}
                    placeholder="Zoek of voeg toe (bv: RVS 304 Ø330)..."
                  />
                  {currentMat?.stock !== undefined && (
                    <div
                      className={`mt-2 p-2 border rounded-lg flex items-center gap-2 text-xs animate-in fade-in slide-in-from-top-2 duration-300 ${
                        currentMat.stock > 0
                          ? "bg-emerald-50 border-emerald-100 text-emerald-800"
                          : "bg-red-50 border-red-100 text-red-800"
                      }`}
                    >
                      <Package
                        size={14}
                        className={
                          currentMat.stock > 0
                            ? "text-emerald-600"
                            : "text-red-600"
                        }
                      />
                      <span>
                        <strong>Huidige voorraad:</strong>{" "}
                        {formatNumber(currentMat.stock)} mm
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="text-xs font-bold text-slate-400 uppercase mb-2">
                    Handmatige Prijs (Optioneel)
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        € / Kg
                      </label>
                      <CleanInput
                        value={manualPriceKg}
                        onChange={(val) => {
                          setManualPriceKg(val);
                          if (val > 0) setManualPriceM(0);
                        }}
                        placeholder={currentMat?.price.toFixed(2)}
                        className="w-full p-1.5 text-sm border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                        € / Meter
                      </label>
                      <CleanInput
                        value={manualPriceM}
                        onChange={(val) => {
                          setManualPriceM(val);
                          if (val > 0) setManualPriceKg(0);
                        }}
                        placeholder="Auto"
                        className="w-full p-1.5 text-sm border border-indigo-200 rounded bg-indigo-50/50"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">
                      Lengte product (mm)
                    </label>
                    <CleanInput
                      className="w-full p-2 border border-slate-300 rounded bg-white font-medium"
                      value={length}
                      onChange={setLength}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">
                      Aantal producten
                    </label>
                    <CleanInput
                      className="w-full p-2 border border-slate-300 rounded bg-white font-bold text-indigo-700"
                      value={count}
                      onChange={setCount}
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between p-3 bg-amber-50 rounded border border-amber-200">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-amber-200 rounded text-amber-800">
                        <Truck size={14} />
                      </div>
                      <span className="text-xs font-bold text-amber-800 uppercase">
                        Handelslengte
                      </span>
                    </div>
                    <CleanInput
                      className="w-20 p-1 text-sm border border-amber-200 rounded text-right bg-white"
                      value={tradeLength}
                      onChange={setTradeLength}
                      placeholder="6000"
                    />
                  </div>
                  <div className="p-3 bg-indigo-50 rounded border border-indigo-200 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-indigo-200 rounded text-indigo-800">
                        <Factory size={14} />
                      </div>
                      <span className="text-xs font-bold text-indigo-800 uppercase">
                        Leverancier
                      </span>
                    </div>
                    <select
                      className="w-full text-xs p-2 border border-indigo-200 rounded bg-white focus:ring-2 focus:ring-indigo-500 outline-none text-slate-700"
                      value={supplierMode}
                      onChange={(e) => setSupplierMode(e.target.value)}
                    >
                      {SUPPLIERS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between pt-2 border-t border-indigo-200">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-indigo-700 uppercase">
                          Transport/Start
                        </span>
                        <span className="text-[10px] text-indigo-400">
                          Extra kosten
                        </span>
                      </div>
                      <div className="relative">
                        <div className="absolute left-2 top-1.5 text-xs text-indigo-400">
                          €
                        </div>
                        <CleanInput
                          className="w-20 pl-5 p-1 text-sm border border-indigo-200 rounded text-right bg-white text-indigo-700 font-bold"
                          value={extraCosts}
                          onChange={setExtraCosts}
                          placeholder="0"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* --- VORM & AFMETINGEN --- */}
                <div
                  className={`p-4 rounded-xl border transition-all ${
                    isDimensionsLocked
                      ? "bg-slate-50/50 border-slate-200"
                      : "bg-white border-indigo-200 ring-2 ring-indigo-500/10"
                  }`}
                >
                  <div className="flex justify-between items-center mb-3">
                    <div className="text-xs font-bold text-slate-400 uppercase">
                      Vorm & Afmetingen
                    </div>
                    <button
                      onClick={() => setIsDimensionsLocked(!isDimensionsLocked)}
                      className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors"
                      title={
                        isDimensionsLocked
                          ? "Ontgrendel om aan te passen"
                          : "Vergrendel aanpassingen"
                      }
                    >
                      {isDimensionsLocked ? (
                        <div className="flex items-center gap-1 text-[10px] font-medium">
                          <Edit2 size={12} /> Wijzig
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-indigo-600">
                          <Unlock size={12} /> Open
                        </div>
                      )}
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      {Object.values(SHAPES).map((s) => (
                        <button
                          key={s.id}
                          onClick={() => !isDimensionsLocked && setShape(s.id)}
                          disabled={isDimensionsLocked}
                          className={`text-xs p-2 rounded border text-left transition-all ${
                            isDimensionsLocked
                              ? shape === s.id
                                ? "bg-slate-200 text-slate-600 border-slate-300 font-medium"
                                : "bg-transparent text-slate-300 border-transparent cursor-not-allowed"
                              : shape === s.id
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                              : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {(shape === SHAPES.ROUND.id ||
                        shape === SHAPES.HEX.id ||
                        shape === SHAPES.TUBE_R.id) && (
                        <div className="col-span-2">
                          <label className="text-xs text-slate-500 block mb-1">
                            Diameter (mm)
                          </label>
                          <CleanInput
                            value={diameter}
                            onChange={setDiameter}
                            disabled={isDimensionsLocked}
                            className="w-full p-2 border border-slate-300 rounded bg-white"
                          />
                        </div>
                      )}
                      {(shape === SHAPES.RECT.id ||
                        shape === SHAPES.TUBE_S.id) && (
                        <>
                          <div>
                            <label className="text-xs text-slate-500 block mb-1">
                              Breedte (mm)
                            </label>
                            <CleanInput
                              value={width}
                              onChange={setWidth}
                              disabled={isDimensionsLocked}
                              className="w-full p-2 border border-slate-300 rounded bg-white"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-slate-500 block mb-1">
                              Hoogte (mm)
                            </label>
                            <CleanInput
                              value={height}
                              onChange={setHeight}
                              disabled={isDimensionsLocked}
                              className="w-full p-2 border border-slate-300 rounded bg-white"
                            />
                          </div>
                        </>
                      )}
                      {(shape === SHAPES.TUBE_R.id ||
                        shape === SHAPES.TUBE_S.id) && (
                        <div className="col-span-2">
                          <label className="text-xs text-slate-500 block mb-1">
                            Wanddikte (mm)
                          </label>
                          <CleanInput
                            value={wall}
                            onChange={setWall}
                            disabled={isDimensionsLocked}
                            className="w-full p-2 border border-slate-300 rounded bg-white"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            {!results ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-12 bg-white rounded-2xl border-2 border-dashed border-slate-300 text-slate-400">
                <div className="bg-slate-50 p-6 rounded-full mb-4">
                  <MousePointer2 size={48} className="text-slate-300" />
                </div>
                <h3 className="text-xl font-bold text-slate-600 mb-2">
                  Klaar om te rekenen?
                </h3>
                <p className="max-w-md mx-auto">
                  Selecteer een materiaal aan de linkerkant, en vul de gewenste
                  lengte en het aantal in om de kostenanalyse te starten.
                </p>
              </div>
            ) : (
              <>
                <div
                  className={`p-6 rounded-2xl shadow-md border-2 flex flex-col items-center gap-6 transition-colors ${
                    isSelfCheaper
                      ? "bg-emerald-50 border-emerald-200"
                      : "bg-blue-50 border-blue-200"
                  }`}
                >
                  <div className="w-full flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-5">
                      <div
                        className={`p-4 rounded-full shadow-sm ${
                          isSelfCheaper
                            ? "bg-emerald-500 text-white"
                            : "bg-blue-500 text-white"
                        }`}
                      >
                        {isSelfCheaper ? (
                          <CheckCircle size={32} strokeWidth={2.5} />
                        ) : (
                          <AlertCircle size={32} strokeWidth={2.5} />
                        )}
                      </div>
                      <div>
                        <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                          Advies
                        </h2>
                        <div
                          className={`text-3xl md:text-4xl font-extrabold ${
                            isSelfCheaper ? "text-emerald-700" : "text-blue-700"
                          }`}
                        >
                          {isSelfCheaper ? "ZELF ZAGEN" : "UITBESTEDEN"}
                        </div>
                        <p className="text-slate-600 text-sm mt-1 font-medium">
                          {isSelfCheaper
                            ? "Interne productie is voordeliger."
                            : `Bestellen bij ${results.buy.supplierName} is voordeliger.`}
                        </p>
                      </div>
                    </div>
                    <div className="text-center md:text-right bg-white p-4 rounded-xl border border-slate-300 shadow-sm">
                      <div className="text-xs text-slate-500 uppercase font-bold">
                        Besparing
                      </div>
                      <div className="text-2xl md:text-3xl font-bold text-slate-800 tracking-tight">
                        {formatCurrency(savings)}
                      </div>
                    </div>
                  </div>

                  {/* ACTION BLOCK FOR SAVINGS */}
                  <div className="w-full mt-4 bg-white p-4 rounded-xl border border-slate-300 flex flex-col sm:flex-row justify-between items-center gap-4 shadow-sm">
                    <div className="text-sm font-bold text-slate-700 flex items-center gap-2">
                      <ThumbsUp size={18} className="text-indigo-600" />
                      Ga je dit advies opvolgen?
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleToggleAdvice}
                        onMouseEnter={() => isAdviceTaken && setHoverUndo(true)}
                        onMouseLeave={() => setHoverUndo(false)}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2 border border-transparent ${
                          isAdviceTaken
                            ? hoverUndo
                              ? "bg-red-100 text-red-700 border-red-200 cursor-pointer"
                              : "bg-green-100 text-green-700 cursor-default border-green-200"
                            : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                        }`}
                      >
                        {isAdviceTaken ? (
                          hoverUndo ? (
                            <>
                              <X size={16} /> Ongedaan maken
                            </>
                          ) : (
                            <>
                              <CheckCircle size={16} /> Besparing geboekt
                            </>
                          )
                        ) : (
                          <>
                            Ja, tuurlijk! Gratis geld! (
                            {formatCurrency(savings)})
                          </>
                        )}
                      </button>
                      {!isAdviceTaken && (
                        <button className="px-4 py-2 rounded-lg font-medium text-sm text-slate-500 hover:bg-slate-100 border border-slate-200 transition-colors">
                          Nee, negeer
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl shadow-md border border-slate-300 overflow-hidden group hover:shadow-lg transition-shadow">
                    <div className="bg-emerald-50 px-5 py-4 border-b border-emerald-100 flex justify-between items-center">
                      <h3 className="font-bold text-emerald-800 flex items-center gap-2">
                        <Scissors size={18} /> Zelf ({results.self.barsNeeded}{" "}
                        staven)
                      </h3>
                      <span className="text-lg font-bold text-emerald-700">
                        {formatCurrency(results.self.total)}
                      </span>
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">
                          Materiaal (Bruto):
                        </span>
                        <span className="font-medium text-slate-700">
                          {formatCurrency(results.self.mat)}
                        </span>
                      </div>
                      <div className="flex flex-col text-sm pt-2 border-t border-slate-200">
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            Machine & Personeel:
                          </span>
                          <span className="font-medium text-slate-700">
                            {formatCurrency(results.self.time)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 mt-0.5 pl-2 border-l-2 border-slate-300">
                          <span>Handling (dynamisch):</span>
                          <span>
                            {results.self.handlingTimePerPiece.toFixed(1)}s /
                            stuk ({results.self.weightPerPiece.toFixed(2)} kg)
                          </span>
                        </div>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">
                          Slijtage Zaagblad:
                        </span>
                        <span className="font-medium text-slate-700">
                          {formatCurrency(results.self.wear)}
                        </span>
                      </div>
                      <div className="mt-3 p-3 bg-orange-50 border border-orange-100 rounded-lg space-y-3">
                        <div className="flex justify-between items-center border-b border-orange-100 pb-2">
                          <div>
                            <span className="text-xs font-bold text-orange-800 uppercase block">
                              Totale Waarde Verlies
                            </span>
                            <span className="text-[10px] text-orange-600">
                              (Materiaal dat overblijft)
                            </span>
                          </div>
                          <span className="text-lg font-bold text-red-600">
                            {formatCurrency(results.self.wasteCost)}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs items-center">
                            <span className="text-orange-900 font-medium">
                              Reststuk per volle staf:
                            </span>
                            <span className="text-orange-700 bg-orange-100 px-1.5 py-0.5 rounded border border-orange-100">
                              {results.self.unusableWastePerBar.toFixed(1)} mm
                            </span>
                          </div>
                          {results.self.hasPartialBar && (
                            <div className="pt-1.5 border-t border-orange-100">
                              <div className="flex justify-between text-xs items-center">
                                <span className="text-orange-900 font-medium">
                                  Reststuk laatste staf:
                                </span>
                                <span className="text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded font-bold border border-emerald-100">
                                  {results.self.lastBarWaste.toFixed(1)} mm
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-white rounded-xl shadow-md border border-slate-300 overflow-hidden group hover:shadow-lg transition-shadow">
                    <div className="bg-blue-50 px-5 py-4 border-b border-blue-100 flex justify-between items-center">
                      <h3 className="font-bold text-blue-800 flex items-center gap-2">
                        <Truck size={18} /> Uitbesteden
                      </h3>
                      <span className="text-lg font-bold text-blue-700">
                        {formatCurrency(results.buy.total)}
                      </span>
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">
                          Materiaal (Netto):
                        </span>
                        <span className="font-medium text-slate-700">
                          {formatCurrency(results.buy.mat)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Zaagtoeslag:</span>
                        <span className="font-medium text-slate-700">
                          {formatCurrency(results.buy.surcharge)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-bold text-indigo-600 bg-indigo-50 p-2 rounded -mx-2 border border-indigo-100">
                        <span className="flex items-center gap-1.5">
                          <Layers size={14} /> Start/Orderkosten:
                        </span>
                        <span className="font-bold">
                          {formatCurrency(results.buy.fixed)}
                        </span>
                      </div>
                      {results.buy.extra > 0 && (
                        <div className="flex justify-between text-sm pt-2 border-t border-slate-200">
                          <span className="text-slate-500">
                            Extra (Transport e.d.):
                          </span>
                          <span className="font-medium text-slate-700">
                            {formatCurrency(results.buy.extra)}
                          </span>
                        </div>
                      )}

                      {/* Footer met voorkeursleverancier info */}
                      <div className="mt-3 pt-3 border-t border-blue-100 flex flex-col gap-2">
                        {currentMat?.preferredSupplier && (
                          <div className="flex items-start gap-2 text-[11px] text-blue-800 bg-blue-50 p-2 rounded border border-blue-100">
                            <Info
                              size={14}
                              className="mt-0.5 shrink-0 text-blue-500"
                            />
                            <span>
                              <strong>
                                Voorkeursleverancier volgens PITS:
                              </strong>{" "}
                              {currentMat.preferredSupplier}
                            </span>
                          </div>
                        )}

                        {supplierMode === "other" && (
                          <div className="p-2 bg-yellow-50 border border-yellow-100 rounded text-[11px] text-yellow-800 flex items-start gap-2 leading-tight">
                            <AlertCircle
                              size={14}
                              className="mt-0.5 shrink-0 text-yellow-600"
                            />
                            <span>
                              <strong>Let op:</strong> Dit is een gemiddelde
                              prijs. Voor de werkelijke kosten: vraag een
                              offerte op bij de leverancier.
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-300">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <TrendingUp size={20} className="text-indigo-600" />{" "}
                        Break-Even Analyse
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Vergelijking tot <b>{Math.ceil(count * 1.5)}</b> stuks.
                      </p>
                    </div>
                    {intersectPoint && (
                      <div className="bg-amber-100 text-amber-800 px-3 py-1.5 rounded-full text-xs font-bold border border-amber-200 shadow-sm animate-pulse">
                        Kantelpunt ± {intersectPoint} stuks
                      </div>
                    )}
                  </div>
                  <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={chartData}
                        margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#e2e8f0" // slate-200 grid
                          vertical={false}
                        />
                        <XAxis
                          dataKey="pieces"
                          stroke="#475569" // slate-600
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                          tickMargin={10}
                          type="number"
                          domain={[0, "auto"]}
                          allowDataOverflow={false}
                        />
                        <YAxis
                          stroke="#475569" // slate-600
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) =>
                            new Intl.NumberFormat("nl-NL", {
                              style: "currency",
                              currency: "EUR",
                              maximumFractionDigits: 0,
                            }).format(val)
                          }
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #cbd5e1", // slate-300 border
                            boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                            padding: "12px",
                          }}
                          formatter={(value) => [formatCurrency(value), ""]}
                          labelStyle={{
                            color: "#64748b",
                            marginBottom: "5px",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ paddingTop: "20px" }} />
                        <ReferenceLine
                          x={count}
                          stroke="#6366f1"
                          strokeDasharray="3 3"
                          label={{
                            position: "top",
                            value: "Huidig aantal",
                            fill: "#6366f1",
                            fontSize: 12,
                          }}
                        />
                        <Line
                          type="stepAfter"
                          name="Zelf (Trapsgewijs)"
                          dataKey="Zelf"
                          stroke="#10b981" // emerald-500
                          strokeWidth={3}
                          dot={false}
                          activeDot={{ r: 6 }}
                        />
                        <Line
                          type="monotone"
                          name="Uitbesteden"
                          dataKey="Uitbesteden"
                          stroke="#3b82f6" // blue-500
                          strokeWidth={3}
                          dot={false}
                          activeDot={{ r: 6 }}
                        />
                        <ReferenceDot
                          x={count}
                          y={results.self.total}
                          r={6}
                          fill="#10b981"
                          stroke="white"
                          strokeWidth={2}
                        />
                        <ReferenceDot
                          x={count}
                          y={results.buy.total}
                          r={6}
                          fill="#3b82f6"
                          stroke="white"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-md border border-slate-300">
                  <VisualWasteBar
                    tradeLength={tradeLength}
                    productLength={length}
                    sawLoss={config.zaagVerlies}
                    piecesPerBar={results.self.piecesPerBar}
                    totalRequired={count}
                    minStockLength={minStockLength}
                    setMinStockLength={setMinStockLength}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
