import { useState } from "react";
import { Calculator } from "lucide-react";

type CalcTab = "led" | "divider" | "battery" | "ohms";

const E24_BASE = [
  1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9,
  4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
];

function nearestE24(ohms: number): number {
  if (!Number.isFinite(ohms) || ohms <= 0) return 0;
  let best = E24_BASE[0];
  let bestDiff = Infinity;
  for (let exp = 0; exp <= 6; exp++) {
    const mult = Math.pow(10, exp);
    for (const base of E24_BASE) {
      const candidate = base * mult;
      const diff = Math.abs(candidate - ohms);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = candidate;
      }
    }
  }
  return Math.round(best * 100) / 100;
}

function formatOhms(ohms: number): string {
  if (ohms >= 1_000_000) return `${(ohms / 1_000_000).toFixed(2)} MΩ`;
  if (ohms >= 1_000) return `${(ohms / 1_000).toFixed(2)} kΩ`;
  return `${ohms.toFixed(1)} Ω`;
}

export function HardwareCalcPanel() {
  const [tab, setTab] = useState<CalcTab>("led");

  const [vSource, setVSource] = useState("3.3");
  const [vForward, setVForward] = useState("2.0");
  const [iLedMa, setILedMa] = useState("10");

  const [vIn, setVIn] = useState("5.0");
  const [r1, setR1] = useState("10000");
  const [r2, setR2] = useState("10000");

  const [battMah, setBattMah] = useState("2000");
  const [activeMa, setActiveMa] = useState("80");
  const [sleepUa, setSleepUa] = useState("25");
  const [dutyPct, setDutyPct] = useState("5");

  const [ohmV, setOhmV] = useState("3.3");
  const [ohmI, setOhmI] = useState("0.02");
  const [ohmR, setOhmR] = useState("");
  const [ohmP, setOhmP] = useState("");

  const vs = parseFloat(vSource) || 0;
  const vf = parseFloat(vForward) || 0;
  const iA = (parseFloat(iLedMa) || 0) / 1000;
  const ledIdealR = iA > 0 && vs > vf ? (vs - vf) / iA : 0;
  const ledE24 = nearestE24(ledIdealR);
  const ledPowerMw = ledE24 > 0 ? (Math.pow(vs - vf, 2) / ledE24) * 1000 : 0;

  const divVin = parseFloat(vIn) || 0;
  const divR1 = parseFloat(r1) || 0;
  const divR2 = parseFloat(r2) || 0;
  const divVout = divR1 + divR2 > 0 ? (divVin * divR2) / (divR1 + divR2) : 0;
  const divCurrentMa = divR1 + divR2 > 0 ? (divVin / (divR1 + divR2)) * 1000 : 0;

  const capMah = parseFloat(battMah) || 0;
  const actMa = parseFloat(activeMa) || 0;
  const slpMa = (parseFloat(sleepUa) || 0) / 1000;
  const duty = Math.min(100, Math.max(0, parseFloat(dutyPct) || 0)) / 100;
  const avgMa = actMa * duty + slpMa * (1 - duty);
  const battHours = avgMa > 0 ? capMah / avgMa : 0;
  const battDays = battHours / 24;

  const solveOhms = () => {
    const v = ohmV.trim() !== "" ? parseFloat(ohmV) : null;
    const i = ohmI.trim() !== "" ? parseFloat(ohmI) : null;
    const r = ohmR.trim() !== "" ? parseFloat(ohmR) : null;
    const p = ohmP.trim() !== "" ? parseFloat(ohmP) : null;

    if (v !== null && i !== null && i !== 0) return { v, i, r: v / i, p: v * i };
    if (v !== null && r !== null && r !== 0) return { v, i: v / r, r, p: (v * v) / r };
    if (v !== null && p !== null && v !== 0) {
      const ci = p / v;
      return { v, i: ci, r: ci !== 0 ? v / ci : 0, p };
    }
    if (i !== null && r !== null) return { v: i * r, i, r, p: i * i * r };
    if (i !== null && p !== null && i !== 0) {
      const cv = p / i;
      return { v: cv, i, r: cv / i, p };
    }
    if (r !== null && p !== null && r > 0) {
      const ci = Math.sqrt(p / r);
      return { v: ci * r, i: ci, r, p };
    }
    return null;
  };
  const solvedOhms = solveOhms();

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      <div className="h-9 px-4 border-b border-fluxon-border flex items-center gap-2 shrink-0">
        <Calculator className="w-3.5 h-3.5 text-fluxon-accent" />
        <span className="text-xs font-semibold text-fluxon-text">
          Hardware Quick-Calc
        </span>
      </div>

      <div className="px-3 border-b border-fluxon-border flex items-center gap-1 bg-fluxon-bg/40 overflow-x-auto shrink-0">
        {[
          { id: "led", label: "LED Resistor" },
          { id: "divider", label: "Voltage Divider" },
          { id: "battery", label: "Battery Life" },
          { id: "ohms", label: "Ohm's Law" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as CalcTab)}
            className={`px-2.5 py-2 text-[11px] font-mono border-b-2 whitespace-nowrap transition-colors ${
              tab === t.id
                ? "border-fluxon-accent text-fluxon-text"
                : "border-transparent text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-4 overflow-y-auto space-y-4 flex-1">
        {tab === "led" && (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  V_source (V)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={vSource}
                  onChange={(e) => setVSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  V_f LED (V)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={vForward}
                  onChange={(e) => setVForward(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  I_f (mA)
                </label>
                <input
                  type="number"
                  step="1"
                  value={iLedMa}
                  onChange={(e) => setILedMa(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
            </div>
            <div className="p-3.5 rounded bg-fluxon-bg border border-fluxon-border grid grid-cols-3 gap-3 font-mono">
              <div>
                <div className="text-[11px] text-fluxon-muted">Exact R</div>
                <div className="text-sm font-semibold text-fluxon-text mt-0.5">
                  {formatOhms(ledIdealR)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-fluxon-muted">Nearest E24</div>
                <div className="text-sm font-semibold text-fluxon-accent mt-0.5">
                  {formatOhms(ledE24)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-fluxon-muted">Power</div>
                <div className="text-sm font-semibold text-fluxon-text mt-0.5">
                  {ledPowerMw.toFixed(1)} mW
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "divider" && (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  V_in (V)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={vIn}
                  onChange={(e) => setVIn(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  R1 Top (Ω)
                </label>
                <input
                  type="number"
                  value={r1}
                  onChange={(e) => setR1(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  R2 Bottom (Ω)
                </label>
                <input
                  type="number"
                  value={r2}
                  onChange={(e) => setR2(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
            </div>
            <div className="p-3.5 rounded bg-fluxon-bg border border-fluxon-border grid grid-cols-2 gap-3 font-mono">
              <div>
                <div className="text-[11px] text-fluxon-muted">V_out</div>
                <div className="text-base font-semibold text-fluxon-accent mt-0.5">
                  {divVout.toFixed(3)} V
                </div>
              </div>
              <div>
                <div className="text-[11px] text-fluxon-muted">Current Draw</div>
                <div className="text-base font-semibold text-fluxon-text mt-0.5">
                  {divCurrentMa.toFixed(3)} mA
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "battery" && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  Capacity (mAh)
                </label>
                <input
                  type="number"
                  value={battMah}
                  onChange={(e) => setBattMah(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  Active (mA)
                </label>
                <input
                  type="number"
                  value={activeMa}
                  onChange={(e) => setActiveMa(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  Sleep (µA)
                </label>
                <input
                  type="number"
                  value={sleepUa}
                  onChange={(e) => setSleepUa(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  Duty (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={dutyPct}
                  onChange={(e) => setDutyPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
            </div>
            <div className="p-3.5 rounded bg-fluxon-bg border border-fluxon-border grid grid-cols-3 gap-3 font-mono">
              <div>
                <div className="text-[11px] text-fluxon-muted">Avg Draw</div>
                <div className="text-sm font-semibold text-fluxon-text mt-0.5">
                  {avgMa.toFixed(2)} mA
                </div>
              </div>
              <div>
                <div className="text-[11px] text-fluxon-muted">Hours</div>
                <div className="text-sm font-semibold text-fluxon-accent mt-0.5">
                  {battHours.toFixed(1)} h
                </div>
              </div>
              <div>
                <div className="text-[11px] text-fluxon-muted">Days</div>
                <div className="text-sm font-semibold text-fluxon-success mt-0.5">
                  {battDays.toFixed(1)} d
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "ohms" && (
          <>
            <p className="text-xs font-mono text-fluxon-muted">
              Enter any 2 values (clear the other 2) to solve.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  V (Volts)
                </label>
                <input
                  type="number"
                  step="any"
                  value={ohmV}
                  onChange={(e) => setOhmV(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  I (Amps)
                </label>
                <input
                  type="number"
                  step="any"
                  value={ohmI}
                  onChange={(e) => setOhmI(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  R (Ohms)
                </label>
                <input
                  type="number"
                  step="any"
                  value={ohmR}
                  onChange={(e) => setOhmR(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                  P (Watts)
                </label>
                <input
                  type="number"
                  step="any"
                  value={ohmP}
                  onChange={(e) => setOhmP(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
            </div>
            <div className="p-3.5 rounded bg-fluxon-bg border border-fluxon-border grid grid-cols-4 gap-2 font-mono">
              {solvedOhms ? (
                <>
                  <div>
                    <div className="text-[11px] text-fluxon-muted">V</div>
                    <div className="text-xs font-semibold text-fluxon-text">
                      {solvedOhms.v.toFixed(3)}V
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fluxon-muted">I</div>
                    <div className="text-xs font-semibold text-fluxon-text">
                      {(solvedOhms.i * 1000).toFixed(1)}mA
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fluxon-muted">R</div>
                    <div className="text-xs font-semibold text-fluxon-accent">
                      {formatOhms(solvedOhms.r)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-fluxon-muted">P</div>
                    <div className="text-xs font-semibold text-fluxon-success">
                      {(solvedOhms.p * 1000).toFixed(1)}mW
                    </div>
                  </div>
                </>
              ) : (
                <div className="col-span-4 text-xs text-fluxon-dim">
                  Provide at least 2 valid values.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
